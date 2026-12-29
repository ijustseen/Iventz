import { storageSchema } from './storage-schema'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import type { Submission } from '../lib/model'
import { prepareAnnouncement } from '../lib/import/universal'

test('link imports require a server and user, preserve the sharer and recheck duplicate submissions under a lock', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  const a = '00000000-0000-4000-8000-000000000001',
    b = '00000000-0000-4000-8000-000000000002'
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
  await db.exec(`select set_config('request.headers',json_build_object('x-iventz-import',value)::text,false) from iventz_private.import_key;
 set role anon;`)
  const link = 'https://www.linztermine.at/event/1234'
  const rpc = async (
    action: string,
    url: string | null = null,
    id: string | null = null,
    result: object | null = null,
  ) =>
    (
      await db.query<{ data: { item: Submission; process: boolean } }>(
        "select public.import_link($1,$2,'Come along',$3,$4::jsonb) as data",
        [action, url, id, result ? JSON.stringify(result) : null],
      )
    ).rows[0].data
  await assert.rejects(rpc('start', link))
  await db.exec(
    `set role authenticated; set test.uid='${a}'; insert into profiles(alias) values ('Mira')`,
  )
  await assert.rejects(db.query('select * from iventz_private.import_key'))
  await assert.rejects(
    db.query("insert into submissions(url) values ('https://example.org/invalid')"),
  )
  const first = await rpc('start', link)
  assert.equal(first.process, true)
  assert.equal((await rpc('start', link)).process, false)
  const data = {
    source: link,
    title: 'Computer Vision Lab',
    venue: 'JKU',
    organizer: 'AI club',
    tags: ['AI', 'JKU'],
    type: 'Workshop',
    topic: 'AI',
    summary: 'Hands-on session',
    price: null,
    slots: [
      { start: '2099-01-04T16:00:00Z', end: null },
      { start: '2099-01-05T16:00:00Z', end: null },
    ],
  }
  const done = await rpc('finish', null, first.item.id, { draft: data })
  assert.equal(done.item.status, 'ready')
  await db.exec(`set test.uid='${b}'`)
  await assert.rejects(rpc('share', null, done.item.id))
  assert.equal((await db.query('select * from submissions')).rows.length, 0)
  const other = await rpc('start', link)
  await rpc('finish', null, other.item.id, { draft: data })
  const third = await rpc('start', link + '1')
  await rpc('finish', null, third.item.id, { draft: { ...data, source: link + '1' } })
  await db.exec(`set test.uid='${a}'`)
  const published = await rpc('share', null, done.item.id)
  assert.equal(published.item.status, 'published')
  assert.equal((await rpc('share', null, done.item.id)).item.event_id, published.item.event_id)
  await db.exec(`set test.uid='${b}'`)
  const linked = await rpc('share', null, other.item.id)
  assert.equal(linked.item.status, 'linked')
  assert.equal(linked.item.event_id, published.item.event_id)
  assert.equal((await rpc('share', null, third.item.id)).item.status, 'pending')
  assert.equal((await db.query('select * from occurrences')).rows.length, 2)
  assert.deepEqual((await db.query('select author,note,tags from events')).rows, [
    { author: 'Mira', note: 'Come along', tags: ['AI', 'JKU'] },
  ])
  const unsupported = await rpc('start', 'https://example.org/other')
  await rpc('finish', null, unsupported.item.id, { reason: 'unverified_source' })
  assert.equal((await rpc('share', null, unsupported.item.id)).item.status, 'pending')
  const retry = await rpc('supplement', unsupported.item.url)
  assert.equal(retry.process, true)
  assert.equal(retry.item.id, unsupported.item.id)
  const web = {
    ...data,
    source: retry.item.url,
    city: 'Wels',
    provenance: 'post',
    slots: [data.slots[0]],
  }
  await assert.rejects(
    rpc('finish', null, retry.item.id, { draft: { ...web, source: 'https://other.org/' } }),
    /unexpected source/,
  )
  const preview = await rpc('finish', null, retry.item.id, { draft: web })
  assert.equal(preview.item.status, 'ready')
  assert.equal((await db.query('select * from events')).rows.length, 1)
  assert.equal((await rpc('supplement', web.source)).process, true)
  const corrected = await rpc('finish', null, retry.item.id, {
    draft: { ...web, provenance: 'details', venue: 'Campus Wels' },
  })
  assert.equal(corrected.item.status, 'ready')
  const publishedPost = await rpc('share', null, retry.item.id)
  assert.equal(publishedPost.item.status, 'published')
  assert.equal((await rpc('supplement', web.source)).process, false)
  assert.deepEqual(
    (await db.query('select city,venue,origin,note from events where source=$1', [web.source]))
      .rows,
    [{ city: 'Wels', venue: 'Campus Wels', origin: 'community', note: 'Come along' }],
  )
  assert.equal((await rpc('supplement', third.item.url)).process, false)
  const sources = [
    'https://partner.org/event/one',
    'https://luma.com/qapass',
    'https://conference.org/',
  ]
  const air = {
    ...web,
    source: sources[0],
    sources,
    city: 'Salzburg',
    title: 'AIR Salzburg 2099',
    provenance: 'web',
    slots: [
      {
        start: '2099-04-15T06:00:00Z',
        end: '2099-04-15T18:00:00Z',
        due: '2099-02-07T22:59:00Z',
        kind: 'application',
        due_label: 'Partner pass',
        due_source: sources[1],
      },
    ],
  }
  await db.exec('reset role')
  await db.query(
    "insert into iventz_private.source_groups(urls,event_day) values ($1,'2099-04-15')",
    [sources],
  )
  await db.exec('set role authenticated')
  await assert.rejects(db.query('select * from iventz_private.source_groups'))
  const byPartner = await rpc('start', sources[0])
  const ready = await rpc('finish', null, byPartner.item.id, { draft: air })
  assert.equal(ready.item.status, 'ready')
  assert.equal((await rpc('start', sources[2])).item.id, byPartner.item.id)
  await db.exec(`set test.uid='${a}'`)
  const byLuma = await rpc('start', sources[1])
  await rpc('finish', null, byLuma.item.id, { draft: { ...air, source: sources[1] } })
  const shared = await rpc('share', null, byLuma.item.id)
  assert.equal(shared.item.status, 'published')
  await db.exec(`set test.uid='${b}'`)
  const raced = await rpc('share', null, byPartner.item.id)
  assert.equal(raced.item.status, 'linked')
  assert.equal(raced.item.event_id, shared.item.event_id)
  assert.equal((await rpc('start', sources[2])).item.event_id, shared.item.event_id)
  const rows = await db.query(
    "select author,cardinality(sources) as n,due_label,due_source,kind,extract(hour from due at time zone 'Europe/Vienna')::int as hour from events e join occurrences o on o.event_id=e.id where city='Salzburg'",
  )
  assert.deepEqual(rows.rows, [
    {
      author: 'Mira',
      n: 3,
      due_label: 'Partner pass',
      due_source: sources[1],
      kind: 'application',
      hour: 23,
    },
  ])
  await db.exec("update profiles set alias='Bob'")
  assert.deepEqual((await db.query("select author from events where city='Salzburg'")).rows, [
    { author: 'Mira' },
  ])
  await db.exec(`set test.uid='${a}';update profiles set alias='Mira Novak'`)
  assert.deepEqual((await db.query("select author from events where city='Salzburg'")).rows, [
    { author: 'Mira Novak' },
  ])
  const invite = 'https://luma.com/unlisted-demo'
  const restricted = await rpc('start', invite)
  const id = restricted.item.id
  await rpc('finish', null, id, { reason: 'luma_restricted' })
  assert.equal((await rpc('supplement', invite)).process, true)
  await rpc('finish', null, id, { reason: 'luma_restricted' })
  const fields = {
    title: 'AI workshop',
    venue: 'Linz',
    city: 'Linz',
    organizer: 'Makers',
    start: '2099-05-20T12:00',
    end: '',
    due: '2099-05-10T10:00',
    kind: 'registration' as const,
    price: 0,
  }
  const summary = 'Try out computer vision with a local group.'
  const announce = prepareAnnouncement(fields, summary, [], Date.now())!
  assert.equal(announce.draft?.summary, summary)
  assert.equal(announce.draft?.method, 'local')
  assert.equal(prepareAnnouncement(fields, 'Join at ' + invite, [], Date.now()), null)
  assert.equal(
    prepareAnnouncement({ ...fields, organizer: 'lu.ma/secret' }, summary, [], Date.now()),
    null,
  )
  await db.exec(`set test.uid='${b}'`)
  await assert.rejects(rpc('announce', null, id, announce))
  await db.exec(`set test.uid='${a}'`)
  await assert.rejects(rpc('announce', null, first.item.id, announce))
  for (const leak of [
    { source: invite },
    { sources: [invite] },
    { slots: [{ ...announce.draft!.slots[0], due_source: invite }] },
  ])
    await assert.rejects(
      rpc('announce', null, id, { draft: { ...announce.draft, ...leak } }),
      /Unexpected announcement source/,
    )
  const withoutLink = await rpc('announce', null, id, announce)
  assert.equal(withoutLink.item.status, 'ready')
  assert.equal(withoutLink.item.url, null)
  assert.equal(withoutLink.item.note, '')
  assert.ok(!JSON.stringify(withoutLink.item).includes(invite))
  const edited = await rpc('announce', null, id, {
    draft: { ...announce.draft, summary: 'Updated public description.' },
  })
  assert.equal(edited.item.status, 'ready')
  const publication = await rpc('share', null, id)
  assert.equal(publication.item.status, 'published')
  assert.equal((await rpc('share', null, id)).item.event_id, publication.item.event_id)
  await assert.rejects(rpc('announce', null, id, announce))
  await db.exec('set role anon')
  const publicRow = await db.query(
    'select author,source,sources,note,summary,due_source from events join occurrences on event_id=events.id where events.id=$1',
    [publication.item.event_id],
  )
  assert.deepEqual(publicRow.rows, [
    {
      author: 'Mira Novak',
      source: null,
      sources: [],
      note: '',
      summary: 'Updated public description.',
      due_source: null,
    },
  ])
  await db.exec('set role authenticated')
  const calendar = await rpc('start', 'https://luma.com/club')
  await rpc('finish', null, calendar.item.id, { reason: 'multiple_events' })
  assert.equal((await rpc('start', calendar.item.url)).process, false)
  for (let i = 0; i < 10; i++) {
    assert.equal((await rpc('supplement', calendar.item.url)).process, true)
    await rpc('finish', null, calendar.item.id, { reason: 'multiple_events' })
  }
  await assert.rejects(rpc('supplement', calendar.item.url), /rate_limit/)
  await db.exec(`set test.uid='${b}'`)
  for (let i = 0; i < 5; i++) await rpc('start', link + '-test-' + i)
  await assert.rejects(rpc('start', link + '-extra'), /rate_limit/)
  await db.exec(`set "request.headers"='{}'`)
  await assert.rejects(rpc('start', link))
})
