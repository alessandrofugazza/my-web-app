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
import { useAuth } from '../AuthContext'
import { supabase } from '../supabase'
import { sortTasks } from './todoSort'
import type { SortDirection, TodoSortField, TodoStatus, TodoTask } from './todoSort'

const fields = [
  { value: 'created_at', label: 'Added date' },
  { value: 'title', label: 'Task' },
  { value: 'notes', label: 'Notes' },
  { value: 'complexity', label: 'Complexity' },
  { value: 'priority', label: 'Priority' },
  { value: 'status', label: 'Status' },
] satisfies { value: TodoSortField; label: string }[]

const statuses = [
  { value: 'todo', label: 'To do' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'done', label: 'Done' },
] satisfies { value: TodoStatus; label: string }[]

const columns = 'id, title, notes, complexity, priority, status, created_at'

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

function TodoListForUser({ userId }: { userId: string }) {
  const [tasks, setTasks] = useState<TodoTask[]>([])
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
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
      const { data, error: loadError } = await supabase
        .from('todo_tasks').select(columns).eq('user_id', userId)
      if (!active) return
      if (loadError) {
        setLoadFailed(true)
        setError(`Failed to load tasks: ${loadError.message}`)
      } else setTasks(data)
      setLoading(false)
    }
    void loadTasks()
    return () => { active = false }
  }, [userId])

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
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await supabase.from('todo_tasks')
      .update(changes).eq('id', taskId).eq('user_id', userId).select(columns).single()
    if (saveError) {
      setError(`Failed to update task: ${saveError.message}`)
      setSaving(false)
      return false
    }
    setTasks((current) => current.map((task) => task.id === taskId ? data : task))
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

  return (
    <div className="my-4">
      <h1 className="mb-4 text-center">To-do list</h1>
      {error && !editing && <Alert variant="danger" dismissible onClose={() => setError(null)}>{error}</Alert>}
      <Card className="shadow-sm border-secondary mb-4">
        <Card.Header><h2 className="h5 mb-0">Add a task</h2></Card.Header>
        <Card.Body>
          <Form onSubmit={addTask}>
            <Form.Group controlId="todo-title" className="mb-3">
              <Form.Label>Task</Form.Label>
              <Form.Control value={title} onChange={(event) => setTitle(event.target.value)} required />
            </Form.Group>
            <Form.Group controlId="todo-notes" className="mb-3">
              <Form.Label>Notes (optional)</Form.Label>
              <Form.Control as="textarea" rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} />
            </Form.Group>
            <Row className="g-3 align-items-end">
              <Col sm={6} md={4}>
                <RatingSlider id="todo-complexity" label="Complexity" value={complexity} onChange={setComplexity} />
              </Col>
              <Col sm={6} md={4}>
                <RatingSlider id="todo-priority" label="Priority" value={priority} onChange={setPriority} />
              </Col>
              <Col md={4}><Button type="submit" disabled={saving || loading || loadFailed}>Add task</Button></Col>
            </Row>
          </Form>
        </Card.Body>
      </Card>

      <Card className="shadow-sm border-secondary">
        <Card.Header><h2 className="h5 mb-0">Tasks</h2></Card.Header>
        <Card.Body>
          <Row className="g-3 mb-3">
            <Col sm={6} md={4}>
              <Form.Group controlId="todo-sort">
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
              <Form.Group controlId="todo-direction">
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
          ) : tasks.length === 0 ? (
            <p className="text-secondary mb-0">No tasks yet.</p>
          ) : (
            <ListGroup>
              {sortTasks(tasks, sortField, direction).map((task) => (
                <ListGroup.Item key={task.id}>
                  <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
                    <div className="text-break">
                      <strong>{task.title}</strong>
                      {task.notes && <div className="mt-1" style={{ whiteSpace: 'pre-wrap' }}>{task.notes}</div>}
                      <div className="text-secondary small">
                        Added {new Date(task.created_at).toLocaleString()} · Complexity: {task.complexity ?? 'TBD'} · Priority: {task.priority ?? 'TBD'}
                      </div>
                    </div>
                    <div className="d-flex align-items-center gap-2">
                      <Form.Select
                        aria-label={`Status for ${task.title}`}
                        value={task.status}
                        disabled={saving}
                        onChange={(event) => {
                          const status = statuses.find((item) => item.value === event.target.value)
                          if (status) void updateTask(task.id, { status: status.value })
                        }}
                      >
                        {statuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
                      </Form.Select>
                      <Button variant="outline-primary" disabled={saving} onClick={() => startEditing(task)}>Edit</Button>
                    </div>
                  </div>
                </ListGroup.Item>
              ))}
            </ListGroup>
          )}
        </Card.Body>
      </Card>

      <Modal show={editing !== null} onHide={() => { if (!saving) { setEditing(null); setError(null) } }}>
        <Form onSubmit={saveEdit}>
          <Modal.Header closeButton><Modal.Title>Edit task</Modal.Title></Modal.Header>
          <Modal.Body>
            {error && <Alert variant="danger">{error}</Alert>}
            <Form.Group controlId="edit-todo-title" className="mb-3">
              <Form.Label>Task</Form.Label>
              <Form.Control value={editTitle} onChange={(event) => setEditTitle(event.target.value)} required />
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
  return session ? <TodoListForUser key={session.user.id} userId={session.user.id} /> : null
}

export default TodoList
