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
import { IdeaTagFields, IdeaTagManager } from './IdeaTagControls'
import { emptyLifeEntryFields, lifeEntryValues } from './lifeEntryFields'
import type { LifeEntryFields } from './lifeEntryFields'
import { useIdeaTags } from './useIdeaTags'
import { isJsonObject } from './windowsTopicSnapshot'

interface Entry {
  id: string
  title: string
  comment: string | null
  priority?: number | null
  on_hold?: boolean
  revision: string
}

const statusColumns = 'id, title, comment, priority, on_hold, revision'

function isEntry(value: unknown, withStatus: boolean): value is Entry {
  if (!isJsonObject(value)) return false
  const entry = value
  const base = typeof entry.id === 'string' && typeof entry.title === 'string'
    && (entry.comment === null || typeof entry.comment === 'string') && typeof entry.revision === 'string'
  if (!base) return false
  if (!withStatus) return true
  return (entry.priority === null || (typeof entry.priority === 'number' && Number.isInteger(entry.priority)
    && entry.priority >= 1 && entry.priority <= 5))
    && typeof entry.on_hold === 'boolean'
}

function fieldsFor(entry: Entry): LifeEntryFields {
  return { title: entry.title, comment: entry.comment ?? '', priority: entry.priority?.toString() ?? '', onHold: entry.on_hold ?? false }
}

