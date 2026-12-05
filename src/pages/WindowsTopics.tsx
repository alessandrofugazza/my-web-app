import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import Alert from 'react-bootstrap/Alert'
import Button from 'react-bootstrap/Button'
import Card from 'react-bootstrap/Card'
import Col from 'react-bootstrap/Col'
import Form from 'react-bootstrap/Form'
import ListGroup from 'react-bootstrap/ListGroup'
import Row from 'react-bootstrap/Row'
import Spinner from 'react-bootstrap/Spinner'
import Toast from 'react-bootstrap/Toast'
import ToastContainer from 'react-bootstrap/ToastContainer'
import { useAuth } from '../AuthContext'
import { supabase } from '../supabase'
import NoteBuffer from './NoteBuffer'
import TopicClassification from './TopicClassification'
import TopicLabelFields from './TopicLabelFields'
import TopicLabelManager from './TopicLabelManager'
import { combineNoteTopics } from './noteTopics'
import type { NoteTopic, WebsiteTopic } from './noteTopics'
import { useTopicLabels } from './useTopicLabels'
import WindowsTopicWorkspace from './WindowsTopicWorkspace'
import { isJsonObject, parseWindowsTopics } from './windowsTopicSnapshot'
import type { WindowsTopic } from './windowsTopicSnapshot'

function TopicDetails({ topic }: { topic: WindowsTopic }) {
  const { cover, ...otherDetails } = topic.details ?? {}
  return (
    <Card className="shadow-sm border-secondary mb-3">
      <Card.Header><h2 className="h5 mb-0">{topic.name}</h2></Card.Header>
      <Card.Body>
        <p className="mb-2">Topic ID: {topic.id}</p>
        {typeof topic.snapshot?.incomplete === 'boolean' && (
          <p className="mb-2">Incomplete: {topic.snapshot.incomplete ? 'Yes' : 'No'}</p>
        )}
        {typeof topic.snapshot?.notes === 'string' && (
          <>
            <h3 className="h6">Windows app notes</h3>
            <p className="text-break" style={{ whiteSpace: 'pre-wrap' }}>{topic.snapshot.notes || 'No notes.'}</p>
          </>
        )}
        {typeof cover === 'string' && cover && (
          <div className="mb-3"><img src={`data:image/png;base64,${cover}`} alt={`${topic.name} Kindle cover`} style={{ maxWidth: '12rem', maxHeight: '16rem' }} /></div>
        )}
        <details>
          <summary>All Windows topic data (read-only)</summary>
          <pre className="text-break mt-2 mb-0" style={{ whiteSpace: 'pre-wrap' }}>
            {JSON.stringify({ details: topic.details ? otherDetails : null, snapshot: topic.snapshot, activity: topic.activity }, null, 2)}
          </pre>
        </details>
      </Card.Body>
    </Card>
  )
}

async function loadWebsiteTopics(userId: string) {
  const topics: WebsiteTopic[] = []
  while (true) {
    const { data, error, count } = await supabase.from('website_note_topics')
      .select('id, name', { count: 'exact' }).eq('user_id', userId)
      .order('created_at', { ascending: true }).order('id', { ascending: true })
      .range(topics.length, topics.length + 999).overrideTypes<WebsiteTopic[], { merge: false }>()
    if (error || count === null || (data.length === 0 && topics.length < count)) {
      return { topics: null, error: error?.message ?? 'Could not retrieve all website topics.' }
    }
    topics.push(...data)
    if (topics.length >= count) return { topics, error: null }
  }
}

