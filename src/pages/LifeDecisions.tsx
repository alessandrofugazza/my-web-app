import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import Alert from 'react-bootstrap/Alert'
import Badge from 'react-bootstrap/Badge'
import Button from 'react-bootstrap/Button'
import Card from 'react-bootstrap/Card'
import Form from 'react-bootstrap/Form'
import ListGroup from 'react-bootstrap/ListGroup'
import Spinner from 'react-bootstrap/Spinner'
import CommentInput from '../components/CommentInput'
import { CommentBlock } from '../components/CommentText'
import ConfirmDeleteModal from '../components/ConfirmDeleteModal'
import { supabase } from '../supabase'
import { emptyLifeDecisionFields, lifeDecisionValues } from './lifeDecisionFields'
import type { LifeDecisionFields } from './lifeDecisionFields'

interface Decision {
  id: string
  title: string
  comment: string | null
  priority: number | null
  on_hold: boolean
  revision: string
}

const columns = 'id, title, comment, priority, on_hold, revision'

function fieldsFor(entry: Decision): LifeDecisionFields {
  return { title: entry.title, comment: entry.comment ?? '', priority: entry.priority?.toString() ?? '', onHold: entry.on_hold }
}

function DecisionFields({ id, fields, disabled, onChange }: {
  id: string
  fields: LifeDecisionFields
  disabled: boolean
  onChange: (fields: LifeDecisionFields) => void
}) {
  return <>
    <Form.Group controlId={`${id}-title`}>
      <Form.Label>Title</Form.Label>
      <Form.Control required maxLength={200} value={fields.title} disabled={disabled}
        onChange={(event) => onChange({ ...fields, title: event.target.value })} />
    </Form.Group>
    <Form.Group controlId={`${id}-comment`} className="mt-2">
      <Form.Label>Comment (optional)</Form.Label>
      <CommentInput value={fields.comment} maxLength={2000} disabled={disabled}
        onChange={(comment) => onChange({ ...fields, comment })} />
    </Form.Group>
    <Form.Group controlId={`${id}-priority`} className="mt-2">
      <Form.Label>Priority (optional)</Form.Label>
      <Form.Select value={fields.priority} disabled={disabled}
        onChange={(event) => onChange({ ...fields, priority: event.target.value })}>
        <option value="">Not set</option>
        {[1, 2, 3, 4, 5].map((priority) => <option key={priority} value={priority}>{priority}</option>)}
      </Form.Select>
    </Form.Group>
    <Form.Check id={`${id}-hold`} type="switch" className="mt-2" label="On hold" checked={fields.onHold}
      disabled={disabled} onChange={(event) => onChange({ ...fields, onHold: event.target.checked })} />
  </>
}

