import test from 'node:test'
import assert from 'node:assert/strict'
import { parseTopicDeletionSummary } from './topicDeletion.ts'

const summary = {
  name: 'Example', sections: { learn: 2, sources: 1, future: 3 }, subtopics: 4,
  notepad: true, category: false, tags: 1, status: true, buffer: 2,
  fingerprint: '0123456789abcdef0123456789abcdef',
}

test('accepts a complete deletion summary including additional sections', () => {
  assert.deepEqual(parseTopicDeletionSummary(summary), summary)
})

test('rejects incomplete or invalid deletion summaries instead of enabling deletion', () => {
  for (const invalid of [
    { ...summary, sections: { learn: -1 } },
    { ...summary, sections: null },
    { ...summary, subtopics: null },
    { ...summary, buffer: 0.5 },
    { ...summary, fingerprint: '' },
    { ...summary, notepad: 'false' },
  ]) assert.throws(() => parseTopicDeletionSummary(invalid), /invalid deletion summary/)
})
