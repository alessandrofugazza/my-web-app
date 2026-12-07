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
import { CommentBlock } from '../components/CommentText'
import { supabase } from '../supabase'
import { TopicSectionIcon } from './TopicCountIcons'

interface Subtopic {
  id: string
  title: string
  priority: number | null
  comment: string | null
  on_hold: boolean
  hold_comment: string | null
  revision: string
  created_at: string
}

interface Fields {
  title: string
  priority: number | null
  comment: string
  onHold: boolean
  holdComment: string
}

const emptyFields: Fields = { title: '', priority: null, comment: '', onHold: false, holdComment: '' }
const columns = 'id, title, priority, comment, on_hold, hold_comment, revision, created_at'

function entryFields(entry: Subtopic): Fields {
  return {
    title: entry.title, priority: entry.priority, comment: entry.comment ?? '',
    onHold: entry.on_hold, holdComment: entry.hold_comment ?? '',
  }
}

function SubtopicFields({ id, fields, disabled, onChange }: {
  id: string
  fields: Fields
  disabled: boolean
  onChange: (fields: Fields) => void
}) {
  return (
    <>
      <Form.Group controlId={`${id}-title`}>
        <Form.Label>Subtopic</Form.Label>
        <Form.Control value={fields.title} maxLength={200} disabled={disabled}
          onChange={(event) => onChange({ ...fields, title: event.target.value })} />
      </Form.Group>
      <Form.Group controlId={`${id}-priority`} className="mt-2">
        <Form.Label>Priority (optional)</Form.Label>
        <Form.Select value={fields.priority ?? ''} disabled={disabled}
          onChange={(event) => onChange({ ...fields, priority: event.target.value ? Number(event.target.value) : null })}>
          <option value="">Not set</option>
          {[1, 2, 3, 4, 5].map((priority) => <option key={priority} value={priority}>{priority}</option>)}
        </Form.Select>
      </Form.Group>
      <Form.Group controlId={`${id}-comment`} className="mt-2">
        <Form.Label>Comment (optional)</Form.Label>
        <CommentInput maxLength={2000} value={fields.comment} disabled={disabled}
          onChange={(comment) => onChange({ ...fields, comment })} />
      </Form.Group>
      <Form.Check id={`${id}-hold`} type="switch" className="mt-2" label="On hold"
        checked={fields.onHold} disabled={disabled}
        onChange={(event) => onChange({ ...fields, onHold: event.target.checked })} />
      <Form.Group controlId={`${id}-hold-comment`} className="mt-2">
        <Form.Label>Reason for hold (optional)</Form.Label>
        <CommentInput maxLength={2000} value={fields.holdComment} disabled={disabled || !fields.onHold}
          onChange={(holdComment) => onChange({ ...fields, holdComment })} />
        <Form.Text>When off, the comment is kept for later.</Form.Text>
      </Form.Group>
    </>
  )
}

