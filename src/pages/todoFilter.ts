import type { TodoTask } from './todoSort'

export type TodoRatingFilter = 'all' | 'tbd' | '1' | '2' | '3' | '4' | '5'

export function isTodoRatingFilter(value: string): value is TodoRatingFilter {
  return value === 'all' || value === 'tbd' || ['1', '2', '3', '4', '5'].includes(value)
}

function matchesRating(value: number | null, filter: TodoRatingFilter) {
  if (filter === 'all') return true
  if (filter === 'tbd') return value === null
  return value === Number(filter)
}

export function filterTasks(
  tasks: TodoTask[],
  priority: TodoRatingFilter,
  complexity: TodoRatingFilter,
  importantOnly: boolean,
  fromHomeOnly: boolean,
): TodoTask[] {
  return tasks.filter((task) => matchesRating(task.priority, priority) && matchesRating(task.complexity, complexity)
    && (!importantOnly || task.is_important) && (!fromHomeOnly || task.from_home))
}
