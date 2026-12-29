import { storageSchema } from './storage-schema'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

test('backfill, author changes, duplicate submissions and private data on public profiles', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  const alice = '00000000-0000-4000-8000-000000000001'
  const bob = '00000000-0000-4000-8000-000000000002'
  const event = '00000000-0000-4000-8000-000000000003'
  const other = '00000000-0000-4000-8000-000000000004'
  const rows = async (sql: string) => (await db.query<Record<string, unknown>>(sql)).rows
  await db.exec(`create role anon; create role authenticated;
    ${storageSchema}
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select current_setting('test.uid', true)::uuid $$;
    grant usage on schema auth to anon,authenticated;
    insert into auth.users values ('${alice}'),('${bob}');`)
  const migrations = readdirSync('supabase/migrations')
    .filter((n) => n.endsWith('.sql'))
    .sort()
  for (const file of migrations) {
    if (file.endsWith('_author_profiles.sql')) {
      await db.exec(`insert into public.profiles(user_id,alias,interests) values ('${alice}','Ada','{Sports}');
     insert into events(id,title,topic,type,venue,city,author,source,origin,visible) values
     ('${event}','Lab','AI','Workshop','JKU','Linz','Old','https://events.org/1','community',true),
     ('${other}','Club','AI','Meetup','JKU','Linz','Ada','https://events.org/2','community',true);
     insert into submissions(user_id,url,status,event_id,submitted) values
     ('${bob}','https://events.org/1','linked','${event}',now()-interval '3 days'),
     ('${alice}','https://events.org/1','published','${event}',now()-interval '2 days'),
     ('${bob}','https://events.org/2','published','${other}',now());`)
    }
    await db.exec(readFileSync('supabase/migrations/' + file, 'utf8'))
  }
  const byline = async () => rows('select author from events order by source')
  assert.deepEqual(await byline(), [{ author: 'Ada' }, { author: 'Community member' }])
  await db.exec(
    `set role authenticated;set test.uid='${bob}';update profiles set alias='Ada';set test.uid='${alice}'`,
  )
  const key = (await rows('select public_id from profiles'))[0].public_id
  assert.notEqual(key, alice)
  const file = (id: string) => `'${key}/avatar-${id}.jpg'`
  const upload = (name: string) =>
    db.exec(`insert into storage.objects values ('profile-media',${name})`)
  await assert.rejects(upload(`'${key}/avatar-bad.svg'`))
  await assert.rejects(upload(`'${alice}/avatar-${event}.jpg'`))
  await upload(file(event))
  await db.exec(`update profiles set avatar_id='${event}'`)
  await db.exec('delete from storage.objects')
  assert.equal((await rows('select name from storage.objects')).length, 1)
  await upload(file(other))
  await db.exec(`update profiles set avatar_id='${other}';delete from storage.objects`)
  assert.deepEqual(await rows('select name from storage.objects'), [
    { name: key + '/avatar-' + other + '.jpg' },
  ])
  await assert.rejects(db.exec('update profiles set public_id=gen_random_uuid()'))
  await db.exec(`insert into public.profiles(user_id,alias,bio,city,interests) values ('${alice}','Renamed','AI student','Linz','{Sports}')
   on conflict (user_id) do update set user_id=excluded.user_id,alias=excluded.alias,bio=excluded.bio,city=excluded.city,interests=excluded.interests;
   insert into comments(event_id,body) values ('${event}','Hi');
   update profiles set alias='Carla';`)
  assert.deepEqual(await byline(), [{ author: 'Carla' }, { author: 'Ada' }])
  await db.exec(`set test.uid='${bob}'`)
  await assert.rejects(upload(file(event)))
  await db.exec('delete from storage.objects')
  assert.deepEqual(await rows('select name from storage.objects'), [])
  assert.deepEqual(await rows(`select * from profiles where public_id='${key}'`), [])
  await assert.rejects(db.exec(`select iventz_private.credit_event('${event}')`))
  await db.exec('set role anon')
  await assert.rejects(upload(file(event)))
  const images = () => rows(`select * from author_media(array['${key}'::uuid])`)
  assert.deepEqual(await images(), [{ public_id: key, avatar_id: other, cover_id: null }])
  assert.deepEqual(
    await rows(
      `select comments->0->>'avatar_path' as photo from activity(array['${event}'::uuid])`,
    ),
    [{ photo: key + '/avatar-' + other + '.jpg' }],
  )
  await assert.rejects(rows('select * from profiles'))
  const card = () => rows(`select * from author_card('${key}')`)
  assert.deepEqual(await card(), [
    { public_id: key, alias: 'Carla', bio: 'AI student', city: 'Linz', cover_hidden: false },
  ])
  assert.deepEqual(await rows(`select * from author_card('${alice}')`), [])
  assert.deepEqual(
    await rows(`select comments->0->>'author' as name from activity(array['${event}'::uuid])`),
    [{ name: 'Carla' }],
  )
  await db.exec(`reset role; update events set visible=false where id='${event}'; set role anon;`)
  assert.deepEqual(await card(), [])
  assert.deepEqual(await images(), [])
  await db.exec(`reset role; delete from auth.users where id='${alice}';`)
  assert.deepEqual(await byline(), [{ author: 'Community member' }, { author: 'Ada' }])
})
