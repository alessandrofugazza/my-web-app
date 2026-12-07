import assert from 'node:assert/strict'
import test from 'node:test'
import { emptyLifeTodoFields, lifeTodoValues } from './lifeTodoFields.ts'

const empty = emptyLifeTodoFields('effort')

test('validates actions, section and optional rating', () => {
  assert.match(lifeTodoValues(empty).error, /action/)
  assert.match(lifeTodoValues({ ...empty, title: 'x'.repeat(201) }).error, /200/)
  assert.match(lifeTodoValues({ ...empty, title: 'Action', section: 'other' }).error, /section/)
  for (const priority of ['0', '6', '1.5']) {
    assert.match(lifeTodoValues({ ...empty, title: 'Action', priority }).error, /rating/)
  }
})

test('preserves independent priority and hold flags with or without a rating', () => {
  assert.deepEqual(lifeTodoValues({ ...empty, title: '  Action  ', isPriority: true, onHold: true }).values, {
    title: 'Action', section: 'effort', comment: null, priority: null, is_priority: true, on_hold: true,
  })
  assert.deepEqual(lifeTodoValues({ ...empty, title: 'Action', section: 'no hurry', priority: '5' }).values, {
    title: 'Action', section: 'no hurry', comment: null, priority: 5, is_priority: false, on_hold: false,
  })
})

test('normalizes optional comments and rejects oversized comments', () => {
  assert.equal(lifeTodoValues({ ...empty, title: 'Action', comment: '  First line\nSecond line  ' }).values.comment, 'First line\nSecond line')
  assert.equal(lifeTodoValues({ ...empty, title: 'Action', comment: '  \n ' }).values.comment, null)
  assert.match(lifeTodoValues({ ...empty, title: 'Action', comment: 'x'.repeat(2001) }).error, /2000/)
})

test('creates priorities actions with the same optional fields as other sections', () => {
  const fields = emptyLifeTodoFields('priorities')
  assert.deepEqual(lifeTodoValues({
    ...fields, title: '  Action  ', comment: '  Details  ', priority: '3', isPriority: true, onHold: true,
  }).values, {
    title: 'Action', section: 'priorities', comment: 'Details', priority: 3, is_priority: true, on_hold: true,
  })
})
