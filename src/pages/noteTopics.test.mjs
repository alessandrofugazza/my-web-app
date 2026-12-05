import assert from 'node:assert/strict'
import test from 'node:test'
import { combineNoteTopics } from './noteTopics.ts'

test('combines website and Windows topics, retaining their origins and priority order', () => {
  const windows = [{ id: 'win', name: 'Windows', priority: 2, details: null, snapshot: null, activity: null }]
  const website = [{ id: 'web:1', name: 'Website', priority: 1 }, { id: 'web:2', name: 'No priority', priority: null }]
  assert.deepEqual(combineNoteTopics(windows, website).map(({ source, topic }) => [source, topic.id]), [
    ['website', 'web:1'], ['windows', 'win'], ['website', 'web:2'],
  ])
})

test('refuses colliding IDs rather than mixing unrelated workspaces', () => {
  assert.throws(() => combineNoteTopics(
    [{ id: 'same', name: 'Windows', priority: null, details: null, snapshot: null, activity: null }],
    [{ id: 'same', name: 'Website', priority: null }],
  ), /conflicts/)
})
