import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import Alert from 'react-bootstrap/Alert'
import Button from 'react-bootstrap/Button'
import Card from 'react-bootstrap/Card'
import Col from 'react-bootstrap/Col'
import Form from 'react-bootstrap/Form'
import ListGroup from 'react-bootstrap/ListGroup'
import Modal from 'react-bootstrap/Modal'
import Row from 'react-bootstrap/Row'
import Spinner from 'react-bootstrap/Spinner'
import Tab from 'react-bootstrap/Tab'
import Tabs from 'react-bootstrap/Tabs'
import Toast from 'react-bootstrap/Toast'
import ToastContainer from 'react-bootstrap/ToastContainer'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../AuthContext'
import { supabase } from '../supabase'
import { filterTasks, isTodoRatingFilter } from './todoFilter'
import type { TodoRatingFilter } from './todoFilter'
import { moveTask, sameSortValue, sortTasks } from './todoSort'
import { getTodoStats } from './todoStats'
import TodoSubtasks from './TodoSubtasks'
import type { TodoSubtask } from './TodoSubtasks'
import type { SortDirection, TodoSortField, TodoTask } from './todoSort'

const fields = [
  { value: 'manual', label: 'Manual order' },
  { value: 'created_at', label: 'Added date' },
  { value: 'title', label: 'Task' },
  { value: 'notes', label: 'Notes' },
  { value: 'complexity', label: 'Complexity' },
  { value: 'priority', label: 'Priority' },
  { value: 'status', label: 'Status' },
] satisfies { value: TodoSortField; label: string }[]

const columns = 'id, title, notes, is_important, from_home, complexity, priority, status, created_at, manual_order'
const completionDelayMs = 1200
type TodoListType = 'regular' | 'daily'

async function fetchTasks(userId: string, listType: TodoListType) {
  const tasks: TodoTask[] = []
  while (true) {
    const { data, error, count } = await supabase
      .from('todo_tasks')
      .select(columns, { count: 'exact' })
      .eq('user_id', userId)
      .eq('list_type', listType)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(tasks.length, tasks.length + 999)
    if (error || count === null || (data.length === 0 && tasks.length < count)) {
      return { tasks: null, error: error?.message ?? 'Could not retrieve all tasks.' }
    }
    tasks.push(...data)
    if (tasks.length >= count) return { tasks, error: null }
  }
}

async function fetchSubtasks(userId: string, listType: TodoListType) {
  const subtasks: TodoSubtask[] = []
  while (true) {
    const { data, error, count } = await supabase
      .from('todo_subtasks')
      .select('id, task_id, title, is_done, created_at, todo_tasks!inner(list_type)', { count: 'exact' })
      .eq('user_id', userId)
      .eq('todo_tasks.list_type', listType)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(subtasks.length, subtasks.length + 999)
    if (error || count === null || (data.length === 0 && subtasks.length < count)) {
      return { subtasks: null, error: error?.message ?? 'Could not retrieve all subtasks.' }
    }
    subtasks.push(...data)
    if (subtasks.length >= count) return { subtasks, error: null }
  }
}

function RatingSlider({ id, label, value, onChange }: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <Form.Group controlId={id}>
      <div className="d-flex justify-content-between align-items-center gap-2">
        <Form.Label>{label}: {value || 'TBD'}</Form.Label>
        <Button
          type="button"
          variant="link"
          size="sm"
          disabled={value === ''}
          onClick={() => onChange('')}
          aria-label={`Clear ${label.toLowerCase()} to TBD`}
        >
          Clear
        </Button>
      </div>
      <Form.Range
        min={1}
        max={5}
        step={1}
        value={value || '1'}
        aria-valuetext={value || 'TBD'}
        onPointerDown={(event) => {
          if (value === '' && event.button === 0) onChange(event.currentTarget.value)
        }}
        onKeyDown={(event) => {
          if (value === '' && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(event.key)) {
            onChange(event.currentTarget.value)
          }
        }}
        onChange={(event) => onChange(event.target.value)}
      />
    </Form.Group>
  )
}

