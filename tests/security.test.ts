import { storageSchema } from './storage-schema'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { read } from '../lib/import/page'
import { extractPage } from '../lib/import/extract'
import { POST } from '../app/api/submissions/route'

const a = '00000000-0000-4000-8000-000000000001',
  b = '00000000-0000-4000-8000-000000000002'

async function database() {
  const db = new PGlite()
  await db.exec(`create role anon; create role authenticated;
    ${storageSchema}
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select current_setting('test.uid', true)::uuid $$;
    grant usage on schema auth to anon,authenticated;
    insert into auth.users values ('${a}'),('${b}');`)
  for (const file of readdirSync('supabase/migrations')
    .filter((f) => f.endsWith('.sql'))
    .sort())
    await db.exec(readFileSync('supabase/migrations/' + file, 'utf8'))
  return db
}

test('a host is fetched only when every resolved address is public IPv4', async () => {
  const url = new URL('https://events.example/')
  const signal = AbortSignal.timeout(1000)
  for (const list of [
    [],
    ['93.184.216.34', '10.0.0.7'],
    ['169.254.169.254'],
    ['127.0.0.1'],
    ['100.64.0.1'],
    ['0.0.0.0'],
    ['::1'],
    ['::ffff:127.0.0.1'],
    ['fe80::1'],
    ['2606:4700:4700::1111'],
  ])
    await assert.rejects(
      read(url, false, signal, async () => list.map((address) => ({ address }))),
      /Address/,
      list.join(),
    )
})

test('pages with an excessive tree are refused before extraction', () => {
  const event = `<script type="application/ld+json">${JSON.stringify({
    '@type': 'Event',
    name: 'Robotics night',
    startDate: '2099-03-01T18:00:00+01:00',
    location: { '@type': 'Place', name: 'JKU' },
  })}</script>`
  assert.ok('fields' in extractPage(`<html><head>${event}</head><body><p>Hi</p></body></html>`))
  const started = Date.now()
  for (const page of [
    event + '<div>'.repeat(20000),
    event + '<p>x</p>'.repeat(60000),
    event + '<span>'.repeat(300) + 'x',
  ])
    assert.deepEqual(extractPage(page), { reason: 'needs_input' })
  assert.ok(Date.now() - started < 3000)
})

test('the import endpoint ignores credentials that cannot be a session token', async () => {
  for (const value of [
    undefined,
    'Basic abc',
    'Bearer ',
    'Bearer abc',
    'Bearer a.b.c d',
    'Bearer ' + 'a'.repeat(5000) + '.b.c',
  ]) {
    const res = await POST(
      new Request('https://iventz.example/api/submissions', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(value ? { authorization: value } : {}),
        },
        body: '{}',
      }),
    )
    assert.equal(res.status, 401)
  }
})

test('comments are limited per author and repeated text is refused', async (t) => {
  const db = await database()
  t.after(() => db.close())
  const { rows } = await db.query<{ id: string }>(
    `insert into events(title,topic,type,venue,city,summary,organizer,author,source,origin,cover,visible)
     values ('One','AI','Talk','JKU','Linz','','','Mira','https://example.org/1','community',0,true),
            ('Two','AI','Talk','JKU','Linz','','','Mira','https://example.org/2','community',0,true) returning id`,
  )
  const [one, two] = rows.map((x) => x.id)
  const say = (event: string, body: string) =>
    db.query('insert into comments(event_id,body) values ($1,$2)', [event, body])
  await db.exec(`set role authenticated; set test.uid='${a}'`)
  await say(one, 'See you there')
  await assert.rejects(say(one, '  see you THERE '), /duplicate_comment/)
  await say(two, 'See you there')
  for (const body of ['2', '3', '4']) await say(one, body)
  await db.exec("delete from comments where body='4'")
  await assert.rejects(say(one, '6'), /rate_limit/)
  await db.exec(`set test.uid='${b}'`)
  await say(one, 'See you there')
  await db.exec(
    `reset role; update iventz_private.import_usage set at=at-interval '2 minutes'; set role authenticated; set test.uid='${a}'`,
  )
  await say(one, '6')
  await db.exec(`reset role;
    insert into iventz_private.import_usage select '${a}',now()-interval '2 hours','comment' from generate_series(1,54);
    set role authenticated`)
  await assert.rejects(say(two, 'One more'), /rate_limit/)
})