export default function LifeDecisions({ userId, targetDecision }: { userId: string; targetDecision: string | null }) {
  const [entries, setEntries] = useState<Decision[]>([])
  const [draft, setDraft] = useState<LifeDecisionFields>(emptyLifeDecisionFields)
  const [editing, setEditing] = useState<Decision | null>(null)
  const [edit, setEdit] = useState<LifeDecisionFields>(emptyLifeDecisionFields)
  const [pendingDelete, setPendingDelete] = useState<Decision | null>(null)
  const [version, setVersion] = useState(0)
  const [loadedVersion, setLoadedVersion] = useState<number | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const navigated = useRef(false)
  const loading = version !== loadedVersion

  useEffect(() => {
    let active = true
    async function load() {
      const all: Decision[] = []
      while (true) {
        const { data, error, count } = await supabase.from('life_decisions')
          .select(columns, { count: 'exact' }).eq('user_id', userId)
          .order('created_at', { ascending: false }).order('id')
          .range(all.length, all.length + 999).overrideTypes<Decision[], { merge: false }>()
        if (!active) return
        if (error || count === null || (data.length === 0 && all.length < count)) {
          setLoadError(`Could not load decisions: ${error?.message ?? 'Could not retrieve all decisions.'}`)
          setLoadedVersion(version)
          return
        }
        all.push(...data)
        if (all.length >= count) break
      }
      setEntries(all)
      setLoadError(null)
      setLoadedVersion(version)
    }
    void load()
    return () => { active = false }
  }, [userId, version])

  useEffect(() => {
    if (loading || loadError || !targetDecision || navigated.current) return
    const target = document.getElementById(`life-decision-${targetDecision}`)
    if (target) {
      navigated.current = true
      target.focus({ preventScroll: true })
      target.scrollIntoView({ block: 'center' })
    }
  }, [loading, loadError, targetDecision])

  async function save(event: FormEvent, fields: LifeDecisionFields, entry?: Decision) {
    event.preventDefault()
    const validated = lifeDecisionValues(fields)
    if (validated.error) { setError(validated.error); return }
    setSaving(true)
    setError(null)
    setSuccess(null)
    const result = entry
      ? await supabase.from('life_decisions').update(validated.values)
        .eq('user_id', userId).eq('id', entry.id).eq('revision', entry.revision)
        .select(columns).maybeSingle().overrideTypes<Decision | null, { merge: false }>()
      : await supabase.from('life_decisions').insert({ ...validated.values, user_id: userId })
        .select(columns).single().overrideTypes<Decision, { merge: false }>()
    if (result.error) setError(`Could not save decision: ${result.error.message}`)
    else if (!result.data) setError('This decision changed or was removed elsewhere. Reload the page before trying again.')
    else {
      const saved = result.data
      setEntries((current) => entry ? current.map((item) => item.id === entry.id ? saved : item) : [saved, ...current])
      if (entry) setEditing(null)
      else setDraft(emptyLifeDecisionFields)
      setSuccess(entry ? 'Decision updated.' : 'Decision added.')
    }
    setSaving(false)
  }

  async function toggleHold(entry: Decision) {
    setSaving(true)
    setError(null)
    setSuccess(null)
    const { data, error } = await supabase.from('life_decisions').update({ on_hold: !entry.on_hold })
      .eq('user_id', userId).eq('id', entry.id).eq('revision', entry.revision)
      .select(columns).maybeSingle().overrideTypes<Decision | null, { merge: false }>()
    if (error) setError(`Could not update decision: ${error.message}`)
    else if (!data) setError('This decision changed or was removed elsewhere. Reload the page before trying again.')
    else {
      setEntries((current) => current.map((item) => item.id === entry.id ? data : item))
      setSuccess('Decision updated.')
    }
    setSaving(false)
  }

  async function remove() {
    if (!pendingDelete) return
    setSaving(true)
    setError(null)
    const { data, error } = await supabase.from('life_decisions').delete()
      .eq('user_id', userId).eq('id', pendingDelete.id).eq('revision', pendingDelete.revision).select('id').maybeSingle()
    if (error) setError(`Could not delete decision: ${error.message}`)
    else if (!data) setError('This decision changed or was removed elsewhere. Reload the page before trying again.')
    else {
      setEntries((current) => current.filter((entry) => entry.id !== pendingDelete.id))
      setPendingDelete(null)
      setSuccess('Decision deleted.')
    }
    setSaving(false)
  }

  return <Card className="shadow-sm border-secondary mb-4">
    <Card.Header><h2 className="h5 mb-0">Decisions</h2></Card.Header>
    <Card.Body>
      {loading ? <Spinner animation="border" role="status"><span className="visually-hidden">Loading decisions...</span></Spinner>
        : loadError ? <Alert variant="danger" role="alert">{loadError}{' '}
          <Button size="sm" variant="outline-danger" onClick={() => setVersion((current) => current + 1)}>Retry</Button>
        </Alert> : <>
          {error && !pendingDelete && <Alert variant="danger" role="alert" dismissible onClose={() => setError(null)}>{error}</Alert>}
          {success && <Alert variant="success" role="status" dismissible onClose={() => setSuccess(null)}>{success}</Alert>}
          <Form onSubmit={(event) => void save(event, draft)} className="mb-4">
            <h3 className="h6">Add a decision</h3>
            <DecisionFields id="new-decision" fields={draft} disabled={saving} onChange={setDraft} />
            <Button type="submit" className="mt-3" disabled={saving || editing !== null}>Add decision</Button>
          </Form>
          {entries.length === 0 ? <p className="text-secondary mb-0">No decisions yet.</p> : <ListGroup>
            {entries.map((entry) => <ListGroup.Item key={entry.id} id={`life-decision-${entry.id}`} tabIndex={-1}>
              {editing?.id === entry.id ? <Form onSubmit={(event) => void save(event, edit, entry)}>
                <DecisionFields id={`edit-decision-${entry.id}`} fields={edit} disabled={saving} onChange={setEdit} />
                <div className="d-flex gap-2 mt-2">
                  <Button size="sm" type="submit" disabled={saving}>Save</Button>
                  <Button size="sm" type="button" variant="outline-secondary" disabled={saving}
                    onClick={() => { setEditing(null); setError(null) }}>Cancel</Button>
                </div>
              </Form> : <>
                <strong className="text-break">{entry.title}</strong>
                {entry.comment && <CommentBlock text={entry.comment} />}
                <div className="d-flex flex-wrap gap-2 mt-2">
                  {entry.priority !== null && <Badge bg="secondary">Priority: {entry.priority}/5</Badge>}
                  {entry.on_hold && <Badge bg="secondary">On hold</Badge>}
                </div>
                <div className="d-flex flex-wrap gap-2 mt-2">
                  <Button size="sm" variant="outline-secondary" disabled={saving || editing !== null}
                    aria-label={`${entry.on_hold ? 'Remove hold' : 'Put on hold'}: ${entry.title}`}
                    onClick={() => void toggleHold(entry)}>{entry.on_hold ? 'Remove hold' : 'Put on hold'}</Button>
                  <Button size="sm" variant="outline-primary" disabled={saving || editing !== null}
                    aria-label={`Edit decision: ${entry.title}`}
                    onClick={() => { setEditing(entry); setEdit(fieldsFor(entry)); setError(null); setSuccess(null) }}>Edit</Button>
                  <Button size="sm" variant="outline-danger" disabled={saving || editing !== null}
                    aria-label={`Delete decision: ${entry.title}`}
                    onClick={() => { setPendingDelete(entry); setError(null); setSuccess(null) }}>Delete</Button>
                </div>
              </>}
            </ListGroup.Item>)}
          </ListGroup>}
        </>}
    </Card.Body>
    <ConfirmDeleteModal show={pendingDelete !== null} message={`Permanently delete "${pendingDelete?.title ?? ''}"?`}
      error={error} busy={saving} onCancel={() => { setPendingDelete(null); setError(null) }} onConfirm={() => void remove()} />
  </Card>
}