function TodoListForUser({ userId, listType, targetTask, targetSubtask, onSuccess }: {
  userId: string
  listType: TodoListType
  targetTask: string | null
  targetSubtask: string | null
  onSuccess: (message: string) => void
}) {
  const [tasks, setTasks] = useState<TodoTask[]>([])
  const [subtasks, setSubtasks] = useState<TodoSubtask[]>([])
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(targetSubtask ? targetTask : null)
  const navigated = useRef(false)
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [pendingDoneIds, setPendingDoneIds] = useState<Set<string>>(new Set())
  const pendingCompletions = useRef(new Map<string, Promise<boolean>>())
  const [error, setError] = useState<string | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [title, setTitle] = useState('')
  const [notes, setNotes] = useState('')
  const [important, setImportant] = useState(false)
  const [fromHome, setFromHome] = useState(true)
  const [complexity, setComplexity] = useState('')
  const [priority, setPriority] = useState('')
  const [editing, setEditing] = useState<TodoTask | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editNotes, setEditNotes] = useState('')
  const [editImportant, setEditImportant] = useState(false)
  const [editFromHome, setEditFromHome] = useState(false)
  const [editComplexity, setEditComplexity] = useState('')
  const [editPriority, setEditPriority] = useState('')
  const [sortField, setSortField] = useState<TodoSortField>('manual')
  const [direction, setDirection] = useState<SortDirection>('asc')
  const [priorityFilter, setPriorityFilter] = useState<TodoRatingFilter>('all')
  const [complexityFilter, setComplexityFilter] = useState<TodoRatingFilter>('all')
  const [importantOnly, setImportantOnly] = useState(false)
  const [fromHomeOnly, setFromHomeOnly] = useState(false)
  const draggedTaskId = useRef<string | null>(null)
  const [dropHint, setDropHint] = useState<{ id: string; after: boolean } | null>(null)

  useEffect(() => {
    let active = true
    async function loadTasks() {
      const [result, subtaskResult] = await Promise.all([fetchTasks(userId, listType), fetchSubtasks(userId, listType)])
      if (!active) return
      if (result.tasks === null || subtaskResult.subtasks === null) {
        setLoadFailed(true)
        setError(`Failed to load tasks or subtasks: ${result.error ?? subtaskResult.error}`)
      } else {
        setTasks(result.tasks)
        setSubtasks(subtaskResult.subtasks)
      }
      setLoading(false)
    }
    void loadTasks()
    return () => { active = false }
  }, [userId, listType])

  useEffect(() => {
    if (loading || loadFailed || !targetTask || navigated.current) return
    const target = document.getElementById(targetSubtask ? `subtask-${targetSubtask}` : `todo-task-${targetTask}`)
    if (target) {
      navigated.current = true
      target.focus({ preventScroll: true })
      target.scrollIntoView({ block: 'center' })
    }
  }, [loading, loadFailed, targetTask, targetSubtask])

  async function addTask(event: FormEvent) {
    event.preventDefault()
    if (!title.trim()) {
      setError('Enter a task name.')
      return
    }
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await supabase.from('todo_tasks').insert({
      user_id: userId,
      list_type: listType,
      title: title.trim(),
      notes: notes.trim() || null,
      is_important: important,
      from_home: fromHome,
      complexity: complexity ? Number(complexity) : null,
      priority: priority ? Number(priority) : null,
    }).select(columns).single()
    if (saveError) {
      setError(`Failed to add task: ${saveError.message}`)
    } else {
      setTasks((current) => [...current, data])
      setTitle('')
      setNotes('')
      setImportant(false)
      setFromHome(true)
      setComplexity('')
      setPriority('')
      onSuccess('Task added.')
    }
    setSaving(false)
  }

  async function updateTask(taskId: string, changes: Partial<Pick<TodoTask, 'title' | 'notes' | 'is_important' | 'from_home' | 'complexity' | 'priority' | 'status'>>) {
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await supabase.from('todo_tasks')
      .update(changes).eq('id', taskId).eq('user_id', userId).eq('list_type', listType).select(columns).single()
    if (saveError) {
      setError(`Failed to update task: ${saveError.message}`)
      setSaving(false)
      return false
    }
    setTasks((current) => current.map((task) => task.id === taskId ? data : task))
    onSuccess('Task updated.')
    setSaving(false)
    return true
  }

  function completeTask(taskId: string) {
    if (pendingCompletions.current.has(taskId)) return
    setPendingDoneIds((current) => new Set(current).add(taskId))
    setError(null)

    async function saveCompletion() {
      let timer: ReturnType<typeof setTimeout> | undefined
      const delay = new Promise<void>((resolve) => { timer = setTimeout(resolve, completionDelayMs) })
      const { data, error: saveError } = await supabase.from('todo_tasks')
        .update({ status: 'done' }).eq('id', taskId).eq('user_id', userId).eq('list_type', listType).select(columns).single()
      if (saveError) {
        clearTimeout(timer)
        setError(`Failed to update task: ${saveError.message}`)
      } else {
        await delay
        setTasks((current) => current.map((task) => task.id === taskId ? data : task))
        onSuccess('Task completed.')
      }
      setPendingDoneIds((current) => {
        const next = new Set(current)
        next.delete(taskId)
        return next
      })
      pendingCompletions.current.delete(taskId)
      return !saveError
    }

    pendingCompletions.current.set(taskId, saveCompletion())
  }

  async function refreshParent(taskId: string) {
    const { data, error: refreshError } = await supabase.from('todo_tasks').select(columns)
      .eq('id', taskId).eq('user_id', userId).eq('list_type', listType).single()
    if (refreshError) {
      setLoadFailed(true)
      setError(`Subtask saved, but its parent could not be refreshed: ${refreshError.message}. Reload the page.`)
    } else {
      setTasks((current) => current.map((task) => task.id === taskId ? data : task))
    }
  }

  async function addSubtask(taskId: string, subtaskTitle: string) {
    const trimmed = subtaskTitle.trim()
    if (!trimmed) {
      setError('Enter a subtask name.')
      return false
    }
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await supabase.from('todo_subtasks')
      .insert({ task_id: taskId, user_id: userId, title: trimmed })
      .select('id, task_id, title, is_done, created_at').single()
    if (saveError) {
      setError(`Failed to add subtask: ${saveError.message}`)
      setSaving(false)
      return false
    }
    setSubtasks((current) => [...current, data])
    onSuccess('Subtask added.')
    await refreshParent(taskId)
    setSaving(false)
    return true
  }

  async function updateSubtask(taskId: string, subtaskId: string, changes: Partial<Pick<TodoSubtask, 'title' | 'is_done'>>) {
    if (changes.title !== undefined) {
      changes = { ...changes, title: changes.title.trim() }
      if (!changes.title) {
        setError('Enter a subtask name.')
        return false
      }
    }
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await supabase.from('todo_subtasks')
      .update(changes).eq('id', subtaskId).eq('task_id', taskId).eq('user_id', userId)
      .select('id, task_id, title, is_done, created_at').single()
    if (saveError) {
      setError(`Failed to update subtask: ${saveError.message}`)
      setSaving(false)
      return false
    }
    setSubtasks((current) => current.map((subtask) => subtask.id === subtaskId ? data : subtask))
    onSuccess('Subtask updated.')
    if (changes.is_done === false) await refreshParent(taskId)
    setSaving(false)
    return true
  }

  async function deleteSubtask(taskId: string, subtaskId: string) {
    setSaving(true)
    setError(null)
    const { error: deleteError } = await supabase.from('todo_subtasks').delete()
      .eq('id', subtaskId).eq('task_id', taskId).eq('user_id', userId).select('id').single()
    if (deleteError) {
      setError(`Failed to delete subtask: ${deleteError.message}`)
      setSaving(false)
      return false
    }
    setSubtasks((current) => current.filter((subtask) => subtask.id !== subtaskId))
    onSuccess('Subtask deleted.')
    setSaving(false)
    return true
  }

  function startEditing(task: TodoTask) {
    setEditing(task)
    setEditTitle(task.title)
    setEditNotes(task.notes ?? '')
    setEditImportant(task.is_important)
    setEditFromHome(task.from_home)
    setEditComplexity(task.complexity?.toString() ?? '')
    setEditPriority(task.priority?.toString() ?? '')
    setError(null)
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault()
    if (!editing) return
    if (!editTitle.trim()) {
      setError('Enter a task name.')
      return
    }
    const saved = await updateTask(editing.id, {
      title: editTitle.trim(),
      notes: editNotes.trim() || null,
      is_important: editImportant,
      from_home: editFromHome,
      complexity: editComplexity ? Number(editComplexity) : null,
      priority: editPriority ? Number(editPriority) : null,
    })
    if (saved) setEditing(null)
  }

  async function resetCompleted() {
    setSaving(true)
    setError(null)
    const completionResults = await Promise.all(pendingCompletions.current.values())
    if (completionResults.some((completed) => !completed)) {
      setError('A task could not be completed. Review it before resetting daily tasks.')
      setSaving(false)
      return
    }
    const { error: resetError, count } = await supabase.from('todo_tasks')
      .update({ status: 'todo' }, { count: 'exact' })
      .eq('user_id', userId)
      .eq('list_type', 'daily')
      .eq('status', 'done')
    if (resetError) {
      setError(`Failed to reset daily tasks: ${resetError.message}`)
      setSaving(false)
      return
    }

    setConfirmReset(false)
    setLoading(true)
    const [result, subtaskResult] = await Promise.all([fetchTasks(userId, listType), fetchSubtasks(userId, listType)])
    if (result.tasks === null || subtaskResult.subtasks === null) {
      setLoadFailed(true)
      setError(`Daily tasks were reset, but tasks or subtasks could not be reloaded: ${result.error ?? subtaskResult.error}`)
    } else {
      setTasks(result.tasks)
      setSubtasks(subtaskResult.subtasks)
      onSuccess(count === null ? 'Daily tasks reset.' : `Reset ${count} completed daily task${count === 1 ? '' : 's'}.`)
    }
    setLoading(false)
    setSaving(false)
  }

  async function reorderTasks(taskId: string, targetId: string, after: boolean) {
    if (saving || pendingDoneIds.size > 0) return
    const source = tasks.find((task) => task.id === taskId)
    const target = tasks.find((task) => task.id === targetId)
    if (!source || !target || taskId === targetId ||
      (source.status === 'done') !== (target.status === 'done') ||
      !sameSortValue(source, target, sortField)) return

    const currentOrder = sortTasks(tasks, 'manual', 'asc')
    const reordered = moveTask(tasks, taskId, targetId, after)
    if (reordered.every((task, index) => task.id === currentOrder[index].id)) return
    setSaving(true)
    setError(null)
    const { error: saveError } = await supabase.rpc('reorder_todo_tasks', {
      p_list_type: listType,
      p_task_ids: reordered.map((task) => task.id),
    })
    if (saveError) {
      setError(`Failed to reorder tasks: ${saveError.message}`)
    } else {
      const positions = new Map(reordered.map((task, index) => [task.id, index + 1]))
      setTasks((current) => current.map((task) => ({ ...task, manual_order: positions.get(task.id) ?? task.manual_order })))
      onSuccess('Task order saved.')
    }
    setSaving(false)
  }

  const stats = getTodoStats(tasks)
  const sortedTasks = filterTasks(sortTasks(tasks, sortField, direction), priorityFilter, complexityFilter, importantOnly, fromHomeOnly)
  const importantCount = tasks.filter((task) => task.is_important).length
  const remainingTasks = sortedTasks.filter((task) => task.status !== 'done')
  const completedTasks = sortedTasks.filter((task) => task.status === 'done')
  const subtasksByTask = new Map<string, TodoSubtask[]>()
  for (const subtask of subtasks) {
    const group = subtasksByTask.get(subtask.task_id) ?? []
    group.push(subtask)
    subtasksByTask.set(subtask.task_id, group)
  }

  function canDropOn(target: TodoTask) {
    const source = tasks.find((task) => task.id === draggedTaskId.current)
    return !saving && pendingDoneIds.size === 0 && source && source.id !== target.id &&
      (source.status === 'done') === (target.status === 'done') &&
      sameSortValue(source, target, sortField)
  }

  function renderTasks(sectionTasks: TodoTask[], emptyMessage: string) {
    if (sectionTasks.length === 0) return <p className="text-secondary mb-0">{emptyMessage}</p>
    return (
      <ListGroup>
        {sectionTasks.map((task, index) => {
          const taskSubtasks = subtasksByTask.get(task.id) ?? []
          const unfinished = taskSubtasks.filter((subtask) => !subtask.is_done).length
          const completing = pendingDoneIds.has(task.id)
          const canReorder = !saving && pendingDoneIds.size === 0
          const previous = sectionTasks[index - 1]
          const next = sectionTasks[index + 1]
          const canMoveUp = !!previous && sameSortValue(task, previous, sortField)
          const canMoveDown = !!next && sameSortValue(task, next, sortField)
          const canDrag = canReorder && (canMoveUp || canMoveDown)
          return (
          <ListGroup.Item
            key={task.id}
            id={`todo-task-${task.id}`}
            tabIndex={-1}
            className={[
              completing ? 'todo-completing' : '',
              dropHint?.id === task.id ? (dropHint.after ? 'todo-drop-after' : 'todo-drop-before') : '',
            ].filter(Boolean).join(' ')}
            onDragOver={(event) => {
              if (!canDropOn(task)) return
              event.preventDefault()
              event.dataTransfer.dropEffect = 'move'
              const bounds = event.currentTarget.getBoundingClientRect()
              const after = event.clientY >= bounds.top + bounds.height / 2
              setDropHint((current) => current?.id === task.id && current.after === after ? current : { id: task.id, after })
            }}
            onDragLeave={(event) => {
              if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDropHint(null)
            }}
            onDrop={(event) => {
              const taskId = draggedTaskId.current
              if (!canDropOn(task) || !taskId) return
              event.preventDefault()
              const bounds = event.currentTarget.getBoundingClientRect()
              const after = event.clientY >= bounds.top + bounds.height / 2
              draggedTaskId.current = null
              setDropHint(null)
              void reorderTasks(taskId, task.id, after)
            }}
          >
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
              <div className="text-break">
                <div className="d-flex flex-wrap align-items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline-secondary"
                    draggable={canDrag}
                    disabled={!canDrag}
                    aria-label={`Drag to reorder: ${task.title}`}
                    title={canDrag ? 'Drag to reorder' : !canReorder ? 'Wait until task changes are saved' : 'No other tasks with the same sort value in this section'}
                    className="todo-drag-handle"
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = 'move'
                      event.dataTransfer.setData('text/plain', task.id)
                      draggedTaskId.current = task.id
                    }}
                    onDragEnd={() => { draggedTaskId.current = null; setDropHint(null) }}
                  >
                    <span aria-hidden="true">⋮⋮</span>
                  </Button>
                  <Button type="button" size="sm" variant="outline-secondary"
                    aria-label={`Move ${task.title} up`}
                    disabled={!canReorder || !canMoveUp}
                    onClick={() => previous && void reorderTasks(task.id, previous.id, false)}>
                    ↑
                  </Button>
                  <Button type="button" size="sm" variant="outline-secondary"
                    aria-label={`Move ${task.title} down`}
                    disabled={!canReorder || !canMoveDown}
                    onClick={() => next && void reorderTasks(task.id, next.id, true)}>
                    ↓
                  </Button>
                  <strong>{task.title}</strong>
                  <Button
                    type="button"
                    size="sm"
                    variant={task.is_important ? 'warning' : 'outline-secondary'}
                    aria-label={`Important: ${task.title}`}
                    aria-pressed={task.is_important}
                    disabled={saving || completing}
                    onClick={() => void updateTask(task.id, { is_important: !task.is_important })}
                  >
                    <span aria-hidden="true">{task.is_important ? '★' : '☆'}</span> Important
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={task.from_home ? 'info' : 'outline-secondary'}
                    aria-label={`From home: ${task.title}`}
                    aria-pressed={task.from_home}
                    disabled={saving || completing}
                    onClick={() => void updateTask(task.id, { from_home: !task.from_home })}
                  >
                    From home
                  </Button>
                </div>
                {task.notes && <div className="mt-1" style={{ whiteSpace: 'pre-wrap' }}>{task.notes}</div>}
                <div className="text-secondary small">
                  Added {new Date(task.created_at).toLocaleString()} · Complexity: {task.complexity ?? 'TBD'} · Priority: {task.priority ?? 'TBD'}
                </div>
              </div>
              <div className="d-flex flex-wrap align-items-center gap-3">
                <Form.Check
                  id={`todo-in-progress-${task.id}`}
                  label="In progress"
                  aria-label={`In progress: ${task.title}`}
                  checked={task.status === 'in_progress' && !completing}
                  disabled={saving}
                  aria-disabled={completing || undefined}
                  onChange={(event) => {
                    if (!completing) void updateTask(task.id, { status: event.target.checked ? 'in_progress' : 'todo' })
                  }}
                />
                <Form.Check
                  id={`todo-done-${task.id}`}
                  label="Done"
                  aria-label={`Done: ${task.title}`}
                  checked={task.status === 'done' || completing}
                  disabled={saving || (task.status !== 'done' && unfinished > 0)}
                  aria-disabled={completing || undefined}
                  onChange={(event) => {
                    if (!completing) {
                      if (event.target.checked) completeTask(task.id)
                      else void updateTask(task.id, { status: 'todo' })
                    }
                  }}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline-secondary"
                  aria-expanded={expandedTaskId === task.id}
                  aria-controls={`subtasks-${task.id}`}
                  aria-disabled={completing || undefined}
                  onClick={() => { if (!completing) setExpandedTaskId(expandedTaskId === task.id ? null : task.id) }}
                >
                  Subtasks ({taskSubtasks.length - unfinished}/{taskSubtasks.length})
                </Button>
                <Button variant="outline-primary" disabled={saving} aria-disabled={completing || undefined} onClick={() => { if (!completing) startEditing(task) }}>Edit</Button>
              </div>
            </div>
            {unfinished > 0 && <div className="text-secondary small mt-2">Complete all subtasks before marking this task done.</div>}
            <div id={`subtasks-${task.id}`} hidden={expandedTaskId !== task.id} inert={completing || undefined}>
              {expandedTaskId === task.id && (
                <TodoSubtasks
                  taskTitle={task.title}
                  subtasks={taskSubtasks}
                  saving={saving}
                  error={error}
                  clearError={() => setError(null)}
                  addSubtask={(subtaskTitle) => addSubtask(task.id, subtaskTitle)}
                  updateSubtask={(id, changes) => updateSubtask(task.id, id, changes)}
                  deleteSubtask={(id) => deleteSubtask(task.id, id)}
                />
              )}
            </div>
          </ListGroup.Item>
          )
        })}
      </ListGroup>
    )
  }

  return (
    <div className="my-4">
      {error && !editing && !confirmReset && <Alert variant="danger" dismissible onClose={() => setError(null)}>{error}</Alert>}
      {listType === 'daily' && (
        <div className="d-flex flex-wrap align-items-center gap-3 mb-4">
          <Button variant="outline-primary" disabled={loading || loadFailed || saving || stats.done === 0} onClick={() => { setError(null); setConfirmReset(true) }}>
            Reset completed tasks
          </Button>
          <span className="text-secondary">Resets only completed daily tasks; in-progress tasks stay in progress.</span>
        </div>
      )}
      <Card className="shadow-sm border-secondary mb-4">
        <Card.Header><h2 className="h5 mb-0">Add a task</h2></Card.Header>
        <Card.Body>
          <Form onSubmit={addTask}>
            <Form.Group controlId={`${listType}-todo-title`} className="mb-3">
              <Form.Label>Task</Form.Label>
              <Form.Control autoComplete="off" value={title} onChange={(event) => setTitle(event.target.value)} required />
            </Form.Group>
            <Form.Group controlId={`${listType}-todo-notes`} className="mb-3">
              <Form.Label>Notes (optional)</Form.Label>
              <Form.Control as="textarea" rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} />
            </Form.Group>
            <Form.Check id={`${listType}-todo-important`} className="mb-3" label="Important"
              checked={important} onChange={(event) => setImportant(event.target.checked)} />
            <Form.Check id={`${listType}-todo-from-home`} className="mb-3" label="From home"
              checked={fromHome} onChange={(event) => setFromHome(event.target.checked)} />
            <Row className="g-3 align-items-end">
              <Col sm={6} md={4}>
                <RatingSlider id={`${listType}-todo-complexity`} label="Complexity" value={complexity} onChange={setComplexity} />
              </Col>
              <Col sm={6} md={4}>
                <RatingSlider id={`${listType}-todo-priority`} label="Priority" value={priority} onChange={setPriority} />
              </Col>
              <Col md={4}><Button type="submit" disabled={saving || loading || loadFailed}>Add task</Button></Col>
            </Row>
          </Form>
        </Card.Body>
      </Card>

      {!loading && !loadFailed && (
        <Card className="shadow-sm border-secondary mb-4">
          <Card.Header><h2 className="h5 mb-0">Remaining tasks: {stats.remaining}</h2></Card.Header>
          <Card.Body>
            <p>To do: {stats.todo} · In progress: {stats.inProgress}</p>
            <Row className="g-3">
              {([['Priority', stats.priority], ['Complexity', stats.complexity]] as const).map(([label, counts]) => (
                <Col md={6} key={label}>
                  <h3 className="h6">{label}</h3>
                  <div className="d-flex flex-wrap gap-3">
                    {[1, 2, 3, 4, 5].map((rating) => <span key={rating}>{rating}: {counts[rating]}</span>)}
                    <span>TBD: {counts[0]}</span>
                  </div>
                </Col>
              ))}
            </Row>
          </Card.Body>
        </Card>
      )}

      <Card className="shadow-sm border-secondary">
        <Card.Header>
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
            <h2 className="h5 mb-0">Tasks</h2>
            {!loading && !loadFailed && importantCount > 0 && (
              <span className="text-warning" role="status">{importantCount} important {importantCount === 1 ? 'task' : 'tasks'}</span>
            )}
          </div>
        </Card.Header>
        <Card.Body>
          <Row className="g-3 mb-3">
            <Col sm={6} md={3}>
              <Form.Group controlId={`${listType}-todo-sort`}>
                <Form.Label>Sort by</Form.Label>
                <Form.Select value={sortField} onChange={(event) => {
                  const field = fields.find((item) => item.value === event.target.value)
                  if (field) setSortField(field.value)
                }}>
                  {fields.map((field) => <option key={field.value} value={field.value}>{field.label}</option>)}
                </Form.Select>
              </Form.Group>
            </Col>
            <Col sm={6} md={3}>
              <Form.Group controlId={`${listType}-todo-direction`}>
                <Form.Label>Order</Form.Label>
                <Form.Select value={sortField === 'manual' ? 'asc' : direction} disabled={sortField === 'manual'} onChange={(event) => setDirection(event.target.value === 'desc' ? 'desc' : 'asc')}>
                  <option value="asc">{sortField === 'created_at' ? 'Oldest first' : 'Ascending'}</option>
                  <option value="desc">{sortField === 'created_at' ? 'Newest first' : 'Descending'}</option>
                </Form.Select>
              </Form.Group>
            </Col>
            <Col sm={6} md={3}>
              <Form.Group controlId={`${listType}-todo-priority-filter`}>
                <Form.Label>Priority</Form.Label>
                <Form.Select value={priorityFilter} onChange={(event) => {
                  if (isTodoRatingFilter(event.target.value)) setPriorityFilter(event.target.value)
                }}>
                  <option value="all">Any priority</option>
                  {[1, 2, 3, 4, 5].map((rating) => <option key={rating} value={rating}>{rating}</option>)}
                  <option value="tbd">TBD</option>
                </Form.Select>
              </Form.Group>
            </Col>
            <Col sm={6} md={3}>
              <Form.Group controlId={`${listType}-todo-complexity-filter`}>
                <Form.Label>Complexity</Form.Label>
                <Form.Select value={complexityFilter} onChange={(event) => {
                  if (isTodoRatingFilter(event.target.value)) setComplexityFilter(event.target.value)
                }}>
                  <option value="all">Any complexity</option>
                  {[1, 2, 3, 4, 5].map((rating) => <option key={rating} value={rating}>{rating}</option>)}
                  <option value="tbd">TBD</option>
                </Form.Select>
              </Form.Group>
            </Col>
          </Row>
          <Form.Check id={`${listType}-todo-important-filter`} className="mb-3" label="Only important tasks"
            checked={importantOnly} onChange={(event) => setImportantOnly(event.target.checked)} />
          <Form.Check id={`${listType}-todo-from-home-filter`} className="mb-3" label="Only tasks from home"
            checked={fromHomeOnly} onChange={(event) => setFromHomeOnly(event.target.checked)} />
          <p className="text-secondary small">
            Drag the handle or use the arrow buttons to reorder tasks. Choose Manual order to move any tasks within a section;
            other sorts allow reordering tasks with the same sort value.
          </p>
          {loading ? (
            <Spinner animation="border" role="status"><span className="visually-hidden">Loading tasks...</span></Spinner>
          ) : loadFailed ? (
            <p className="text-secondary mb-0">Tasks or subtasks could not be loaded. Reload the page to try again.</p>
          ) : (
            <>
              <section aria-labelledby={`${listType}-remaining-tasks-heading`}>
                <h3 id={`${listType}-remaining-tasks-heading`} className="h5">To do and in progress ({remainingTasks.length})</h3>
                {renderTasks(remainingTasks, importantOnly || fromHomeOnly ? 'No remaining tasks match the filters.' : 'No remaining tasks.')}
              </section>
              <section aria-labelledby={`${listType}-completed-tasks-heading`} className="mt-4">
                <h3 id={`${listType}-completed-tasks-heading`} className="h5">Done ({completedTasks.length})</h3>
                {renderTasks(completedTasks, importantOnly || fromHomeOnly ? 'No completed tasks match the filters.' : 'No completed tasks.')}
              </section>
            </>
          )}
        </Card.Body>
      </Card>

      <Modal show={confirmReset} onHide={() => { if (!saving) { setConfirmReset(false); setError(null) } }} centered>
        <Modal.Header closeButton={!saving}><Modal.Title>Reset completed daily tasks?</Modal.Title></Modal.Header>
        <Modal.Body>
          Completed daily tasks will return to To do. In-progress tasks, subtask completion, and task details will stay unchanged.
          {error && <Alert variant="danger" className="mt-3 mb-0">{error}</Alert>}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" disabled={saving} onClick={() => { setConfirmReset(false); setError(null) }}>Cancel</Button>
          <Button variant="primary" disabled={saving} onClick={() => void resetCompleted()}>
            {saving ? 'Resetting...' : 'Reset completed tasks'}
          </Button>
        </Modal.Footer>
      </Modal>

      <Modal show={editing !== null} onHide={() => { if (!saving) { setEditing(null); setError(null) } }}>
        <Form onSubmit={saveEdit}>
          <Modal.Header closeButton><Modal.Title>Edit task</Modal.Title></Modal.Header>
          <Modal.Body>
            {error && <Alert variant="danger">{error}</Alert>}
            <Form.Group controlId="edit-todo-title" className="mb-3">
              <Form.Label>Task</Form.Label>
              <Form.Control autoComplete="off" value={editTitle} onChange={(event) => setEditTitle(event.target.value)} required />
            </Form.Group>
            <Form.Group controlId="edit-todo-notes" className="mb-3">
              <Form.Label>Notes (optional)</Form.Label>
              <Form.Control as="textarea" rows={3} value={editNotes} onChange={(event) => setEditNotes(event.target.value)} />
            </Form.Group>
            <Form.Check id={`${listType}-edit-todo-important`} className="mb-3" label="Important"
              checked={editImportant} onChange={(event) => setEditImportant(event.target.checked)} />
            <Form.Check id={`${listType}-edit-todo-from-home`} className="mb-3" label="From home"
              checked={editFromHome} onChange={(event) => setEditFromHome(event.target.checked)} />
            <Row className="g-3">
              <Col sm={6}><RatingSlider id="edit-todo-complexity" label="Complexity" value={editComplexity} onChange={setEditComplexity} /></Col>
              <Col sm={6}><RatingSlider id="edit-todo-priority" label="Priority" value={editPriority} onChange={setEditPriority} /></Col>
            </Row>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" disabled={saving} onClick={() => { setEditing(null); setError(null) }}>Cancel</Button>
            <Button type="submit" disabled={saving}>Save changes</Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </div>
  )
}

