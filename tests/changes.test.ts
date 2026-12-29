import assert from 'node:assert/strict'
import test from 'node:test'
import { applyChange, formPatch, facts, wallTime } from '../lib/changes'
import { samples } from '../lib/samples'
import { eventPath } from '../lib/discovery'

const event = samples(Date.parse('2027-01-10T12:00:00Z')).events[0]
const slot = event.slots[0]
const choice = { event, slot }

function form() {
  const data = new FormData()
  for (const [key, value] of Object.entries(facts(choice))) {
    data.set(
      key,
      ['start', 'end', 'due'].includes(key) ? wallTime(String(value)) : String(value ?? ''),
    )
  }
  data.set('explanation', 'Confirmed by the organizer')
  return data
}

test('an edit affects one time only, keeps slot links and clears outdated deadline attribution', async () => {
  const data = form()
  await assert.rejects(formPatch(data, choice, true), /no_change/)
  data.set('due', '')
  data.set('start', '2027-01-12T17:45')
  const patch = await formPatch(data, choice, true)
  assert.deepEqual(patch, { start: '2027-01-12T16:45:00Z', due: null, kind: null })
  const next = applyChange(event, { patch, revision: 0, action: 'edit', slot: slot.id })
  assert.equal(next.revision, 1)
  assert.equal(next.slots[0].due_source, null)
  assert.equal(next.slots[1], event.slots[1])
  assert.equal(eventPath({ event: next, slot: next.slots[0] }), eventPath(choice))
})

test('rejects DST gaps, ambiguous times, invalid deadlines and personal note proposals', async () => {
  const data = form()
  data.set('note', 'This must be ignored')
  await assert.rejects(formPatch(data, choice, false), /no_change/)
  data.set('venue', 'Campus 2')
  assert.deepEqual(await formPatch(data, choice, false), { venue: 'Campus 2' })
  data.set('end', '')
  for (const start of ['2027-03-28T02:30', '2027-10-31T02:30', '2027-01-10T12:00']) {
    data.set('start', start)
    await assert.rejects(formPatch(data, choice, true), /invalid_change/)
  }
})
