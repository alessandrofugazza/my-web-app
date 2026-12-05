import assert from 'node:assert/strict'
import test from 'node:test'
import { classificationChanged, parseTopicClassification } from './classificationData.ts'

test('reads an unassigned classification and rejects malformed data', () => {
  assert.deepEqual(parseTopicClassification({ category_id: null, revision: null, tag_ids: [] }), {
    categoryId: null, revision: null, tagIds: [],
  })
  assert.throws(() => parseTopicClassification({ category_id: null, revision: null, tag_ids: ['tag'] }), /invalid/)
  assert.throws(() => parseTopicClassification({ category_id: null, revision: 'r', tag_ids: [3] }), /invalid/)
})

test('detects category and tag changes without treating tag order as a change', () => {
  const saved = { categoryId: 'c', revision: 'r', tagIds: ['a', 'b'] }
  assert.equal(classificationChanged(saved, 'c', ['b', 'a']), false)
  assert.equal(classificationChanged(saved, null, ['a', 'b']), true)
  assert.equal(classificationChanged(saved, 'c', ['a']), true)
  assert.equal(classificationChanged(saved, 'c', ['a', 'c']), true)
})
