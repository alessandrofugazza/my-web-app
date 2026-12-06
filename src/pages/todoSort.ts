export type TodoStatus = 'todo' | 'in_progress' | 'done'
export type TodoSortField = 'created_at' | 'title' | 'notes' | 'complexity' | 'priority' | 'status'
export type SortDirection = 'asc' | 'desc'

export interface TodoTask {
  id: string
  title: string
  notes: string | null
  is_important: boolean
  from_home: boolean
  complexity: number | null
  priority: number | null
  status: TodoStatus
  created_at: string
}

const statusOrder: Record<TodoStatus, number> = { todo: 0, in_progress: 1, done: 2 }

export function sortTasks(tasks: TodoTask[], field: TodoSortField, direction: SortDirection): TodoTask[] {
  return [...tasks].sort((a, b) => {
    let comparison: number
    if (field === 'complexity' || field === 'priority') {
      const left = a[field]
      const right = b[field]
      if (left === null && right !== null) return 1
      if (left !== null && right === null) return -1
      comparison = (left ?? 0) - (right ?? 0)
    } else if (field === 'notes') {
      if (a.notes === null && b.notes !== null) return 1
      if (a.notes !== null && b.notes === null) return -1
      comparison = (a.notes ?? '').localeCompare(b.notes ?? '', undefined, { sensitivity: 'base' })
    } else if (field === 'status') {
      comparison = statusOrder[a.status] - statusOrder[b.status]
    } else if (field === 'created_at') {
      comparison = Date.parse(a.created_at) - Date.parse(b.created_at)
    } else {
      comparison = a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })
    }

    return comparison * (direction === 'asc' ? 1 : -1)
      || Date.parse(a.created_at) - Date.parse(b.created_at)
      || a.id.localeCompare(b.id)
  })
}
