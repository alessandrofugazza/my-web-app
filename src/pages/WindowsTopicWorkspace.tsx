import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import Alert from 'react-bootstrap/Alert'
import Button from 'react-bootstrap/Button'
import Badge from 'react-bootstrap/Badge'
import Card from 'react-bootstrap/Card'
import Form from 'react-bootstrap/Form'
import ListGroup from 'react-bootstrap/ListGroup'
import Spinner from 'react-bootstrap/Spinner'
import ConfirmDeleteModal from '../components/ConfirmDeleteModal'
import CommentInput from '../components/CommentInput'
import CommentText, { CommentBlock } from '../components/CommentText'
import { supabase } from '../supabase'
import { emptyResourceFields, resourceValues, topicCheckOutValues } from './resourceFields'
import type { ResourceFields } from './resourceFields'

type Section = 'buffer' | 'learn' | 'sources' | 'check_out'
interface Entry {
  id: string
  topic_id: string
  section: Section
  content: string
  revision: string
  created_at: string
  last_edited_at: string | null
  resource_comment: string | null
  resource_relevance: number | null
  resource_link: string | null
  resource_up_next: boolean
}

const sections: { id: Exclude<Section, 'buffer'>; label: string; placeholder: string }[] = [
  { id: 'learn', label: 'Learn', placeholder: 'Add something to learn' },
  { id: 'sources', label: 'Resources', placeholder: 'Resource title' },
  { id: 'check_out', label: 'Things to check out', placeholder: 'Title' },
]

const emptyDrafts: Record<Section, string> = { buffer: '', learn: '', sources: '', check_out: '' }
const columns = 'id, topic_id, section, content, revision, created_at, last_edited_at, resource_comment, resource_relevance, resource_link, resource_up_next'

function ResourceInputs({ id, fields, onChange, disabled, showRelevance = true }: {
  id: string
  fields: ResourceFields
  onChange: (value: ResourceFields) => void
  disabled: boolean
  showRelevance?: boolean
}) {
  return (
    <>
      <Form.Group controlId={`${id}-comment`} className="mt-2">
        <Form.Label>Comment (optional)</Form.Label>
        <CommentInput value={fields.comment} disabled={disabled} maxLength={showRelevance ? undefined : 2000}
          onChange={(comment) => onChange({ ...fields, comment })} />
      </Form.Group>
      {showRelevance && <Form.Group controlId={`${id}-relevance`} className="mt-2">
        <Form.Label>Relevance (optional)</Form.Label>
        <Form.Select value={fields.relevance} disabled={disabled}
          onChange={(event) => onChange({ ...fields, relevance: event.target.value })}>
          <option value="">Not set</option>
          {[1, 2, 3, 4, 5].map((rating) => <option key={rating} value={rating}>{rating}</option>)}
        </Form.Select>
      </Form.Group>}
      <Form.Group controlId={`${id}-link`} className="mt-2">
        <Form.Label>Link (optional)</Form.Label>
        <Form.Control type="url" placeholder="https://example.com" value={fields.link} disabled={disabled} maxLength={showRelevance ? undefined : 2048}
          onChange={(event) => onChange({ ...fields, link: event.target.value })} />
      </Form.Group>
    </>
  )
}

async function loadEntries(userId: string, topicId: string) {
  const entries: Entry[] = []
  while (true) {
    const { data, error, count } = await supabase.from('windows_topic_entries')
      .select(columns, { count: 'exact' }).eq('user_id', userId).eq('topic_id', topicId)
      .order('created_at', { ascending: false }).order('id', { ascending: false })
      .range(entries.length, entries.length + 999)
      .overrideTypes<Entry[], { merge: false }>()
    if (error) return { entries: null, error: error.message }
    if (count === null || (data.length === 0 && entries.length < count)) {
      return { entries: null, error: 'Could not retrieve all topic entries.' }
    }
    entries.push(...data)
    if (entries.length >= count) return { entries, error: null }
  }
}

