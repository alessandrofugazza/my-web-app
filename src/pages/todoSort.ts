export type TodoStatus = 'todo' | 'in_progress' | 'done'
export type TodoSortField = 'manual' | 'created_at' | 'title' | 'notes' | 'complexity' | 'priority' | 'status'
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
  manual_order: number | null
}

const statusOrder: Record<TodoStatus, number> = { todo: 0, in_progress: 1, done: 2 }

function compareManualOrder(a: TodoTask, b: TodoTask): number {
  if (a.manual_order == null && b.manual_order != null) return 1
  if (a.manual_order != null && b.manual_order == null) return -1
  return (a.manual_order ?? 0) - (b.manual_order ?? 0)
    || Date.parse(a.created_at) - Date.parse(b.created_at)
    || a.id.localeCompare(b.id)
}

export function sameSortValue(a: TodoTask, b: TodoTask, field: TodoSortField): boolean {
  if (field === 'manual') return true
  if (field === 'title' || field === 'notes') {
    if (a[field] === null || b[field] === null) return a[field] === b[field]
    return a[field].localeCompare(b[field], undefined, { sensitivity: 'base' }) === 0
  }
  if (field === 'created_at') return Date.parse(a.created_at) === Date.parse(b.created_at)
  return a[field] === b[field]
}

export function sortTasks(tasks: TodoTask[], field: TodoSortField, direction: SortDirection): TodoTask[] {
  return [...tasks].sort((a, b) => {
    if (field === 'manual') return compareManualOrder(a, b)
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
      || compareManualOrder(a, b)
  })
}

export function moveTask(tasks: TodoTask[], taskId: string, targetId: string, after: boolean): TodoTask[] {
  const ordered = sortTasks(tasks, 'manual', 'asc')
  const sourceIndex = ordered.findIndex((task) => task.id === taskId)
  const targetIndex = ordered.findIndex((task) => task.id === targetId)
  if (sourceIndex === -1 || targetIndex === -1 || taskId === targetId) return ordered
  const [task] = ordered.splice(sourceIndex, 1)
  const newTargetIndex = ordered.findIndex((item) => item.id === targetId)
  ordered.splice(newTargetIndex + (after ? 1 : 0), 0, task)
  return ordered
}
