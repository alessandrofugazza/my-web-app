import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import Alert from 'react-bootstrap/Alert'
import Button from 'react-bootstrap/Button'
import Card from 'react-bootstrap/Card'
import Collapse from 'react-bootstrap/Collapse'
import Col from 'react-bootstrap/Col'
import Form from 'react-bootstrap/Form'
import ListGroup from 'react-bootstrap/ListGroup'
import Row from 'react-bootstrap/Row'
import Spinner from 'react-bootstrap/Spinner'
import ConfirmDeleteModal from '../components/ConfirmDeleteModal'
import type { LabelKind, TopicLabel, useTopicLabels } from './useTopicLabels'

export default function TopicLabelManager({ labels, onDirtyChange }: {
  labels: ReturnType<typeof useTopicLabels>
  onDirtyChange: (dirty: boolean) => void
}) {
  const [open, setOpen] = useState(false)
  const [drafts, setDrafts] = useState<Record<LabelKind, string>>({ category: '', tag: '' })
  const [editing, setEditing] = useState<{ kind: LabelKind; label: TopicLabel } | null>(null)
  const [editName, setEditName] = useState('')
  const [pendingDelete, setPendingDelete] = useState<{ kind: LabelKind; label: TopicLabel } | null>(null)
  const dirty = Object.values(drafts).some((value) => value.length > 0) || (editing !== null && editName !== editing.label.name)
  useEffect(() => { onDirtyChange(dirty) }, [dirty, onDirtyChange])

  async function add(event: FormEvent, kind: LabelKind) {
    event.preventDefault()
    const result = await labels.mutate(kind, 'add', drafts[kind])
    if (result.label) setDrafts((current) => ({ ...current, [kind]: '' }))
  }

  return (
    <Card className="shadow-sm border-secondary mb-4">
      <Card.Header className="d-flex flex-wrap justify-content-between align-items-center gap-2">
        <h2 className="h5 mb-0">Manage categories and tags</h2>
        <Button size="sm" variant="outline-secondary" aria-expanded={open} aria-controls="topic-label-management"
          onClick={() => setOpen(!open)}>{open ? 'Collapse' : 'Expand'}</Button>
      </Card.Header>
      {labels.loadError && <Card.Body><Alert variant="danger" className="mb-0">{labels.loadError} Reload the page to try again.</Alert></Card.Body>}
      <Collapse in={open}>
        <div id="topic-label-management">
          <Card.Body>
            {labels.loading ? <Spinner animation="border" role="status"><span className="visually-hidden">Loading categories and tags...</span></Spinner> : !labels.loadError && (
              <>
                {labels.error && !pendingDelete && <Alert variant="danger" dismissible onClose={() => labels.setError(null)}>{labels.error}</Alert>}
                <Row className="g-3">
                  {(['category', 'tag'] as const).map((kind) => {
                    const items = kind === 'category' ? labels.categories : labels.tags
                    const title = kind === 'category' ? 'Categories' : 'Tags'
                    return (
                      <Col md={6} key={kind}>
                        <h3 className="h6">{title}</h3>
                        <Form onSubmit={(event) => void add(event, kind)} className="mb-3">
                          <Form.Group controlId={`new-topic-${kind}`}>
                            <Form.Label>New {kind}</Form.Label>
                            <Form.Control value={drafts[kind]} maxLength={200} disabled={labels.saving}
                              onChange={(event) => setDrafts((current) => ({ ...current, [kind]: event.target.value }))} />
                          </Form.Group>
                          <Button type="submit" size="sm" className="mt-2" disabled={labels.saving}>Add {kind}</Button>
                        </Form>
                        {items.length === 0 ? <p className="text-secondary">No {title.toLowerCase()} yet.</p> : (
                          <ListGroup>
                            {items.map((item) => (
                              <ListGroup.Item key={item.id}>
                                {editing?.kind === kind && editing.label.id === item.id ? (
                                  <Form onSubmit={(event) => {
                                    event.preventDefault()
                                    void labels.mutate(kind, 'edit', editName, item).then((result) => { if (result.label) setEditing(null) })
                                  }}>
                                    <Form.Label htmlFor={`edit-label-${item.id}`}>Name</Form.Label>
                                    <Form.Control id={`edit-label-${item.id}`} value={editName} maxLength={200} disabled={labels.saving}
                                      onChange={(event) => setEditName(event.target.value)} />
                                    <div className="d-flex gap-2 mt-2">
                                      <Button size="sm" type="submit" disabled={labels.saving}>Save</Button>
                                      <Button size="sm" variant="outline-secondary" disabled={labels.saving} onClick={() => setEditing(null)}>Cancel</Button>
                                    </div>
                                  </Form>
                                ) : (
                                  <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                                    <span className="text-break">{item.name}</span>
                                    <div className="d-flex gap-2">
                                      <Button size="sm" variant="outline-primary" disabled={labels.saving || editing !== null}
                                        aria-label={`Edit ${kind}: ${item.name}`}
                                        onClick={() => { labels.setError(null); setEditing({ kind, label: item }); setEditName(item.name) }}>Edit</Button>
                                      <Button size="sm" variant="outline-danger" disabled={labels.saving || editing !== null}
                                        aria-label={`Delete ${kind}: ${item.name}`}
                                        onClick={() => { labels.setError(null); setPendingDelete({ kind, label: item }) }}>Delete</Button>
                                    </div>
                                  </div>
                                )}
                              </ListGroup.Item>
                            ))}
                          </ListGroup>
                        )}
                      </Col>
                    )
                  })}
                </Row>
              </>
            )}
          </Card.Body>
        </div>
      </Collapse>
      <ConfirmDeleteModal show={pendingDelete !== null}
        message={`Delete ${pendingDelete?.kind ?? 'item'} "${pendingDelete?.label.name ?? ''}"? Assigned items cannot be deleted.`}
        error={labels.error} busy={labels.saving || labels.loading} onCancel={() => { setPendingDelete(null); labels.setError(null) }}
        onConfirm={() => {
          if (pendingDelete) void labels.mutate(pendingDelete.kind, 'delete', '', pendingDelete.label)
            .then((result) => { if (result.label) setPendingDelete(null) })
        }} />
    </Card>
  )
}
