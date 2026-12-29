// Local release check. Never pass database credentials to Next.js or to a PR build.
import { spawnSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'

const files = readdirSync('supabase/migrations')
  .filter((name) => name.endsWith('.sql'))
  .sort()
const versions = files.map((name) => {
  const version = /^(\d{14})_/.exec(name)?.[1]
  if (!version) throw Error('Invalid migration filename: ' + name)
  return version
})
if (!versions.length || new Set(versions).size !== versions.length)
  throw Error('Expected a non-empty list of unique migration versions')

// The Iventz workspace uses the Supabase session pooler. Other installations
// can use their own libpq connection settings (PGHOST, PGUSER, etc.).
const env = { ...process.env, PGCONNECT_TIMEOUT: '8' }
if (!env.PGHOST) {
  const local = (file) => readFileSync('.local/' + file, 'utf8').trim()
  const ref = local('iventz-ref')
  if (!/^[a-z0-9]{20}$/.test(ref)) throw Error('Invalid Supabase project reference')
  Object.assign(env, {
    PGHOST: 'aws-1-eu-central-1.pooler.supabase.com',
    PGPORT: '5432',
    PGDATABASE: 'postgres',
    PGUSER: 'postgres.' + ref,
    PGPASSWORD: local('db-password'),
    PGSSLMODE: 'verify-full',
    PGSSLROOTCERT: resolve('.local/supabase-ca.crt'),
  })
}

// Only numeric versions derived from filenames enter the query.
const input = `
begin read only;
set local statement_timeout='8s';
with expected(version) as (values ${versions.map((v) => "('" + v + "')").join(',')})
select case when a.version is null then 'Missing migration ' || e.version
            else 'Unknown remote migration ' || a.version end
from expected e full join supabase_migrations.schema_migrations a using(version)
where a.version is null or e.version is null;
select 'Missing or disabled trigger ' || name
from (values ('public.submissions','submission_limits'),('public.comments','comment_limits')) t(rel,name)
where not exists (select from pg_trigger where tgrelid=to_regclass(rel) and tgname=name and tgenabled in ('O','A'));
select 'Missing table or RLS disabled on ' || rel
from (values ('public.calendar_feeds'),('public.reports'),('public.event_edits'),('public.event_notices'),('iventz_private.admins'),
             ('iventz_private.moderation_log'),('iventz_private.import_usage')) t(rel)
where not exists (select from pg_class where oid=to_regclass(rel) and relrowsecurity);
select 'Missing function or unexpected permissions for ' || signature
from (values ('public.is_admin()',false),('public.moderation_queue(boolean,integer)',false),
             ('public.moderation_history(integer)',false),('public.moderate(uuid,text,text)',false),
             ('public.report_content(uuid,text,text,uuid)',false),
             ('public.change_event(uuid,integer,text,jsonb,text,uuid)',false),
             ('public.delete_post(uuid,integer)',false),
             ('public.pending_edits(boolean)',false),('public.event_inbox(uuid[],boolean)',false),
             ('public.calendar_feed(text)',true),('public.replace_calendar_feed()',false)) t(signature,guest)
where has_function_privilege('authenticated',to_regprocedure(signature),'execute') is not true
   or has_function_privilege('anon',to_regprocedure(signature),'execute') is distinct from guest;
rollback;
`
const check = spawnSync('psql', ['-XAtq', '-v', 'ON_ERROR_STOP=1'], {
  input,
  encoding: 'utf8',
  env,
  stdio: ['pipe', 'pipe', 'inherit'],
})
if (check.error) throw check.error
if (check.stdout.trim()) console.error(check.stdout.trim())
if (check.status !== 0 || check.stdout.trim()) process.exitCode = 1
else
  console.log(`Database OK: ${versions.length} migrations, calendar, moderation and abuse limits.`)