function EntryFields({ id, fields, disabled, minimal, onChange }: {
  id: string
  fields: LifeEntryFields
  disabled: boolean
  minimal: boolean
  onChange: (fields: LifeEntryFields) => void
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
    {!minimal && <>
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
    </>}
  </>
}

export default function LifeEntries({ userId, targetEntry, kind }: {
  userId: string; targetEntry: string | null; kind: 'decision' | 'idea' | 'thought' | 'reminder' | 'think' | 'explore'
}) {
  const table = kind === 'decision' ? 'life_decisions' : kind === 'idea' ? 'life_ideas'
    : kind === 'thought' ? 'life_back_of_mind' : kind === 'think' ? 'life_think_through'
    : kind === 'explore' ? 'life_explore' : 'life_keep_in_mind'
  const plural = kind === 'decision' ? 'decisions' : kind === 'idea' ? 'ideas'
    : kind === 'thought' ? 'thoughts' : 'entries'
  const heading = kind === 'decision' ? 'Decisions' : kind === 'idea' ? 'Ideas'
    : kind === 'thought' ? 'Back of my mind' : kind === 'think' ? 'Think through'
    : kind === 'explore' ? 'Explore' : 'Keep in mind'
  const label = kind === 'decision' ? 'Decision' : kind === 'idea' ? 'Idea'
    : kind === 'thought' ? 'Thought' : 'Entry'
  const article = kind === 'decision' ? 'a decision' : kind === 'idea' ? 'an idea'
    : kind === 'thought' ? 'a thought' : 'an entry'
  const noun = kind === 'think' || kind === 'explore' ? 'entry' : kind
  const minimal = kind === 'reminder'
  const columns = minimal ? 'id, title, comment, revision' : statusColumns
  const [entries, setEntries] = useState<Entry[]>([])
  const [draft, setDraft] = useState<LifeEntryFields>(emptyLifeEntryFields)
  const [editing, setEditing] = useState<Entry | null>(null)
  const [edit, setEdit] = useState<LifeEntryFields>(emptyLifeEntryFields)
  const [pendingDelete, setPendingDelete] = useState<Entry | null>(null)
  const [version, setVersion] = useState(0)
  const [loadedVersion, setLoadedVersion] = useState<number | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const tags = useIdeaTags(userId, kind === 'idea', version)
  const [draftTagIds, setDraftTagIds] = useState<string[]>([])
  const [editTagIds, setEditTagIds] = useState<string[]>([])
  const [draftTagName, setDraftTagName] = useState('')
  const [editTagName, setEditTagName] = useState('')
  const navigated = useRef(false)
  const loading = version !== loadedVersion || tags.loading
  const busy = saving || tags.saving

  useEffect(() => {
    let active = true
    async function load() {
      const all: Entry[] = []
      while (true) {
        const { data, error, count } = await supabase.from(table)
          .select(columns, { count: 'exact' }).eq('user_id', userId)
          .order('created_at', { ascending: false }).order('id')
          .range(all.length, all.length + 999).overrideTypes<Entry[], { merge: false }>()
        if (!active) return
        if (error || count === null || (data.length === 0 && all.length < count)) {
          setLoadError(`Could not load ${plural}: ${error?.message ?? `Could not retrieve all ${plural}.`}`)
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
  }, [userId, version, table, plural, columns])

  useEffect(() => {
    if (loading || loadError || tags.loadError || !targetEntry || navigated.current) return
    const target = document.getElementById(`life-${kind}-${targetEntry}`)
    if (target) {
      navigated.current = true
      target.focus({ preventScroll: true })
      target.scrollIntoView({ block: 'center' })
    }
  }, [loading, loadError, tags.loadError, targetEntry, kind])

  async function createTag(editingEntry: boolean) {
    const result = await tags.mutate('add', editingEntry ? editTagName : draftTagName)
    if (result) {
      if (editingEntry) { setEditTagIds((current) => [...current, result.id]); setEditTagName('') }
      else { setDraftTagIds((current) => [...current, result.id]); setDraftTagName('') }
    }
  }

  async function save(event: FormEvent, fields: LifeEntryFields, entry?: Entry) {
    event.preventDefault()
    const validated = lifeEntryValues(fields, kind)
    if (validated.error) { setError(validated.error); return }
    if (kind === 'idea' && (entry ? editTagName : draftTagName).trim()) {
      setError('Add the new tag or clear its name before saving the idea.')
      return
    }
    setSaving(true)
    setError(null)
    setSuccess(null)
    const selectedTags = entry ? editTagIds : draftTagIds
    const values = minimal ? { title: validated.values.title, comment: validated.values.comment } : validated.values
    const result = kind === 'idea'
      ? await supabase.rpc('website_save_life_idea', {
        p_id: entry?.id ?? null, p_revision: entry?.revision ?? null,
        p_title: validated.values.title, p_comment: validated.values.comment, p_priority: validated.values.priority,
        p_on_hold: validated.values.on_hold, p_tag_ids: selectedTags,
      })
      : entry ? await supabase.from(table).update(values)
        .eq('user_id', userId).eq('id', entry.id).eq('revision', entry.revision)
        .select(columns).maybeSingle().overrideTypes<Entry | null, { merge: false }>()
      : await supabase.from(table).insert({ ...values, user_id: userId })
        .select(columns).single().overrideTypes<Entry, { merge: false }>()
    if (result.error) setError(`Could not save ${noun}: ${result.error.message}`)
    else if (!result.data) setError(`This ${noun} changed or was removed elsewhere. Reload the page before trying again.`)
    else if (!isEntry(result.data, !minimal)) setError(`The server returned an invalid ${noun}. Reload the page before trying again.`)
    else {
      const saved = result.data
      setEntries((current) => entry ? current.map((item) => item.id === entry.id ? saved : item) : [saved, ...current])
      if (kind === 'idea') tags.setIdeaTags(saved.id, selectedTags)
      if (entry) setEditing(null)
      else { setDraft(emptyLifeEntryFields); setDraftTagIds([]) }
      setSuccess(`${label} ${entry ? 'updated' : 'added'}.`)
    }
    setSaving(false)
  }

  async function toggleHold(entry: Entry) {
    setSaving(true)
    setError(null)
    setSuccess(null)
    const { data, error } = await supabase.from(table).update({ on_hold: !entry.on_hold })
      .eq('user_id', userId).eq('id', entry.id).eq('revision', entry.revision)
      .select(columns).maybeSingle().overrideTypes<Entry | null, { merge: false }>()
    if (error) setError(`Could not update ${noun}: ${error.message}`)
    else if (!data) setError(`This ${noun} changed or was removed elsewhere. Reload the page before trying again.`)
    else {
      setEntries((current) => current.map((item) => item.id === entry.id ? data : item))
      setSuccess(`${label} updated.`)
    }
    setSaving(false)
  }

  async function remove() {
    if (!pendingDelete) return
    setSaving(true)
    setError(null)
    const { data, error } = await supabase.from(table).delete()
      .eq('user_id', userId).eq('id', pendingDelete.id).eq('revision', pendingDelete.revision).select('id').maybeSingle()
    if (error) setError(`Could not delete ${noun}: ${error.message}`)
    else if (!data) setError(`This ${noun} changed or was removed elsewhere. Reload the page before trying again.`)
    else {
      setEntries((current) => current.filter((entry) => entry.id !== pendingDelete.id))
      if (kind === 'idea') tags.setIdeaTags(pendingDelete.id, [])
      setPendingDelete(null)
      setSuccess(`${label} deleted.`)
    }
    setSaving(false)
  }

  return <Card className="shadow-sm border-secondary mb-4">
    <Card.Header><h2 className="h5 mb-0">{heading}</h2></Card.Header>
    <Card.Body>
      {loading ? <Spinner animation="border" role="status"><span className="visually-hidden">Loading {plural}...</span></Spinner>
        : loadError || tags.loadError ? <Alert variant="danger" role="alert">{loadError ?? tags.loadError}{' '}
          <Button size="sm" variant="outline-danger" onClick={() => setVersion((current) => current + 1)}>Retry</Button>
        </Alert> : <>
          {error && !pendingDelete && <Alert variant="danger" role="alert" dismissible onClose={() => setError(null)}>{error}</Alert>}
          {tags.error && <Alert variant="danger" role="alert" dismissible onClose={() => tags.setError(null)}>{tags.error}</Alert>}
          {success && <Alert variant="success" role="status" dismissible onClose={() => setSuccess(null)}>{success}</Alert>}
          {kind === 'idea' && <IdeaTagManager labels={tags} disabled={saving} onDeleted={(id) => {
            setDraftTagIds((current) => current.filter((tagId) => tagId !== id))
            setEditTagIds((current) => current.filter((tagId) => tagId !== id))
          }} />}
          <Form onSubmit={(event) => void save(event, draft)} className="mb-4">
            <h3 className="h6">Add {article}</h3>
            <EntryFields id={`new-${kind}`} fields={draft} disabled={busy} minimal={minimal} onChange={setDraft} />
            {kind === 'idea' && <IdeaTagFields id="new-idea" tags={tags.tags} selected={draftTagIds}
              newName={draftTagName} disabled={busy || editing !== null} onChange={setDraftTagIds}
              onNameChange={setDraftTagName} onCreate={() => void createTag(false)} />}
            <Button type="submit" className="mt-3" disabled={busy || editing !== null}>Add {noun}</Button>
          </Form>
          {entries.length === 0 ? <p className="text-secondary mb-0">No {plural} yet.</p> : <ListGroup>
            {entries.map((entry) => <ListGroup.Item key={entry.id} id={`life-${kind}-${entry.id}`} tabIndex={-1}>
              {editing?.id === entry.id ? <Form onSubmit={(event) => void save(event, edit, entry)}>
                <EntryFields id={`edit-${kind}-${entry.id}`} fields={edit} disabled={busy} minimal={minimal} onChange={setEdit} />
                {kind === 'idea' && <IdeaTagFields id={`edit-idea-${entry.id}`} tags={tags.tags} selected={editTagIds}
                  newName={editTagName} disabled={busy} onChange={setEditTagIds}
                  onNameChange={setEditTagName} onCreate={() => void createTag(true)} />}
                <div className="d-flex gap-2 mt-2">
                  <Button size="sm" type="submit" disabled={busy}>Save</Button>
                  <Button size="sm" type="button" variant="outline-secondary" disabled={busy}
                    onClick={() => { setEditing(null); setError(null) }}>Cancel</Button>
                </div>
              </Form> : <>
                <strong className="text-break">{entry.title}</strong>
                {entry.comment && <CommentBlock text={entry.comment} />}
                <div className="d-flex flex-wrap gap-2 mt-2">
                  {entry.priority != null && <Badge bg="secondary">Priority: {entry.priority}/5</Badge>}
                  {entry.on_hold && <Badge bg="secondary">On hold</Badge>}
                  {kind === 'idea' && tags.assignments.filter((item) => item.idea_id === entry.id).map((item) =>
                    <Badge bg="info" text="dark" key={item.tag_id}>{tags.tags.find((tag) => tag.id === item.tag_id)?.name ?? `Unavailable tag (${item.tag_id})`}</Badge>)}
                </div>
                <div className="d-flex flex-wrap gap-2 mt-2">
                  {!minimal && <Button size="sm" variant="outline-secondary" disabled={busy || editing !== null}
                    aria-label={`${entry.on_hold ? 'Remove hold' : 'Put on hold'}: ${entry.title}`}
                    onClick={() => void toggleHold(entry)}>{entry.on_hold ? 'Remove hold' : 'Put on hold'}</Button>}
                  <Button size="sm" variant="outline-primary" disabled={busy || editing !== null}
                    aria-label={`Edit ${noun}: ${entry.title}`}
                    onClick={() => {
                      setEditing(entry); setEdit(fieldsFor(entry)); setError(null); setSuccess(null)
                      if (kind === 'idea') {
                        setEditTagIds(tags.assignments.filter((item) => item.idea_id === entry.id).map((item) => item.tag_id))
                        setEditTagName('')
                      }
                    }}>Edit</Button>
                  <Button size="sm" variant="outline-danger" disabled={busy || editing !== null}
                    aria-label={`Delete ${noun}: ${entry.title}`}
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
