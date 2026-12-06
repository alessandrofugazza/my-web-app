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
    title: 'Action', section: 'effort', priority: null, is_priority: true, on_hold: true,
  })
  assert.deepEqual(lifeTodoValues({ ...empty, title: 'Action', section: 'no hurry', priority: '5' }).values, {
    title: 'Action', section: 'no hurry', priority: 5, is_priority: false, on_hold: false,
  })
})
