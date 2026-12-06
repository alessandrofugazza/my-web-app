import assert from 'node:assert/strict'
import test from 'node:test'
import { filterTasks } from './todoFilter.ts'

const tasks = [
  { id: 'a', title: 'Alpha', notes: null, is_important: true, from_home: true, complexity: 2, priority: 5, status: 'todo', created_at: '2026-01-01T00:00:00Z' },
  { id: 'b', title: 'Beta', notes: null, is_important: true, from_home: false, complexity: null, priority: 5, status: 'done', created_at: '2026-01-02T00:00:00Z' },
  { id: 'c', title: 'Gamma', notes: null, is_important: false, from_home: true, complexity: 2, priority: null, status: 'in_progress', created_at: '2026-01-03T00:00:00Z' },
  { id: 'd', title: 'Delta', notes: null, is_important: false, from_home: true, complexity: null, priority: 5, status: 'done', created_at: '2026-01-04T00:00:00Z' },
]

test('rating filters can be combined and can select unspecified ratings', () => {
  assert.deepEqual(filterTasks(tasks, '5', '2', false, false).map((task) => task.id), ['a'])
  assert.deepEqual(filterTasks(tasks, '5', 'tbd', false, false).map((task) => task.id), ['b', 'd'])
  assert.deepEqual(filterTasks(tasks, 'all', 'tbd', false, false).map((task) => task.id), ['b', 'd'])
  assert.deepEqual(filterTasks(tasks, 'all', 'all', false, false).map((task) => task.id), ['a', 'b', 'c', 'd'])
})

test('important filter includes remaining and done tasks and combines with ratings', () => {
  assert.deepEqual(filterTasks(tasks, 'all', 'all', true, false).map((task) => task.id), ['a', 'b'])
  assert.deepEqual(filterTasks(tasks, '5', 'tbd', true, false).map((task) => task.id), ['b'])
  assert.deepEqual(filterTasks(tasks, 'tbd', '2', true, false).map((task) => task.id), [])
})

test('from-home filter combines with importance and ratings across task statuses', () => {
  assert.deepEqual(filterTasks(tasks, 'all', 'all', false, true).map((task) => task.id), ['a', 'c', 'd'])
  assert.deepEqual(filterTasks(tasks, '5', 'all', false, true).map((task) => task.id), ['a', 'd'])
  assert.deepEqual(filterTasks(tasks, 'all', 'all', true, true).map((task) => task.id), ['a'])
  assert.deepEqual(filterTasks(tasks, '5', 'tbd', true, true).map((task) => task.id), [])
})
