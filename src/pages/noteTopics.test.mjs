import assert from 'node:assert/strict'
import test from 'node:test'
import { combineNoteTopics } from './noteTopics.ts'

test('combines topics alphabetically regardless of origin, case or priority', () => {
  const windows = [
    { id: 'win', name: 'alpha', priority: 9, details: null, snapshot: null, activity: null },
    { id: 'win2', name: 'Zebra', priority: 1, details: null, snapshot: null, activity: null },
  ]
  const website = [{ id: 'web:1', name: 'Beta', priority: 1 }, { id: 'web:2', name: 'Alpha', priority: null }]
  assert.deepEqual(combineNoteTopics(windows, website).map(({ source, topic }) => [source, topic.id]), [
    ['website', 'web:2'], ['windows', 'win'], ['website', 'web:1'], ['windows', 'win2'],
  ])
})

test('refuses colliding IDs rather than mixing unrelated workspaces', () => {
  assert.throws(() => combineNoteTopics(
    [{ id: 'same', name: 'Windows', details: null, snapshot: null, activity: null }],
    [{ id: 'same', name: 'Website' }],
  ), /conflicts/)
})
