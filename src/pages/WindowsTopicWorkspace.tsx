import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import Alert from 'react-bootstrap/Alert'
import Button from 'react-bootstrap/Button'
import Card from 'react-bootstrap/Card'
import Form from 'react-bootstrap/Form'
import ListGroup from 'react-bootstrap/ListGroup'
import Spinner from 'react-bootstrap/Spinner'
import ConfirmDeleteModal from '../components/ConfirmDeleteModal'
import { supabase } from '../supabase'
import { isJsonObject } from './windowsTopicSnapshot'

type Section = 'buffer' | 'learn' | 'sources'
interface Entry {
  id: string
  topic_id: string
  section: Section
  content: string
  revision: string
  created_at: string
}

const sections: { id: Section; label: string; placeholder: string }[] = [
  { id: 'buffer', label: 'Notes buffer', placeholder: 'Capture a note to organize later' },
  { id: 'learn', label: 'Learn', placeholder: 'Add something to learn' },
  { id: 'sources', label: 'Future sources of learning', placeholder: 'Add a source, link, or description' },
]

const emptyDrafts: Record<Section, string> = { buffer: '', learn: '', sources: '' }
const columns = 'id, topic_id, section, content, revision, created_at'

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

export default function WindowsTopicWorkspace({ userId, topicId, onDirtyChange, onBusyChange, onSuccess }: {
  userId: string
  topicId: string
  onDirtyChange: (dirty: boolean) => void
  onBusyChange: (busy: boolean) => void
  onSuccess: (message: string) => void
}) {
  const [entries, setEntries] = useState<Entry[]>([])
  const [drafts, setDrafts] = useState<Record<Section, string>>(emptyDrafts)
  const [editing, setEditing] = useState<Entry | null>(null)
  const [editContent, setEditContent] = useState('')
  const [pendingDelete, setPendingDelete] = useState<Entry | null>(null)
  const [notepad, setNotepad] = useState('')
  const [savedNotepad, setSavedNotepad] = useState<{ content: string; revision: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const notepadDirty = notepad !== (savedNotepad?.content ?? '')
  const dirty = notepadDirty || Object.values(drafts).some((draft) => draft.length > 0)
    || (editing !== null && editContent !== editing.content)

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
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await supabase.from('windows_topic_entries')
      .insert({ user_id: userId, topic_id: topicId, section, content }).select(columns)
      .single().overrideTypes<Entry, { merge: false }>()
    if (saveError) setError(`Could not add entry: ${saveError.message}`)
    else {
      setEntries((current) => [data, ...current])
      setDrafts((current) => ({ ...current, [section]: '' }))
      onSuccess(`Added to ${sections.find((item) => item.id === section)?.label ?? section}.`)
    }
    setSaving(false)
  }

  async function updateEntry(entry: Entry, changes: { content?: string; section?: Section }) {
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
      onSuccess(changes.section
        ? `Moved to ${sections.find((item) => item.id === changes.section)?.label ?? changes.section}.`
        : 'Entry saved.')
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
      onSuccess('Entry deleted.')
    }
    setSaving(false)
  }

  async function moveToNotepad(entry: Entry) {
    setSaving(true)
    setError(null)
    const { data, error: moveError } = await supabase.rpc('website_move_topic_entry_to_notepad', {
      p_entry_id: entry.id, p_revision: entry.revision,
    })
    if (moveError) setError(`Could not move note to notepad: ${moveError.message}`)
    else if (!isJsonObject(data) || typeof data.content !== 'string' || typeof data.revision !== 'string') {
      setError('The server returned an invalid notepad. Reload the page.')
    }
    else {
      setEntries((current) => current.filter((item) => item.id !== entry.id))
      setNotepad(data.content)
      setSavedNotepad({ content: data.content, revision: data.revision })
      onSuccess('Moved to notepad.')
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
          <Card.Header><h3 className="h5 mb-0">{section.label}</h3></Card.Header>
          <Card.Body>
            <Form onSubmit={(event) => void addEntry(event, section.id)} className="mb-3">
              <Form.Group controlId={`windows-topic-new-${section.id}`}>
                <Form.Label className="visually-hidden">{section.placeholder}</Form.Label>
                <Form.Control as="textarea" rows={2} placeholder={section.placeholder} value={drafts[section.id]}
                  disabled={saving} onChange={(event) => setDrafts((current) => ({ ...current, [section.id]: event.target.value }))} />
              </Form.Group>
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
                        void updateEntry(entry, { content: editContent.trim() })
                      }}>
                        <Form.Control as="textarea" rows={3} aria-label={`Edit ${section.label} entry`}
                          value={editContent} disabled={saving} onChange={(event) => setEditContent(event.target.value)} />
                        <div className="d-flex gap-2 mt-2">
                          <Button type="submit" size="sm" disabled={saving}>Save</Button>
                          <Button type="button" size="sm" variant="outline-secondary" disabled={saving} onClick={() => setEditing(null)}>Cancel</Button>
                        </div>
                      </Form>
                    ) : (
                      <>
                        <div className="text-break" style={{ whiteSpace: 'pre-wrap' }}>{entry.content}</div>
                        <div className="small text-secondary mt-1">Added {new Date(entry.created_at).toLocaleString()}</div>
                        <div className="d-flex flex-wrap gap-2 mt-2">
                          <Button size="sm" variant="outline-primary" disabled={saving || editing !== null}
                            onClick={() => { setEditing(entry); setEditContent(entry.content) }}>Edit</Button>
                          <Button size="sm" variant="outline-danger" disabled={saving || editing !== null}
                            onClick={() => { setError(null); setPendingDelete(entry) }}>Delete</Button>
                          {section.id === 'buffer' && (
                            <>
                              <Button size="sm" variant="outline-secondary" disabled={saving || editing !== null}
                                onClick={() => void updateEntry(entry, { section: 'learn' })}>Move to Learn</Button>
                              <Button size="sm" variant="outline-secondary" disabled={saving || editing !== null}
                                onClick={() => void updateEntry(entry, { section: 'sources' })}>Move to sources</Button>
                              <Button size="sm" variant="outline-secondary" disabled={saving || editing !== null || notepadDirty}
                                title={notepadDirty ? 'Save or discard notepad changes first' : undefined}
                                onClick={() => void moveToNotepad(entry)}>Move to notepad</Button>
                            </>
                          )}
                          {section.id !== 'buffer' && (
                            <Button size="sm" variant="outline-secondary" disabled={saving || editing !== null}
                              onClick={() => void updateEntry(entry, { section: 'buffer' })}>Move to buffer</Button>
                          )}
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
        <Card.Header><h3 className="h5 mb-0">General notepad</h3></Card.Header>
        <Card.Body>
          <Form onSubmit={(event) => void saveNotepad(event)}>
            <Form.Group controlId="windows-topic-notepad">
              <Form.Label className="visually-hidden">General notepad</Form.Label>
              <Form.Control as="textarea" rows={8} value={notepad} disabled={saving}
                onChange={(event) => setNotepad(event.target.value)} />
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
