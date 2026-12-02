import assert from 'node:assert/strict'
import test from 'node:test'
import { sortTasks } from './todoSort.ts'

const tasks = [
  { id: 'b', title: 'Beta', notes: null, complexity: null, priority: 1, status: 'done', created_at: '2026-01-02T00:00:00Z' },
  { id: 'a', title: 'Alpha', notes: 'Zebra', complexity: 5, priority: null, status: 'todo', created_at: '2026-01-01T00:00:00Z' },
  { id: 'c', title: 'Gamma', notes: 'Apple', complexity: 1, priority: 5, status: 'in_progress', created_at: '2026-01-03T00:00:00Z' },
]

test('tasks sort by date, title, status and priority in either direction', () => {
  assert.deepEqual(sortTasks(tasks, 'created_at', 'asc').map((task) => task.id), ['a', 'b', 'c'])
  assert.deepEqual(sortTasks(tasks, 'title', 'desc').map((task) => task.id), ['c', 'b', 'a'])
  assert.deepEqual(sortTasks(tasks, 'status', 'asc').map((task) => task.id), ['a', 'c', 'b'])
  assert.deepEqual(sortTasks(tasks, 'priority', 'desc').map((task) => task.id), ['c', 'b', 'a'])
})

test('notes sort alphabetically, with missing notes last in either direction', () => {
  assert.deepEqual(sortTasks(tasks, 'notes', 'asc').map((task) => task.id), ['c', 'a', 'b'])
  assert.deepEqual(sortTasks(tasks, 'notes', 'desc').map((task) => task.id), ['a', 'c', 'b'])
})

test('unspecified ratings stay last in both directions without mutating the list', () => {
  assert.deepEqual(sortTasks(tasks, 'complexity', 'asc').map((task) => task.id), ['c', 'a', 'b'])
  assert.deepEqual(sortTasks(tasks, 'complexity', 'desc').map((task) => task.id), ['a', 'c', 'b'])
  assert.deepEqual(tasks.map((task) => task.id), ['b', 'a', 'c'])
})
