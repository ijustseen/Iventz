-- Limits found by the security audit (docs/technical/SECURITY_AUDIT.md).
-- They live in triggers, so every path that writes these tables is covered.

-- Closed tables stay closed even if this schema is ever exposed by mistake.
-- The definer functions are owned by the table owner and are not affected.
alter table iventz_private.import_key enable row level security;
alter table iventz_private.source_groups enable row level security;
alter table iventz_private.admins enable row level security;
alter table iventz_private.moderation_log enable row level security;

-- One row for each counted action: 'run' is an import that makes the server fetch
-- pages or call a model, 'publish' is a post shared without a moderator, 'comment'
-- is a posted comment. Rows outlive the comment or submission they count.
create table iventz_private.import_usage (
  user_id uuid not null references auth.users on delete cascade,
  at timestamptz not null default now(),
  kind text not null default 'run' check(kind in ('run','publish','comment'))
);
create index import_usage_recent on iventz_private.import_usage(user_id, kind, at);
alter table iventz_private.import_usage enable row level security;
revoke all on iventz_private.import_usage from public, anon, authenticated;

-- import_link limits new links and supplements of one submission. Repeats of
-- older submissions had no shared limit, and automatic publication had none.
create function iventz_private.limit_import() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  recent integer;
  daily integer;
begin
  if new.status='processing' and (tg_op='INSERT' or old.status<>'processing'
    or new.checked_at is distinct from old.checked_at) then
    delete from iventz_private.import_usage
      where user_id=new.user_id and at<now()-interval '1 day';
    select count(*) filter (where at>now()-interval '10 minutes'), count(*) into recent, daily
      from iventz_private.import_usage where user_id=new.user_id and kind='run';
    if recent>=30 or daily>=150 then raise exception 'rate_limit'; end if;
    insert into iventz_private.import_usage(user_id) values (new.user_id);
  elsif tg_op='UPDATE' and new.status='published' and old.status='ready' then
    -- Only posts published without a moderator count: publish_reviewed starts from 'pending'.
    if (select count(*) from iventz_private.import_usage
        where user_id=new.user_id and kind='publish' and at>now()-interval '1 day')>=10
    then raise exception 'rate_limit'; end if;
    insert into iventz_private.import_usage(user_id,kind) values (new.user_id,'publish');
  end if;
  return new;
end $$;
revoke all on function iventz_private.limit_import() from public, anon, authenticated;
create trigger submission_limits before insert or update on public.submissions
  for each row execute function iventz_private.limit_import();

-- Comments are inserted from the browser, so the only server-side control is here.
-- Deleting a comment does not return its place in the allowance.
create index comments_by_author on public.comments(user_id, created);
create function iventz_private.limit_comment() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  recent integer;
  daily integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,3));
  delete from iventz_private.import_usage
    where user_id=new.user_id and at<now()-interval '1 day';
  select count(*) filter (where at>now()-interval '1 minute'), count(*) into recent, daily
    from iventz_private.import_usage where user_id=new.user_id and kind='comment';
  if recent>=5 or daily>=60 then raise exception 'rate_limit'; end if;
  if exists(select from public.comments where user_id=new.user_id and event_id=new.event_id
    and created>now()-interval '1 day' and lower(trim(body))=lower(trim(new.body)))
  then raise exception 'duplicate_comment'; end if;
  insert into iventz_private.import_usage(user_id,kind) values (new.user_id,'comment');
  return new;
end $$;
revoke all on function iventz_private.limit_comment() from public, anon, authenticated;
create trigger comment_limits before insert on public.comments
  for each row execute function iventz_private.limit_comment();
