-- A post has a single revision, including its sessions. A review cannot overwrite newer facts.
alter table public.events add column revision integer not null default 0;
alter table public.profiles add column cover_hidden boolean not null default false;
grant insert(cover_hidden),update(cover_hidden) on public.profiles to authenticated;
drop function public.author_card(uuid);
create function public.author_card(member uuid)
returns table(public_id uuid, alias text, bio text, city text, cover_hidden boolean)
language sql stable security definer set search_path='' as $$
  select p.public_id,p.alias,p.bio,p.city,p.cover_hidden from public.profiles p
  where p.public_id=member and exists(
    select from public.events e where e.author_key=p.public_id and e.visible)
$$;
revoke all on function public.author_card(uuid) from public,anon,authenticated;
grant execute on function public.author_card(uuid) to anon,authenticated;

create table public.event_edits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  occurrence_id uuid not null references public.occurrences on delete cascade,
  revision integer not null,
  patch jsonb not null,
  explanation text not null,
  status text not null check(status in ('pending','accepted','declined','superseded','edited')),
  created timestamptz not null default now()
);
create index event_edit_owner on public.event_edits(user_id,created);
create index event_edit_slot on public.event_edits(occurrence_id) where status='pending';
create unique index one_edit_per_member on public.event_edits(user_id,occurrence_id) where status='pending';

create table public.event_notices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  occurrence_id uuid not null references public.occurrences on delete cascade,
  kind text not null check(kind in ('changed','cancelled','accepted','declined','superseded','deadline')),
  fields text[] not null default '{}',
  created timestamptz not null default now(),
  seen boolean not null default false,
  reminder_at timestamptz,
  unique(user_id,occurrence_id,reminder_at)
);
create index event_inbox on public.event_notices(user_id,created desc);
alter table public.event_edits enable row level security;
alter table public.event_notices enable row level security;
revoke all on public.event_edits,public.event_notices from public,anon,authenticated;
grant select on public.event_edits,public.event_notices to authenticated;
create policy my_edits on public.event_edits for select to authenticated using (user_id=(select auth.uid()));
create policy my_notices on public.event_notices for select to authenticated using (user_id=(select auth.uid()));

-- Only the credited author can edit the post. Reviewers may only apply the submitted delta.
create function public.change_event(p_slot uuid,p_revision integer,p_action text,
    p_patch jsonb default '{}',p_explanation text default '',p_edit uuid default null)
returns void language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare
  actor uuid := auth.uid();
  owner_id uuid;
  e public.events%rowtype;
  s public.occurrences%rowtype;
  edited public.events%rowtype;
  session_edit public.occurrences%rowtype;
  proposal public.event_edits%rowtype;
  delta jsonb := p_patch;
  reason text := trim(coalesce(p_explanation,''));
  keys text[];
  general text[];
