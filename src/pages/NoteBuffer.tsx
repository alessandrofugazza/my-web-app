import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import Alert from 'react-bootstrap/Alert'
import Button from 'react-bootstrap/Button'
import Card from 'react-bootstrap/Card'
import Collapse from 'react-bootstrap/Collapse'
import Form from 'react-bootstrap/Form'
import ListGroup from 'react-bootstrap/ListGroup'
import Spinner from 'react-bootstrap/Spinner'
import ConfirmDeleteModal from '../components/ConfirmDeleteModal'
import { supabase } from '../supabase'
import type { NoteTopic } from './noteTopics'

interface BufferNote {
  id: string
  topic_id: string | null
  content: string
  revision: string
  created_at: string
  resource_comment: string | null
  resource_relevance: number | null
  resource_link: string | null
}

const columns = 'id, topic_id, content, revision, created_at, resource_comment, resource_relevance, resource_link'

export default function NoteBuffer({ userId, topics, topicsAvailable, revision, workspaceDirty, workspaceBusy, onDirtyChange, onBusyChange, onSorted, onSuccess }: {
  userId: string
  topics: NoteTopic[]
  topicsAvailable: boolean
  revision: number
  workspaceDirty: boolean
  workspaceBusy: boolean
  onDirtyChange: (dirty: boolean) => void
  onBusyChange: (busy: boolean) => void
  onSorted: (topicId: string) => void
  onSuccess: (message: string) => void
}) {
  const [notes, setNotes] = useState<BufferNote[]>([])
  const [loadedRevision, setLoadedRevision] = useState<number | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState<BufferNote | null>(null)
  const [editText, setEditText] = useState('')
  const [pendingDelete, setPendingDelete] = useState<BufferNote | null>(null)
  const [saving, setSaving] = useState(false)
  const [destinations, setDestinations] = useState<Record<string, { topicId: string; section: string }>>({})

  useEffect(() => { onDirtyChange(draft.length > 0 || (editing !== null && editText !== editing.content)) }, [draft, editing, editText, onDirtyChange])
  useEffect(() => { onBusyChange(saving) }, [saving, onBusyChange])

  useEffect(() => {
    let active = true
    async function load() {
      const all: BufferNote[] = []
      while (true) {
        const { data, error: loadError, count } = await supabase.from('windows_topic_entries')
          .select(columns, { count: 'exact' }).eq('user_id', userId).eq('section', 'buffer')
          .order('created_at', { ascending: false }).order('id', { ascending: false })
          .range(all.length, all.length + 999).overrideTypes<BufferNote[], { merge: false }>()
        if (!active) return
        if (loadError || count === null || (data.length === 0 && all.length < count)) {
          setLoadError(`Could not load notes buffer: ${loadError?.message ?? 'Could not retrieve all notes.'}`)
          setLoadedRevision(revision)
          return
        }
        all.push(...data)
        if (all.length >= count) break
      }
      setNotes(all)
      setLoadError(null)
      setLoadedRevision(revision)
    }
    void load()
    return () => { active = false }
  }, [userId, revision])

  async function addNote(event: FormEvent) {
    event.preventDefault()
    if (!draft.trim()) { setError('Enter a note before adding it.'); return }
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await supabase.from('windows_topic_entries')
      .insert({ user_id: userId, topic_id: null, section: 'buffer', content: draft.trim() })
      .select(columns).single().overrideTypes<BufferNote, { merge: false }>()
    if (saveError) setError(`Could not add note: ${saveError.message}`)
    else { setNotes((current) => [data, ...current]); setDraft(''); onSuccess('Note added to buffer.') }
    setSaving(false)
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault()
    if (!editing) return
    if (!editText.trim()) { setError('Note text cannot be empty.'); return }
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await supabase.from('windows_topic_entries')
      .update({ content: editText.trim() }).eq('id', editing.id).eq('user_id', userId)
      .eq('section', 'buffer').eq('revision', editing.revision).select(columns)
      .maybeSingle().overrideTypes<BufferNote | null, { merge: false }>()
    if (saveError) setError(`Could not save note: ${saveError.message}`)
    else if (!data) setError('This note changed or was removed elsewhere. Reload the page before trying again.')
    else {
      setNotes((current) => current.map((note) => note.id === data.id ? data : note))
      setEditing(null)
      onSuccess('Buffer note saved.')
    }
    setSaving(false)
  }

  async function deleteNote() {
    if (!pendingDelete) return
    setSaving(true)
    setError(null)
    const { data, error: deleteError } = await supabase.from('windows_topic_entries').delete()
      .eq('id', pendingDelete.id).eq('user_id', userId).eq('section', 'buffer')
      .eq('revision', pendingDelete.revision).select('id').maybeSingle()
    if (deleteError) setError(`Could not delete note: ${deleteError.message}`)
    else if (!data) setError('This note changed or was removed elsewhere. Reload the page before trying again.')
    else {
      setNotes((current) => current.filter((note) => note.id !== pendingDelete.id))
      setPendingDelete(null)
      onSuccess('Buffer note deleted.')
    }
    setSaving(false)
  }

  async function sortNote(note: BufferNote, topicId: string, section: string) {
    if (!topics.some(({ topic }) => topic.id === topicId)) { setError('Choose an available topic.'); return }
    setSaving(true)
    setError(null)
    const { error: sortError } = await supabase.rpc('website_sort_buffer_note', {
      p_entry_id: note.id, p_revision: note.revision, p_topic_id: topicId, p_destination: section,
    })
    if (sortError) setError(`Could not sort note: ${sortError.message}`)
    else {
      setNotes((current) => current.filter((item) => item.id !== note.id))
      onSorted(topicId)
      onSuccess('Note sorted successfully.')
    }
    setSaving(false)
  }

  const loading = loadedRevision !== revision
  return (
    <Card className="shadow-sm border-secondary mb-4">
      <Card.Header>
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
          <h2 className="h5 mb-0">Notes buffer</h2>
          <div className="d-flex align-items-center gap-3">
            {!loading && !loadError && notes.length > 0 && <span className="text-warning" role="status">{notes.length} {notes.length === 1 ? 'note' : 'notes'} to sort</span>}
            <Button size="sm" variant="outline-secondary" aria-expanded={open} aria-controls="notes-buffer-content"
              onClick={() => setOpen(!open)}>{open ? 'Collapse' : 'Expand'}</Button>
          </div>
        </div>
      </Card.Header>
      {loading && <Card.Body><Spinner animation="border" size="sm" role="status"><span className="visually-hidden">Loading notes buffer...</span></Spinner></Card.Body>}
      {loadError && <Card.Body><Alert variant="danger" className="mb-0">{loadError} Reload the page to try again.</Alert></Card.Body>}
      <Collapse in={open}>
        <div id="notes-buffer-content">
          {!loading && !loadError && (
            <Card.Body>
              {error && !pendingDelete && <Alert variant="danger" dismissible onClose={() => setError(null)}>{error}</Alert>}
              <Form onSubmit={(event) => void addNote(event)} className="mb-3">
                <Form.Group controlId="buffer-new-note">
                  <Form.Label>Capture a note to sort later</Form.Label>
                  <Form.Control as="textarea" rows={2} value={draft} disabled={saving}
                    onChange={(event) => setDraft(event.target.value)} />
                </Form.Group>
                <Button className="mt-2" type="submit" disabled={saving}>Add note</Button>
              </Form>
              {notes.length === 0 ? <p className="text-secondary mb-0">No notes to sort.</p> : (
                <ListGroup>
                  {notes.map((note) => {
                    const destination = destinations[note.id] ?? { topicId: note.topic_id ?? '', section: 'learn' }
                    return (
                      <ListGroup.Item key={note.id}>
                        {editing?.id === note.id ? (
                          <Form onSubmit={(event) => void saveEdit(event)}>
                            <Form.Control as="textarea" rows={3} aria-label="Edit buffer note" value={editText}
                              disabled={saving} onChange={(event) => setEditText(event.target.value)} />
                            <div className="d-flex gap-2 mt-2">
                              <Button type="submit" size="sm" disabled={saving}>Save</Button>
                              <Button type="button" size="sm" variant="outline-secondary" disabled={saving} onClick={() => setEditing(null)}>Cancel</Button>
                            </div>
                          </Form>
                        ) : (
                          <>
                            <div className="text-break" style={{ whiteSpace: 'pre-wrap' }}>{note.content}</div>
                            {note.resource_comment && <div className="text-break mt-1" style={{ whiteSpace: 'pre-wrap' }}>Comment: {note.resource_comment}</div>}
                            {note.resource_relevance !== null && <div>Relevance: {note.resource_relevance}/5</div>}
                            {note.resource_link && <div className="text-break">Link: {note.resource_link}</div>}
                            <div className="small text-secondary mt-1">Added {new Date(note.created_at).toLocaleString()}
                              {note.topic_id && <> · Original topic: {topics.find(({ topic }) => topic.id === note.topic_id)?.topic.name ?? note.topic_id}</>}
                            </div>
                            <div className="d-flex flex-wrap gap-2 mt-2">
                              <Button size="sm" variant="outline-primary" disabled={saving || editing !== null}
                                onClick={() => { setEditing(note); setEditText(note.content) }}>Edit</Button>
                              <Button size="sm" variant="outline-danger" disabled={saving || editing !== null}
                                onClick={() => { setError(null); setPendingDelete(note) }}>Delete</Button>
                            </div>
                            <div className="d-flex flex-wrap gap-2 align-items-end mt-2">
                              <Form.Group controlId={`buffer-topic-${note.id}`}>
                                <Form.Label>Destination topic</Form.Label>
                                <Form.Select value={destination.topicId} disabled={saving || !topicsAvailable}
                                  onChange={(event) => setDestinations((current) => ({ ...current, [note.id]: { ...destination, topicId: event.target.value } }))}>
                                  <option value="">Choose a topic</option>
                                  {destination.topicId && !topics.some(({ topic }) => topic.id === destination.topicId) && (
                                    <option value={destination.topicId}>Unavailable: {destination.topicId}</option>
                                  )}
                                  {topics.map(({ topic, source }) => (
                                    <option key={topic.id} value={topic.id}
                                      aria-label={source === 'windows' ? `${topic.name} (in the last synced Windows snapshot)` : topic.name}>
                                      {source === 'windows' ? '🖥️ ' : ''}{topic.name}
                                    </option>
                                  ))}
                                </Form.Select>
                              </Form.Group>
                              <Form.Group controlId={`buffer-section-${note.id}`}>
                                <Form.Label>Destination section</Form.Label>
                                <Form.Select value={destination.section} disabled={saving}
                                  onChange={(event) => setDestinations((current) => ({ ...current, [note.id]: { ...destination, section: event.target.value } }))}>
                                  <option value="learn">Learn</option>
                                  <option value="sources">Resources</option>
                                  <option value="notepad">General notepad</option>
                                </Form.Select>
                              </Form.Group>
                              <Button size="sm" disabled={saving || workspaceBusy || workspaceDirty || editing !== null || !topicsAvailable}
                                title={workspaceDirty ? 'Save or discard topic changes before sorting' : undefined}
                                onClick={() => void sortNote(note, destination.topicId, destination.section)}>Sort note</Button>
                            </div>
                            {workspaceDirty && <div className="small text-secondary mt-1">Save or discard topic changes before sorting.</div>}
                            {destination.section === 'notepad' && (note.resource_comment || note.resource_relevance !== null || note.resource_link) && (
                              <div className="small text-secondary mt-1">Resource details will be added to the notepad as text.</div>
                            )}
                          </>
                        )}
                      </ListGroup.Item>
                    )
                  })}
                </ListGroup>
              )}
            </Card.Body>
          )}
        </div>
      </Collapse>
      <ConfirmDeleteModal show={pendingDelete !== null} message="Delete this buffered note permanently?"
        error={error} busy={saving} onCancel={() => { setPendingDelete(null); setError(null) }} onConfirm={() => void deleteNote()} />
    </Card>
  )
}
