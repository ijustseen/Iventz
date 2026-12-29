-- Remove one visible community post, including every occurrence. A matching
-- submission, display name, or moderator role does not confer authorship.
create function public.delete_post(p_event uuid, p_revision integer)
returns void language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  current_revision integer;
begin
  if actor is null then raise exception 'not_allowed'; end if;
  select e.revision into current_revision
    from public.events e join public.profiles p on p.public_id=e.author_key
    where e.id=p_event and e.visible and e.origin='community' and p.user_id=actor
    for update of e;
  if not found then raise exception 'unavailable'; end if;
  if p_revision is distinct from current_revision then raise exception 'stale_revision'; end if;

  -- A published request left with a null event_id would block a new import.
  -- Remove the author's request, but preserve other members' private links and notes.
  delete from public.submissions where event_id=p_event and user_id=actor;
  update public.submissions
    set status='pending', reason=case when url is null then 'needs_input' else 'unverified_source' end,
        event_id=null, draft=null, candidates='[]'
    where event_id=p_event;

  -- A draft may also reference the deleted event as a possible duplicate.
  with affected as (
    select s.id, coalesce((select jsonb_agg(c.value order by c.ord)
      from jsonb_array_elements(s.candidates) with ordinality c(value,ord)
      where c.value->>'id' is distinct from p_event::text), '[]'::jsonb) as remaining
    from public.submissions s where s.status='pending' and s.reason='possible_match'
      and s.candidates @> jsonb_build_array(jsonb_build_object('id',p_event))
    for update of s
  )
  update public.submissions s set candidates=a.remaining,
    reason=case when a.remaining<>'[]'::jsonb then s.reason
                when s.url is null then 'needs_input' else 'unverified_source' end
    from affected a where s.id=a.id;

  -- Foreign keys cascade through sessions, reactions, comments, reports,
  -- corrections and notices. Moderation history and rate limits survive.
  delete from public.events where id=p_event;
end $$;

revoke all on function public.delete_post(uuid,integer) from public,anon,authenticated;
grant execute on function public.delete_post(uuid,integer) to authenticated;
