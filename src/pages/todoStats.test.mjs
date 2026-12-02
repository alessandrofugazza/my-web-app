import assert from 'node:assert/strict'
import test from 'node:test'
import { getTodoStats } from './todoStats.ts'

test('remaining counts include to-do and in-progress tasks, but exclude completed tasks', () => {
  const tasks = [
    { status: 'todo', priority: null, complexity: 5 },
    { status: 'in_progress', priority: 2, complexity: null },
    { status: 'todo', priority: 2, complexity: 5 },
    { status: 'done', priority: 2, complexity: 5 },
  ]
  assert.deepEqual(getTodoStats(tasks), {
    todo: 2,
    inProgress: 1,
    done: 1,
    remaining: 3,
    priority: [1, 0, 2, 0, 0, 0],
    complexity: [1, 0, 0, 0, 0, 2],
  })
  assert.equal(getTodoStats([{ ...tasks[0], status: 'done' }]).remaining, 0)
})

test('empty task lists have zero counts in every category', () => {
  assert.deepEqual(getTodoStats([]), {
    todo: 0, inProgress: 0, done: 0, remaining: 0,
    priority: [0, 0, 0, 0, 0, 0], complexity: [0, 0, 0, 0, 0, 0],
  })
})
