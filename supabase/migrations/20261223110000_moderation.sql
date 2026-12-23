-- Moderation: member reports, an admin queue, reversible hiding and an audit trail.
-- The admin role lives in the database. Every moderation read and write goes through
-- the security definer functions below, which check that role on each call.
create table iventz_private.admins (
  user_id uuid primary key references auth.users on delete cascade,
  granted timestamptz not null default now(),
  note text not null default '' check(length(note)<=200)
);
revoke all on iventz_private.admins from public,anon,authenticated;

create function public.is_admin() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from iventz_private.admins a where a.user_id=auth.uid())
$$;
revoke all on function public.is_admin() from public,anon,authenticated;
grant execute on function public.is_admin() to authenticated;

-- A hidden comment stays in the table, so the decision can be reversed.
-- Hidden events reuse events.visible, which every public read already checks.
alter table public.comments add column hidden boolean not null default false;

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  -- Kept without the reporter when the account is deleted: an actioned report is
  -- what lets an admin restore the content it hid.
  user_id uuid references auth.users on delete set null,
  event_id uuid not null references public.events on delete cascade,
  comment_id uuid references public.comments on delete cascade,
  reason text not null check(reason in ('spam','incorrect','offensive','illegal','privacy','other')),
  details text not null default '' check(length(details)<=1000),
  created timestamptz not null default now(),
  status text not null default 'open' check(status in ('open','actioned','dismissed','restored')),
  resolved_at timestamptz,
  resolved_by uuid references auth.users on delete set null,
  check ((status='open')=(resolved_at is null))
);
create index reports_queue on public.reports(status,created);
create index reports_by_target on public.reports(event_id,comment_id);
create index reports_by_reporter on public.reports(user_id,created);
alter table public.reports enable row level security;
revoke all on public.reports from public,anon,authenticated;
-- A member can read back what they reported, for example in an account export.
grant select(id,user_id,event_id,comment_id,reason,details,created,status) on public.reports to authenticated;
create policy my_reports on public.reports for select to authenticated
  using ((select auth.uid())=user_id);

-- No foreign keys to content: the trail outlives a deleted post, comment or report.
-- It stores identifiers and the moderator's note, never a copy of the content.
create table iventz_private.moderation_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid references auth.users on delete set null,
  action text not null check(action in ('hide','restore','dismiss')),
  report_id uuid,
  event_id uuid not null,
  comment_id uuid,
  note text not null default '' check(length(note)<=500)
);
create index moderation_log_recent on iventz_private.moderation_log(at desc);
revoke all on iventz_private.moderation_log from public,anon,authenticated;

create function public.report_content(
  event uuid, category text, message text default '', reply uuid default null
) returns uuid language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  result uuid;
begin
  if actor is null then raise insufficient_privilege; end if;
  if category is null or category not in ('spam','incorrect','offensive','illegal','privacy','other')
    or length(coalesce(message,''))>1000 then raise exception 'invalid'; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text,3));
  if not exists(select from public.events e where e.id=event and e.visible)
    or (reply is not null and not exists(
      select from public.comments c where c.id=reply and c.event_id=event and not c.hidden))
  then raise exception 'not_found'; end if;
  select r.id into result from public.reports r
    where r.user_id=actor and r.event_id=event and r.comment_id is not distinct from reply
      and r.status='open';
  if result is not null then return result; end if;
  if (select count(*) from public.reports r
    where r.user_id=actor and r.created>now()-interval '1 hour')>=10
  then raise exception 'rate_limit'; end if;
  insert into public.reports(user_id,event_id,comment_id,reason,details)
    values(actor,event,reply,category,trim(coalesce(message,''))) returning id into result;
  return result;
