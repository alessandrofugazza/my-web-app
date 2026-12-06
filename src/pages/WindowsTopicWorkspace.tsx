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
import { emptyResourceDetails, emptyResourceFields, resourceDetailsValues, resourceValues, retainedResourceSource, topicCheckOutValues } from './resourceFields'
import type { ResourceDetails, ResourceFields } from './resourceFields'

type Section = 'buffer' | 'learn' | 'sources' | 'less_relevant_sources' | 'resource_origins' | 'check_out'
type ResourceSection = 'sources' | 'less_relevant_sources'
type SourceTarget = ResourceSection | 'edit' | 'manage'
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
  resource_quote: string | null
  resource_source_id: string | null
  resource_source_name: string | null
}

type SectionDefinition = { id: Exclude<Section, 'buffer' | 'resource_origins'>; label: string; placeholder: string }
const lessRelevantSection: SectionDefinition = { id: 'less_relevant_sources', label: 'Less important resources', placeholder: 'Resource title' }
const sections: SectionDefinition[] = [
  { id: 'learn', label: 'Learn', placeholder: 'Add something to learn' },
  { id: 'sources', label: 'Resources', placeholder: 'Resource title' },
  lessRelevantSection,
  { id: 'check_out', label: 'Things to check out', placeholder: 'Title' },
]

const emptyDrafts: Record<Section, string> = { buffer: '', learn: '', sources: '', less_relevant_sources: '', resource_origins: '', check_out: '' }
const columns = 'id, topic_id, section, content, revision, created_at, last_edited_at, resource_comment, resource_relevance, resource_link, resource_up_next, resource_quote, resource_source_id, resource_source_name'

function isResourceSection(section: Section): section is ResourceSection {
  return section === 'sources' || section === 'less_relevant_sources'
}

function resourceFieldsFor(entry: Entry): ResourceDetails {
  return {
    comment: entry.resource_comment ?? '', relevance: entry.resource_relevance?.toString() ?? '',
    link: entry.resource_link ?? '', quote: entry.resource_quote ?? '',
    sourceId: entry.resource_source_id ?? (entry.resource_source_name ? retainedResourceSource : ''),
  }
}

function ResourceInputs({ id, fields, onChange, disabled, showRelevance = true, checkOutLimits = false }: {
  id: string
  fields: ResourceFields
  onChange: (value: ResourceFields) => void
  disabled: boolean
  showRelevance?: boolean
  checkOutLimits?: boolean
}) {
  return (
    <>
      <Form.Group controlId={`${id}-comment`} className="mt-2">
        <Form.Label>Comment (optional)</Form.Label>
        <CommentInput value={fields.comment} disabled={disabled} maxLength={checkOutLimits ? 2000 : undefined}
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
        <Form.Control type="url" placeholder="https://example.com" value={fields.link} disabled={disabled} maxLength={checkOutLimits ? 2048 : undefined}
          onChange={(event) => onChange({ ...fields, link: event.target.value })} />
      </Form.Group>
    </>
  )
}

