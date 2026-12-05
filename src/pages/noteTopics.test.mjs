import assert from 'node:assert/strict'
import test from 'node:test'
import { combineNoteTopics, countUnratedWebsiteTopics, filterNoteTopics, renameWebsiteTopic, sortNoteTopics } from './noteTopics.ts'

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

test('renaming a website topic preserves IDs and restores alphabetical order', () => {
  const windows = [{ id: 'win', name: 'Middle', details: null, snapshot: null, activity: null }]
  const topics = combineNoteTopics(windows, [{ id: 'web:1', name: 'Alpha' }, { id: 'web:2', name: 'Zebra' }])
  const renamed = renameWebsiteTopic(topics, { id: 'web:1', name: 'Zulu' })
  assert.deepEqual(renamed.map(({ topic }) => [topic.id, topic.name]), [
    ['win', 'Middle'], ['web:2', 'Zebra'], ['web:1', 'Zulu'],
  ])
  assert.equal(renamed[0].topic, windows[0])
  assert.equal(topics[0].topic.name, 'Alpha')
})

test('filters Windows associations together with search, category and tag', () => {
  const windows = [{ id: 'win', name: 'Shared topic', details: null, snapshot: null, activity: null }]
  const website = [{ id: 'web:1', name: 'Shared topic' }, { id: 'web:2', name: 'Another topic' }]
  const topics = combineNoteTopics(windows, website)
  const classifications = new Map([
    ['win', { categoryId: 'c', tagIds: ['t'], relevance: null, onHold: false, holdComment: null }],
    ['web:1', { categoryId: 'c', tagIds: ['t'], relevance: null, onHold: false, holdComment: null }],
  ])
  const ids = (association, search = '', category = '', tag = '') =>
    filterNoteTopics(topics, classifications, search, category, tag, association).map(({ topic }) => topic.id)
  assert.deepEqual(ids('all'), ['web:2', 'web:1', 'win'])
  assert.deepEqual(ids('windows', 'shared', 'c', 't'), ['win'])
  assert.deepEqual(ids('website', 'shared', 'c', 't'), ['web:1'])
  assert.deepEqual(ids('windows', 'shared', 'c', 'other'), [])
  assert.deepEqual(ids('website', '', 'unassigned', 'unassigned'), ['web:2'])
})

test('counts only non-Windows topics without a saved relevance rating', () => {
  const topics = combineNoteTopics(
    [{ id: 'win', name: 'Windows', details: null, snapshot: null, activity: null }],
    [{ id: 'missing', name: 'Missing classification' }, { id: 'unrated', name: 'Unrated' }, { id: 'rated', name: 'Rated' }],
  )
  const classification = (relevance) => ({ categoryId: null, tagIds: [], relevance, onHold: false, holdComment: null })
  const classifications = new Map([
    ['win', classification(null)], ['unrated', classification(null)], ['rated', classification(3)],
  ])
  assert.equal(countUnratedWebsiteTopics(topics, classifications), 2)
  classifications.set('missing', classification(5))
  classifications.set('unrated', classification(1))
  assert.equal(countUnratedWebsiteTopics(topics, classifications), 0)
})

test('sorts mixed topics by relevance in either direction, keeping unrated topics last', () => {
  const topics = combineNoteTopics(
    [{ id: 'win', name: 'Windows', details: null, snapshot: null, activity: null }],
    [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }, { id: 'c', name: 'Charlie' }, { id: 'd', name: 'Delta' }],
  )
  const classification = (relevance) => ({ categoryId: null, tagIds: [], relevance, onHold: false, holdComment: null })
  const classifications = new Map([
    ['win', classification(5)], ['a', classification(2)], ['b', classification(2)], ['c', classification(null)],
  ])
  const ids = (sort) => sortNoteTopics(topics, classifications, sort).map(({ topic }) => topic.id)
  assert.deepEqual(ids('name'), ['a', 'b', 'c', 'd', 'win'])
  assert.deepEqual(ids('relevance-desc'), ['win', 'a', 'b', 'c', 'd'])
  assert.deepEqual(ids('relevance-asc'), ['a', 'b', 'win', 'c', 'd'])
  classifications.set('d', classification(1))
  assert.deepEqual(ids('relevance-desc'), ['win', 'a', 'b', 'd', 'c'])
  assert.deepEqual(topics.map(({ topic }) => topic.id), ['a', 'b', 'c', 'd', 'win'])
})
