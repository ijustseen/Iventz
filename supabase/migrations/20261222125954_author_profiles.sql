-- Profile keys identify a public author, independently of private auth IDs and names.
alter table public.profiles
  add column public_id uuid not null unique default gen_random_uuid(),
  add column bio text not null default '' check (length(bio) <= 240),
  add column city text not null default '' check (length(city) <= 80);

-- Only the database chooses the public key. Retain the existing owner-only RLS policies.
revoke insert, update on public.profiles from authenticated;
grant insert(user_id,alias,interests,bio,city), update(user_id,alias,interests,bio,city)
  on public.profiles to authenticated;

alter table public.events
  add column author_key uuid references public.profiles(public_id) on delete set null;
create index events_by_author on public.events(author_key) where author_key is not null;

-- Manual review used to mark all identical requests as published. Its earliest
-- submission was the one credited. A linked duplicate never grants authorship.
create index submissions_authorship on public.submissions(event_id,submitted,id)
  where status='published';
create function iventz_private.credit_event(target uuid) returns void
language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid;
  person public.profiles%rowtype;
begin
  select s.user_id into owner_id from public.submissions s
    join public.events e on e.id=s.event_id
    where e.id=target and e.origin='community' and e.author_key is null
      and s.status='published' order by s.submitted,s.id limit 1;
  if owner_id is null then return; end if;
  insert into public.profiles(user_id,alias) values (owner_id,'Community member')
    on conflict (user_id) do nothing;
  select * into strict person from public.profiles where user_id=owner_id for update;
  update public.events set author_key=person.public_id, author=person.alias
    where id=target and author_key is null;
end $$;
revoke all on function iventz_private.credit_event(uuid) from public,anon,authenticated;

create function iventz_private.link_author() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  perform iventz_private.credit_event(new.event_id);
  return new;
end $$;
revoke all on function iventz_private.link_author() from public,anon,authenticated;
create trigger submission_credited after insert or update of status,event_id on public.submissions
  for each row when (new.status='published' and new.event_id is not null)
  execute function iventz_private.link_author();

-- Keep the existing feed API current, even for clients that fetch just the event.
create function iventz_private.sync_byline() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='DELETE' then
    update public.events set author='Community member',author_key=null where author_key=old.public_id;
    return old;
  end if;
  if old.alias is distinct from new.alias then
    update public.events set author=new.alias where author_key=new.public_id;
  end if;
  return new;
end $$;
revoke all on function iventz_private.sync_byline() from public,anon,authenticated;
create trigger profile_byline after update of alias on public.profiles
  for each row execute function iventz_private.sync_byline();
create trigger anonymize_byline before delete on public.profiles
  for each row execute function iventz_private.sync_byline();

do $$
declare
  target uuid;
begin
  for target in select id from public.events where origin='community' loop
    perform iventz_private.credit_event(target);
  end loop;
end $$;

-- One author's public details, only when there is a visible post.
create function public.author_card(member uuid)
returns table(public_id uuid, alias text, bio text, city text)
language sql stable security definer set search_path='' as $$
  select p.public_id,p.alias,p.bio,p.city from public.profiles p
    where p.public_id=member and exists(
      select from public.events e where e.author_key=p.public_id and e.visible
    )
$$;
revoke all on function public.author_card(uuid) from public,anon,authenticated;
grant execute on function public.author_card(uuid) to anon,authenticated;
