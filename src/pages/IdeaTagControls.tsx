import { useState } from 'react'
import Button from 'react-bootstrap/Button'
import Form from 'react-bootstrap/Form'
import InputGroup from 'react-bootstrap/InputGroup'
import ListGroup from 'react-bootstrap/ListGroup'
import ConfirmDeleteModal from '../components/ConfirmDeleteModal'
import type { IdeaTag, useIdeaTags } from './useIdeaTags'

export function IdeaTagFields({ id, tags, selected, newName, disabled, onChange, onNameChange, onCreate }: {
  id: string
  tags: IdeaTag[]
  selected: string[]
  newName: string
  disabled: boolean
  onChange: (ids: string[]) => void
  onNameChange: (name: string) => void
  onCreate: () => void
}) {
  const missing = selected.filter((tagId) => !tags.some((tag) => tag.id === tagId))
  const available = [...tags, ...missing.map((tagId) => ({ id: tagId, name: `Unavailable tag (${tagId})` }))]
  return <fieldset disabled={disabled} className="mt-3">
    <legend className="fs-6">Tags (optional)</legend>
    {available.length === 0 ? <p className="text-secondary">No tags yet.</p> : available.map((tag) =>
      <Form.Check key={tag.id} id={`${id}-tag-${tag.id}`} label={tag.name} checked={selected.includes(tag.id)}
        onChange={(event) => onChange(event.target.checked ? [...selected, tag.id] : selected.filter((tagId) => tagId !== tag.id))} />)}
    <Form.Group controlId={`${id}-new-tag`} className="mt-2">
      <Form.Label>New tag</Form.Label>
      <InputGroup>
        <Form.Control maxLength={200} value={newName} onChange={(event) => onNameChange(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); onCreate() } }} />
        <Button type="button" variant="outline-primary" onClick={onCreate}>Add tag</Button>
      </InputGroup>
    </Form.Group>
  </fieldset>
}

export function IdeaTagManager({ labels, disabled, onDeleted }: {
  labels: ReturnType<typeof useIdeaTags>
  disabled: boolean
  onDeleted: (id: string) => void
}) {
  const [editing, setEditing] = useState<IdeaTag | null>(null)
  const [name, setName] = useState('')
  const [pendingDelete, setPendingDelete] = useState<IdeaTag | null>(null)
  return <>
    <details className="mb-3">
      <summary>Manage idea tags</summary>
      {labels.tags.length === 0 ? <p className="text-secondary mt-2">No tags yet.</p> : <ListGroup className="mt-2">
        {labels.tags.map((tag) => <ListGroup.Item key={tag.id}>
          {editing?.id === tag.id ? <Form onSubmit={(event) => {
            event.preventDefault()
            void labels.mutate('edit', name, tag).then((result) => { if (result) setEditing(null) })
          }}>
            <Form.Label htmlFor={`edit-idea-tag-${tag.id}`}>Tag name</Form.Label>
            <Form.Control id={`edit-idea-tag-${tag.id}`} value={name} maxLength={200} disabled={disabled || labels.saving}
              onChange={(event) => setName(event.target.value)} />
            <div className="d-flex gap-2 mt-2">
              <Button size="sm" type="submit" disabled={disabled || labels.saving}>Save</Button>
              <Button size="sm" type="button" variant="outline-secondary" disabled={disabled || labels.saving}
                onClick={() => setEditing(null)}>Cancel</Button>
            </div>
          </Form> : <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
            <span className="text-break">{tag.name}</span>
            <div className="d-flex gap-2">
              <Button size="sm" variant="outline-primary" disabled={disabled || labels.saving || editing !== null}
                aria-label={`Edit idea tag: ${tag.name}`} onClick={() => { labels.setError(null); setEditing(tag); setName(tag.name) }}>Edit</Button>
              <Button size="sm" variant="outline-danger" disabled={disabled || labels.saving || editing !== null}
                aria-label={`Delete idea tag: ${tag.name}`} onClick={() => { labels.setError(null); setPendingDelete(tag) }}>Delete</Button>
            </div>
          </div>}
        </ListGroup.Item>)}
      </ListGroup>}
    </details>
    <ConfirmDeleteModal show={pendingDelete !== null}
      message={`Delete tag "${pendingDelete?.name ?? ''}"? Remove it from all ideas first.`}
      error={labels.error} busy={labels.saving} onCancel={() => { setPendingDelete(null); labels.setError(null) }}
      onConfirm={() => {
        if (pendingDelete) void labels.mutate('delete', '', pendingDelete).then((result) => {
          if (result) { onDeleted(result.id); setPendingDelete(null) }
        })
      }} />
  </>
}