function WindowsTopicsForUser({ userId }: { userId: string }) {
  const [topics, setTopics] = useState<NoteTopic[]>([])
  const [appState, setAppState] = useState<unknown>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [revision, setRevision] = useState(0)
  const [loadedRevision, setLoadedRevision] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [websiteError, setWebsiteError] = useState<string | null>(null)
  const [topicName, setTopicName] = useState('')
  const [newTopicCategory, setNewTopicCategory] = useState<string | null>(null)
  const [newTopicTags, setNewTopicTags] = useState<string[]>([])
  const [newTopicLabelDraft, setNewTopicLabelDraft] = useState(false)
  const [newTopicLabelCreating, setNewTopicLabelCreating] = useState(false)
  const [topicSaving, setTopicSaving] = useState(false)
  const [topicSaveError, setTopicSaveError] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)
  const [bufferDirty, setBufferDirty] = useState(false)
  const [classificationDirty, setClassificationDirty] = useState(false)
  const [labelsDirty, setLabelsDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [bufferBusy, setBufferBusy] = useState(false)
  const [classificationBusy, setClassificationBusy] = useState(false)
  const [bufferRevision, setBufferRevision] = useState(0)
  const [workspaceRevision, setWorkspaceRevision] = useState(0)
  const [notifications, setNotifications] = useState<{ id: number; message: string }[]>([])
  const nextNotificationId = useRef(0)
  const notifySuccess = useCallback((message: string) => {
    const id = nextNotificationId.current++
    setNotifications((current) => [...current, { id, message }])
  }, [])
  const labels = useTopicLabels(userId, notifySuccess)

  useEffect(() => {
    let active = true
    async function load() {
      const [windowsResult, websiteResult] = await Promise.all([
        supabase.rpc('website_load_windows_topics'),
        loadWebsiteTopics(userId),
      ])
      if (!active) return
      let windows: WindowsTopic[] = []
      let windowsError: string | null = null
      if (windowsResult.error) windowsError = `Could not load Windows topics: ${windowsResult.error.message}`
      else {
        try {
          windows = parseWindowsTopics(windowsResult.data)
          setAppState(isJsonObject(windowsResult.data) ? windowsResult.data.app_state : null)
        } catch (parseError) {
          windowsError = parseError instanceof Error ? parseError.message : 'Could not read the Windows topics.'
        }
      }
      setError(windowsError)
      setWebsiteError(websiteResult.error ? `Could not load website topics: ${websiteResult.error}` : null)
      try {
        setTopics(combineNoteTopics(windows, websiteResult.topics ?? []))
        if (revision > 0 && !windowsError && !websiteResult.error) notifySuccess('Topics refreshed.')
      } catch (combineError) {
        setTopics([])
        setWebsiteError(combineError instanceof Error ? combineError.message : 'Could not combine topics.')
      }
      setLoadedRevision(revision)
    }
    void load()
    return () => { active = false }
  }, [revision, userId, notifySuccess])

  useEffect(() => {
    if (!dirty && !bufferDirty && !classificationDirty && !labelsDirty && !topicName
      && !newTopicCategory && newTopicTags.length === 0 && !newTopicLabelDraft) return
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault()
    }
    function warnOnNavigation(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      const target = event.target
      if (!(target instanceof Element)) return
      const link = target.closest('a[href]')
      if (!(link instanceof HTMLAnchorElement) || (link.target && link.target !== '_self') || link.hasAttribute('download')) return
      const destination = new URL(link.href)
      if (destination.origin === window.location.origin && destination.pathname !== window.location.pathname
        && !window.confirm('Discard unsaved topic changes?')) {
        event.preventDefault()
      }
    }
    window.addEventListener('beforeunload', warn)
    document.addEventListener('click', warnOnNavigation, true)
    return () => {
      window.removeEventListener('beforeunload', warn)
      document.removeEventListener('click', warnOnNavigation, true)
    }
  }, [dirty, bufferDirty, classificationDirty, labelsDirty, topicName, newTopicCategory, newTopicTags, newTopicLabelDraft])

  async function addWebsiteTopic(event: FormEvent) {
    event.preventDefault()
    if (topicSaving || labels.loading || labels.saving || newTopicLabelDraft || newTopicLabelCreating || websiteError) return
    const name = topicName.trim()
    if (!name || name.length > 200) {
      setTopicSaveError('Enter a topic name of up to 200 characters.')
      return
    }
    setTopicSaving(true)
    setTopicSaveError(null)
    const { data, error: saveError } = await supabase.rpc('website_create_classified_topic', {
      p_name: name, p_category_id: newTopicCategory, p_tag_ids: newTopicTags,
    })
    if (saveError) setTopicSaveError(`Could not add topic: ${saveError.message}`)
    else if (!isJsonObject(data) || typeof data.id !== 'string' || typeof data.name !== 'string') {
      setTopicSaveError('The topic may have been created, but the response was invalid. Refresh topics before retrying.')
    }
    else {
      const newTopic: WebsiteTopic = { id: data.id, name: data.name }
      setTopicName('')
      setNewTopicCategory(null)
      setNewTopicTags([])
      try {
        setTopics(combineNoteTopics(
          topics.filter((item) => item.source === 'windows').map((item) => item.topic),
          [...topics.filter((item) => item.source === 'website').map((item) => item.topic), newTopic],
        ))
        notifySuccess('Website topic added.')
      } catch (combineError) {
        setWebsiteError(combineError instanceof Error ? combineError.message : 'Could not combine topics.')
        setTopics([])
      }
    }
    setTopicSaving(false)
  }

  function canDiscard() {
    return (!dirty && !classificationDirty) || window.confirm('Discard unsaved topic changes?')
  }

  const selectedTopic = topics.find(({ topic }) => topic.id === selectedId)
  const visibleTopics = topics.filter(({ topic }) => topic.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
  const loading = loadedRevision !== revision
  const refreshBuffer = useCallback(() => setBufferRevision((current) => current + 1), [])
  const handleSorted = useCallback((topicId: string) => {
    if (topicId === selectedId) setWorkspaceRevision((current) => current + 1)
  }, [selectedId])

  return (
    <div className="my-4">
      <ToastContainer position="bottom-end" className="position-fixed p-3" style={{ zIndex: 1100 }} aria-live="polite">
        {notifications.map((notification) => (
          <Toast key={notification.id} bg="success" autohide delay={5000} role="status"
            onClose={() => setNotifications((current) => current.filter((item) => item.id !== notification.id))}>
            <Toast.Body className="text-white d-flex justify-content-between align-items-start gap-3">
              <span>{notification.message}</span>
              <button type="button" className="btn-close btn-close-white" aria-label="Dismiss notification"
                onClick={() => setNotifications((current) => current.filter((item) => item.id !== notification.id))} />
            </Toast.Body>
          </Toast>
        ))}
      </ToastContainer>
      <h1 className="mb-4">Note Keeping</h1>
      <NoteBuffer userId={userId} topics={topics} topicsAvailable={!loading && topics.length > 0}
        revision={bufferRevision} workspaceDirty={dirty || classificationDirty} workspaceBusy={busy || classificationBusy}
        onDirtyChange={setBufferDirty} onBusyChange={setBufferBusy} onSorted={handleSorted} onSuccess={notifySuccess} />
      <TopicLabelManager labels={labels} onDirtyChange={setLabelsDirty} />
      <section aria-labelledby="topics-heading">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h2 id="topics-heading" className="h3 mb-0">Topics</h2>
        <Button variant="outline-primary" disabled={loading || busy || bufferBusy || classificationBusy || topicSaving || newTopicLabelDraft || newTopicLabelCreating} onClick={() => {
          if (canDiscard()) { setDirty(false); setClassificationDirty(false); setRevision((current) => current + 1); refreshBuffer() }
        }}>Refresh from database</Button>
      </div>
      <p className="text-secondary">Add website topics or use Windows topics. Windows app data is read-only here; all workspaces are saved separately.</p>
      {loading ? (
        <Spinner animation="border" role="status"><span className="visually-hidden">Loading topics...</span></Spinner>
      ) : (
        <>
        {error && <Alert variant="danger">{error}</Alert>}
        {websiteError && <Alert variant="danger">{websiteError}</Alert>}
        <Row className="g-4">
          <Col lg={4}>
            <Card className="shadow-sm border-secondary">
              <Card.Header><h2 className="h5 mb-0">Topics</h2></Card.Header>
              <Card.Body>
                <Form onSubmit={(event) => void addWebsiteTopic(event)} className="mb-3">
                  <Form.Group controlId="website-topic-name" className="mb-2">
                    <Form.Label>New website topic</Form.Label>
                    <Form.Control value={topicName} maxLength={200} disabled={topicSaving || !!websiteError}
                      onChange={(event) => setTopicName(event.target.value)} required />
                  </Form.Group>
                  {labels.loading ? <p className="text-secondary">Loading categories and tags...</p> : !labels.loadError && (
                    <TopicLabelFields idPrefix="create-topic" labels={labels} categoryId={newTopicCategory} tagIds={newTopicTags}
                      disabled={topicSaving || !!websiteError} onCategoryChange={setNewTopicCategory} onTagsChange={setNewTopicTags}
                      onDraftChange={setNewTopicLabelDraft} onCreatingChange={setNewTopicLabelCreating} />
                  )}
                  {newTopicLabelDraft && <p className="form-text">Add or clear the new label before creating the topic.</p>}
                  {topicSaveError && <Alert variant="danger">{topicSaveError}</Alert>}
                  <Button type="submit" className="mt-3" disabled={topicSaving || !!websiteError || labels.loading || labels.saving || newTopicLabelDraft || newTopicLabelCreating}>Add topic</Button>
                </Form>
                {appState !== null && appState !== undefined && (
                  <details className="mb-3">
                    <summary>Windows app state (read-only)</summary>
                    <pre className="text-break mt-2 mb-0" style={{ whiteSpace: 'pre-wrap' }}>{JSON.stringify(appState, null, 2)}</pre>
                  </details>
                )}
                <Form.Group controlId="windows-topics-search" className="mb-3">
                  <Form.Label>Search topics</Form.Label>
                  <Form.Control value={search} onChange={(event) => setSearch(event.target.value)} />
                </Form.Group>
                {visibleTopics.length === 0 ? <p className="text-secondary mb-0">{topics.length === 0 ? 'No topics yet.' : 'No matching topics.'}</p> : (
                  <ListGroup>
                    {visibleTopics.map(({ topic, source }) => (
                      <ListGroup.Item key={topic.id} action active={topic.id === selectedId} disabled={busy || bufferBusy || classificationBusy || topicSaving}
                        onClick={() => {
                          if (topic.id !== selectedId && canDiscard()) { setDirty(false); setClassificationDirty(false); setSelectedId(topic.id) }
                        }}>
                        {topic.name} <span className="small">· {source === 'website' ? 'Website' : 'Windows'}</span>
                      </ListGroup.Item>
                    ))}
                  </ListGroup>
                )}
              </Card.Body>
            </Card>
          </Col>
          <Col lg={8}>
            {selectedTopic ? (
              <>
                {selectedTopic.source === 'windows' ? <TopicDetails topic={selectedTopic.topic} /> : (
                  <Card className="shadow-sm border-secondary mb-3">
                    <Card.Header><h2 className="h5 mb-0">{selectedTopic.topic.name}</h2></Card.Header>
                    <Card.Body>Website topic</Card.Body>
                  </Card>
                )}
                <fieldset disabled={bufferBusy || busy}>
                  <TopicClassification key={selectedTopic.topic.id} topicId={selectedTopic.topic.id} labels={labels}
                    onDirtyChange={setClassificationDirty} onBusyChange={setClassificationBusy} onSuccess={notifySuccess} />
                </fieldset>
                <fieldset disabled={bufferBusy || classificationBusy}>
                  <WindowsTopicWorkspace key={`${selectedTopic.topic.id}:${workspaceRevision}`} userId={userId} topicId={selectedTopic.topic.id}
                    onDirtyChange={setDirty} onBusyChange={setBusy} onSuccess={notifySuccess} onBufferChange={refreshBuffer} />
                </fieldset>
              </>
            ) : <p className="text-secondary">Select a topic to view its data and workspace.</p>}
          </Col>
        </Row>
        </>
      )}
      </section>
    </div>
  )
}

export default function WindowsTopics() {
  const { session } = useAuth()
  return session ? <WindowsTopicsForUser key={session.user.id} userId={session.user.id} /> : null
}
