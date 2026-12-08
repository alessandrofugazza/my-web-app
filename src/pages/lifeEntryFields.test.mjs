import assert from 'node:assert/strict'
import test from 'node:test'
import { emptyLifeEntryFields, lifeEntryValues } from './lifeEntryFields.ts'

test('validates decision title, optional comment and priority', () => {
  assert.match(lifeEntryValues(emptyLifeEntryFields, 'decision').error, /decision/)
  assert.match(lifeEntryValues({ ...emptyLifeEntryFields, title: 'x'.repeat(201) }, 'decision').error, /200/)
  assert.match(lifeEntryValues({ ...emptyLifeEntryFields, title: 'Choice', comment: 'x'.repeat(2001) }, 'decision').error, /2000/)
  assert.match(lifeEntryValues({ ...emptyLifeEntryFields, title: 'Choice', priority: '6' }, 'decision').error, /priority/)
})

test('normalizes decisions with optional fields and independent hold', () => {
  assert.deepEqual(lifeEntryValues({ ...emptyLifeEntryFields, title: ' Choice ', comment: '  ' }, 'decision').values,
    { title: 'Choice', comment: null, priority: null, on_hold: false })
  assert.deepEqual(lifeEntryValues({ title: 'Choice', comment: ' Details ', priority: '5', onHold: true }, 'decision').values,
    { title: 'Choice', comment: 'Details', priority: 5, on_hold: true })
})

test('validates and normalizes idea fields', () => {
  assert.match(lifeEntryValues(emptyLifeEntryFields, 'idea').error, /idea/)
  assert.match(lifeEntryValues({ ...emptyLifeEntryFields, title: 'Idea', priority: '0' }, 'idea').error, /priority/)
  assert.deepEqual(lifeEntryValues({ title: ' Idea ', comment: ' Note ', priority: '3', onHold: true }, 'idea').values,
    { title: 'Idea', comment: 'Note', priority: 3, on_hold: true })
})

test('validates and normalizes keep-in-mind entries', () => {
  assert.match(lifeEntryValues(emptyLifeEntryFields, 'reminder').error, /entry/)
  assert.match(lifeEntryValues({ ...emptyLifeEntryFields, title: 'Note', comment: 'x'.repeat(2001) }, 'reminder').error, /2000/)
  assert.deepEqual(lifeEntryValues({ ...emptyLifeEntryFields, title: ' Note ', comment: ' Context ', onHold: true }, 'reminder').values,
    { title: 'Note', comment: 'Context', priority: null, on_hold: true })
  assert.deepEqual(lifeEntryValues({ ...emptyLifeEntryFields, title: 'Note' }, 'reminder').values,
    { title: 'Note', comment: null, priority: null, on_hold: false })
})

test('validates and normalizes follow-up and try-again entries', () => {
  assert.match(lifeEntryValues(emptyLifeEntryFields, 'follow').error, /entry/)
  assert.deepEqual(lifeEntryValues({ ...emptyLifeEntryFields, title: ' Call back ', onHold: true }, 'follow').values,
    { title: 'Call back', comment: null, priority: null, on_hold: true })
  assert.deepEqual(lifeEntryValues({ ...emptyLifeEntryFields, title: 'Retry recipe', comment: ' Notes ' }, 'retry').values,
    { title: 'Retry recipe', comment: 'Notes', priority: null, on_hold: false })
})

test('validates and normalizes proposals and training entries', () => {
  assert.match(lifeEntryValues(emptyLifeEntryFields, 'proposal').error, /proposal/)
  assert.match(lifeEntryValues({ ...emptyLifeEntryFields, title: 'Plan', priority: '6' }, 'proposal').error, /priority/)
  assert.deepEqual(lifeEntryValues({ title: ' Plan ', comment: ' Pitch ', priority: '4', onHold: true }, 'proposal').values,
    { title: 'Plan', comment: 'Pitch', priority: 4, on_hold: true })
  assert.match(lifeEntryValues(emptyLifeEntryFields, 'training').error, /entry/)
  assert.deepEqual(lifeEntryValues({ title: ' Squats ', comment: '', priority: '2', onHold: false }, 'training').values,
    { title: 'Squats', comment: null, priority: 2, on_hold: false })
})

test('validates and normalizes practical project entries', () => {
  assert.match(lifeEntryValues(emptyLifeEntryFields, 'project').error, /entry/)
  assert.match(lifeEntryValues({ ...emptyLifeEntryFields, title: 'Shelf', priority: '6' }, 'project').error, /priority/)
  assert.deepEqual(lifeEntryValues({ title: ' Shelf ', comment: ' Garage wall ', priority: '3', onHold: true }, 'project').values,
    { title: 'Shelf', comment: 'Garage wall', priority: 3, on_hold: true })
})

test('validates and normalizes think-through entries', () => {
  assert.match(lifeEntryValues(emptyLifeEntryFields, 'think').error, /entry/)
  assert.match(lifeEntryValues({ ...emptyLifeEntryFields, title: 'Question', priority: '6' }, 'think').error, /priority/)
  assert.deepEqual(lifeEntryValues({ title: ' Question ', comment: ' Angle ', priority: '2', onHold: true }, 'think').values,
    { title: 'Question', comment: 'Angle', priority: 2, on_hold: true })
})

test('validates and normalizes explore entries', () => {
  assert.match(lifeEntryValues(emptyLifeEntryFields, 'explore').error, /entry/)
  assert.match(lifeEntryValues({ ...emptyLifeEntryFields, title: 'Topic', priority: '0' }, 'explore').error, /priority/)
  assert.deepEqual(lifeEntryValues({ title: ' Topic ', comment: ' Where to start ', priority: '3', onHold: true }, 'explore').values,
    { title: 'Topic', comment: 'Where to start', priority: 3, on_hold: true })
})

test('validates and normalizes back-of-my-mind thoughts', () => {
  assert.match(lifeEntryValues(emptyLifeEntryFields, 'thought').error, /thought/)
  assert.match(lifeEntryValues({ ...emptyLifeEntryFields, title: 'Thought', priority: '6' }, 'thought').error, /priority/)
  assert.deepEqual(lifeEntryValues({ title: ' Thought ', comment: ' Context ', priority: '1', onHold: true }, 'thought').values,
    { title: 'Thought', comment: 'Context', priority: 1, on_hold: true })
  assert.deepEqual(lifeEntryValues({ ...emptyLifeEntryFields, title: 'Thought' }, 'thought').values,
    { title: 'Thought', comment: null, priority: null, on_hold: false })
})
