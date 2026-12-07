import assert from 'node:assert/strict'
import test from 'node:test'
import { emptyLifeDecisionFields, lifeDecisionValues } from './lifeDecisionFields.ts'

test('validates decision title, optional comment and priority', () => {
  assert.match(lifeDecisionValues(emptyLifeDecisionFields).error, /decision/)
  assert.match(lifeDecisionValues({ ...emptyLifeDecisionFields, title: 'x'.repeat(201) }).error, /200/)
  assert.match(lifeDecisionValues({ ...emptyLifeDecisionFields, title: 'Choice', comment: 'x'.repeat(2001) }).error, /2000/)
  assert.match(lifeDecisionValues({ ...emptyLifeDecisionFields, title: 'Choice', priority: '6' }).error, /priority/)
})

test('normalizes decisions with optional fields and independent hold', () => {
  assert.deepEqual(lifeDecisionValues({ ...emptyLifeDecisionFields, title: ' Choice ', comment: '  ' }).values,
    { title: 'Choice', comment: null, priority: null, on_hold: false })
  assert.deepEqual(lifeDecisionValues({ title: 'Choice', comment: ' Details ', priority: '5', onHold: true }).values,
    { title: 'Choice', comment: 'Details', priority: 5, on_hold: true })
})
