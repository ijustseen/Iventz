-- Only the trusted application or an editor can establish a relationship
-- between event pages. A match is scoped to a particular edition.
create table iventz_private.source_groups (
  id uuid primary key default gen_random_uuid(),
  urls text[] not null check(cardinality(urls) between 2 and 3),
  event_day date not null,
  unique(urls,event_day)
);
revoke all on iventz_private.source_groups from public,anon,authenticated;

alter table public.events add column sources text[] not null default '{}' check(cardinality(sources)<=3);
create index event_sources_gin on public.events using gin(sources);
alter table public.occurrences
  add column due_label text check(length(due_label)<=60),
  add column due_source text check(due_source like 'https://%'),
  add constraint deadline_context check(due is not null or (due_label is null and due_source is null));

create or replace function public.import_link(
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
  hint jsonb;
  previous jsonb;
  links text[];
  ids uuid[];
begin
  if actor is null or (current_setting('request.headers',true)::jsonb->>'x-iventz-import') is distinct from
    (select value from iventz_private.import_key where singleton) or
    not exists (select from iventz_private.import_key where singleton)
  then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text,1));
  if action in ('start','supplement') then
    if link is null or link !~ '^https://[a-z0-9.-]+\.[a-z]{2,}/' or length(link)>2048
      or length(message)>280 then raise exception 'invalid'; end if;
    select * into item from public.submissions
      where user_id=actor and (url=link or (action='start' and status='ready'
        and checked_at>now()-interval '30 minutes' and (draft->'sources') ? link))
      order by (url=link) desc,submitted desc limit 1 for update;
    previous:=item.draft;
    if item.id is null then
      if (select count(*) from public.submissions where user_id=actor and submitted>now()-interval '10 minutes')>=10
      then raise exception 'rate_limit'; end if;
      insert into public.submissions(user_id,url,note,status)
        values(actor,link,message,'processing') returning * into item;
      lease:=true;
    elsif action='supplement' and (
      (item.status='pending' and item.reason in ('needs_input','incomplete','date_issue','deadline_issue','unverified_source','source_unavailable','multiple_events','expired'))
      or (item.status='ready' and item.draft->>'provenance' in ('post','web','details'))
    ) then
      if item.window_start>now()-interval '10 minutes' and item.supplements>=10
      then raise exception 'rate_limit'; end if;
      update public.submissions set status='processing',draft=null,candidates='[]',reason=null,checked_at=now(),
        supplements=case when window_start<=now()-interval '10 minutes' then 1 else supplements+1 end,
        window_start=case when window_start<=now()-interval '10 minutes' then now() else window_start end
        where id=item.id returning * into item;
      lease:=true;
    elsif (item.status='processing' and item.checked_at<now()-interval '90 seconds')
       or (item.status='pending' and item.reason='unverified_source')
       or (item.status='pending' and item.reason in ('source_unavailable','model_failed','expired') and item.checked_at<now()-interval '60 seconds')
       or (item.status='ready' and item.checked_at<now()-interval '30 minutes') then
      update public.submissions set status='processing',draft=null,candidates='[]',reason=null,checked_at=now()
        where id=item.id returning * into item;
      lease:=true;
    end if;
  elsif action in ('finish','share') then
    select * into strict item from public.submissions where id=submission and user_id=actor for update;
  else raise exception 'invalid'; end if;

  -- Only short DB work occurs under this catalog lock. The provider and model
  -- have already been called outside this transaction.
  if action='share' then
    perform pg_advisory_xact_lock(hashtextextended('iventz:linz',2));
    perform pg_advisory_xact_lock(hashtextextended(item.url,0));
  end if;
  select jsonb_build_object('urls',g.urls,'day',g.event_day) into hint
    from iventz_private.source_groups g
    where item.url=any(g.urls) and g.event_day >= (now() at time zone 'Europe/Vienna')::date
    order by g.event_day limit 1;

  draft_data:=case when action='finish' then analysis->'draft' else item.draft end;
  select array_agg(distinct u) into links from (
    select item.url as u
    union all select jsonb_array_elements_text(draft_data->'sources')
    union all select jsonb_array_elements_text(hint->'urls')
  ) as raw;
  if cardinality(links)>3 or exists(select from unnest(links) s where s is null or length(s)>2048 or s !~ '^https://[a-z0-9.-]+[.][a-z]{2,}/')
    then raise exception 'invalid sources'; end if;
  select array_agg(e.id) into ids from public.events e where e.visible and
    (e.source=any(links) or e.sources && links);
  if cardinality(ids)>1 and item.status in ('processing','pending','ready') then
    update public.submissions set status='pending',reason='check_facts' where id=item.id returning * into item;
    return jsonb_build_object('process',false,'item',to_jsonb(item)-'user_id');
  end if;
  found_id:=ids[1];
  if found_id is not null and item.status in ('processing','pending','ready') then
    update public.submissions set status='linked',event_id=found_id,draft=null,reason=null,candidates='[]'
      where id=item.id returning * into item;
    lease:=false;
  elsif action='finish' and item.status='processing' then
    draft_data:=analysis->'draft';
    if draft_data is not null and draft_data->>'source' is distinct from item.url
      and draft_data->>'source' !~ '^https://www\.linztermine\.at/event/[0-9]{1,12}$' then
      raise exception 'unexpected source'; end if;
    update public.submissions set draft=draft_data, candidates=coalesce(analysis->'candidates','[]'),
      reason=analysis->>'reason', checked_at=now(),
      status=case when draft_data->>'source'=item.url and analysis->>'reason' is null
        and coalesce(analysis->'candidates','[]')='[]'::jsonb then 'ready' else 'pending' end
      where id=item.id returning * into item;
  elsif action='share' and item.status='ready' then
    draft_data:=item.draft;
    if (item.url !~ '^https://www\.linztermine\.at/event/[0-9]{1,12}$' and (
         coalesce(draft_data->>'provenance','') not in ('web','post','details')
         or coalesce(length(trim(draft_data->>'city')),0) not between 1 and 90
         or jsonb_array_length(draft_data->'slots')<>1))
       or draft_data->>'source' is distinct from item.url or
       coalesce(jsonb_array_length(draft_data->'slots'),0) not between 1 and 100 or
       coalesce(trim(draft_data->>'venue'),'')='' or coalesce(trim(draft_data->>'title'),'')='' or
       item.reason is not null or item.candidates<>'[]'::jsonb
    then raise exception 'invalid draft'; end if;
    select min((s->>'start')::timestamptz) into first_start from jsonb_array_elements(draft_data->'slots') s;
    select e.* into clash from public.events e where e.visible and lower(e.city)=lower(coalesce(draft_data->>'city','Linz'))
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
    elsif hint is not null and (first_start at time zone 'Europe/Vienna')::date<>(hint->>'day')::date then
      update public.submissions set status='pending',reason='check_facts' where id=item.id returning * into item;
    elsif exists(select from public.events where source=any(links) or sources && links) then
      update public.submissions set status='pending',reason='check_facts' where id=item.id returning * into item;
    else
      insert into public.events(title,topic,type,venue,city,price,summary,organizer,author,note,source,origin,cover,visible,sources,tags)
        values(draft_data->>'title',draft_data->>'topic',draft_data->>'type',draft_data->>'venue',coalesce(draft_data->>'city','Linz'),
          (draft_data->>'price')::numeric,draft_data->>'summary',draft_data->>'organizer',
          coalesce((select alias from public.profiles where user_id=actor),'Community member'),
          item.note,item.url,'community',0,true,links,array(select jsonb_array_elements_text(draft_data->'tags')))
        returning id into found_id;
      if exists(select from jsonb_array_elements(draft_data->'slots') s
        where (s->>'due')::timestamptz >= (s->>'start')::timestamptz
          or (s->>'due_source' is not null and not (s->>'due_source'=any(links))))
        then raise exception 'invalid deadline'; end if;
      insert into public.occurrences(event_id,"start","end",due,kind,due_label,due_source)
        select found_id,(s->>'start')::timestamptz,(s->>'end')::timestamptz,
          (s->>'due')::timestamptz,s->>'kind',nullif(s->>'due_label',''),s->>'due_source'
          from jsonb_array_elements(draft_data->'slots') s;
      update public.submissions set status='published',event_id=found_id where id=item.id returning * into item;
    end if;
  end if;
  return jsonb_build_object('process',lease,'item',to_jsonb(item)-'user_id',
    'group',hint,'previous',case when lease then previous end);
end $$;

revoke all on function public.import_link from public,anon,authenticated;
grant execute on function public.import_link to authenticated;
