import { useEffect, useState } from 'react'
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
import { useAuth } from '../AuthContext'
import { supabase } from '../supabase'
import { sortTasks } from './todoSort'
import { getTodoStats } from './todoStats'
import type { SortDirection, TodoSortField, TodoTask } from './todoSort'

const fields = [
  { value: 'created_at', label: 'Added date' },
  { value: 'title', label: 'Task' },
  { value: 'notes', label: 'Notes' },
  { value: 'complexity', label: 'Complexity' },
  { value: 'priority', label: 'Priority' },
  { value: 'status', label: 'Status' },
] satisfies { value: TodoSortField; label: string }[]

const columns = 'id, title, notes, complexity, priority, status, created_at'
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

function TodoListForUser({ userId, listType }: { userId: string; listType: TodoListType }) {
  const [tasks, setTasks] = useState<TodoTask[]>([])
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [pendingDoneId, setPendingDoneId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [title, setTitle] = useState('')
  const [notes, setNotes] = useState('')
  const [complexity, setComplexity] = useState('')
  const [priority, setPriority] = useState('')
  const [editing, setEditing] = useState<TodoTask | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editNotes, setEditNotes] = useState('')
  const [editComplexity, setEditComplexity] = useState('')
  const [editPriority, setEditPriority] = useState('')
  const [sortField, setSortField] = useState<TodoSortField>('created_at')
  const [direction, setDirection] = useState<SortDirection>('asc')

  useEffect(() => {
    let active = true
    async function loadTasks() {
      const result = await fetchTasks(userId, listType)
      if (!active) return
      if (result.tasks === null) {
        setLoadFailed(true)
        setError(`Failed to load tasks: ${result.error}`)
      } else {
        setTasks(result.tasks)
      }
      setLoading(false)
    }
    void loadTasks()
    return () => { active = false }
  }, [userId, listType])

  async function addTask(event: FormEvent) {
    event.preventDefault()
    if (!title.trim()) {
      setError('Enter a task name.')
      return
    }
    setSaving(true)
    setError(null)
    setSuccess(null)
    const { data, error: saveError } = await supabase.from('todo_tasks').insert({
      user_id: userId,
      list_type: listType,
      title: title.trim(),
      notes: notes.trim() || null,
      complexity: complexity ? Number(complexity) : null,
      priority: priority ? Number(priority) : null,
    }).select(columns).single()
    if (saveError) {
      setError(`Failed to add task: ${saveError.message}`)
    } else {
      setTasks((current) => [...current, data])
      setTitle('')
      setNotes('')
      setComplexity('')
      setPriority('')
    }
    setSaving(false)
  }

  async function updateTask(taskId: string, changes: Partial<Pick<TodoTask, 'title' | 'notes' | 'complexity' | 'priority' | 'status'>>) {
    const completing = changes.status === 'done'
    let completionTimer: ReturnType<typeof setTimeout> | undefined
    const completionDelay = completing
      ? new Promise<void>((resolve) => { completionTimer = setTimeout(resolve, completionDelayMs) })
      : null
    if (completing) setPendingDoneId(taskId)
    setSaving(true)
    setError(null)
    setSuccess(null)
    const { data, error: saveError } = await supabase.from('todo_tasks')
      .update(changes).eq('id', taskId).eq('user_id', userId).eq('list_type', listType).select(columns).single()
    if (saveError) {
      clearTimeout(completionTimer)
      if (completing) setPendingDoneId(null)
      setError(`Failed to update task: ${saveError.message}`)
      setSaving(false)
      return false
    }
    if (completionDelay) await completionDelay
    setTasks((current) => current.map((task) => task.id === taskId ? data : task))
    if (completing) setPendingDoneId(null)
    setSaving(false)
    return true
  }

  function startEditing(task: TodoTask) {
    setEditing(task)
    setEditTitle(task.title)
    setEditNotes(task.notes ?? '')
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
      complexity: editComplexity ? Number(editComplexity) : null,
      priority: editPriority ? Number(editPriority) : null,
    })
    if (saved) setEditing(null)
  }

  async function resetCompleted() {
    setSaving(true)
    setError(null)
    setSuccess(null)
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
    const result = await fetchTasks(userId, listType)
    if (result.tasks === null) {
      setLoadFailed(true)
      setError(`Daily tasks were reset, but could not be reloaded: ${result.error}`)
    } else {
      setTasks(result.tasks)
      setSuccess(count === null ? 'Daily tasks reset.' : `Reset ${count} completed daily task${count === 1 ? '' : 's'}.`)
    }
    setLoading(false)
    setSaving(false)
  }

  const stats = getTodoStats(tasks)
  const sortedTasks = sortTasks(tasks, sortField, direction)
  const remainingTasks = sortedTasks.filter((task) => task.status !== 'done')
  const completedTasks = sortedTasks.filter((task) => task.status === 'done')

  function renderTasks(sectionTasks: TodoTask[], emptyMessage: string) {
    if (sectionTasks.length === 0) return <p className="text-secondary mb-0">{emptyMessage}</p>
    return (
      <ListGroup>
        {sectionTasks.map((task) => (
          <ListGroup.Item key={task.id} className={pendingDoneId === task.id ? 'todo-completing' : undefined}>
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
              <div className="text-break">
                <strong>{task.title}</strong>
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
                  checked={task.status === 'in_progress' && pendingDoneId !== task.id}
                  disabled={saving}
                  onChange={(event) => void updateTask(task.id, { status: event.target.checked ? 'in_progress' : 'todo' })}
                />
                <Form.Check
                  id={`todo-done-${task.id}`}
                  label="Done"
                  aria-label={`Done: ${task.title}`}
                  checked={task.status === 'done' || pendingDoneId === task.id}
                  disabled={saving}
                  onChange={(event) => void updateTask(task.id, { status: event.target.checked ? 'done' : 'todo' })}
                />
                <Button variant="outline-primary" disabled={saving} onClick={() => startEditing(task)}>Edit</Button>
              </div>
            </div>
          </ListGroup.Item>
        ))}
      </ListGroup>
    )
  }

  return (
    <div className="my-4">
      {error && !editing && !confirmReset && <Alert variant="danger" dismissible onClose={() => setError(null)}>{error}</Alert>}
      {success && <Alert variant="success" dismissible onClose={() => setSuccess(null)}>{success}</Alert>}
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
        <Card.Header><h2 className="h5 mb-0">Tasks</h2></Card.Header>
        <Card.Body>
          <Row className="g-3 mb-3">
            <Col sm={6} md={4}>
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
            <Col sm={6} md={4}>
              <Form.Group controlId={`${listType}-todo-direction`}>
                <Form.Label>Order</Form.Label>
                <Form.Select value={direction} onChange={(event) => setDirection(event.target.value === 'desc' ? 'desc' : 'asc')}>
                  <option value="asc">{sortField === 'created_at' ? 'Oldest first' : 'Ascending'}</option>
                  <option value="desc">{sortField === 'created_at' ? 'Newest first' : 'Descending'}</option>
                </Form.Select>
              </Form.Group>
            </Col>
          </Row>
          {loading ? (
            <Spinner animation="border" role="status"><span className="visually-hidden">Loading tasks...</span></Spinner>
          ) : loadFailed ? (
            <p className="text-secondary mb-0">Tasks could not be loaded. Reload the page to try again.</p>
          ) : (
            <>
              <section aria-labelledby={`${listType}-remaining-tasks-heading`}>
                <h3 id={`${listType}-remaining-tasks-heading`} className="h5">To do and in progress ({stats.remaining})</h3>
                {renderTasks(remainingTasks, 'No remaining tasks.')}
              </section>
              <section aria-labelledby={`${listType}-completed-tasks-heading`} className="mt-4">
                <h3 id={`${listType}-completed-tasks-heading`} className="h5">Done ({stats.done})</h3>
                {renderTasks(completedTasks, 'No completed tasks.')}
              </section>
            </>
          )}
        </Card.Body>
      </Card>

      <Modal show={confirmReset} onHide={() => { if (!saving) { setConfirmReset(false); setError(null) } }} centered>
        <Modal.Header closeButton={!saving}><Modal.Title>Reset completed daily tasks?</Modal.Title></Modal.Header>
        <Modal.Body>
          Completed daily tasks will return to To do. In-progress tasks and task details will stay unchanged.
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
  if (!session) return null
  return (
    <div className="my-4">
      <h1 className="mb-4 text-center">To-do list</h1>
      <Tabs key={session.user.id} defaultActiveKey="regular" id="todo-list-tabs" mountOnEnter>
        <Tab eventKey="regular" title="Ongoing tasks">
          <TodoListForUser userId={session.user.id} listType="regular" />
        </Tab>
        <Tab eventKey="daily" title="Daily tasks">
          <TodoListForUser userId={session.user.id} listType="daily" />
        </Tab>
      </Tabs>
    </div>
  )
}

export default TodoList