function ResourceProvenanceInputs({ id, fields, sources, retainedName, sourceDraft, disabled, onChange, onSourceDraftChange, onAddSource }: {
  id: string
  fields: ResourceDetails
  sources: Entry[]
  retainedName: string | null
  sourceDraft: string
  disabled: boolean
  onChange: (value: ResourceDetails) => void
  onSourceDraftChange: (value: string) => void
  onAddSource: () => void
}) {
  return (
    <>
      <Form.Group controlId={`${id}-quote`} className="mt-2">
        <Form.Label>Quote (optional)</Form.Label>
        <CommentInput rows={3} maxLength={10000} value={fields.quote} disabled={disabled}
          onChange={(quote) => onChange({ ...fields, quote })} />
      </Form.Group>
      <Form.Group controlId={`${id}-source`} className="mt-2">
        <Form.Label>Source (optional)</Form.Label>
        <Form.Select value={fields.sourceId} disabled={disabled}
          onChange={(event) => onChange({ ...fields, sourceId: event.target.value })}>
          <option value="">Not set</option>
          {retainedName && <option value={retainedResourceSource}>{retainedName} (removed from list)</option>}
          {sources.map((source) => <option key={source.id} value={source.id}>{source.content}</option>)}
        </Form.Select>
      </Form.Group>
      <Form.Group controlId={`${id}-new-source`} className="mt-2">
        <Form.Label>Add a source to this topic</Form.Label>
        <div className="d-flex gap-2">
          <Form.Control maxLength={200} value={sourceDraft} disabled={disabled}
            onChange={(event) => onSourceDraftChange(event.target.value)} />
          <Button type="button" variant="outline-secondary" disabled={disabled} onClick={onAddSource}>Add source</Button>
        </div>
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
  const [resourceDraft, setResourceDraft] = useState<ResourceDetails>(emptyResourceDetails)
  const [lessRelevantDraft, setLessRelevantDraft] = useState<ResourceDetails>(emptyResourceDetails)
  const [checkOutDraft, setCheckOutDraft] = useState<ResourceFields>(emptyResourceFields)
  const [resourceEdit, setResourceEdit] = useState<ResourceDetails>(emptyResourceDetails)
  const [sourceDrafts, setSourceDrafts] = useState<Record<SourceTarget, string>>({
    sources: '', less_relevant_sources: '', edit: '', manage: '',
  })
  const [sourceManagerOpen, setSourceManagerOpen] = useState(false)
  const [editingSource, setEditingSource] = useState<Entry | null>(null)
  const [sourceName, setSourceName] = useState('')
  const [pendingSourceDelete, setPendingSourceDelete] = useState<Entry | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Entry | null>(null)
  const [notepad, setNotepad] = useState('')
  const [savedNotepad, setSavedNotepad] = useState<{ content: string; revision: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const notepadDirty = notepad !== (savedNotepad?.content ?? '')
  const sources = entries.filter((entry) => entry.section === 'resource_origins')
    .sort((a, b) => a.content.localeCompare(b.content, undefined, { sensitivity: 'base' }) || a.id.localeCompare(b.id))
  const dirty = notepadDirty || Object.values(drafts).some((draft) => draft.length > 0)
    || Object.values(resourceDraft).some((value) => value.length > 0)
    || Object.values(lessRelevantDraft).some((value) => value.length > 0)
    || Object.values(checkOutDraft).some((value) => value.length > 0)
    || Object.values(sourceDrafts).some((value) => value.length > 0)
    || (editingSource !== null && sourceName !== editingSource.content)
    || (editing !== null && (editContent !== editing.content
      || ((isResourceSection(editing.section) || editing.section === 'check_out') && (resourceEdit.comment !== (editing.resource_comment ?? '')
        || resourceEdit.relevance !== (editing.resource_relevance?.toString() ?? '')
        || resourceEdit.link !== (editing.resource_link ?? '')
        || (isResourceSection(editing.section) && (resourceEdit.quote !== (editing.resource_quote ?? '')
          || resourceEdit.sourceId !== resourceFieldsFor(editing).sourceId))))))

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
    if (isResourceSection(section) && sourceDrafts[section].trim()) {
      setError('Add the new source or clear its name before saving the resource.')
      return
    }
    const content = drafts[section].trim()
    if (!content) {
      setError('Enter some text before adding an entry.')
      return
    }
    const resource = isResourceSection(section)
      ? resourceDetailsValues(section === 'sources' ? resourceDraft : lessRelevantDraft, sources.map(({ id }) => id))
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
      if (section === 'sources') setResourceDraft(emptyResourceDetails)
      if (section === 'less_relevant_sources') setLessRelevantDraft(emptyResourceDetails)
      if (section === 'check_out') setCheckOutDraft(emptyResourceFields)
      onCountsChange()
      onSuccess(`Added to ${sections.find((item) => item.id === section)?.label ?? section}.`)
    }
    setSaving(false)
  }

  async function updateEntry(entry: Entry, changes: Partial<Pick<Entry, 'content' | 'section' | 'resource_comment' | 'resource_relevance' | 'resource_link' | 'resource_quote' | 'resource_source_id' | 'resource_source_name'>>) {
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
      if (changes.section) {
        if (changes.section === 'buffer') onBufferChange()
        onCountsChange()
      }
      onSuccess(changes.section
        ? `Moved to ${changes.section === 'buffer' ? 'Notes buffer' : sections.find((item) => item.id === changes.section)?.label ?? changes.section}.`
        : 'Entry saved.')
    }
    setSaving(false)
  }

  async function addSource(target: SourceTarget) {
    const name = sourceDrafts[target].trim()
    if (!name || name.length > 200) { setError('Enter a source name of up to 200 characters.'); return }
    setSaving(true)
    setError(null)
    const result = await supabase.from('windows_topic_entries')
      .insert({ user_id: userId, topic_id: topicId, section: 'resource_origins', content: name })
      .select(columns).single().overrideTypes<Entry, { merge: false }>()
    if (result.error) setError(`Could not add source: ${result.error.code === '23505' ? 'A source with this name already exists.' : result.error.message}`)
    else {
      const source = result.data
      setEntries((current) => [...current, source])
      setSourceDrafts((current) => ({ ...current, [target]: '' }))
      if (target === 'sources') setResourceDraft((current) => ({ ...current, sourceId: source.id }))
      if (target === 'less_relevant_sources') setLessRelevantDraft((current) => ({ ...current, sourceId: source.id }))
      if (target === 'edit') setResourceEdit((current) => ({ ...current, sourceId: source.id }))
      onSuccess('Source added.')
    }
    setSaving(false)
  }

  async function reloadAfterSourceChange() {
    const result = await loadEntries(userId, topicId)
    onBufferChange()
    if (!result.entries) {
      setLoadFailed(true)
      setError(`Source changed, but the topic workspace could not be reloaded: ${result.error}`)
      return false
    }
    setEntries(result.entries)
    return true
  }

  async function renameSource(event: FormEvent) {
    event.preventDefault()
    if (!editingSource) return
    const name = sourceName.trim()
    if (!name || name.length > 200) { setError('Enter a source name of up to 200 characters.'); return }
    setSaving(true)
    setError(null)
    const result = await supabase.from('windows_topic_entries').update({ content: name })
      .eq('user_id', userId).eq('topic_id', topicId).eq('id', editingSource.id).eq('section', 'resource_origins')
      .eq('revision', editingSource.revision).select('id').maybeSingle()
    if (result.error) setError(`Could not rename source: ${result.error.code === '23505' ? 'A source with this name already exists.' : result.error.message}`)
    else if (!result.data) setError('This source changed or was removed elsewhere. Reload the page before trying again.')
    else {
      setEditingSource(null)
      if (await reloadAfterSourceChange()) onSuccess('Source renamed.')
    }
    setSaving(false)
  }

  async function deleteSource() {
    if (!pendingSourceDelete) return
    setSaving(true)
    setError(null)
    const result = await supabase.from('windows_topic_entries').delete()
      .eq('user_id', userId).eq('topic_id', topicId).eq('id', pendingSourceDelete.id)
      .eq('section', 'resource_origins').eq('revision', pendingSourceDelete.revision).select('id').maybeSingle()
    if (result.error) setError(`Could not delete source: ${result.error.message}`)
    else if (!result.data) setError('This source changed or was removed elsewhere. Reload the page before trying again.')
    else {
      const deletedId = pendingSourceDelete.id
      setResourceDraft((current) => current.sourceId === deletedId ? { ...current, sourceId: '' } : current)
      setLessRelevantDraft((current) => current.sourceId === deletedId ? { ...current, sourceId: '' } : current)
      setPendingSourceDelete(null)
      if (await reloadAfterSourceChange()) onSuccess('Source removed from the list.')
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

  function renderSection(section: SectionDefinition) {
    const resourceSection = isResourceSection(section.id)
    const currentDraft = section.id === 'less_relevant_sources' ? lessRelevantDraft : resourceDraft
    const setCurrentDraft = section.id === 'less_relevant_sources' ? setLessRelevantDraft : setResourceDraft
    const sourceTarget: ResourceSection = section.id === 'less_relevant_sources' ? 'less_relevant_sources' : 'sources'
    return (
        <Card className="shadow-sm border-secondary mb-3" key={section.id}>
          <Card.Header>
            {section.id === 'less_relevant_sources'
              ? <h4 className="h6 mb-0">{section.label}</h4>
              : <h3 id={`topic-subsection-${section.id === 'sources' ? 'resources' : section.id}`}
                tabIndex={-1} className="h5 mb-0 topic-subsection-heading">{section.label}</h3>}
          </Card.Header>
          <Card.Body>
            {section.id === 'sources' && (
              <>
                <Button type="button" size="sm" variant="outline-secondary" className="mb-3"
                  aria-expanded={sourceManagerOpen} aria-controls="topic-resource-sources"
                  onClick={() => setSourceManagerOpen((current) => !current)}>
                  {sourceManagerOpen ? 'Hide source list' : 'Manage source list'}
                </Button>
                <div id="topic-resource-sources" hidden={!sourceManagerOpen} className="mb-3">
                  <h4 className="h6">Sources for this topic</h4>
                  <p className="small text-secondary">Removing a source keeps its name on existing entries; unsaved selections are cleared.</p>
                  <Form onSubmit={(event) => { event.preventDefault(); void addSource('manage') }} className="mb-3">
                    <Form.Group controlId="manage-new-resource-source">
                      <Form.Label>New source</Form.Label>
                      <Form.Control maxLength={200} value={sourceDrafts.manage} disabled={saving}
                        onChange={(event) => setSourceDrafts((current) => ({ ...current, manage: event.target.value }))} />
                    </Form.Group>
                    <Button type="submit" size="sm" className="mt-2" disabled={saving}>Add source</Button>
                  </Form>
                  {sources.length === 0 ? <p className="text-secondary">No sources yet.</p> : (
                    <ListGroup>
                      {sources.map((source) => (
                        <ListGroup.Item key={source.id}>
                          {editingSource?.id === source.id ? (
                            <Form onSubmit={(event) => void renameSource(event)}>
                              <Form.Group controlId={`rename-resource-source-${source.id}`}>
                                <Form.Label>Source name</Form.Label>
                                <Form.Control maxLength={200} value={sourceName} disabled={saving}
                                  onChange={(event) => setSourceName(event.target.value)} />
                              </Form.Group>
                              <div className="d-flex gap-2 mt-2">
                                <Button type="submit" size="sm" disabled={saving}>Save</Button>
                                <Button type="button" size="sm" variant="outline-secondary" disabled={saving}
                                  onClick={() => setEditingSource(null)}>Cancel</Button>
                              </div>
                            </Form>
                          ) : (
                            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                              <span className="text-break">{source.content}</span>
                              <div className="d-flex gap-2">
                                <Button size="sm" variant="outline-primary" disabled={saving || editing !== null || editingSource !== null}
                                  aria-label={`Rename source: ${source.content}`}
                                  onClick={() => { setEditingSource(source); setSourceName(source.content); setError(null) }}>Rename</Button>
                                <Button size="sm" variant="outline-danger" disabled={saving || editing !== null || editingSource !== null}
                                  aria-label={`Remove source: ${source.content}`}
                                  onClick={() => { setError(null); setPendingSourceDelete(source) }}>Remove</Button>
                              </div>
                            </div>
                          )}
                        </ListGroup.Item>
                      ))}
                    </ListGroup>
                  )}
                </div>
              </>
            )}
            <Form onSubmit={(event) => void addEntry(event, section.id)} className="mb-3">
              <Form.Group controlId={`windows-topic-new-${section.id}`}>
                <Form.Label className={section.id === 'learn' ? 'visually-hidden' : undefined}>
                  {section.id === 'learn' ? section.placeholder : 'Title'}
                </Form.Label>
                <CommentInput rows={2} placeholder={section.placeholder} value={drafts[section.id]}
                  maxLength={section.id === 'check_out' ? 200 : undefined} disabled={saving}
                  onChange={(value) => setDrafts((current) => ({ ...current, [section.id]: value }))} />
              </Form.Group>
              {resourceSection && <>
                <ResourceInputs id={`new-${section.id}`} fields={currentDraft}
                  onChange={(fields) => setCurrentDraft((current) => ({ ...current, ...fields }))} disabled={saving}
                  showRelevance={section.id === 'sources'} />
                <ResourceProvenanceInputs id={`new-${section.id}`} fields={currentDraft} sources={sources} retainedName={null}
                  sourceDraft={sourceDrafts[sourceTarget]} disabled={saving}
                  onChange={setCurrentDraft}
                  onSourceDraftChange={(value) => setSourceDrafts((current) => ({ ...current, [sourceTarget]: value }))}
                  onAddSource={() => void addSource(sourceTarget)} />
              </>}
              {section.id === 'check_out' && <ResourceInputs id="new-topic-check-out" fields={checkOutDraft} onChange={setCheckOutDraft} disabled={saving} showRelevance={false} checkOutLimits />}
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
                        if (resourceSection && sourceDrafts.edit.trim()) {
                          setError('Add the new source or clear its name before saving the resource.')
                          return
                        }
                        const resource = resourceSection ? resourceDetailsValues(resourceEdit, sources.map(({ id }) => id), entry.resource_source_name)
                          : section.id === 'check_out' ? topicCheckOutValues(editContent, resourceEdit) : null
                        if (resource?.error) { setError(resource.error); return }
                        void updateEntry(entry, { content: editContent.trim(), ...resource?.values })
                      }}>
                        <Form.Group controlId={`edit-entry-${entry.id}`}>
                          <Form.Label>{section.id === 'learn' ? 'Entry' : 'Title'}</Form.Label>
                          <CommentInput rows={3} value={editContent} disabled={saving} maxLength={section.id === 'check_out' ? 200 : undefined}
                            onChange={setEditContent} />
                        </Form.Group>
                        {resourceSection && <>
                          <ResourceInputs id={`edit-resource-${entry.id}`} fields={resourceEdit}
                            onChange={(fields) => setResourceEdit((current) => ({ ...current, ...fields }))} disabled={saving}
                            showRelevance={section.id === 'sources'} />
                          <ResourceProvenanceInputs id={`edit-resource-${entry.id}`} fields={resourceEdit} sources={sources}
                            retainedName={!entry.resource_source_id ? entry.resource_source_name : null}
                            sourceDraft={sourceDrafts.edit} disabled={saving} onChange={setResourceEdit}
                            onSourceDraftChange={(value) => setSourceDrafts((current) => ({ ...current, edit: value }))}
                            onAddSource={() => void addSource('edit')} />
                        </>}
                        {section.id === 'check_out' && <ResourceInputs id={`edit-topic-check-out-${entry.id}`} fields={resourceEdit}
                          onChange={(fields) => setResourceEdit((current) => ({ ...current, ...fields }))} disabled={saving} showRelevance={false} checkOutLimits />}
                        <div className="d-flex gap-2 mt-2">
                          <Button type="submit" size="sm" disabled={saving}>Save</Button>
                          <Button type="button" size="sm" variant="outline-secondary" disabled={saving}
                            onClick={() => { setEditing(null); setSourceDrafts((current) => ({ ...current, edit: '' })) }}>Cancel</Button>
                        </div>
                      </Form>
                    ) : (
                      <>
                        <div className="text-break" style={{ whiteSpace: 'pre-wrap' }}>
                          {section.id !== 'learn' ? <strong><CommentText text={entry.content} /></strong> : <CommentText text={entry.content} />}
                        </div>
                        {section.id === 'sources' && entry.resource_up_next && <Badge bg="primary" className="mt-1">Up next</Badge>}
                        {entry.resource_comment && <CommentBlock text={entry.resource_comment} />}
                        {entry.resource_quote && <CommentBlock label="Quote" text={entry.resource_quote} />}
                        {entry.resource_source_name && <div className="text-break">Source: {entry.resource_source_name}</div>}
                        {section.id !== 'less_relevant_sources' && entry.resource_relevance !== null && <div>Relevance: {entry.resource_relevance}/5</div>}
                        {entry.resource_link && (
                          <div className="text-break">Link: {resourceValues({ comment: '', relevance: '', link: entry.resource_link }).error
                            ? entry.resource_link
                            : <a href={entry.resource_link} target="_blank" rel="noopener noreferrer">{entry.resource_link}</a>}</div>
                        )}
                        <div className="small text-secondary mt-1">
                          Added {new Date(entry.created_at).toLocaleString()}
                          {resourceSection && <> · Last edited: {entry.last_edited_at ? new Date(entry.last_edited_at).toLocaleString() : 'Not recorded'}</>}
                        </div>
                        <div className="d-flex flex-wrap gap-2 mt-2">
                          {section.id === 'sources' && <Button size="sm"
                            variant={entry.resource_up_next ? 'primary' : 'outline-primary'}
                            aria-pressed={entry.resource_up_next} disabled={saving || editing !== null}
                            onClick={() => void setUpNext(entry)}>
                            {entry.resource_up_next ? 'Clear Up next' : 'Mark as Up next'}
                          </Button>}
                          <Button size="sm" variant="outline-primary" disabled={saving || editing !== null || editingSource !== null}
                            onClick={() => {
                              setEditing(entry)
                              setEditContent(entry.content)
                              setResourceEdit(resourceFieldsFor(entry))
                              setSourceDrafts((current) => ({ ...current, edit: '' }))
                            }}>Edit</Button>
                          <Button size="sm" variant="outline-danger" disabled={saving || editing !== null || editingSource !== null}
                            onClick={() => { setError(null); setPendingDelete(entry) }}>Delete</Button>
                          {resourceSection && <Button size="sm" variant="outline-secondary" disabled={saving || editing !== null || editingSource !== null}
                            onClick={() => void updateEntry(entry, { section: section.id === 'sources' ? 'less_relevant_sources' : 'sources' })}>
                            {section.id === 'sources' ? 'Move to less important' : 'Move to resources'}
                          </Button>}
                          {section.id !== 'check_out' && <Button size="sm" variant="outline-secondary" disabled={saving || editing !== null || editingSource !== null}
                            onClick={() => void updateEntry(entry, { section: 'buffer' })}>Move to buffer</Button>}
                        </div>
                      </>
                    )}
                  </ListGroup.Item>
                ))}
              </ListGroup>
            )}
            {section.id === 'sources' && <div className="mt-4">{renderSection(lessRelevantSection)}</div>}
          </Card.Body>
        </Card>
    )
  }

  return (
    <>
      {error && !pendingDelete && !pendingSourceDelete && <Alert variant="danger" dismissible onClose={() => setError(null)}>{error}</Alert>}
      {sections.filter((section) => section.id !== 'less_relevant_sources').map(renderSection)}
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
      <ConfirmDeleteModal show={pendingSourceDelete !== null}
        message={`Remove "${pendingSourceDelete?.content ?? ''}" from the source list? Existing entries keep the source name; unsaved selections are cleared.`}
        error={error} busy={saving} onCancel={() => { setPendingSourceDelete(null); setError(null) }} onConfirm={() => void deleteSource()} />
    </>
  )
}
