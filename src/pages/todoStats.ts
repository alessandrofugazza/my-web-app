import type { TodoTask } from './todoSort'

export function getTodoStats(tasks: TodoTask[]) {
  const priority = [0, 0, 0, 0, 0, 0]
  const complexity = [0, 0, 0, 0, 0, 0]
  let todo = 0
  let inProgress = 0
  let done = 0

  for (const task of tasks) {
    if (task.status === 'done') {
      done++
      continue
    }
    if (task.status === 'in_progress') inProgress++
    else todo++
    priority[task.priority ?? 0]++
    complexity[task.complexity ?? 0]++
  }

  return { todo, inProgress, done, remaining: todo + inProgress, priority, complexity }
}