function TodoList() {
  const { session } = useAuth()
  const [params] = useSearchParams()
  const initialList = params.get('list') === 'daily' ? 'daily' : 'regular'
  const targetTask = params.get('task')
  const targetSubtask = params.get('subtask')
  const [notifications, setNotifications] = useState<{ id: number; message: string }[]>([])
  const nextNotificationId = useRef(0)
  function notifySuccess(message: string) {
    const id = nextNotificationId.current++
    setNotifications((current) => [...current, { id, message }])
  }
  if (!session) return null
  return (
    <div className="my-4">
      <ToastContainer position="bottom-end" className="position-fixed p-3" style={{ zIndex: 1100 }} aria-live="polite">
        {notifications.map((notification) => (
          <Toast key={notification.id} bg="success" autohide delay={5000} role="status"
            onClose={() => setNotifications((current) => current.filter((item) => item.id !== notification.id))}>
            <Toast.Body className="text-white d-flex justify-content-between align-items-start gap-3">
              <span>{notification.message}</span>
              <button type="button" className="btn-close btn-close-white" aria-label="Dismiss notification"
                onClick={() => setNotifications((current) => current.filter((item) => item.id !== notification.id))} />
            </Toast.Body>
          </Toast>
        ))}
      </ToastContainer>
      <h1 className="mb-4 text-center">To-do list</h1>
      <Tabs key={session.user.id} defaultActiveKey={initialList} id="todo-list-tabs" mountOnEnter>
        <Tab eventKey="regular" title="Ongoing tasks">
          <TodoListForUser userId={session.user.id} listType="regular" targetTask={initialList === 'regular' ? targetTask : null}
            targetSubtask={initialList === 'regular' ? targetSubtask : null} onSuccess={notifySuccess} />
        </Tab>
        <Tab eventKey="daily" title="Daily tasks">
          <TodoListForUser userId={session.user.id} listType="daily" targetTask={initialList === 'daily' ? targetTask : null}
            targetSubtask={initialList === 'daily' ? targetSubtask : null} onSuccess={notifySuccess} />
        </Tab>
      </Tabs>
    </div>
  )
}

export default TodoList
