import test from 'node:test'
import assert from 'node:assert/strict'
import { parseTopicWorkspaceCounts } from './topicWorkspaceCounts.ts'

test('reads workspace counts for separate topics, including empty notepads', () => {
  const rows = [
    { topic_id: 'win', subtopics: 2, learn: 3, resources: 1, notepad: 1, check_out: 4 },
    { topic_id: 'web:1', subtopics: 0, learn: 1, resources: 0, notepad: 0, check_out: 0 },
  ]
  const counts = parseTopicWorkspaceCounts(rows)
  assert.deepEqual(counts.get('win'), { subtopics: 2, learn: 3, resources: 1, notepad: 1, check_out: 4 })
  assert.deepEqual(counts.get('web:1'), { subtopics: 0, learn: 1, resources: 0, notepad: 0, check_out: 0 })
  assert.equal(counts.has('other'), false)
})

test('rejects invalid counts and duplicate topic IDs rather than displaying false zeros', () => {
  const valid = { topic_id: 'win', subtopics: 2, learn: 3, resources: 1, notepad: 1, check_out: 0 }
  for (const rows of [null, [valid, valid], [{ ...valid, learn: -1 }], [{ ...valid, notepad: 2 }], [{ ...valid, resources: null }], [{ ...valid, check_out: null }], [{ ...valid, check_out: -1 }]]) {
    assert.throws(() => parseTopicWorkspaceCounts(rows), /invalid topic counts/)
  }
})
