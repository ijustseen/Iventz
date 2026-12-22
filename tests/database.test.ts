import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

test('migration protects plans and allows public discussion without exposing user ids', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  const alice = '00000000-0000-4000-8000-000000000001',
    bob = '00000000-0000-4000-8000-000000000002'
  const event = '00000000-0000-4000-8000-000000000003',
    slot = '00000000-0000-4000-8000-000000000004'
  await db.exec(`create role anon; create role authenticated;
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select current_setting('test.uid', true)::uuid $$;
    grant usage on schema auth to anon,authenticated;
    insert into auth.users values ('${alice}'),('${bob}');`)
  await db.exec(readFileSync('supabase/migrations/20261221234038_catalog.sql', 'utf8'))
  await db.exec(`insert into events(id,title,topic,type,venue,city,author,source,origin,visible)
    values('${event}','Lab','AI','Workshop','JKU','Linz','Mira','https://example.org/1','community',true);
    insert into occurrences(id,event_id,"start") values ('${slot}','${event}',now());
    set role authenticated; set test.uid='${alice}';
    insert into profiles(alias) values ('Alex');
    insert into reactions(occurrence_id,kind) values ('${slot}','going'),('${slot}','like');
    insert into comments(event_id,body) values ('${event}','Hello');
    insert into submissions(url) values ('https://example.org/lab');`)
  const get = async (sql: string) => (await db.query<Record<string, unknown>>(sql)).rows
  assert.equal((await get('select * from reactions')).length, 2)
  await db.exec(`set test.uid='${bob}'`)
  for (const table of ['profiles', 'comments', 'submissions', 'reactions'])
    assert.deepEqual(await get('select * from ' + table), [])
  await assert.rejects(
    db.exec(
      `insert into reactions(user_id,occurrence_id,kind) values ('${alice}','${slot}','save')`,
    ),
  )
  await assert.rejects(
    db.exec(`insert into submissions(url,status) values ('https://example.org/lab','published')`),
  )
  await db.exec(`insert into submissions(url) values ('https://example.org/lab')`)
  const publish = `select public.publish_reviewed((select id from submissions where user_id='${alice}'),
    'Workshop','Lab day','AI','Workshop','JKU','Linz','Club',now())`
  await assert.rejects(db.exec(publish))
  await db.exec('reset role')
  await db.exec(publish)
  await db.exec(publish)
  assert.deepEqual(await get("select author from events where source='https://example.org/lab'"), [
    { author: 'Alex' },
  ])
  assert.equal(
    (await get("select distinct event_id from submissions where status='published'")).length,
    1,
  )
  await db.exec('set role anon')
  const social = await get(`select * from activity(array['${event}'::uuid])`)
  assert.ok(JSON.stringify(social).includes('Hello'))
  assert.ok(!JSON.stringify(social).includes(alice))
  assert.deepEqual(social[0].counts, { [slot]: 1 })
  await assert.rejects(get('select * from reactions'))
  await db.exec('reset role; update events set visible=false; set role anon;')
  assert.deepEqual(await get('select * from occurrences'), [])
  assert.deepEqual(await get(`select * from activity(array['${event}'::uuid])`), [])
})