end $$;
revoke all on function public.report_content(uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.report_content(uuid,text,text,uuid) to authenticated;

-- resolved=false lists open reports, oldest first. resolved=true lists decided ones, newest first,
-- after the reports whose content is still hidden, so the row limit never drops a restore option.
create function public.moderation_queue(resolved boolean default false, max_rows integer default 100)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_admin() then raise insufficient_privilege; end if;
  return coalesce((select jsonb_agg(item.body order by item.position) from (
    select row_number() over (
        order by resolved and r.status='actioned' and coalesce(c.hidden,not e.visible) desc,
          case when resolved then r.resolved_at end desc, r.created, r.id) as position,
      jsonb_build_object(
        'id',r.id,'created',r.created,'status',r.status,'reason',r.reason,'details',r.details,
        'reporter',coalesce(rp.alias,'Community member'),
        'resolved_at',r.resolved_at,'resolved_by',case when r.resolved_by is not null
          then coalesce(mp.alias,'Moderator') end,
        'event',jsonb_build_object('id',e.id,'title',e.title,'author',e.author,'note',e.note,
          'summary',e.summary,'source',e.source,'visible',e.visible),
        'comment',case when c.id is not null then jsonb_build_object('id',c.id,'body',c.body,
          'created',c.created,'author',coalesce(cp.alias,'Community member'),'hidden',c.hidden) end
      ) as body
    from public.reports r
      join public.events e on e.id=r.event_id
      left join public.comments c on c.id=r.comment_id
      left join public.profiles rp on rp.user_id=r.user_id
      left join public.profiles mp on mp.user_id=r.resolved_by
      left join public.profiles cp on cp.user_id=c.user_id
    where (r.status<>'open')=coalesce(resolved,false)
    order by resolved and r.status='actioned' and coalesce(c.hidden,not e.visible) desc,
          case when resolved then r.resolved_at end desc, r.created, r.id
    limit least(greatest(coalesce(max_rows,100),1),200)
  ) item),'[]'::jsonb);
end $$;
revoke all on function public.moderation_queue(boolean,integer) from public,anon,authenticated;
grant execute on function public.moderation_queue(boolean,integer) to authenticated;

-- hide: remove the reported post or comment from public view and close every open report on it.
-- dismiss: close this report without touching the content.
-- restore: undo a hide and mark the reports it closed as restored.
create function public.moderate(report uuid, decision text, reason_note text default '')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  item public.reports%rowtype;
  memo text := trim(coalesce(reason_note,''));
begin
  if not public.is_admin() then raise insufficient_privilege; end if;
  if decision is null or decision not in ('hide','dismiss','restore') or length(memo)>500
  then raise exception 'invalid'; end if;
  select * into item from public.reports r where r.id=report;
  if item.id is null then raise exception 'not_found'; end if;
  -- One decision at a time per post, including its comments.
  perform pg_advisory_xact_lock(hashtextextended(item.event_id::text,4));
  select * into item from public.reports r where r.id=report for update;
  if item.id is null then raise exception 'not_found'; end if;

  if decision='dismiss' then
    if item.status<>'open' then raise exception 'conflict'; end if;
    update public.reports r set status='dismissed',resolved_at=now(),resolved_by=actor
      where r.id=item.id;
  elsif decision='hide' then
    if item.status<>'open' then raise exception 'conflict'; end if;
    if item.comment_id is null then
      update public.events e set visible=false where e.id=item.event_id and e.visible;
    else
      update public.comments c set hidden=true where c.id=item.comment_id and not c.hidden;
    end if;
    if not found then raise exception 'conflict'; end if;
    update public.reports r set status='actioned',resolved_at=now(),resolved_by=actor
      where r.event_id=item.event_id and r.comment_id is not distinct from item.comment_id
        and r.status='open';
  else
    -- Only content hidden through this queue can be restored here. An event that
    -- was never published has no actioned report.
    if item.status<>'actioned' then raise exception 'conflict'; end if;
    if item.comment_id is null then
      update public.events e set visible=true where e.id=item.event_id and not e.visible;
    else
      update public.comments c set hidden=false where c.id=item.comment_id and c.hidden;
    end if;
    if not found then raise exception 'conflict'; end if;
    update public.reports r set status='restored',resolved_at=now(),resolved_by=actor
      where r.event_id=item.event_id and r.comment_id is not distinct from item.comment_id
        and r.status='actioned';
  end if;
  insert into iventz_private.moderation_log(actor,action,report_id,event_id,comment_id,note)
    values(actor,decision,item.id,item.event_id,item.comment_id,memo);
  return (select jsonb_build_object('id',r.id,'status',r.status) from public.reports r where r.id=item.id);
end $$;
revoke all on function public.moderate(uuid,text,text) from public,anon,authenticated;
grant execute on function public.moderate(uuid,text,text) to authenticated;

create function public.moderation_history(max_rows integer default 100)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_admin() then raise insufficient_privilege; end if;
  return coalesce((select jsonb_agg(item.body order by item.id desc) from (
    select l.id, jsonb_build_object('id',l.id,'at',l.at,'action',l.action,'note',l.note,
      'actor',case when l.actor is null then 'Former moderator' else coalesce(p.alias,'Moderator') end,
      'target',case when l.comment_id is null then 'post' else 'comment' end,
      'report',l.report_id,'event',l.event_id,'title',e.title) as body
    from iventz_private.moderation_log l
      left join public.profiles p on p.user_id=l.actor
      left join public.events e on e.id=l.event_id
    order by l.id desc
    limit least(greatest(coalesce(max_rows,100),1),200)
  ) item),'[]'::jsonb);
end $$;
revoke all on function public.moderation_history(integer) from public,anon,authenticated;
grant execute on function public.moderation_history(integer) to authenticated;

-- Hidden comments leave the public discussion. Everything else is unchanged.
create or replace function public.activity(ids uuid[]) returns table(event_id uuid,counts jsonb,comments jsonb)
language sql stable security definer set search_path = '' as $$
  select e.id,
    coalesce((select jsonb_object_agg(s.id,(
      select count(*) from public.reactions r where r.occurrence_id=s.id and r.kind='like'
    )) from public.occurrences s where s.event_id=e.id),'{}'),
    coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'body',c.body,'created',c.created,
      'author',coalesce(p.alias,'Community member'),'mine',coalesce(c.user_id=auth.uid(),false),
      'avatar_path',p.public_id::text||'/avatar-'||p.avatar_id::text||'.jpg') order by c.created)
      from public.comments c left join public.profiles p on c.user_id=p.user_id
      where c.event_id=e.id and not c.hidden),'[]')
  from public.events e where e.visible and e.id=any(ids)
$$;
