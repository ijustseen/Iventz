// Generate a reviewable transaction for the Supabase SQL editor or psql.
import { readFileSync } from 'node:fs'
import { eventSchema } from '../lib/model'
const events = eventSchema.array().parse(JSON.parse(readFileSync('.local/catalog.json', 'utf8')))
if (
  events.some(
    (e) => e.origin !== 'linz' || !e.source?.match(/^https:\/\/www\.linztermine\.at\/event\/\d+$/),
  )
)
  throw Error('Unexpected source')
const sql = (x: unknown) => (x === null ? 'null' : "'" + String(x).replaceAll("'", "''") + "'")
console.log('begin; set local standard_conforming_strings = on;')
for (const event of events) {
  const { slots, ...fields } = event
  const keys = Object.keys(fields).map((k) => '"' + k + '"')
  console.log(
    'insert into public.events (' +
      keys.join(',') +
      ',visible) values (' +
      Object.values(fields).map(sql).join(',') +
      ',true) on conflict do nothing;',
  )
  for (const s of slots) {
    console.log(
      'insert into public.occurrences (event_id,id,"start","end") select id,' +
        [s.id, s.start, s.end].map(sql).join(',') +
        ' from public.events where source=' +
        sql(event.source) +
        ' on conflict do nothing;',
    )
  }
}
console.log('commit;')
