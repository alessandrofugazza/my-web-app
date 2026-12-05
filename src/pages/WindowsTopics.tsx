import { useCallback, useEffect, useRef, useState } from 'react'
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
import WindowsTopicWorkspace from './WindowsTopicWorkspace'
import { isJsonObject, parseWindowsTopics } from './windowsTopicSnapshot'
import type { WindowsTopic } from './windowsTopicSnapshot'

function TopicDetails({ topic }: { topic: WindowsTopic }) {
  const { cover, ...otherDetails } = topic.details ?? {}
  return (
    <Card className="shadow-sm border-secondary mb-3">
      <Card.Header><h2 className="h5 mb-0">{topic.name}</h2></Card.Header>
      <Card.Body>
        <p className="mb-2">Priority: {topic.priority ?? 'Not available'} · Topic ID: {topic.id}</p>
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

function WindowsTopicsForUser({ userId }: { userId: string }) {
  const [topics, setTopics] = useState<WindowsTopic[]>([])
  const [appState, setAppState] = useState<unknown>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [revision, setRevision] = useState(0)
  const [loadedRevision, setLoadedRevision] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)
  const [bufferDirty, setBufferDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [bufferBusy, setBufferBusy] = useState(false)
  const [bufferRevision, setBufferRevision] = useState(0)
  const [workspaceRevision, setWorkspaceRevision] = useState(0)
  const [notifications, setNotifications] = useState<{ id: number; message: string }[]>([])
  const nextNotificationId = useRef(0)
  const notifySuccess = useCallback((message: string) => {
    const id = nextNotificationId.current++
    setNotifications((current) => [...current, { id, message }])
  }, [])

  useEffect(() => {
    let active = true
    async function load() {
      const { data, error: loadError } = await supabase.rpc('website_load_windows_topics')
      if (!active) return
      if (loadError) {
        setError(`Could not load Windows topics: ${loadError.message}`)
      } else {
        try {
          setTopics(parseWindowsTopics(data))
          setAppState(isJsonObject(data) ? data.app_state : null)
          setError(null)
          if (revision > 0) notifySuccess('Windows topics refreshed.')
        } catch (parseError) {
          setError(parseError instanceof Error ? parseError.message : 'Could not read the Windows topics.')
        }
      }
      setLoadedRevision(revision)
    }
    void load()
    return () => { active = false }
  }, [revision, userId, notifySuccess])

  useEffect(() => {
    if (!dirty && !bufferDirty) return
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
  }, [dirty, bufferDirty])

  function canDiscard() {
    return !dirty || window.confirm('Discard unsaved topic changes?')
  }

  const selectedTopic = topics.find((topic) => topic.id === selectedId)
  const visibleTopics = topics.filter((topic) => topic.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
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
      <NoteBuffer userId={userId} topics={topics} topicsAvailable={!loading && !error}
        revision={bufferRevision} workspaceDirty={dirty} workspaceBusy={busy}
        onDirtyChange={setBufferDirty} onBusyChange={setBufferBusy} onSorted={handleSorted} onSuccess={notifySuccess} />
      <section aria-labelledby="windows-topics-heading">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h2 id="windows-topics-heading" className="h3 mb-0">Windows Topics</h2>
        <Button variant="outline-primary" disabled={loading || busy || bufferBusy} onClick={() => {
          if (canDiscard()) { setDirty(false); setRevision((current) => current + 1); refreshBuffer() }
        }}>Refresh from database</Button>
      </div>
      <p className="text-secondary">Windows app data is read-only here. The workspace below is saved separately to your account.</p>
      {loading ? (
        <Spinner animation="border" role="status"><span className="visually-hidden">Loading Windows topics...</span></Spinner>
      ) : error ? (
        <Alert variant="danger">{error}</Alert>
      ) : topics.length === 0 ? (
        <Alert variant="secondary">No Windows topics found. Sync the Windows app to this account, then refresh.</Alert>
      ) : (
        <Row className="g-4">
          <Col lg={4}>
            <Card className="shadow-sm border-secondary">
              <Card.Header><h2 className="h5 mb-0">Topics</h2></Card.Header>
              <Card.Body>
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
                {visibleTopics.length === 0 ? <p className="text-secondary mb-0">No matching topics.</p> : (
                  <ListGroup>
                    {visibleTopics.map((topic) => (
                      <ListGroup.Item key={topic.id} action active={topic.id === selectedId} disabled={busy || bufferBusy}
                        onClick={() => {
                          if (topic.id !== selectedId && canDiscard()) { setDirty(false); setSelectedId(topic.id) }
                        }}>
                        {topic.name} <span className="small">· Priority {topic.priority ?? 'TBD'}</span>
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
                <TopicDetails topic={selectedTopic} />
                <fieldset disabled={bufferBusy}>
                  <WindowsTopicWorkspace key={`${selectedTopic.id}:${workspaceRevision}`} userId={userId} topicId={selectedTopic.id}
                    onDirtyChange={setDirty} onBusyChange={setBusy} onSuccess={notifySuccess} onBufferChange={refreshBuffer} />
                </fieldset>
              </>
            ) : <p className="text-secondary">Select a topic to view its data and workspace.</p>}
          </Col>
        </Row>
      )}
      </section>
    </div>
  )
}

export default function WindowsTopics() {
  const { session } = useAuth()
  return session ? <WindowsTopicsForUser key={session.user.id} userId={session.user.id} /> : null
}