export default function TopicSubtopics({ userId, topicId, onDirtyChange, onBusyChange, onSuccess, onCountsChange }: {
  userId: string
  topicId: string
  onDirtyChange: (dirty: boolean) => void
  onBusyChange: (busy: boolean) => void
  onSuccess: (message: string) => void
  onCountsChange: () => void
}) {
  const [params] = useSearchParams()
  const targetSubtopic = params.get('subtopic')
  const navigated = useRef(false)
  const [entries, setEntries] = useState<Subtopic[]>([])
  const [draft, setDraft] = useState<Fields>(emptyFields)
  const [editing, setEditing] = useState<Subtopic | null>(null)
  const [edit, setEdit] = useState<Fields>(emptyFields)
  const [pendingDelete, setPendingDelete] = useState<Subtopic | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const dirty = JSON.stringify(draft) !== JSON.stringify(emptyFields)
    || (editing !== null && JSON.stringify(edit) !== JSON.stringify(entryFields(editing)))

  useEffect(() => { onDirtyChange(dirty) }, [dirty, onDirtyChange])
  useEffect(() => { onBusyChange(saving) }, [saving, onBusyChange])

  useEffect(() => {
    let active = true
    async function load() {
      const all: Subtopic[] = []
      while (true) {
        const { data, error, count } = await supabase.from('note_topic_subtopics')
          .select(columns, { count: 'exact' }).eq('user_id', userId).eq('topic_id', topicId)
          .order('created_at', { ascending: false }).order('id', { ascending: false })
          .range(all.length, all.length + 999).overrideTypes<Subtopic[], { merge: false }>()
        if (!active) return
        if (error || count === null || (data.length === 0 && all.length < count)) {
          setLoadError(`Could not load subtopics: ${error?.message ?? 'Could not retrieve all subtopics.'}`)
          setLoading(false)
          return
        }
        all.push(...data)
        if (all.length >= count) break
      }
      setEntries(all)
      setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [userId, topicId])

  useEffect(() => {
    if (loading || loadError || !targetSubtopic || navigated.current) return
    const target = document.getElementById(`topic-subtopic-${targetSubtopic}`)
    if (target) {
      navigated.current = true
      target.focus({ preventScroll: true })
      target.scrollIntoView({ block: 'center' })
    }
  }, [loading, loadError, targetSubtopic])

  async function save(event: FormEvent, fields: Fields, entry?: Subtopic) {
    event.preventDefault()
    const title = fields.title.trim()
    if (!title || title.length > 200) { setError('Enter a subtopic of up to 200 characters.'); return }
    const values = {
      title, priority: fields.priority, comment: fields.comment.trim() || null,
      on_hold: fields.onHold, hold_comment: fields.holdComment.trim() || null,
    }
    setSaving(true)
    setError(null)
    const result = entry
      ? await supabase.from('note_topic_subtopics').update(values)
        .eq('user_id', userId).eq('topic_id', topicId).eq('id', entry.id).eq('revision', entry.revision)
        .select(columns).maybeSingle().overrideTypes<Subtopic | null, { merge: false }>()
      : await supabase.from('note_topic_subtopics').insert({ ...values, user_id: userId, topic_id: topicId })
        .select(columns).single().overrideTypes<Subtopic, { merge: false }>()
    if (result.error) setError(`Could not save subtopic: ${result.error.message}`)
    else if (!result.data) setError('This subtopic changed or was removed elsewhere. Refresh topics before trying again.')
    else {
      const saved = result.data
      setEntries((current) => entry ? current.map((item) => item.id === entry.id ? saved : item) : [saved, ...current])
      if (entry) setEditing(null)
      else { setDraft(emptyFields); onCountsChange() }
      onSuccess(entry ? 'Subtopic saved.' : 'Subtopic added.')
    }
    setSaving(false)
  }

  async function remove() {
    if (!pendingDelete) return
    setSaving(true)
    setError(null)
    const { data, error } = await supabase.from('note_topic_subtopics').delete()
      .eq('user_id', userId).eq('topic_id', topicId).eq('id', pendingDelete.id).eq('revision', pendingDelete.revision)
      .select('id').maybeSingle()
    if (error) setError(`Could not delete subtopic: ${error.message}`)
    else if (!data) setError('This subtopic changed or was removed elsewhere. Refresh topics before trying again.')
    else {
      setEntries((current) => current.filter((entry) => entry.id !== pendingDelete.id))
      setPendingDelete(null)
      onCountsChange()
      onSuccess('Subtopic deleted.')
    }
    setSaving(false)
  }

  return (
    <Card className="shadow-sm border-secondary mb-3">
      <Card.Header><h3 id="topic-subsection-subtopics" tabIndex={-1} className="h5 mb-0 topic-subsection-heading d-flex align-items-center gap-2"><TopicSectionIcon section="subtopics" />Subtopics to learn</h3></Card.Header>
      <Card.Body>
        {loading ? <Spinner animation="border" role="status"><span className="visually-hidden">Loading subtopics...</span></Spinner>
          : loadError ? <Alert variant="danger">{loadError} Refresh topics to try again.</Alert> : (
            <>
              {error && !pendingDelete && <Alert variant="danger" dismissible onClose={() => setError(null)}>{error}</Alert>}
              <Form onSubmit={(event) => void save(event, draft)} className="mb-3">
                <SubtopicFields id="new-subtopic" fields={draft} disabled={saving} onChange={setDraft} />
                <Button type="submit" className="mt-2" disabled={saving}>Add subtopic</Button>
              </Form>
              {entries.length === 0 ? <p className="text-secondary mb-0">No subtopics yet.</p> : (
                <ListGroup>
                  {entries.map((entry) => (
                    <ListGroup.Item key={entry.id} id={`topic-subtopic-${entry.id}`} tabIndex={-1}>
                      {editing?.id === entry.id ? (
                        <Form onSubmit={(event) => void save(event, edit, entry)}>
                          <SubtopicFields id={`edit-subtopic-${entry.id}`} fields={edit} disabled={saving} onChange={setEdit} />
                          <div className="d-flex gap-2 mt-2">
                            <Button size="sm" type="submit" disabled={saving}>Save</Button>
                            <Button size="sm" type="button" variant="outline-secondary" disabled={saving}
                              onClick={() => { setEditing(null); setError(null) }}>Cancel</Button>
                          </div>
                        </Form>
                      ) : (
                        <>
                          <strong className="text-break">{entry.title}</strong>
                          {entry.priority !== null && <div>Priority: {entry.priority}/5</div>}
                          {entry.comment && <CommentBlock text={entry.comment} />}
                          {entry.on_hold && <div>On hold</div>}
                          {entry.on_hold && entry.hold_comment && <CommentBlock label="Hold reason" text={entry.hold_comment} />}
                          <div className="d-flex gap-2 mt-2">
                            <Button size="sm" variant="outline-primary" disabled={saving || editing !== null}
                              onClick={() => { setEditing(entry); setEdit(entryFields(entry)); setError(null) }}>Edit</Button>
                            <Button size="sm" variant="outline-danger" disabled={saving || editing !== null}
                              onClick={() => { setError(null); setPendingDelete(entry) }}>Delete</Button>
                          </div>
                        </>
                      )}
                    </ListGroup.Item>
                  ))}
                </ListGroup>
              )}
            </>
          )}
      </Card.Body>
      <ConfirmDeleteModal show={pendingDelete !== null} message="Delete this subtopic permanently?"
        error={error} busy={saving} onCancel={() => { setPendingDelete(null); setError(null) }} onConfirm={() => void remove()} />
    </Card>
  )
}
