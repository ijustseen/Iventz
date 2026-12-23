import test from 'node:test'
import assert from 'node:assert/strict'
import {
  allowed,
  decide,
  decisionError,
  reasons,
  reportError,
  sampleBoard,
} from '../lib/moderation'
import { readFileSync } from 'node:fs'

const now = Date.parse('2027-01-10T12:00:00Z')
const at = '2027-01-10T12:00:00.000Z'
const status = (board: ReturnType<typeof sampleBoard>) =>
  Object.fromEntries(board.reports.map((r) => [r.id, r.status]))

test('the preview follows the same decision rules as the database', () => {
  const board = sampleBoard(now)
  assert.deepEqual(status(board), {
    'sample-1': 'open',
    'sample-2': 'open',
    'sample-3': 'open',
    'sample-4': 'actioned',
  })
  assert.deepEqual(allowed(board.reports[0]), ['hide', 'dismiss'])
  assert.deepEqual(allowed(board.reports[3]), ['restore'])
  assert.equal(decide(board, 'sample-1', 'restore', '', at), null)
  assert.equal(decide(board, 'sample-4', 'hide', '', at), null)
  assert.equal(decide(board, 'missing', 'hide', '', at), null)

  // Hiding a post closes its reports and marks comment reports on it.
  const hidden = decide(board, 'sample-3', 'hide', ' Off topic ', at)!
  assert.equal(status(hidden)['sample-3'], 'actioned')
  assert.equal(status(hidden)['sample-1'], 'open')
  assert.equal(hidden.reports[0].event.visible, false)
  assert.equal(hidden.reports[0].comment?.hidden, false)
  assert.equal(hidden.reports[1].event.visible, true)
  assert.deepEqual(hidden.log[0], {
    id: 2,
    at,
    action: 'hide',
    note: 'Off topic',
    actor: 'You',
    target: 'post',
    title: 'AI Builders Hackathon',
  })
  assert.deepEqual(allowed(hidden.reports[2]), ['restore'])

  const restored = decide(hidden, 'sample-3', 'restore', '', at)!
  assert.equal(status(restored)['sample-3'], 'restored')
  assert.ok(restored.reports.every((r) => r.id === 'sample-4' || r.event.visible))
  assert.deepEqual(allowed(restored.reports[2]), [])

  const comment = decide(restored, 'sample-1', 'hide', '', at)!
  assert.equal(comment.reports[0].comment?.hidden, true)
  assert.equal(comment.reports[0].event.visible, true)
  assert.equal(comment.log[0].target, 'comment')

  const dismissed = decide(comment, 'sample-2', 'dismiss', '', at)!
  assert.equal(status(dismissed)['sample-2'], 'dismissed')
  assert.equal(dismissed.reports[1].event.visible, true)
  assert.equal(dismissed.log.length, 5)
  assert.equal(board.log.length, 1, 'the input is not mutated')
})

test('reasons match the database constraint and errors stay readable', () => {
  const sql = readFileSync('supabase/migrations/20261223110000_moderation.sql', 'utf8')
  const list = Object.keys(reasons)
    .map((r) => `'${r}'`)
    .join(',')
  assert.equal(sql.split(`in (${list})`).length, 3)
  assert.match(reportError('rate_limit'), /many reports/)
  assert.match(reportError('not_found'), /no longer available/)
  assert.match(reportError(undefined), /try again/)
  assert.match(decisionError('insufficient_privilege', '42501'), /admin role/)
  assert.match(decisionError('conflict'), /already handled/)
})
