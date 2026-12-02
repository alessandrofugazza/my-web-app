import { useState } from 'react'
import type { FormEvent } from 'react'
import Button from 'react-bootstrap/Button'
import Form from 'react-bootstrap/Form'
import ListGroup from 'react-bootstrap/ListGroup'
import ConfirmDeleteModal from '../components/ConfirmDeleteModal'

export interface TodoSubtask {
  id: string
  task_id: string
  title: string
  is_done: boolean
  created_at: string
}

interface TodoSubtasksProps {
  taskTitle: string
  subtasks: TodoSubtask[]
  saving: boolean
  error: string | null
  clearError: () => void
  addSubtask: (title: string) => Promise<boolean>
  updateSubtask: (id: string, changes: Partial<Pick<TodoSubtask, 'title' | 'is_done'>>) => Promise<boolean>
  deleteSubtask: (id: string) => Promise<boolean>
}

function TodoSubtasks({ taskTitle, subtasks, saving, error, clearError, addSubtask, updateSubtask, deleteSubtask }: TodoSubtasksProps) {
  const [title, setTitle] = useState('')
  const [editing, setEditing] = useState<TodoSubtask | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [deleting, setDeleting] = useState<TodoSubtask | null>(null)

  async function handleAdd(event: FormEvent) {
    event.preventDefault()
    if (await addSubtask(title)) setTitle('')
  }

  async function handleEdit(event: FormEvent) {
    event.preventDefault()
    if (editing && await updateSubtask(editing.id, { title: editTitle })) setEditing(null)
  }

  return (
    <div className="mt-3">
      {subtasks.length > 0 && (
        <ListGroup className="mb-3">
          {subtasks.map((subtask) => (
            <ListGroup.Item key={subtask.id}>
              {editing?.id === subtask.id ? (
                <Form onSubmit={handleEdit} className="d-flex flex-wrap gap-2">
                  <Form.Control aria-label={`Edit subtask for ${taskTitle}`} value={editTitle} onChange={(event) => setEditTitle(event.target.value)} required />
                  <Button type="submit" size="sm" disabled={saving}>Save</Button>
                  <Button type="button" size="sm" variant="outline-secondary" disabled={saving} onClick={() => setEditing(null)}>Cancel</Button>
                </Form>
              ) : (
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                  <Form.Check
                    id={`subtask-${subtask.id}`}
                    label={subtask.title}
                    aria-label={`${subtask.title} for ${taskTitle}`}
                    checked={subtask.is_done}
                    disabled={saving}
                    onChange={(event) => void updateSubtask(subtask.id, { is_done: event.target.checked })}
                  />
                  <div className="d-flex gap-2">
                    <Button size="sm" variant="outline-primary" disabled={saving} onClick={() => { setEditing(subtask); setEditTitle(subtask.title); clearError() }}>Edit</Button>
                    <Button size="sm" variant="outline-danger" disabled={saving} onClick={() => { setDeleting(subtask); clearError() }}>Delete</Button>
                  </div>
                </div>
              )}
            </ListGroup.Item>
          ))}
        </ListGroup>
      )}
      <Form onSubmit={handleAdd} className="d-flex gap-2">
        <Form.Control aria-label={`New subtask for ${taskTitle}`} autoComplete="off" placeholder="New subtask" value={title} onChange={(event) => setTitle(event.target.value)} required />
        <Button type="submit" disabled={saving}>Add</Button>
      </Form>
      <ConfirmDeleteModal
        show={deleting !== null}
        message={`Delete subtask "${deleting?.title ?? ''}"?`}
        error={error}
        busy={saving}
        onCancel={() => { setDeleting(null); clearError() }}
        onConfirm={() => {
          if (deleting) void deleteSubtask(deleting.id).then((deleted) => { if (deleted) setDeleting(null) })
        }}
      />
    </div>
  )
}

export default TodoSubtasks
