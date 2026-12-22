-- The server has no service_role key. A second, narrowly scoped credential is
-- required in addition to the signed-in user's JWT for this RPC.
create schema iventz_private;
revoke all on schema iventz_private from public, anon, authenticated;
create table iventz_private.import_key (
  singleton boolean primary key default true check(singleton),
  value text not null default (gen_random_uuid()::text || gen_random_uuid()::text)
);
revoke all on iventz_private.import_key from public, anon, authenticated;
insert into iventz_private.import_key default values;

alter table public.events add column tags text[] not null default '{}' check(cardinality(tags)<=5);
alter table public.submissions drop constraint submissions_status_check,
  add constraint submissions_status_check check(status in ('pending','published','declined','linked','processing','ready')),
  add column reason text,
  add column draft jsonb,
  add column candidates jsonb not null default '[]',
  add column checked_at timestamptz not null default now();
create index submissions_user_time on public.submissions(user_id,submitted desc);
create index submissions_url on public.submissions(url);
-- Direct browser inserts would bypass URL validation and rate limits.
revoke insert(url,note) on public.submissions from authenticated;

create function public.import_link(
  action text, link text default null, message text default '', submission uuid default null,
  analysis jsonb default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  item public.submissions%rowtype;
  found_id uuid;
  lease boolean := false;
  draft_data jsonb;
  clash public.events%rowtype;
  first_start timestamptz;
begin
  if actor is null or (current_setting('request.headers',true)::jsonb->>'x-iventz-import') is distinct from
    (select value from iventz_private.import_key where singleton) or
    not exists (select from iventz_private.import_key where singleton)
  then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text,1));
  if action='start' then
    if link is null or link !~ '^https://[a-z0-9.-]+\.[a-z]{2,}/' or length(link)>2048
      or length(message)>280 then raise exception 'invalid'; end if;
    select * into item from public.submissions where user_id=actor and url=link for update;
    if item.id is null then
      if (select count(*) from public.submissions where user_id=actor and submitted>now()-interval '10 minutes')>=10
      then raise exception 'rate_limit'; end if;
      insert into public.submissions(user_id,url,note,status)
        values(actor,link,message,'processing') returning * into item;
      lease:=true;
    elsif (item.status='processing' and item.checked_at<now()-interval '90 seconds')
       or (item.status='pending' and item.reason in ('source_unavailable','model_failed','expired') and item.checked_at<now()-interval '60 seconds')
       or (item.status='ready' and item.checked_at<now()-interval '30 minutes') then
      update public.submissions set status='processing',draft=null,candidates='[]',reason=null,checked_at=now()
        where id=item.id returning * into item;
      lease:=true;
    end if;
  elsif action in ('finish','share') then
    select * into strict item from public.submissions where id=submission and user_id=actor for update;
  else raise exception 'invalid'; end if;

  -- Only short DB work occurs under this regional lock. The provider and model
  -- have already been called outside this transaction.
  if action='share' then
    perform pg_advisory_xact_lock(hashtextextended('iventz:linz',2));
    perform pg_advisory_xact_lock(hashtextextended(item.url,0));
  end if;
  select id into found_id from public.events where source=item.url and visible;
  if found_id is not null and item.status in ('processing','pending','ready') then
    update public.submissions set status='linked',event_id=found_id,draft=null,reason=null,candidates='[]'
      where id=item.id returning * into item;
    lease:=false;
  elsif action='finish' and item.status='processing' then
    draft_data:=analysis->'draft';
    if draft_data is not null and draft_data->>'source' !~ '^https://www\.linztermine\.at/event/[0-9]{1,12}$' then
      raise exception 'unexpected source'; end if;
    update public.submissions set draft=draft_data, candidates=coalesce(analysis->'candidates','[]'),
      reason=analysis->>'reason', checked_at=now(),
      status=case when draft_data->>'source'=item.url and analysis->>'reason' is null
        and coalesce(analysis->'candidates','[]')='[]'::jsonb then 'ready' else 'pending' end
      where id=item.id returning * into item;
  elsif action='share' and item.status='ready' then
    draft_data:=item.draft;
    if item.url !~ '^https://www\.linztermine\.at/event/[0-9]{1,12}$' or
       draft_data->>'source' is distinct from item.url or
       coalesce(jsonb_array_length(draft_data->'slots'),0) not between 1 and 100 or
       coalesce(trim(draft_data->>'venue'),'')='' or coalesce(trim(draft_data->>'title'),'')='' or
       item.reason is not null or item.candidates<>'[]'::jsonb
    then raise exception 'invalid draft'; end if;
    select min((s->>'start')::timestamptz) into first_start from jsonb_array_elements(draft_data->'slots') s;
    select e.* into clash from public.events e where e.visible and lower(e.city)='linz'
      and (lower(e.title)=lower(draft_data->>'title') or (
        lower(e.venue)=lower(draft_data->>'venue') and exists (
          select from public.occurrences o join jsonb_array_elements(draft_data->'slots') s
          on o."start"=(s->>'start')::timestamptz where o.event_id=e.id)))
      limit 1;
    if first_start<=now() or item.checked_at<now()-interval '30 minutes' then
      update public.submissions set status='pending',reason='expired' where id=item.id returning * into item;
    elsif clash.id is not null then
      update public.submissions set status='pending',reason='possible_match',
        candidates=jsonb_build_array(jsonb_build_object('id',clash.id,'title',clash.title,'reason','Similar title or matching time and venue'))
        where id=item.id returning * into item;
    elsif exists(select from public.events where source=item.url) then
      update public.submissions set status='pending',reason='check_facts' where id=item.id returning * into item;
    else
      insert into public.events(title,topic,type,venue,city,price,summary,organizer,author,note,source,origin,cover,visible,tags)
        values(draft_data->>'title',draft_data->>'topic',draft_data->>'type',draft_data->>'venue','Linz',
          (draft_data->>'price')::numeric,draft_data->>'summary',draft_data->>'organizer',
          coalesce((select alias from public.profiles where user_id=actor),'Community member'),
          item.note,item.url,'community',0,true,array(select jsonb_array_elements_text(draft_data->'tags')))
        returning id into found_id;
      insert into public.occurrences(event_id,"start","end")
        select found_id,(s->>'start')::timestamptz,(s->>'end')::timestamptz from jsonb_array_elements(draft_data->'slots') s;
      update public.submissions set status='published',event_id=found_id where id=item.id returning * into item;
    end if;
  end if;
  return jsonb_build_object('process',lease,'item',to_jsonb(item)-'user_id');
end $$;

revoke all on function public.import_link from public,anon,authenticated;
grant execute on function public.import_link to authenticated;
