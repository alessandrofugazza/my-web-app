import assert from 'node:assert/strict'
import test from 'node:test'
import { parseWindowsTopics } from './windowsTopicSnapshot.ts'

test('combines snapshots by stable id and orders by priority', () => {
  const topics = parseWindowsTopics({
    topics: { oldId: { notes: 'Existing notes' }, other: { incomplete: true } },
    details: { oldId: { name: 'Renamed', priority: 2 }, missingSnapshot: { name: 'First', priority: 1 } },
    app_state: { buttons: { oldId: { lastDone: 'today' }, activityOnly: { lastDone: null } } },
  })
  assert.deepEqual(topics.map((topic) => topic.id), ['missingSnapshot', 'oldId', 'activityOnly', 'other'])
  assert.equal(topics[1].name, 'Renamed')
  assert.equal(topics[1].snapshot.notes, 'Existing notes')
  assert.equal(topics[1].activity.lastDone, 'today')
  assert.equal(topics[2].name, 'activityOnly')
  assert.equal(topics[3].name, 'other')
})

test('handles absent snapshots and reports malformed snapshots', () => {
  assert.deepEqual(parseWindowsTopics({ topics: null, details: null, app_state: null }), [])
  assert.throws(() => parseWindowsTopics({ topics: [], details: null, app_state: null }), /unsupported format/)
  assert.throws(() => parseWindowsTopics({ topics: { bad: 1 }, details: null, app_state: null }), /bad/)
})
