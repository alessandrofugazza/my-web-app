import assert from 'node:assert/strict'
import test from 'node:test'
import { moveTask, sameSortValue, sortTasks } from './todoSort.ts'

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

test('manual order breaks ties in either direction without overriding the selected sort', () => {
  const ranked = [
    { ...tasks[0], priority: 1, manual_order: 2 },
    { ...tasks[1], priority: 1, manual_order: 1 },
    { ...tasks[2], priority: 5, manual_order: 3 },
    { ...tasks[2], id: 'd', priority: null, manual_order: null },
  ]
  assert.deepEqual(sortTasks(ranked, 'priority', 'asc').map((task) => task.id), ['a', 'b', 'c', 'd'])
  assert.deepEqual(sortTasks(ranked, 'priority', 'desc').map((task) => task.id), ['c', 'a', 'b', 'd'])
  assert.deepEqual(sortTasks(ranked, 'manual', 'desc').map((task) => task.id), ['a', 'b', 'c', 'd'])
})

test('unranked new tasks follow ranked tasks in creation order', () => {
  const ranked = [
    { ...tasks[0], manual_order: null },
    { ...tasks[1], manual_order: 1 },
    { ...tasks[2], manual_order: null },
  ]
  assert.deepEqual(sortTasks(ranked, 'manual', 'asc').map((task) => task.id), ['a', 'b', 'c'])
})

test('moving a visible task preserves the relative order of hidden tasks', () => {
  const ranked = tasks.map((task, index) => ({ ...task, manual_order: index + 1 }))
  const moved = moveTask(ranked, 'c', 'b', false)
  assert.deepEqual(moved.map((task) => task.id), ['c', 'b', 'a'])
  assert.deepEqual(moveTask(ranked, 'b', 'c', true).map((task) => task.id), ['a', 'c', 'b'])
  assert.deepEqual(ranked.map((task) => task.id), ['b', 'a', 'c'])
})

test('reordering is allowed for equal sort values, including nulls and case-insensitive text', () => {
  assert.equal(sameSortValue({ ...tasks[0], title: 'alpha' }, tasks[1], 'title'), true)
  assert.equal(sameSortValue({ ...tasks[0], notes: null }, { ...tasks[1], notes: null }, 'notes'), true)
  assert.equal(sameSortValue(tasks[0], tasks[1], 'priority'), false)
  assert.equal(sameSortValue(tasks[0], tasks[1], 'manual'), true)
})
