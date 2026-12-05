import assert from 'node:assert/strict'
import test from 'node:test'
import { classificationChanged, matchesTopicFilters, parseTopicClassification, topicStatusChanged } from './classificationData.ts'

test('reads an unassigned classification and rejects malformed data', () => {
  const empty = { category_id: null, revision: null, tag_ids: [], relevance: null, on_hold: false, hold_comment: null }
  assert.deepEqual(parseTopicClassification(empty), {
    categoryId: null, revision: null, tagIds: [], relevance: null, onHold: false, holdComment: null,
  })
  assert.throws(() => parseTopicClassification({ ...empty, tag_ids: ['tag'] }), /invalid/)
  assert.throws(() => parseTopicClassification({ ...empty, revision: 'r', tag_ids: [3] }), /invalid/)
  assert.throws(() => parseTopicClassification({ ...empty, relevance: 5 }), /invalid/)
  assert.throws(() => parseTopicClassification({ ...empty, revision: 'r', relevance: 0 }), /invalid/)
  assert.throws(() => parseTopicClassification({ ...empty, revision: 'r', relevance: 2.5 }), /invalid/)
  assert.throws(() => parseTopicClassification({ ...empty, revision: 'r', relevance: 6 }), /invalid/)
  assert.throws(() => parseTopicClassification({ ...empty, revision: 'r', on_hold: null }), /invalid/)
  assert.deepEqual(parseTopicClassification({ ...empty, revision: 'r', relevance: 5, on_hold: true, hold_comment: 'Waiting' }), {
    categoryId: null, revision: 'r', tagIds: [], relevance: 5, onHold: true, holdComment: 'Waiting',
  })
})

test('detects changes to relevance, hold and comment independently', () => {
  const saved = { categoryId: null, tagIds: [], revision: 'r', relevance: 2, onHold: true, holdComment: 'Waiting' }
  assert.equal(topicStatusChanged(saved, 2, true, ' Waiting '), false)
  assert.equal(topicStatusChanged(saved, null, true, 'Waiting'), true)
  assert.equal(topicStatusChanged(saved, 2, false, 'Waiting'), true)
  assert.equal(topicStatusChanged(saved, 2, true, ''), true)
})

test('detects category and tag changes without treating tag order as a change', () => {
  const saved = { categoryId: 'c', revision: 'r', tagIds: ['a', 'b'] }
  assert.equal(classificationChanged(saved, 'c', ['b', 'a']), false)
  assert.equal(classificationChanged(saved, null, ['a', 'b']), true)
  assert.equal(classificationChanged(saved, 'c', ['a']), true)
  assert.equal(classificationChanged(saved, 'c', ['a', 'c']), true)
})

test('combines name, category and tag filters, including unassigned topics', () => {
  const classification = { categoryId: 'c', tagIds: ['a', 'b'] }
  assert.equal(matchesTopicFilters('My Topic', classification, ' topic ', 'c', 'b'), true)
  assert.equal(matchesTopicFilters('My Topic', classification, 'topic', 'other', 'b'), false)
  assert.equal(matchesTopicFilters('My Topic', classification, 'topic', 'c', 'other'), false)
  assert.equal(matchesTopicFilters('My Topic', classification, 'missing', 'c', 'b'), false)
  assert.equal(matchesTopicFilters('No labels', undefined, '', 'unassigned', 'unassigned'), true)
  assert.equal(matchesTopicFilters('My Topic', classification, '', 'unassigned', ''), false)
  assert.equal(matchesTopicFilters('My Topic', classification, '', '', 'unassigned'), false)
  assert.equal(matchesTopicFilters('My Topic', { categoryId: null, tagIds: ['a'] }, '', 'unassigned', 'a'), true)
})
