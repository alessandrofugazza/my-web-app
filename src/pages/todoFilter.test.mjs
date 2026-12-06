import assert from 'node:assert/strict'
import test from 'node:test'
import { filterTasks } from './todoFilter.ts'

const tasks = [
  { id: 'a', title: 'Alpha', notes: null, is_important: true, complexity: 2, priority: 5, status: 'todo', created_at: '2026-01-01T00:00:00Z' },
  { id: 'b', title: 'Beta', notes: null, is_important: true, complexity: null, priority: 5, status: 'done', created_at: '2026-01-02T00:00:00Z' },
  { id: 'c', title: 'Gamma', notes: null, is_important: false, complexity: 2, priority: null, status: 'in_progress', created_at: '2026-01-03T00:00:00Z' },
]

test('rating filters can be combined and can select unspecified ratings', () => {
  assert.deepEqual(filterTasks(tasks, '5', '2', false).map((task) => task.id), ['a'])
  assert.deepEqual(filterTasks(tasks, '5', 'tbd', false).map((task) => task.id), ['b'])
  assert.deepEqual(filterTasks(tasks, 'all', 'tbd', false).map((task) => task.id), ['b'])
  assert.deepEqual(filterTasks(tasks, 'all', 'all', false).map((task) => task.id), ['a', 'b', 'c'])
})

test('important filter includes remaining and done tasks and combines with ratings', () => {
  assert.deepEqual(filterTasks(tasks, 'all', 'all', true).map((task) => task.id), ['a', 'b'])
  assert.deepEqual(filterTasks(tasks, '5', 'tbd', true).map((task) => task.id), ['b'])
  assert.deepEqual(filterTasks(tasks, 'tbd', '2', true).map((task) => task.id), [])
})