begin
  if actor is null or p_action is null or p_action not in ('suggest','edit','accept','decline')
    then raise exception 'not_allowed'; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text,8));
  select ev.* into e from public.events ev join public.occurrences o on ev.id=o.event_id
    where o.id=p_slot and ev.visible and ev.origin='community' for update of ev;
  if not found then raise exception 'unavailable'; end if;
  select * into strict s from public.occurrences where id=p_slot for update;
  select user_id into owner_id from public.profiles where public_id=e.author_key;
  if p_revision is distinct from e.revision then raise exception 'stale_revision'; end if;

  if p_action in ('accept','decline') then
    if actor is distinct from owner_id and not public.is_admin() then raise exception 'not_allowed'; end if;
    select * into proposal from public.event_edits where id=p_edit and occurrence_id=p_slot
      and status='pending' and revision=e.revision for update;
    if not found or proposal.user_id=actor then raise exception 'not_allowed'; end if;
    delta := proposal.patch;
    update public.event_edits set status=case when p_action='accept' then 'accepted' else 'declined' end
      where id=proposal.id;
    insert into public.event_notices(user_id,occurrence_id,kind)
      values(proposal.user_id,p_slot,case when p_action='accept' then 'accepted' else 'declined' end);
    if p_action='decline' then return; end if;
  else
    if (p_action='edit' and actor is distinct from owner_id)
      or (p_action='suggest' and actor=owner_id) then raise exception 'not_allowed'; end if;
    if (select count(*) from public.event_edits where user_id=actor and created>now()-interval '10 minutes')>=10
      then raise exception 'rate_limit'; end if;
    if p_action='suggest' and (length(reason) not between 3 and 500 or reason ~* '(https?://|www\.|@)')
      then raise exception 'invalid_reason'; end if;
  end if;

  -- Only unformatted facts. Never accept ownership, source URLs, tags, moderation flags or IDs.
  if delta is null or jsonb_typeof(delta)<>'object' or octet_length(delta::text)>16000
    then raise exception 'invalid_change'; end if;
  if exists(select from jsonb_each(delta) j where case
    when j.key in ('title','summary','venue','city','organizer','note','status') then
      jsonb_typeof(j.value)<>'string' or (delta->>j.key) ~* '(https?://|www\.|@)'
    when j.key in ('start','end','due') then
      (j.value='null' and j.key='start') or (j.value<>'null' and (jsonb_typeof(j.value)<>'string'
        or (delta->>j.key) !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?Z$'))
    when j.key='kind' then j.value<>'null' and j.value not in ('"registration"','"application"')
    when j.key='price' then jsonb_typeof(j.value) not in ('number','null')
    else true end) or (p_action<>'edit' and delta ? 'note')
    then raise exception 'invalid_change'; end if;
  select * into edited from jsonb_populate_record(e,delta);
  select * into session_edit from jsonb_populate_record(s,delta);
  if (delta ? 'title' and length(trim(edited.title)) not between 3 and 200)
    or (delta ? 'summary' and length(edited.summary)>1200)
    or (delta ? 'note' and length(edited.note)>280)
    or (delta ? 'venue' and length(trim(edited.venue)) not between 1 and 180)
    or (delta ? 'city' and length(trim(edited.city)) not between 1 and 90)
    or (delta ? 'organizer' and length(edited.organizer)>140)
    or (delta ? 'price' and (edited.price<0 or edited.price>99999 or round(edited.price,2)<>edited.price))
    or session_edit.status not in ('scheduled','cancelled')
    or session_edit."end"<=session_edit."start"
    or session_edit.due>=session_edit."start"
    or (session_edit.due is null)<>(session_edit.kind is null)
    then raise exception 'invalid_change'; end if;

  select array_agg(k) into keys from jsonb_object_keys(delta) k
    where (to_jsonb(edited)||to_jsonb(session_edit))->k is distinct from (to_jsonb(e)||to_jsonb(s))->k;
  if keys is null then raise exception 'no_change'; end if;
  if p_action='suggest' then
    if exists(select from public.event_edits where occurrence_id=p_slot and user_id=actor and status='pending')
      then raise exception 'already_pending'; end if;
    insert into public.event_edits(user_id,occurrence_id,revision,patch,explanation,status)
      values(actor,p_slot,e.revision,delta,reason,'pending');
    return;
  end if;
  if p_action='edit' then
    insert into public.event_edits(user_id,occurrence_id,revision,patch,explanation,status)
      values(actor,p_slot,e.revision,delta,'','edited');
  end if;
  update public.events set title=edited.title,summary=edited.summary,venue=edited.venue,
    city=edited.city,price=edited.price,organizer=edited.organizer,note=edited.note,revision=revision+1
    where id=e.id;
  update public.occurrences set "start"=session_edit."start","end"=session_edit."end",
    due=session_edit.due,kind=session_edit.kind,status=session_edit.status,
    due_label=case when not (keys && array['kind','due']) then s.due_label end,
    due_source=case when not (keys && array['kind','due']) then s.due_source end
    where id=p_slot;

  -- Proposals based on an older version cannot be silently applied.
  with stale as (
    update public.event_edits set status='superseded' where status='pending' and occurrence_id in
      (select id from public.occurrences where event_id=e.id) returning user_id,occurrence_id)
    insert into public.event_notices(user_id,occurrence_id,kind)
      select user_id,occurrence_id,'superseded' from stale;
  -- Personal notes are not a reason to contact everyone. Slot-specific changes stay local.
  general := array(select k from unnest(keys) k where k in ('title','venue','city','price','organizer','summary'));
  insert into public.event_notices(user_id,occurrence_id,kind,fields)
    select distinct on (r.user_id) r.user_id,o.id,
      case when o.id=p_slot and session_edit.status='cancelled' and 'status'=any(keys) then 'cancelled' else 'changed' end,
      case when o.id=p_slot then array_remove(keys,'note') else general end
    from public.reactions r join public.occurrences o on o.id=r.occurrence_id
    where o.event_id=e.id and r.kind in ('save','going') and r.user_id<>actor
      and (cardinality(general)>0 or (o.id=p_slot and keys && array['status','start','end','due','kind']))
    order by r.user_id,(o.id=p_slot) desc,o."start";
  if p_action='accept' and owner_id is not null and owner_id<>actor and not exists(
    select from public.reactions r join public.occurrences o on o.id=r.occurrence_id
    where o.event_id=e.id and r.user_id=owner_id and r.kind in ('save','going')
    and (o.id=p_slot or cardinality(general)>0)) then
    insert into public.event_notices(user_id,occurrence_id,kind,fields) values(owner_id,p_slot,'changed',keys);
  end if;
end $$;

-- No account IDs leave this review endpoint. An admin may also review orphaned posts.
create function public.pending_edits(p_admin boolean default false) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null or (p_admin and not public.is_admin()) then raise exception 'not_allowed'; end if;
  return coalesce((select jsonb_agg(x) from (
    select c.id,c.revision,c.created,c.patch,c.explanation,o.id as slot,o."start" as starts_at,e.title,e.source,
      (select jsonb_object_agg(k,(to_jsonb(e)||to_jsonb(o))->k) from jsonb_object_keys(c.patch) k) as original
    from public.event_edits c join public.occurrences o on c.occurrence_id=o.id
      join public.events e on e.id=o.event_id
    where c.status='pending' and c.user_id<>auth.uid() and e.visible and
      (p_admin or e.author_key=(select public_id from public.profiles where user_id=auth.uid()))
    order by c.created limit 50) x),'[]'::jsonb);
end $$;

-- Generate reminders on demand. A specific deadline can be acknowledged only once.
create function public.event_inbox(p_read uuid[] default '{}',p_all boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null then raise exception 'not_allowed'; end if;
  delete from public.event_notices where user_id=actor and created<now()-interval '90 days';
  insert into public.event_notices(user_id,occurrence_id,kind,reminder_at)
    select distinct actor,o.id,'deadline',o.due from public.reactions r
    join public.occurrences o on o.id=r.occurrence_id join public.events e on e.id=o.event_id
    where r.user_id=actor and r.kind in ('save','going') and e.visible and o.status='scheduled'
      and o.due>now() and o.due<=now()+interval '72 hours'
    on conflict(user_id,occurrence_id,reminder_at) do nothing;
  if p_all or cardinality(p_read)>0 then
    update public.event_notices set seen=true where user_id=actor and (p_all or id=any(p_read)) and not seen;
  end if;
  return jsonb_build_object('pending',public.pending_edits(false),'notices',coalesce((
    select jsonb_agg(x) from (
      select n.id,n.created,n.seen,n.kind,n.fields,n.reminder_at,e.title,o.id as slot
      from public.event_notices n join public.occurrences o on o.id=n.occurrence_id
        join public.events e on e.id=o.event_id
      where n.user_id=actor and e.visible and (n.kind<>'deadline' or
        (o.status='scheduled' and n.reminder_at=o.due and o.due>now() and exists (
          select from public.reactions r where r.user_id=actor and r.occurrence_id=o.id and r.kind in ('save','going'))))
      order by n.seen,n.created desc limit 50) x),'[]'::jsonb));
end $$;

revoke all on function public.change_event(uuid,integer,text,jsonb,text,uuid),public.pending_edits(boolean),
  public.event_inbox(uuid[],boolean) from public,anon,authenticated;
grant execute on function public.change_event(uuid,integer,text,jsonb,text,uuid),public.pending_edits(boolean),
  public.event_inbox(uuid[],boolean) to authenticated;
