-- Public content is written only through the trusted import / moderation path.
create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null check(length(trim(title))>0),
  topic text not null, type text not null, venue text not null, city text not null,
  price numeric check(price >= 0), summary text not null default '',
  organizer text not null default '', author text not null, note text not null default '',
  published timestamptz not null default now(), source text unique not null check(source like 'https://%'),
  origin text not null check(origin in ('linz','community')), cover integer not null default 0,
  visible boolean not null default false
);
create table public.occurrences (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events on delete cascade,
  "start" timestamptz not null, "end" timestamptz, due timestamptz,
  kind text check(kind in ('registration','application')),
  status text not null default 'scheduled' check(status in ('scheduled','cancelled')),
  check ("end">"start"), check ((due is null)=(kind is null)),
  unique(event_id, "start")
);
create index occurrence_start on public.occurrences("start");
create index occurrence_due on public.occurrences(due) where due is not null;
create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  alias text not null check(length(trim(alias)) between 1 and 40),
  interests text[] not null default '{}' check(cardinality(interests)<=20)
);
create table public.reactions (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  occurrence_id uuid not null references public.occurrences on delete cascade,
  kind text not null check(kind in ('save','going','like')),
  primary key(user_id,occurrence_id,kind)
);
create index reactions_by_slot on public.reactions(occurrence_id,kind);
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  event_id uuid not null references public.events on delete cascade,
  body text not null check(length(trim(body)) between 1 and 400),
  created timestamptz not null default now()
);
create index comments_by_event on public.comments(event_id,created);
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  url text not null check(length(url)<=2048 and url ~ '^https://[A-Za-z0-9.-]+\.[a-zA-Z]{2,}/'),
  note text not null default '' check(length(note)<=280),
  submitted timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending','published','declined')),
  event_id uuid references public.events on delete set null,
  unique(user_id,url)
);

alter table public.events enable row level security;
alter table public.occurrences enable row level security;
alter table public.profiles enable row level security;
alter table public.reactions enable row level security;
alter table public.comments enable row level security;
alter table public.submissions enable row level security;

revoke all on public.events,public.occurrences,public.profiles,public.reactions,public.comments,public.submissions from anon,authenticated;
grant select on public.events,public.occurrences to anon,authenticated;
grant select,insert,update on public.profiles to authenticated;
grant select,insert,delete on public.reactions to authenticated;
grant select,delete,insert(event_id,body) on public.comments to authenticated;
grant select,insert(url,note) on public.submissions to authenticated;

create policy visible_events on public.events for select using (visible);
create policy visible_sessions on public.occurrences for select using (
  exists (select from public.events where id=event_id)
);
create policy my_profile on public.profiles for all to authenticated
  using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy my_reactions on public.reactions for all to authenticated
  using ((select auth.uid())=user_id)
  with check ((select auth.uid())=user_id and exists (
    select from public.occurrences where id=occurrence_id and status='scheduled'
  ));
create policy my_comments on public.comments for all to authenticated
  using ((select auth.uid())=user_id)
  with check ((select auth.uid())=user_id and exists (
    select from public.events where id=event_id
  ));
create policy my_submissions on public.submissions for all to authenticated
  using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id and status='pending');

-- Only aggregates and public aliases leave the function. No raw account ids, saves or attendance.
create function public.activity(ids uuid[]) returns table(event_id uuid,counts jsonb,comments jsonb)
language sql stable security definer set search_path = '' as $$
  select e.id,
    coalesce((select jsonb_object_agg(s.id,(
      select count(*) from public.reactions r where r.occurrence_id=s.id and r.kind='like'
    )) from public.occurrences s where s.event_id=e.id),'{}'),
    coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'body',c.body,'created',c.created,
      'author',coalesce(p.alias,'Community member'),'mine',coalesce(c.user_id=auth.uid(),false)) order by c.created)
      from public.comments c left join public.profiles p on c.user_id=p.user_id where c.event_id=e.id),'[]')
  from public.events e where e.visible and e.id=any(ids)
$$;
revoke all on function public.activity(uuid[]) from public;
grant execute on function public.activity(uuid[]) to anon,authenticated;

-- Run only from the trusted SQL editor after human review. Never fetch the link here.
-- Approving the first pending submission resolves all exact repeats to one public event.
create function public.publish_reviewed(
  submission uuid, event_title text, summary_text text, event_topic text, event_type text,
  place text, locality text, host_name text, starts_at timestamptz,
  ends_at timestamptz default null, amount_eur numeric default null,
  deadline timestamptz default null, deadline_kind text default null
) returns uuid language plpgsql security invoker set search_path='' as $$
declare
  request public.submissions%rowtype;
  result uuid;
begin
  select * into strict request from public.submissions where id=submission;
  perform pg_advisory_xact_lock(hashtextextended(request.url, 0));
  select * into strict request from public.submissions where id=submission for update;
  if request.status='published' then return request.event_id; end if;
  if request.status <> 'pending' then raise exception 'Not pending'; end if;
  if exists (select from public.submissions where url=request.url and status='pending'
    and (submitted,id)<(request.submitted,request.id)) then
    raise exception 'Review the earliest submission first';
  end if;
  select id into result from public.events where source=request.url and visible;
  if result is null then
    insert into public.events(title,summary,topic,type,venue,city,organizer,price,author,note,source,origin,visible)
    values(event_title,summary_text,event_topic,event_type,place,locality,host_name,amount_eur,
      coalesce((select alias from public.profiles where user_id=request.user_id),'Community member'),
      request.note,request.url,'community',true)
    returning id into result;
    insert into public.occurrences(event_id,"start","end",due,kind)
      values(result,starts_at,ends_at,deadline,deadline_kind);
  end if;
  update public.submissions set event_id=result,status='published'
    where url=request.url and status='pending';
  return result;
end $$;
revoke all on function public.publish_reviewed from public, anon, authenticated;
