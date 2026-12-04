import assert from 'node:assert/strict'
import test from 'node:test'
import { filterTasksByRatings } from './todoFilter.ts'

const tasks = [
  { id: 'a', title: 'Alpha', notes: null, complexity: 2, priority: 5, status: 'todo', created_at: '2026-01-01T00:00:00Z' },
  { id: 'b', title: 'Beta', notes: null, complexity: null, priority: 5, status: 'done', created_at: '2026-01-02T00:00:00Z' },
  { id: 'c', title: 'Gamma', notes: null, complexity: 2, priority: null, status: 'in_progress', created_at: '2026-01-03T00:00:00Z' },
]

test('rating filters can be combined and can select unspecified ratings', () => {
  assert.deepEqual(filterTasksByRatings(tasks, '5', '2').map((task) => task.id), ['a'])
  assert.deepEqual(filterTasksByRatings(tasks, '5', 'tbd').map((task) => task.id), ['b'])
  assert.deepEqual(filterTasksByRatings(tasks, 'all', 'tbd').map((task) => task.id), ['b'])
  assert.deepEqual(filterTasksByRatings(tasks, 'all', 'all').map((task) => task.id), ['a', 'b', 'c'])
})
