-- A personal calendar subscription. The address is the only credential:
-- the database chooses it, the owner alone can read, replace or remove it.
create table public.calendar_feeds (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  token text not null unique
    default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
    check (token ~ '^[0-9a-f]{64}$'),
  created timestamptz not null default now()
);
alter table public.calendar_feeds enable row level security;
revoke all on public.calendar_feeds from anon,authenticated;
grant select, delete, insert(user_id) on public.calendar_feeds to authenticated;
create policy my_calendar_feed on public.calendar_feeds for all to authenticated
  using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

-- Calendar apps cannot sign in. A valid address returns the owner's saved and
-- attended sessions of visible events, never the account id, email or likes.
-- An unknown or removed address returns null.
create function public.calendar_feed(feed_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'events', coalesce((
      select jsonb_agg((to_jsonb(e) - 'visible') || jsonb_build_object('slots', s.slots) order by e.id)
      from public.events e
      cross join lateral (
        select jsonb_agg(to_jsonb(o) order by o."start") as slots
        from public.occurrences o
        where o.event_id=e.id and exists (
          select from public.reactions r
          where r.user_id=f.user_id and r.occurrence_id=o.id and r.kind in ('save','going')
        )
      ) s
      where e.visible and s.slots is not null
    ), '[]'::jsonb),
    'flags', coalesce((
      select jsonb_object_agg(m.occurrence_id, m.marks)
      from (
        select r.occurrence_id, jsonb_object_agg(r.kind, true) as marks
        from public.reactions r
        join public.occurrences o on o.id=r.occurrence_id
        join public.events e on e.id=o.event_id and e.visible
        where r.user_id=f.user_id and r.kind in ('save','going')
        group by r.occurrence_id
      ) m
    ), '{}'::jsonb)
  )
  from public.calendar_feeds f
  where feed_token ~ '^[0-9a-f]{64}$' and f.token=feed_token
$$;
revoke all on function public.calendar_feed(text) from public;
grant execute on function public.calendar_feed(text) to anon,authenticated;

-- Replacing the secret in one statement keeps the old address working if the request fails.
create function public.replace_calendar_feed() returns text
language sql security definer set search_path = '' as $$
  insert into public.calendar_feeds(user_id) values ((select auth.uid()))
  on conflict (user_id) do update
    set token = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), created = now()
  returning token
$$;
revoke all on function public.replace_calendar_feed() from public, anon;
grant execute on function public.replace_calendar_feed() to authenticated;
