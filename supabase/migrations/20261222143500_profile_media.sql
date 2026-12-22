-- Profile images are optional. Paths use a public profile key, never an Auth user ID.
alter table public.profiles add column avatar_id uuid, add column cover_id uuid;
grant insert(avatar_id,cover_id), update(avatar_id,cover_id) on public.profiles to authenticated;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
  values ('profile-media','profile-media',true,524288,array['image/jpeg']);

-- Leave headroom for two replacements and interrupted saves. No overwriting files.
create function iventz_private.can_add_photo() returns boolean
language sql stable security definer set search_path='' as $$
  select count(*) < 6 from storage.objects o join public.profiles p
    on p.public_id::text=split_part(o.name,'/',1)
    where p.user_id=auth.uid() and o.bucket_id='profile-media'
$$;
revoke all on function iventz_private.can_add_photo() from public,anon;
grant execute on function iventz_private.can_add_photo() to authenticated;

create policy profile_media_insert on storage.objects for insert to authenticated with check (
  bucket_id='profile-media'
  and exists (select from public.profiles p where p.user_id=(select auth.uid())
    and name ~ ('^'||p.public_id::text||'/(avatar|cover)-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.]jpg$'))
  and (select iventz_private.can_add_photo())
);
create policy profile_media_list on storage.objects for select to authenticated using (
  bucket_id='profile-media' and split_part(name,'/',1) in
    (select p.public_id::text from public.profiles p where p.user_id=(select auth.uid()))
);
create policy profile_media_remove on storage.objects for delete to authenticated using (
  bucket_id='profile-media' and exists (
    select from public.profiles p where p.user_id=(select auth.uid())
      and p.public_id::text=split_part(name,'/',1)
      and split_part(name,'/',2) is distinct from 'avatar-'||p.avatar_id::text||'.jpg'
      and split_part(name,'/',2) is distinct from 'cover-'||p.cover_id::text||'.jpg'
  )
);

-- Return just the image references of visible authors in one lookup per catalog.
create function public.author_media(members uuid[])
returns table(public_id uuid,avatar_id uuid,cover_id uuid)
language sql stable security definer set search_path='' as $$
  select p.public_id, p.avatar_id, p.cover_id from public.profiles p
  where p.public_id=any(members) and exists(
    select from public.events e where e.visible and e.author_key=p.public_id
  )
$$;
revoke all on function public.author_media(uuid[]) from public,anon,authenticated;
grant execute on function public.author_media(uuid[]) to anon,authenticated;

-- A comment can have a photo even when its author has no posts.
create or replace function public.activity(ids uuid[]) returns table(event_id uuid,counts jsonb,comments jsonb)
language sql stable security definer set search_path = '' as $$
  select e.id,
    coalesce((select jsonb_object_agg(s.id,(
      select count(*) from public.reactions r where r.occurrence_id=s.id and r.kind='like'
    )) from public.occurrences s where s.event_id=e.id),'{}'),
    coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'body',c.body,'created',c.created,
      'author',coalesce(p.alias,'Community member'),'mine',coalesce(c.user_id=auth.uid(),false),
      'avatar_path',p.public_id::text||'/avatar-'||p.avatar_id::text||'.jpg') order by c.created)
      from public.comments c left join public.profiles p on c.user_id=p.user_id where c.event_id=e.id),'[]')
  from public.events e where e.visible and e.id=any(ids)
$$;
