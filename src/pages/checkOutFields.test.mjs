import assert from 'node:assert/strict'
import test from 'node:test'
import { checkOutValues, emptyCheckOutFields } from './checkOutFields.ts'

test('requires a title and accepts only available or empty categories', () => {
  assert.match(checkOutValues(emptyCheckOutFields, ['c']).error, /title/)
  assert.match(checkOutValues({ ...emptyCheckOutFields, title: 'Topic', categoryId: 'missing' }, ['c']).error, /category/)
  assert.deepEqual(checkOutValues({ ...emptyCheckOutFields, title: 'Topic' }, ['c']).values, {
    title: 'Topic', category_id: null, priority: null, comment: null, link: null, on_hold: false,
  })
})

test('normalizes optional fields and validates priority and link', () => {
  const fields = { title: '  Explore  ', categoryId: 'c', priority: '5', comment: '  Useful  ', link: ' https://example.com ', onHold: true }
  assert.deepEqual(checkOutValues(fields, ['c']).values, {
    title: 'Explore', category_id: 'c', priority: 5, comment: 'Useful', link: 'https://example.com', on_hold: true,
  })
  assert.deepEqual(checkOutValues({ ...emptyCheckOutFields, title: 'Explore', categoryId: 'c' }, ['c']).values, {
    title: 'Explore', category_id: 'c', priority: null, comment: null, link: null, on_hold: false,
  })
  assert.match(checkOutValues({ ...fields, priority: '6' }, ['c']).error, /priority/)
  assert.match(checkOutValues({ ...fields, link: 'javascript:alert(1)' }, ['c']).error, /HTTP or HTTPS/)
  assert.match(checkOutValues({ ...fields, comment: 'x'.repeat(2001) }, ['c']).error, /2000/)
})