test('imports share one allowance per user and closed tables have row security', async (t) => {
  const db = await database()
  t.after(() => db.close())
  await db.exec(`select set_config('request.headers',json_build_object('x-iventz-import',value)::text,false) from iventz_private.import_key;
    set role authenticated; set test.uid='${a}'`)
  const link = 'https://club.example/event'
  const rpc = async (action: string, url: string | null, id: string | null, result?: object) =>
    (
      await db.query<{ data: { item: { id: string }; process: boolean } }>(
        "select public.import_link($1,$2,'',$3,$4::jsonb) as data",
        [action, url, id, result ? JSON.stringify(result) : null],
      )
    ).rows[0].data
  let runs = 0
  const attempt = async () => {
    const started = await rpc('start', link, null)
    assert.equal(started.process, true)
    runs++
    await rpc('finish', null, started.item.id, { reason: 'unverified_source' })
  }
  for (let i = 0; i < 30; i++) await attempt()
  await assert.rejects(attempt(), /rate_limit/)
  assert.equal(runs, 30)
  await db.exec(`set test.uid='${b}'`)
  await attempt()
  await db.exec(`reset role;
    update iventz_private.import_usage set at=at-interval '11 minutes';
    set role authenticated; set test.uid='${a}'`)
  await attempt()
  await db.exec(`reset role;
    insert into iventz_private.import_usage select '${a}',now()-interval '3 hours','publish' from generate_series(1,200);
    insert into iventz_private.import_usage select '${a}',now()-interval '3 hours' from generate_series(1,119);
    set role authenticated`)
  await assert.rejects(attempt(), /rate_limit/)
  await assert.rejects(db.query('select * from iventz_private.import_usage'))
  await db.exec('reset role')
  const open = await db.query(
    `select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
     where n.nspname in ('public','iventz_private') and c.relkind='r' and not c.relrowsecurity`,
  )
  assert.deepEqual(open.rows, [])
})

test('automatic publication is limited per day', async (t) => {
  const db = await database()
  t.after(() => db.close())
  await db.exec(`select set_config('request.headers',json_build_object('x-iventz-import',value)::text,false) from iventz_private.import_key;
    set role authenticated; set test.uid='${a}'`)
  const share = async (n: number) => {
    const source = `https://club.example/event/${n}`
    const call = (action: string, url: string | null, id: string | null, result?: object) =>
      db.query<{ data: { item: { id: string; status: string } } }>(
        "select public.import_link($1,$2,'',$3,$4::jsonb) as data",
        [action, url, id, result ? JSON.stringify(result) : null],
      )
    const id = (await call('start', source, null)).rows[0].data.item.id
    await call('finish', null, id, {
      draft: {
        source,
        provenance: 'web',
        title: 'Meetup ' + n,
        venue: 'Hall ' + n,
        city: 'Linz',
        organizer: 'Club',
        tags: [],
        type: 'Meetup',
        topic: 'Tech',
        summary: '',
        price: null,
        sources: [source],
        slots: [
          {
            start: `2099-01-${String(n + 1).padStart(2, '0')}T16:00:00Z`,
            end: null,
          },
        ],
      },
    })
    return (await call('share', null, id)).rows[0].data.item.status
  }
  // A post approved by a moderator leaves 'pending' and is not counted.
  await db.exec(`reset role;
    insert into submissions(user_id,url,status) values ('${a}','https://club.example/reviewed','pending');
    update submissions set status='published' where url='https://club.example/reviewed';
    set role authenticated`)
  for (let n = 0; n < 10; n++) {
    assert.equal(await share(n), 'published')
    // Keep the test clear of the separate ten-links-in-ten-minutes limit.
    await db.exec(
      `reset role; update submissions set submitted=submitted-interval '11 minutes'; set role authenticated`,
    )
  }
  await assert.rejects(share(10), /rate_limit/)
  await db.exec(
    `reset role; update iventz_private.import_usage set at=at-interval '25 hours'; set role authenticated`,
  )
  assert.equal(await share(11), 'published')
})