export default function WindowsTopicWorkspace({ userId, topicId, onDirtyChange, onBusyChange, onSuccess, onBufferChange, onCountsChange }: {
  userId: string
  topicId: string
  onDirtyChange: (dirty: boolean) => void
  onBusyChange: (busy: boolean) => void
  onSuccess: (message: string) => void
  onBufferChange: () => void
  onCountsChange: () => void
}) {
  const [entries, setEntries] = useState<Entry[]>([])
  const [drafts, setDrafts] = useState<Record<Section, string>>(emptyDrafts)
  const [editing, setEditing] = useState<Entry | null>(null)
  const [editContent, setEditContent] = useState('')
  const [resourceDraft, setResourceDraft] = useState<ResourceFields>(emptyResourceFields)
  const [checkOutDraft, setCheckOutDraft] = useState<ResourceFields>(emptyResourceFields)
  const [resourceEdit, setResourceEdit] = useState<ResourceFields>(emptyResourceFields)
  const [pendingDelete, setPendingDelete] = useState<Entry | null>(null)
  const [notepad, setNotepad] = useState('')
  const [savedNotepad, setSavedNotepad] = useState<{ content: string; revision: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const notepadDirty = notepad !== (savedNotepad?.content ?? '')
  const dirty = notepadDirty || Object.values(drafts).some((draft) => draft.length > 0)
    || Object.values(resourceDraft).some((value) => value.length > 0)
    || Object.values(checkOutDraft).some((value) => value.length > 0)
    || (editing !== null && (editContent !== editing.content
      || ((editing.section === 'sources' || editing.section === 'check_out') && (resourceEdit.comment !== (editing.resource_comment ?? '')
        || resourceEdit.relevance !== (editing.resource_relevance?.toString() ?? '')
        || resourceEdit.link !== (editing.resource_link ?? '')))))

  useEffect(() => { onDirtyChange(dirty) }, [dirty, onDirtyChange])
  useEffect(() => { onBusyChange(saving) }, [saving, onBusyChange])

  useEffect(() => {
    let active = true
    async function load() {
      const [entryResult, padResult] = await Promise.all([
        loadEntries(userId, topicId),
        supabase.from('windows_topic_notepads').select('content, revision')
          .eq('user_id', userId).eq('topic_id', topicId).maybeSingle(),
      ])
      if (!active) return
      if (entryResult.error || padResult.error || entryResult.entries === null) {
        setLoadFailed(true)
        setError(`Could not load topic workspace: ${entryResult.error ?? padResult.error?.message}`)
      } else {
        setEntries(entryResult.entries)
        setSavedNotepad(padResult.data)
        setNotepad(padResult.data?.content ?? '')
      }
      setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [userId, topicId])

  async function addEntry(event: FormEvent, section: Section) {
    event.preventDefault()
    const content = drafts[section].trim()
    if (!content) {
      setError('Enter some text before adding an entry.')
      return
    }
    const resource = section === 'sources' ? resourceValues(resourceDraft)
      : section === 'check_out' ? topicCheckOutValues(content, checkOutDraft) : null
    if (resource?.error) { setError(resource.error); return }
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await supabase.from('windows_topic_entries')
      .insert({ user_id: userId, topic_id: topicId, section, content, ...resource?.values }).select(columns)
      .single().overrideTypes<Entry, { merge: false }>()
    if (saveError) setError(`Could not add entry: ${saveError.message}`)
    else {
      setEntries((current) => [data, ...current])
      setDrafts((current) => ({ ...current, [section]: '' }))
      if (section === 'sources') setResourceDraft(emptyResourceFields)
      if (section === 'check_out') setCheckOutDraft(emptyResourceFields)
      onCountsChange()
      onSuccess(`Added to ${sections.find((item) => item.id === section)?.label ?? section}.`)
    }
    setSaving(false)
  }

  async function updateEntry(entry: Entry, changes: Partial<Pick<Entry, 'content' | 'section' | 'resource_comment' | 'resource_relevance' | 'resource_link'>>) {
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await supabase.from('windows_topic_entries')
      .update(changes).eq('id', entry.id).eq('user_id', userId).eq('topic_id', topicId)
      .eq('revision', entry.revision).select(columns)
      .maybeSingle().overrideTypes<Entry | null, { merge: false }>()
    if (saveError) setError(`Could not update entry: ${saveError.message}`)
    else if (!data) setError('This entry changed or was removed elsewhere. Reload the page before trying again.')
    else {
      setEntries((current) => current.map((item) => item.id === entry.id ? data : item))
      setEditing(null)
      if (changes.section === 'buffer') { onBufferChange(); onCountsChange() }
      onSuccess(changes.section
        ? `Moved to ${changes.section === 'buffer' ? 'Notes buffer' : sections.find((item) => item.id === changes.section)?.label ?? changes.section}.`
        : 'Entry saved.')
    }
    setSaving(false)
  }

  async function setUpNext(entry: Entry) {
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await supabase.rpc('website_set_resource_up_next', {
      p_entry_id: entry.id, p_revision: entry.revision, p_up_next: !entry.resource_up_next,
    }).select(columns).overrideTypes<Entry[], { merge: false }>()
    if (saveError) setError(`Could not update Up next: ${saveError.message}`)
    else if (!Array.isArray(data) || !data.some((item) => item.id === entry.id)) {
      setError('Could not confirm the Up next change. Reload the page before trying again.')
    } else {
      setEntries((current) => current.map((item) => {
        const updated = data.find((row) => row.id === item.id) ?? item
        return !entry.resource_up_next && updated.section === 'sources'
          ? { ...updated, resource_up_next: updated.id === entry.id }
          : updated
      }))
      onSuccess(entry.resource_up_next ? 'Up next cleared.' : 'Resource marked as Up next.')
    }
    setSaving(false)
  }

  async function deleteEntry() {
    if (!pendingDelete) return
    setSaving(true)
    setError(null)
    const { data, error: deleteError } = await supabase.from('windows_topic_entries').delete()
      .eq('id', pendingDelete.id).eq('user_id', userId).eq('topic_id', topicId)
      .eq('revision', pendingDelete.revision).select('id').maybeSingle()
    if (deleteError) setError(`Could not delete entry: ${deleteError.message}`)
    else if (!data) setError('This entry changed or was removed elsewhere. Reload the page before trying again.')
    else {
      setEntries((current) => current.filter((entry) => entry.id !== pendingDelete.id))
      if (editing?.id === pendingDelete.id) setEditing(null)
      setPendingDelete(null)
      onCountsChange()
      onSuccess('Entry deleted.')
    }
    setSaving(false)
  }

  async function saveNotepad(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    const result = savedNotepad === null
      ? await supabase.from('windows_topic_notepads').insert({ user_id: userId, topic_id: topicId, content: notepad })
        .select('content, revision').single()
      : await supabase.from('windows_topic_notepads').update({ content: notepad })
        .eq('user_id', userId).eq('topic_id', topicId).eq('revision', savedNotepad.revision)
        .select('content, revision').maybeSingle()
    if (result.error) setError(`Could not save notepad: ${result.error.message}`)
    else if (!result.data) setError('The notepad changed elsewhere. Copy your text and reload the page before saving.')
    else {
      setSavedNotepad(result.data)
      onCountsChange()
      onSuccess('Notepad saved.')
    }
    setSaving(false)
  }

  if (loading) return <Spinner animation="border" role="status"><span className="visually-hidden">Loading topic workspace...</span></Spinner>
  if (loadFailed) return <Alert variant="danger">{error} Reload the page to try again.</Alert>

  return (
    <>
      {error && !pendingDelete && <Alert variant="danger" dismissible onClose={() => setError(null)}>{error}</Alert>}
      {sections.map((section) => (
        <Card className="shadow-sm border-secondary mb-3" key={section.id}>
          <Card.Header><h3 id={`topic-subsection-${section.id === 'sources' ? 'resources' : section.id}`}
            tabIndex={-1} className="h5 mb-0 topic-subsection-heading">{section.label}</h3></Card.Header>
          <Card.Body>
            <Form onSubmit={(event) => void addEntry(event, section.id)} className="mb-3">
              <Form.Group controlId={`windows-topic-new-${section.id}`}>
                <Form.Label className={section.id === 'learn' ? 'visually-hidden' : undefined}>
                  {section.id === 'learn' ? section.placeholder : 'Title'}
                </Form.Label>
                <CommentInput rows={2} placeholder={section.placeholder} value={drafts[section.id]}
                  maxLength={section.id === 'check_out' ? 200 : undefined} disabled={saving}
                  onChange={(value) => setDrafts((current) => ({ ...current, [section.id]: value }))} />
              </Form.Group>
              {section.id === 'sources' && <ResourceInputs id="new-resource" fields={resourceDraft} onChange={setResourceDraft} disabled={saving} />}
              {section.id === 'check_out' && <ResourceInputs id="new-topic-check-out" fields={checkOutDraft} onChange={setCheckOutDraft} disabled={saving} showRelevance={false} />}
              <Button type="submit" className="mt-2" disabled={saving}>Add</Button>
            </Form>
            {entries.filter((entry) => entry.section === section.id).length === 0 ? (
              <p className="text-secondary mb-0">No entries yet.</p>
            ) : (
              <ListGroup>
                {entries.filter((entry) => entry.section === section.id).map((entry) => (
                  <ListGroup.Item key={entry.id}>
                    {editing?.id === entry.id ? (
                      <Form onSubmit={(event) => {
                        event.preventDefault()
                        if (!editContent.trim()) { setError('Entry text cannot be empty.'); return }
                        const resource = section.id === 'sources' ? resourceValues(resourceEdit)
                          : section.id === 'check_out' ? topicCheckOutValues(editContent, resourceEdit) : null
                        if (resource?.error) { setError(resource.error); return }
                        void updateEntry(entry, { content: editContent.trim(), ...resource?.values })
                      }}>
                        <Form.Group controlId={`edit-entry-${entry.id}`}>
                          <Form.Label>{section.id === 'learn' ? 'Entry' : 'Title'}</Form.Label>
                          <CommentInput rows={3} value={editContent} disabled={saving} maxLength={section.id === 'check_out' ? 200 : undefined}
                            onChange={setEditContent} />
                        </Form.Group>
                        {section.id === 'sources' && <ResourceInputs id={`edit-resource-${entry.id}`} fields={resourceEdit} onChange={setResourceEdit} disabled={saving} />}
                        {section.id === 'check_out' && <ResourceInputs id={`edit-topic-check-out-${entry.id}`} fields={resourceEdit} onChange={setResourceEdit} disabled={saving} showRelevance={false} />}
                        <div className="d-flex gap-2 mt-2">
                          <Button type="submit" size="sm" disabled={saving}>Save</Button>
                          <Button type="button" size="sm" variant="outline-secondary" disabled={saving} onClick={() => setEditing(null)}>Cancel</Button>
                        </div>
                      </Form>
                    ) : (
                      <>
                        <div className="text-break" style={{ whiteSpace: 'pre-wrap' }}>
                          {section.id !== 'learn' ? <strong><CommentText text={entry.content} /></strong> : <CommentText text={entry.content} />}
                        </div>
                        {section.id === 'sources' && entry.resource_up_next && <Badge bg="primary" className="mt-1">Up next</Badge>}
                        {entry.resource_comment && <CommentBlock text={entry.resource_comment} />}
                        {entry.resource_relevance !== null && <div>Relevance: {entry.resource_relevance}/5</div>}
                        {entry.resource_link && (
                          <div className="text-break">Link: {resourceValues({ comment: '', relevance: '', link: entry.resource_link }).error
                            ? entry.resource_link
                            : <a href={entry.resource_link} target="_blank" rel="noopener noreferrer">{entry.resource_link}</a>}</div>
                        )}
                        <div className="small text-secondary mt-1">
                          Added {new Date(entry.created_at).toLocaleString()}
                          {section.id === 'sources' && <> · Last edited: {entry.last_edited_at ? new Date(entry.last_edited_at).toLocaleString() : 'Not recorded'}</>}
                        </div>
                        <div className="d-flex flex-wrap gap-2 mt-2">
                          {section.id === 'sources' && <Button size="sm"
                            variant={entry.resource_up_next ? 'primary' : 'outline-primary'}
                            aria-pressed={entry.resource_up_next} disabled={saving || editing !== null}
                            onClick={() => void setUpNext(entry)}>
                            {entry.resource_up_next ? 'Clear Up next' : 'Mark as Up next'}
                          </Button>}
                          <Button size="sm" variant="outline-primary" disabled={saving || editing !== null}
                            onClick={() => {
                              setEditing(entry)
                              setEditContent(entry.content)
                              setResourceEdit({
                                comment: entry.resource_comment ?? '',
                                relevance: entry.resource_relevance?.toString() ?? '',
                                link: entry.resource_link ?? '',
                              })
                            }}>Edit</Button>
                          <Button size="sm" variant="outline-danger" disabled={saving || editing !== null}
                            onClick={() => { setError(null); setPendingDelete(entry) }}>Delete</Button>
                          {section.id !== 'check_out' && <Button size="sm" variant="outline-secondary" disabled={saving || editing !== null}
                            onClick={() => void updateEntry(entry, { section: 'buffer' })}>Move to buffer</Button>}
                        </div>
                      </>
                    )}
                  </ListGroup.Item>
                ))}
              </ListGroup>
            )}
          </Card.Body>
        </Card>
      ))}
      <Card className="shadow-sm border-secondary mb-3">
        <Card.Header><h3 id="topic-subsection-notepad" tabIndex={-1} className="h5 mb-0 topic-subsection-heading">General notepad</h3></Card.Header>
        <Card.Body>
          <Form onSubmit={(event) => void saveNotepad(event)}>
            <Form.Group controlId="windows-topic-notepad">
              <Form.Label className="visually-hidden">General notepad</Form.Label>
              <CommentInput rows={8} value={notepad} disabled={saving} onChange={setNotepad} />
            </Form.Group>
            <Button className="mt-2" type="submit" disabled={saving || !notepadDirty}>Save notepad</Button>
            {notepadDirty && <span className="text-secondary ms-2">Unsaved changes</span>}
          </Form>
        </Card.Body>
      </Card>
      <ConfirmDeleteModal show={pendingDelete !== null} message="Delete this entry permanently?"
        error={error} busy={saving} onCancel={() => { setPendingDelete(null); setError(null) }} onConfirm={() => void deleteEntry()} />
    </>
  )
}
