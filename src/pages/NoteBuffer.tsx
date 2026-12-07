import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import Alert from 'react-bootstrap/Alert'
import Button from 'react-bootstrap/Button'
import Card from 'react-bootstrap/Card'
import Form from 'react-bootstrap/Form'
import ListGroup from 'react-bootstrap/ListGroup'
import Spinner from 'react-bootstrap/Spinner'
import { useSearchParams } from 'react-router-dom'
import ConfirmDeleteModal from '../components/ConfirmDeleteModal'
import CommentInput from '../components/CommentInput'
import CommentText, { CommentBlock } from '../components/CommentText'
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
  resource_quote: string | null
  resource_source_name: string | null
}

const columns = 'id, topic_id, content, revision, created_at, resource_comment, resource_relevance, resource_link, resource_quote, resource_source_name'

export default function NoteBuffer({ userId, topics, revision, onDirtyChange, onBusyChange, onSuccess, onStatusChange }: {
  userId: string
  topics: NoteTopic[]
  revision: number
  onDirtyChange: (dirty: boolean) => void
  onBusyChange: (busy: boolean) => void
  onSuccess: (message: string) => void
  onStatusChange: (count: number | null, hasError: boolean) => void
}) {
  const [params] = useSearchParams()
  const targetEntry = params.get('section') === 'buffer' ? params.get('entry') : null
  const navigated = useRef(false)
  const [notes, setNotes] = useState<BufferNote[]>([])
  const [loadedRevision, setLoadedRevision] = useState<number | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [draftComment, setDraftComment] = useState('')
  const [editing, setEditing] = useState<BufferNote | null>(null)
  const [editText, setEditText] = useState('')
  const [editComment, setEditComment] = useState('')
  const [pendingDelete, setPendingDelete] = useState<BufferNote | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    onDirtyChange(draft.length > 0 || draftComment.length > 0 || (editing !== null
      && (editText !== editing.content || editComment !== (editing.resource_comment ?? ''))))
  }, [draft, draftComment, editing, editText, editComment, onDirtyChange])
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
      .insert({ user_id: userId, topic_id: null, section: 'buffer', content: draft.trim(), resource_comment: draftComment.trim() || null })
      .select(columns).single().overrideTypes<BufferNote, { merge: false }>()
    if (saveError) setError(`Could not add note: ${saveError.message}`)
    else { setNotes((current) => [data, ...current]); setDraft(''); setDraftComment(''); onSuccess('Note added to buffer.') }
    setSaving(false)
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault()
    if (!editing) return
    if (!editText.trim()) { setError('Note text cannot be empty.'); return }
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await supabase.from('windows_topic_entries')
      .update({ content: editText.trim(), resource_comment: editComment === (editing.resource_comment ?? '')
        ? editing.resource_comment : editComment.trim() || null }).eq('id', editing.id).eq('user_id', userId)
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

  const loading = loadedRevision !== revision
  useEffect(() => {
    if (loading || loadError || !targetEntry || navigated.current) return
    const target = document.getElementById(`buffer-entry-${targetEntry}`)
    if (target) {
      navigated.current = true
      target.focus({ preventScroll: true })
      target.scrollIntoView({ block: 'center' })
    }
  }, [loading, loadError, targetEntry])
  useEffect(() => { onStatusChange(loading || loadError ? null : notes.length, !!loadError) },
    [loading, loadError, notes.length, onStatusChange])
  return (
    <Card className="shadow-sm border-secondary mb-4">
      <Card.Header>
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
          <h2 className="h5 mb-0">Notes buffer</h2>
          {!loading && !loadError && notes.length > 0 && <span className="text-warning" role="status">{notes.length} {notes.length === 1 ? 'note' : 'notes'}</span>}
        </div>
      </Card.Header>
      {loading && <Card.Body><Spinner animation="border" size="sm" role="status"><span className="visually-hidden">Loading notes buffer...</span></Spinner></Card.Body>}
      {loadError && <Card.Body><Alert variant="danger" className="mb-0">{loadError} Reload the page to try again.</Alert></Card.Body>}
          {!loading && !loadError && (
            <Card.Body>
              {error && !pendingDelete && <Alert variant="danger" dismissible onClose={() => setError(null)}>{error}</Alert>}
              <Form onSubmit={(event) => void addNote(event)} className="mb-3">
                <Form.Group controlId="buffer-new-note">
                  <Form.Label>Capture a note</Form.Label>
                  <CommentInput value={draft} disabled={saving} onChange={setDraft} />
                </Form.Group>
                <Form.Group controlId="buffer-new-comment" className="mt-2">
                  <Form.Label>Comment (optional)</Form.Label>
                  <CommentInput value={draftComment} disabled={saving} onChange={setDraftComment} />
                </Form.Group>
                <Button className="mt-2" type="submit" disabled={saving}>Add note</Button>
              </Form>
              {notes.length === 0 ? <p className="text-secondary mb-0">No notes in the buffer.</p> : (
                <ListGroup>
                  {notes.map((note) => (
                    <ListGroup.Item key={note.id} id={`buffer-entry-${note.id}`} tabIndex={-1}>
                      {editing?.id === note.id ? (
                        <Form onSubmit={(event) => void saveEdit(event)}>
                          <CommentInput rows={3} aria-label="Edit buffer note" value={editText}
                            disabled={saving} onChange={setEditText} />
                          <Form.Group controlId={`buffer-edit-comment-${note.id}`} className="mt-2">
                            <Form.Label>Comment (optional)</Form.Label>
                            <CommentInput value={editComment} disabled={saving} onChange={setEditComment} />
                          </Form.Group>
                          <div className="d-flex gap-2 mt-2">
                            <Button type="submit" size="sm" disabled={saving}>Save</Button>
                            <Button type="button" size="sm" variant="outline-secondary" disabled={saving} onClick={() => setEditing(null)}>Cancel</Button>
                          </div>
                        </Form>
                      ) : (
                        <>
                          <div className="text-break" style={{ whiteSpace: 'pre-wrap' }}><CommentText text={note.content} /></div>
                          {note.resource_comment && <CommentBlock text={note.resource_comment} />}
                          {note.resource_quote && <CommentBlock label="Quote" text={note.resource_quote} />}
                          {note.resource_source_name && <div className="text-break">Source: {note.resource_source_name}</div>}
                          {note.resource_relevance !== null && <div>Relevance: {note.resource_relevance}/5</div>}
                          {note.resource_link && <div className="text-break">Link: {note.resource_link}</div>}
                          <div className="small text-secondary mt-1">Added {new Date(note.created_at).toLocaleString()}
                            {note.topic_id && <> · Original topic: {topics.find(({ topic }) => topic.id === note.topic_id)?.topic.name ?? note.topic_id}</>}
                          </div>
                          <div className="d-flex flex-wrap gap-2 mt-2">
                            <Button size="sm" variant="outline-primary" disabled={saving || editing !== null}
                              onClick={() => { setEditing(note); setEditText(note.content); setEditComment(note.resource_comment ?? '') }}>Edit</Button>
                            <Button size="sm" variant="outline-danger" disabled={saving || editing !== null}
                              onClick={() => { setError(null); setPendingDelete(note) }}>Delete</Button>
                          </div>
                        </>
                      )}
                    </ListGroup.Item>
                  ))}
                </ListGroup>
              )}
            </Card.Body>
          )}
      <ConfirmDeleteModal show={pendingDelete !== null} message="Delete this buffered note permanently?"
        error={error} busy={saving} onCancel={() => { setPendingDelete(null); setError(null) }} onConfirm={() => void deleteNote()} />
    </Card>
  )
}
