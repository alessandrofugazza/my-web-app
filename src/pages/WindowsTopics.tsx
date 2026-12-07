import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import Alert from 'react-bootstrap/Alert'
import Button from 'react-bootstrap/Button'
import Card from 'react-bootstrap/Card'
import Col from 'react-bootstrap/Col'
import Collapse from 'react-bootstrap/Collapse'
import Form from 'react-bootstrap/Form'
import ListGroup from 'react-bootstrap/ListGroup'
import Modal from 'react-bootstrap/Modal'
import Row from 'react-bootstrap/Row'
import Spinner from 'react-bootstrap/Spinner'
import Toast from 'react-bootstrap/Toast'
import ToastContainer from 'react-bootstrap/ToastContainer'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../AuthContext'
import { supabase } from '../supabase'
import NoteBuffer from './NoteBuffer'
import NoteLists from './NoteLists'
import NoteProtocols from './NoteProtocols'
import NoteProjects from './NoteProjects'
import TopicClassification from './TopicClassification'
import TopicCountIcons, { TopicSectionNavigation } from './TopicCountIcons'
import TopicDeleteModal from './TopicDeleteModal'
import TopicLabelFields from './TopicLabelFields'
import TopicLabelManager from './TopicLabelManager'
import TopicStatusFields from './TopicStatusFields'
import TopicSubtopics from './TopicSubtopics'
import ThingsToCheckOut from './ThingsToCheckOut'
import { emptyTopicWorkspaceCounts, parseTopicWorkspaceCounts } from './topicWorkspaceCounts'
import type { TopicWorkspaceCounts } from './topicWorkspaceCounts'
import { combineNoteTopics, countUnratedWebsiteTopics, filterNoteTopics, renameWebsiteTopic, sortNoteTopics } from './noteTopics'
import type { NoteTopic, TopicSort, WebsiteTopic, WindowsAssociationFilter } from './noteTopics'
import type { TopicListClassification } from './classificationData'
import { useTopicLabels } from './useTopicLabels'
import WindowsTopicWorkspace from './WindowsTopicWorkspace'
import { isJsonObject, parseWindowsTopics } from './windowsTopicSnapshot'
import type { WindowsTopic } from './windowsTopicSnapshot'

const noteSections = [
  { id: 'topics', label: 'Topics', icon: 'M3 5h7l2 2h9v12H3z' },
  { id: 'buffer', label: 'Notes buffer', icon: 'M4 4h16v16H4z M4 14h5l2 2h2l2-2h5' },
  { id: 'lists', label: 'Lists', icon: 'M4 5h16M4 12h16M4 19h16 M2 5h.01M2 12h.01M2 19h.01' },
  { id: 'projects', label: 'Projects', icon: 'M3 7h7l2 2h9v11H3z M3 7V4h7l2 2' },
  { id: 'protocols', label: 'Protocols', icon: 'M6 3h12v18H6z M9 7h6M9 11h6M9 15h6' },
  { id: 'check-out', label: 'Things to check out', icon: 'M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16z M17 17l4 4' },
] as const

type NoteSection = typeof noteSections[number]['id']

function WindowsSnapshotIcon() {
  return (
    <span className="d-inline-flex align-items-center" role="img"
      aria-label="In the last synced Windows snapshot" title="In the last synced Windows snapshot">
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="13" rx="1" />
        <path d="M8 21h8M12 17v4" />
      </svg>
    </span>
  )
}

function TopicDetails({ topic, disabled, deleteDisabled, onDelete, onDetach }: {
  topic: WindowsTopic
  disabled: boolean
  deleteDisabled: boolean
  onDelete: () => void
  onDetach: () => void
}) {
  const [informationOpen, setInformationOpen] = useState(false)
  const { cover, ...otherDetails } = topic.details ?? {}
  return (
    <Card className="shadow-sm border-secondary mb-3">
      <Card.Header className="d-flex justify-content-between align-items-center gap-2">
        <h2 className="h5 mb-0">{topic.name} <WindowsSnapshotIcon /></h2>
        <Button type="button" size="sm" variant="outline-secondary" aria-label="Show Windows topic information"
          title="Show Windows topic information" onClick={() => setInformationOpen(true)}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 11v5M12 8h.01" />
          </svg>
        </Button>
      </Card.Header>
      <Card.Body>
        <div className="d-flex flex-wrap gap-2">
          <Button size="sm" variant="outline-secondary" disabled={disabled || deleteDisabled} onClick={onDetach}>Remove Windows association</Button>
          <Button size="sm" variant="outline-danger" disabled={disabled || deleteDisabled} onClick={onDelete}>Delete topic</Button>
        </div>
        {deleteDisabled && <p className="form-text mb-0">Save or discard unsaved changes before deleting the topic.</p>}
        <TopicSectionNavigation />
      </Card.Body>
      <Modal show={informationOpen} onHide={() => setInformationOpen(false)} aria-labelledby="windows-topic-information-title" size="lg" scrollable>
        <Modal.Header closeButton><Modal.Title id="windows-topic-information-title">Windows topic information</Modal.Title></Modal.Header>
        <Modal.Body>
          <p className="mb-2">Topic ID: {topic.id}</p>
          <p className="text-secondary">Rename this topic in the Windows app and sync.</p>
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
          <h3 className="h6">All Windows topic data (read-only)</h3>
          <pre className="text-break mt-2 mb-0" style={{ whiteSpace: 'pre-wrap' }}>
            {JSON.stringify({ details: topic.details ? otherDetails : null, snapshot: topic.snapshot, activity: topic.activity }, null, 2)}
          </pre>
        </Modal.Body>
      </Modal>
    </Card>
  )
}

function WebsiteTopicDetails({ topic, userId, disabled, deleteDisabled, onDelete, onDirtyChange, onBusyChange, onRenamed }: {
  topic: WebsiteTopic
  userId: string
  disabled: boolean
  deleteDisabled: boolean
  onDelete: () => void
  onDirtyChange: (dirty: boolean) => void
  onBusyChange: (busy: boolean) => void
  onRenamed: (topic: WebsiteTopic) => void
}) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(topic.name)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dirty = editing && name !== topic.name
  useEffect(() => { onDirtyChange(dirty) }, [dirty, onDirtyChange])
  useEffect(() => { onBusyChange(saving) }, [saving, onBusyChange])

  async function save(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || trimmed.length > 200) {
      setError('Enter a topic name of up to 200 characters.')
      return
    }
    if (trimmed === topic.name) {
      setName(topic.name)
      setEditing(false)
      setError(null)
      return
    }
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await supabase.from('website_note_topics')
      .update({ name: trimmed }).eq('id', topic.id).eq('user_id', userId).eq('name', topic.name)
      .select('id, name').maybeSingle().overrideTypes<WebsiteTopic | null, { merge: false }>()
    if (saveError) setError(`Could not rename topic: ${saveError.message}`)
    else if (!data) setError('This topic changed or was removed elsewhere. Refresh topics before trying again.')
    else {
      onRenamed(data)
      setName(data.name)
      setEditing(false)
    }
    setSaving(false)
  }

  return (
    <Card className="shadow-sm border-secondary mb-3">
      <Card.Header><h2 className="h5 mb-0">{topic.name}</h2></Card.Header>
      <Card.Body>
        {error && <Alert variant="danger">{error}</Alert>}
        {editing ? (
          <Form onSubmit={(event) => void save(event)}>
            <Form.Group controlId="edit-website-topic-name">
              <Form.Label>Topic name</Form.Label>
              <Form.Control value={name} maxLength={200} disabled={disabled || saving}
                onChange={(event) => setName(event.target.value)} />
            </Form.Group>
            <div className="d-flex gap-2 mt-2">
              <Button type="submit" size="sm" disabled={disabled || saving}>Save name</Button>
              <Button type="button" size="sm" variant="outline-secondary" disabled={disabled || saving}
                onClick={() => { setName(topic.name); setEditing(false); setError(null) }}>Cancel</Button>
            </div>
          </Form>
        ) : (
          <div className="d-flex flex-wrap gap-2">
            <Button size="sm" variant="outline-primary" disabled={disabled} onClick={() => setEditing(true)}>Edit name</Button>
            <Button size="sm" variant="outline-danger" disabled={deleteDisabled || disabled} onClick={onDelete}>Delete topic</Button>
          </div>
        )}
        {deleteDisabled && <p className="form-text mb-0">Save or discard unsaved changes before deleting the topic.</p>}
        <TopicSectionNavigation />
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

async function loadClassificationRows<T>(userId: string, table: string, columns: string, order: string[]) {
  const rows: T[] = []
  while (true) {
    let query = supabase.from(table).select(columns, { count: 'exact' }).eq('user_id', userId)
    for (const column of order) query = query.order(column)
    const { data, error, count } = await query.range(rows.length, rows.length + 999).overrideTypes<T[], { merge: false }>()
    if (error || count === null || (data.length === 0 && rows.length < count)) {
      return { rows: null, error: error?.message ?? 'Could not retrieve all classifications.' }
    }
    rows.push(...data)
    if (rows.length >= count) return { rows, error: null }
  }
}

async function loadTopicClassifications(userId: string) {
  const [categories, tags] = await Promise.all([
    loadClassificationRows<{ topic_id: string; category_id: string | null; relevance: number | null; on_hold: boolean; hold_comment: string | null }>(
      userId, 'note_topic_classifications', 'topic_id, category_id, relevance, on_hold, hold_comment', ['topic_id']),
    loadClassificationRows<{ topic_id: string; tag_id: string }>(
      userId, 'note_topic_tag_assignments', 'topic_id, tag_id', ['topic_id', 'tag_id']),
  ])
  if (!categories.rows || !tags.rows) return { classifications: null, error: categories.error ?? tags.error }
  const classifications = new Map<string, TopicListClassification>()
  for (const row of categories.rows) classifications.set(row.topic_id, {
    categoryId: row.category_id, tagIds: [], relevance: row.relevance, onHold: row.on_hold, holdComment: row.hold_comment,
  })
  for (const row of tags.rows) {
    const classification = classifications.get(row.topic_id)
    if (!classification) return { classifications: null, error: 'Classifications changed while loading. Refresh and try again.' }
    classification.tagIds.push(row.tag_id)
  }
  return { classifications, error: null }
}

async function loadWorkspaceCounts() {
  const rows: unknown[] = []
  while (true) {
    const { data, error, count } = await supabase.rpc('website_topic_workspace_counts', {}, { count: 'exact' })
      .select('*').order('topic_id').range(rows.length, rows.length + 999)
    if (error || !Array.isArray(data) || count === null || (data.length === 0 && rows.length < count)) {
      return { counts: null, error: error?.message ?? 'Could not retrieve all topic counts.' }
    }
    rows.push(...data)
    if (rows.length >= count) {
      try { return { counts: parseTopicWorkspaceCounts(rows), error: null } }
      catch (reason) { return { counts: null, error: reason instanceof Error ? reason.message : 'Invalid topic counts.' } }
    }
  }
}

function WindowsTopicsForUser({ userId, initialSection, initialTopic }: { userId: string; initialSection: NoteSection; initialTopic: string | null }) {
  const [activeSection, setActiveSection] = useState<NoteSection>(initialSection)
  const [bufferStatus, setBufferStatus] = useState<{ count: number | null; hasError: boolean }>({ count: null, hasError: false })
  const [listsStatus, setListsStatus] = useState<{ count: number | null; hasError: boolean }>({ count: null, hasError: false })
  const [listsDirty, setListsDirty] = useState(false)
  const [listsBusy, setListsBusy] = useState(false)
  const [projectsStatus, setProjectsStatus] = useState<{ count: number | null; hasError: boolean }>({ count: null, hasError: false })
  const [projectsDirty, setProjectsDirty] = useState(false)
  const [projectsBusy, setProjectsBusy] = useState(false)
  const [protocolsStatus, setProtocolsStatus] = useState<{ count: number | null; hasError: boolean }>({ count: null, hasError: false })
  const [protocolsDirty, setProtocolsDirty] = useState(false)
  const [protocolsBusy, setProtocolsBusy] = useState(false)
  const [checkOutLoadError, setCheckOutLoadError] = useState<string | null>(null)
  const [checkOutBusy, setCheckOutBusy] = useState(false)
  const handleBufferStatus = useCallback((count: number | null, hasError: boolean) => {
    setBufferStatus({ count, hasError })
  }, [])
  const handleListsStatus = useCallback((count: number | null, hasError: boolean) => {
    setListsStatus({ count, hasError })
  }, [])
  const handleProjectsStatus = useCallback((count: number | null, hasError: boolean) => {
    setProjectsStatus({ count, hasError })
  }, [])
  const handleProtocolsStatus = useCallback((count: number | null, hasError: boolean) => {
    setProtocolsStatus({ count, hasError })
  }, [])
  const [topics, setTopics] = useState<NoteTopic[]>([])
  const [appState, setAppState] = useState<unknown>(null)
  const [selectedId, setSelectedId] = useState<string | null>(initialTopic)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [tagFilter, setTagFilter] = useState('')
  const [associationFilter, setAssociationFilter] = useState<WindowsAssociationFilter>('all')
  const [topicSort, setTopicSort] = useState<TopicSort>('name')
  const [classifications, setClassifications] = useState<Map<string, TopicListClassification> | null>(null)
  const [classificationsError, setClassificationsError] = useState<string | null>(null)
  const [revision, setRevision] = useState(0)
  const [loadedRevision, setLoadedRevision] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [websiteError, setWebsiteError] = useState<string | null>(null)
  const [addTopicOpen, setAddTopicOpen] = useState(false)
  const [topicLabelsOpen, setTopicLabelsOpen] = useState(false)
  const [topicName, setTopicName] = useState('')
  const [newTopicCategory, setNewTopicCategory] = useState<string | null>(null)
  const [newTopicTags, setNewTopicTags] = useState<string[]>([])
  const [newTopicRelevance, setNewTopicRelevance] = useState<number | null>(null)
  const [newTopicOnHold, setNewTopicOnHold] = useState(false)
  const [newTopicHoldComment, setNewTopicHoldComment] = useState('')
  const [newTopicLabelDraft, setNewTopicLabelDraft] = useState(false)
  const [newTopicLabelCreating, setNewTopicLabelCreating] = useState(false)
  const [topicSaving, setTopicSaving] = useState(false)
  const [topicSaveError, setTopicSaveError] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)
  const [bufferDirty, setBufferDirty] = useState(false)
  const [classificationDirty, setClassificationDirty] = useState(false)
  const [nameDirty, setNameDirty] = useState(false)
  const [subtopicsDirty, setSubtopicsDirty] = useState(false)
  const [labelsDirty, setLabelsDirty] = useState(false)
  const [checkOutDirty, setCheckOutDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [bufferBusy, setBufferBusy] = useState(false)
  const [classificationBusy, setClassificationBusy] = useState(false)
  const [nameBusy, setNameBusy] = useState(false)
  const [subtopicsBusy, setSubtopicsBusy] = useState(false)
  const [deleteMode, setDeleteMode] = useState<'delete' | 'detach' | null>(null)
  const deleteOpen = deleteMode !== null
  const [bufferRevision, setBufferRevision] = useState(0)
  const [countsRevision, setCountsRevision] = useState(0)
  const [countsResult, setCountsResult] = useState<{ key: string; counts: Map<string, TopicWorkspaceCounts> | null; error: string | null } | null>(null)
  const [notifications, setNotifications] = useState<{ id: number; message: string }[]>([])
  const nextNotificationId = useRef(0)
  const notifySuccess = useCallback((message: string) => {
    const id = nextNotificationId.current++
    setNotifications((current) => [...current, { id, message }])
  }, [])
  const labels = useTopicLabels(userId, notifySuccess, revision)
  const updateClassification = useCallback((topicId: string, classification: TopicListClassification) => {
    setClassifications((current) => current && new Map(current).set(topicId, classification))
  }, [])
  const onTopicRenamed = useCallback((updated: WebsiteTopic) => {
    setTopics((current) => renameWebsiteTopic(current, updated))
    notifySuccess('Topic name updated.')
  }, [notifySuccess])
  const refreshCounts = useCallback(() => setCountsRevision((current) => current + 1), [])

  useEffect(() => {
    let active = true
    async function load() {
      const result = await loadWorkspaceCounts()
      if (active) setCountsResult({ key: `${revision}:${countsRevision}`, ...result })
    }
    void load()
    return () => { active = false }
  }, [revision, countsRevision, userId])

  useEffect(() => {
    let active = true
    async function load() {
      const [windowsResult, websiteResult, classificationResult] = await Promise.all([
        supabase.rpc('website_load_windows_topics'),
        loadWebsiteTopics(userId),
        loadTopicClassifications(userId),
      ])
      if (!active) return
      setClassifications(classificationResult.classifications)
      setClassificationsError(classificationResult.error)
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
        if (revision > 0 && !windowsError && !websiteResult.error && !classificationResult.error) notifySuccess('Topics refreshed.')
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
    if (!dirty && !bufferDirty && !classificationDirty && !nameDirty && !subtopicsDirty && !labelsDirty && !checkOutDirty && !topicName
      && !newTopicCategory && newTopicTags.length === 0 && !newTopicLabelDraft
      && newTopicRelevance === null && !newTopicOnHold && !newTopicHoldComment) return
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
        && !window.confirm('Discard unsaved Note Keeping changes?')) {
        event.preventDefault()
      }
    }
    window.addEventListener('beforeunload', warn)
    document.addEventListener('click', warnOnNavigation, true)
    return () => {
      window.removeEventListener('beforeunload', warn)
      document.removeEventListener('click', warnOnNavigation, true)
    }
  }, [dirty, bufferDirty, classificationDirty, nameDirty, subtopicsDirty, labelsDirty, checkOutDirty, topicName, newTopicCategory, newTopicTags, newTopicLabelDraft,
    newTopicRelevance, newTopicOnHold, newTopicHoldComment])

  async function addWebsiteTopic(event: FormEvent) {
    event.preventDefault()
    if (topicSaving || nameBusy || labels.loading || labels.saving || newTopicLabelDraft || newTopicLabelCreating || websiteError) return
    const name = topicName.trim()
    if (!name || name.length > 200) {
      setTopicSaveError('Enter a topic name of up to 200 characters.')
      return
    }
    setTopicSaving(true)
    setTopicSaveError(null)
    const holdComment = newTopicHoldComment.trim() || null
    const { data, error: saveError } = await supabase.rpc('website_create_topic_with_status', {
      p_name: name, p_category_id: newTopicCategory, p_tag_ids: newTopicTags,
      p_relevance: newTopicRelevance, p_on_hold: newTopicOnHold, p_hold_comment: holdComment,
    })
    if (saveError) setTopicSaveError(`Could not add topic: ${saveError.message}`)
    else if (!isJsonObject(data) || typeof data.id !== 'string' || typeof data.name !== 'string') {
      setTopicSaveError('The topic may have been created, but the response was invalid. Refresh topics before retrying.')
    }
    else {
      const newTopic: WebsiteTopic = { id: data.id, name: data.name }
      updateClassification(newTopic.id, {
        categoryId: newTopicCategory, tagIds: newTopicTags, relevance: newTopicRelevance, onHold: newTopicOnHold, holdComment,
      })
      setTopicName('')
      setNewTopicCategory(null)
      setNewTopicTags([])
      setNewTopicRelevance(null)
      setNewTopicOnHold(false)
      setNewTopicHoldComment('')
      try {
        setTopics(combineNoteTopics(
          topics.filter((item) => item.source === 'windows').map((item) => item.topic),
          [...topics.filter((item) => item.source === 'website').map((item) => item.topic), newTopic],
        ))
        notifySuccess('Topic added.')
      } catch (combineError) {
        setWebsiteError(combineError instanceof Error ? combineError.message : 'Could not combine topics.')
        setTopics([])
      }
    }
    setTopicSaving(false)
  }

  function canDiscard() {
    return (!dirty && !classificationDirty && !nameDirty && !subtopicsDirty) || window.confirm('Discard unsaved topic changes?')
  }

  const selectedTopic = topics.find(({ topic }) => topic.id === selectedId)
  const classificationAvailable = classifications !== null && !labels.loading && !labels.loadError
  const filteredTopics = error && associationFilter !== 'all' ? [] : filterNoteTopics(topics, classifications,
    search, classificationAvailable ? categoryFilter : '', classificationAvailable ? tagFilter : '', associationFilter)
  const visibleTopics = classificationAvailable && classifications
    ? sortNoteTopics(filteredTopics, classifications, topicSort) : filteredTopics
  const categoryNames = new Map(labels.categories.map(({ id, name }) => [id, name]))
  const tagNames = new Map(labels.tags.map(({ id, name }) => [id, name]))
  const loading = loadedRevision !== revision
  const unratedWebsiteCount = !loading && !error && !websiteError && !classificationsError && classifications
    ? countUnratedWebsiteTopics(topics, classifications) : null
  const countsLoading = countsResult?.key !== `${revision}:${countsRevision}`
  const counts = countsLoading ? null : countsResult?.counts
  const refreshBuffer = useCallback(() => setBufferRevision((current) => current + 1), [])
  function onTopicDeleted(topicId: string, source: 'windows' | 'website') {
    setTopics((current) => current.filter(({ topic }) => topic.id !== topicId))
    setClassifications((current) => {
      if (!current) return current
      const next = new Map(current)
      next.delete(topicId)
      return next
    })
    setSelectedId(null)
    setDeleteMode(null)
    if (source === 'windows') {
      setAppState(null)
      setRevision((current) => current + 1)
    }
    refreshBuffer()
    refreshCounts()
    notifySuccess('Topic deleted.')
  }
  const sectionDirty: Record<NoteSection, boolean> = {
    topics: dirty || classificationDirty || nameDirty || subtopicsDirty || labelsDirty || !!topicName || !!newTopicCategory
      || newTopicTags.length > 0 || newTopicLabelDraft || newTopicRelevance !== null || newTopicOnHold || !!newTopicHoldComment,
    buffer: bufferDirty,
    lists: listsDirty,
    projects: projectsDirty,
    protocols: protocolsDirty,
    'check-out': checkOutDirty,
  }
  const sectionError: Record<NoteSection, boolean> = {
    topics: !!labels.loadError || (!loading && !!(error || websiteError || classificationsError || (!countsLoading && countsResult?.error))),
    buffer: bufferStatus.hasError,
    lists: listsStatus.hasError,
    projects: projectsStatus.hasError,
    protocols: protocolsStatus.hasError,
    'check-out': !!checkOutLoadError,
  }
  const bufferHasNotes = bufferStatus.count !== null && bufferStatus.count > 0
  const hasLists = listsStatus.count !== null && listsStatus.count > 0
  const hasProjects = projectsStatus.count !== null && projectsStatus.count > 0
  const hasProtocols = protocolsStatus.count !== null && protocolsStatus.count > 0
  const saving = topicSaving || busy || bufferBusy || classificationBusy || nameBusy || subtopicsBusy
    || labels.saving || newTopicLabelCreating || listsBusy || projectsBusy || protocolsBusy || checkOutBusy

  return (
    <div className="my-4">
      <ToastContainer position="bottom-end" className="position-fixed p-3" style={{ zIndex: 1100 }} aria-live="polite">
        {saving && (
          <Toast bg="primary" role="status">
            <Toast.Body className="text-white d-flex align-items-center gap-2">
              <Spinner as="span" animation="border" size="sm" aria-hidden="true" />
              <span>Saving changes...</span>
            </Toast.Body>
          </Toast>
        )}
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
      <nav className="note-section-grid mb-4" aria-label="Note Keeping sections">
        {noteSections.map(({ id, label, icon }) => (
          <Button key={id} type="button" className={`note-section-button${id === 'buffer' && bufferHasNotes ? ' note-section-has-notes' : ''}`}
            variant={activeSection === id ? 'primary' : 'outline-secondary'}
            aria-pressed={activeSection === id} aria-controls={`note-section-${id}`}
            onClick={() => setActiveSection(id)}>
            <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d={icon} />
            </svg>
            <span>{label}</span>
            {id === 'buffer' && bufferHasNotes && (
              <span className="small">{bufferStatus.count} {bufferStatus.count === 1 ? 'note' : 'notes'}</span>
            )}
            {id === 'lists' && hasLists && (
              <span className="small">{listsStatus.count} {listsStatus.count === 1 ? 'list' : 'lists'}</span>
            )}
            {id === 'projects' && hasProjects && (
              <span className="small">{projectsStatus.count} {projectsStatus.count === 1 ? 'project' : 'projects'}</span>
            )}
            {id === 'protocols' && hasProtocols && (
              <span className="small">{protocolsStatus.count} {protocolsStatus.count === 1 ? 'protocol' : 'protocols'}</span>
            )}
            {sectionDirty[id] && <span className="small">Unsaved changes</span>}
            {sectionError[id] && <span className="small">Load error</span>}
          </Button>
        ))}
      </nav>
      <div id="note-section-buffer" hidden={activeSection !== 'buffer'}>
      <NoteBuffer userId={userId} topics={topics} revision={bufferRevision}
        onDirtyChange={setBufferDirty} onBusyChange={setBufferBusy} onSuccess={notifySuccess}
        onStatusChange={handleBufferStatus} />
      </div>
      <div id="note-section-check-out" hidden={activeSection !== 'check-out'}>
      <ThingsToCheckOut userId={userId} onDirtyChange={setCheckOutDirty} onBusyChange={setCheckOutBusy}
        onSuccess={notifySuccess} onLoadErrorChange={setCheckOutLoadError} />
      </div>
      <div id="note-section-lists" hidden={activeSection !== 'lists'}>
      <NoteLists userId={userId} onDirtyChange={setListsDirty} onBusyChange={setListsBusy}
        onSuccess={notifySuccess} onStatusChange={handleListsStatus} />
      </div>
      <div id="note-section-projects" hidden={activeSection !== 'projects'}>
      <NoteProjects userId={userId} onDirtyChange={setProjectsDirty} onBusyChange={setProjectsBusy}
        onSuccess={notifySuccess} onStatusChange={handleProjectsStatus} />
      </div>
      <div id="note-section-protocols" hidden={activeSection !== 'protocols'}>
      <NoteProtocols userId={userId} onDirtyChange={setProtocolsDirty} onBusyChange={setProtocolsBusy}
        onSuccess={notifySuccess} onStatusChange={handleProtocolsStatus} />
      </div>
      <div id="note-section-topics" hidden={activeSection !== 'topics'}>
      <section aria-labelledby="topics-heading">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h2 id="topics-heading" className="h3 mb-0">Topics</h2>
        <div className="d-flex flex-wrap gap-2">
        <Button type="button" variant="outline-secondary" aria-expanded={topicLabelsOpen} aria-controls="topic-label-management"
          onClick={() => setTopicLabelsOpen((open) => !open)}>
          {topicLabelsOpen ? 'Hide categories and tags' : 'Manage categories and tags'}
          {labelsDirty && ' (unsaved changes)'}{labels.loadError && ' (load error)'}
        </Button>
        <Button variant="outline-primary" disabled={loading || busy || bufferBusy || classificationBusy || nameBusy || subtopicsBusy || topicSaving || labels.saving || newTopicLabelDraft || newTopicLabelCreating} onClick={() => {
          if (canDiscard()) { setDirty(false); setClassificationDirty(false); setNameDirty(false); setSubtopicsDirty(false); setRevision((current) => current + 1); refreshBuffer() }
        }}>Refresh from database</Button>
        </div>
      </div>
      <p className="text-secondary">The computer icon marks topics in the last synced Windows app data, which may be out of date. Workspaces are saved separately.</p>
      <Collapse in={topicLabelsOpen}>
        <div id="topic-label-management">
          <TopicLabelManager labels={labels} onDirtyChange={setLabelsDirty} />
        </div>
      </Collapse>
      {loading ? (
        <Spinner animation="border" role="status"><span className="visually-hidden">Loading topics...</span></Spinner>
      ) : (
        <>
        {error && <Alert variant="danger">{error}</Alert>}
        {websiteError && <Alert variant="danger">{websiteError}</Alert>}
        {classificationsError && <Alert variant="danger">Could not load topic details: {classificationsError} Refresh from database to try again.</Alert>}
        {!countsLoading && countsResult?.error && <Alert variant="danger">Could not load topic counts: {countsResult.error} Refresh from database to try again.</Alert>}
        <Row className="g-4">
          <Col lg={4}>
            <Card className="shadow-sm border-secondary">
              <Card.Header><h2 className="h5 mb-0">Topics</h2></Card.Header>
              <Card.Body>
                <Button type="button" variant="outline-primary" className="mb-3"
                  aria-expanded={addTopicOpen} aria-controls="add-website-topic"
                  disabled={topicSaving || newTopicLabelCreating}
                  onClick={() => setAddTopicOpen((open) => !open)}>
                  {addTopicOpen ? 'Hide add topic' : 'Add topic'}
                </Button>
                <Collapse in={addTopicOpen}>
                <div id="add-website-topic">
                <Form onSubmit={(event) => void addWebsiteTopic(event)} className="mb-3">
                  <Form.Group controlId="website-topic-name" className="mb-2">
                    <Form.Label>New topic</Form.Label>
                    <Form.Control value={topicName} maxLength={200} disabled={topicSaving || !!websiteError}
                      onChange={(event) => setTopicName(event.target.value)} required />
                    <Form.Text>Topics created here are not added to the Windows app.</Form.Text>
                  </Form.Group>
                  {labels.loading ? <p className="text-secondary">Loading categories and tags...</p> : !labels.loadError && (
                    <TopicLabelFields idPrefix="create-topic" labels={labels} categoryId={newTopicCategory} tagIds={newTopicTags}
                      disabled={topicSaving || !!websiteError} onCategoryChange={setNewTopicCategory} onTagsChange={setNewTopicTags}
                      onDraftChange={setNewTopicLabelDraft} onCreatingChange={setNewTopicLabelCreating} />
                  )}
                  <TopicStatusFields idPrefix="create-topic" relevance={newTopicRelevance} onHold={newTopicOnHold}
                    holdComment={newTopicHoldComment} disabled={topicSaving || !!websiteError || labels.saving || newTopicLabelCreating}
                    onRelevanceChange={setNewTopicRelevance} onHoldChange={setNewTopicOnHold} onCommentChange={setNewTopicHoldComment} />
                  {newTopicLabelDraft && <p className="form-text">Add or clear the new label before creating the topic.</p>}
                  {topicSaveError && <Alert variant="danger">{topicSaveError}</Alert>}
                  <Button type="submit" className="mt-3" disabled={topicSaving || nameBusy || !!websiteError || labels.loading || labels.saving || newTopicLabelDraft || newTopicLabelCreating}>Add topic</Button>
                </Form>
                </div>
                </Collapse>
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
                <Form.Group controlId="topic-category-filter" className="mb-3">
                  <Form.Label>Filter by category</Form.Label>
                  <Form.Select value={categoryFilter} disabled={!classificationAvailable}
                    onChange={(event) => setCategoryFilter(event.target.value)}>
                    <option value="">All categories</option>
                    <option value="unassigned">No category</option>
                    {categoryFilter && categoryFilter !== 'unassigned' && !categoryNames.has(categoryFilter) && (
                      <option value={categoryFilter}>Unavailable category</option>
                    )}
                    {labels.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                  </Form.Select>
                </Form.Group>
                <Form.Group controlId="topic-tag-filter" className="mb-3">
                  <Form.Label>Filter by tag</Form.Label>
                  <Form.Select value={tagFilter} disabled={!classificationAvailable}
                    onChange={(event) => setTagFilter(event.target.value)}>
                    <option value="">All tags</option>
                    <option value="unassigned">No tags</option>
                    {tagFilter && tagFilter !== 'unassigned' && !tagNames.has(tagFilter) && (
                      <option value={tagFilter}>Unavailable tag</option>
                    )}
                    {labels.tags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
                  </Form.Select>
                </Form.Group>
                <Form.Group controlId="topic-windows-association-filter" className="mb-3">
                  <Form.Label>Filter by Windows association</Form.Label>
                  <Form.Select value={associationFilter} disabled={!!error}
                    onChange={(event) => {
                      const value = event.target.value
                      if (value === 'all' || value === 'windows' || value === 'website') setAssociationFilter(value)
                    }}>
                    <option value="all">All topics</option>
                    <option value="windows">With Windows association</option>
                    <option value="website">Without Windows association</option>
                  </Form.Select>
                </Form.Group>
                <Form.Group controlId="topic-sort" className="mb-3">
                  <Form.Label>Sort topics</Form.Label>
                  <Form.Select value={classificationAvailable ? topicSort : 'name'} disabled={!classificationAvailable}
                    onChange={(event) => {
                      const value = event.target.value
                      if (value === 'name' || value === 'relevance-desc' || value === 'relevance-asc') setTopicSort(value)
                    }}>
                    <option value="name">Name (A to Z)</option>
                    <option value="relevance-desc">Relevance (high to low)</option>
                    <option value="relevance-asc">Relevance (low to high)</option>
                  </Form.Select>
                  {!classificationAvailable && <Form.Text>Relevance sorting is unavailable; topics are shown alphabetically.</Form.Text>}
                </Form.Group>
                <Button type="button" variant="outline-secondary" className="mb-3"
                  disabled={!search && !categoryFilter && !tagFilter && associationFilter === 'all'}
                  onClick={() => { setSearch(''); setCategoryFilter(''); setTagFilter(''); setAssociationFilter('all') }}>
                  Clear filters
                </Button>
                {countsLoading && <div className="small text-secondary mb-2" role="status">Loading topic counts...</div>}
                {unratedWebsiteCount !== null && unratedWebsiteCount > 0 && (
                  <div className="alert alert-warning py-2 small" role="status">
                    {unratedWebsiteCount} {unratedWebsiteCount === 1 ? 'topic without a Windows association has' : 'topics without a Windows association have'} no relevance rating (across all topics).
                  </div>
                )}
                {visibleTopics.length === 0 ? <p className="text-secondary mb-0">{error && associationFilter !== 'all'
                  ? 'Windows associations are unavailable. Refresh and try again.'
                  : topics.length === 0 ? 'No topics yet.' : 'No matching topics.'}</p> : (
                  <ListGroup>
                    {visibleTopics.map(({ topic, source }) => {
                      const classification = classifications?.get(topic.id)
                      return (
                        <ListGroup.Item key={topic.id} action active={topic.id === selectedId} disabled={busy || bufferBusy || classificationBusy || nameBusy || subtopicsBusy || topicSaving}
                          onClick={() => {
                            if (topic.id !== selectedId && canDiscard()) { setDirty(false); setClassificationDirty(false); setNameDirty(false); setSubtopicsDirty(false); setSelectedId(topic.id) }
                          }}>
                          <div>{topic.name} {source === 'windows' && <WindowsSnapshotIcon />}</div>
                          {counts && <TopicCountIcons counts={counts.get(topic.id) ?? emptyTopicWorkspaceCounts} />}
                          {classificationAvailable && classification && (
                            <>
                              {(classification.categoryId || classification.tagIds.length > 0 || classification.relevance !== null || classification.onHold) && (
                                <div className="d-flex flex-wrap gap-1 mt-1">
                                  {classification.categoryId && <span className="badge text-bg-secondary">Category: {categoryNames.get(classification.categoryId) ?? 'Unavailable category'}</span>}
                                  {classification.tagIds.map((id) => <span className="badge text-bg-info" key={id}>Tag: {tagNames.get(id) ?? 'Unavailable tag'}</span>)}
                                  {classification.relevance !== null && <span className="badge text-bg-primary">Relevance: {classification.relevance}/5</span>}
                                  {classification.onHold && <span className="badge text-bg-warning">On hold</span>}
                                </div>
                              )}
                              {classification.onHold && classification.holdComment && (
                                <div className="small text-break mt-1" style={{ whiteSpace: 'pre-wrap' }}>Hold reason: {classification.holdComment}</div>
                              )}
                            </>
                          )}
                        </ListGroup.Item>
                      )
                    })}
                  </ListGroup>
                )}
              </Card.Body>
            </Card>
          </Col>
          <Col lg={8}>
            {selectedTopic ? (
              <>
                {selectedTopic.source === 'windows' ? <TopicDetails key={selectedTopic.topic.id} topic={selectedTopic.topic}
                  disabled={topicSaving || busy || bufferBusy || classificationBusy || subtopicsBusy || deleteOpen}
                  deleteDisabled={dirty || classificationDirty || subtopicsDirty || bufferDirty}
                  onDelete={() => setDeleteMode('delete')} onDetach={() => setDeleteMode('detach')} /> : (
                  <WebsiteTopicDetails key={selectedTopic.topic.id} topic={selectedTopic.topic} userId={userId}
                    disabled={topicSaving || busy || bufferBusy || classificationBusy || subtopicsBusy || deleteOpen}
                    deleteDisabled={dirty || classificationDirty || subtopicsDirty || bufferDirty}
                    onDelete={() => setDeleteMode('delete')}
                    onDirtyChange={setNameDirty} onBusyChange={setNameBusy} onRenamed={onTopicRenamed} />
                )}
                <fieldset disabled={bufferBusy || busy || subtopicsBusy || deleteOpen}>
                  <TopicClassification key={selectedTopic.topic.id} topicId={selectedTopic.topic.id} labels={labels}
                    onDirtyChange={setClassificationDirty} onBusyChange={setClassificationBusy} onSuccess={notifySuccess}
                    onClassificationChange={updateClassification} />
                </fieldset>
                <fieldset disabled={bufferBusy || classificationBusy || busy || deleteOpen}>
                  <TopicSubtopics key={selectedTopic.topic.id} userId={userId} topicId={selectedTopic.topic.id}
                    onDirtyChange={setSubtopicsDirty} onBusyChange={setSubtopicsBusy} onSuccess={notifySuccess} onCountsChange={refreshCounts} />
                </fieldset>
                <div id="topic-workspace" tabIndex={-1} aria-label="Topic workspace" className="topic-subsection-heading">
                <fieldset disabled={bufferBusy || classificationBusy || subtopicsBusy || deleteOpen}>
                  <WindowsTopicWorkspace key={selectedTopic.topic.id} userId={userId} topicId={selectedTopic.topic.id}
                    onDirtyChange={setDirty} onBusyChange={setBusy} onSuccess={notifySuccess} onBufferChange={refreshBuffer} onCountsChange={refreshCounts} />
                </fieldset>
                </div>
                {deleteOpen && (
                  <TopicDeleteModal topicId={selectedTopic.topic.id} source={selectedTopic.source} detach={deleteMode === 'detach'}
                    onCancel={() => setDeleteMode(null)}
                    onDeleted={() => {
                      if (deleteMode === 'detach') {
                        setDeleteMode(null)
                        setAppState(null)
                        setRevision((current) => current + 1)
                        notifySuccess('Windows association removed. Website workspace kept.')
                      } else onTopicDeleted(selectedTopic.topic.id, selectedTopic.source)
                    }} />
                )}
              </>
            ) : <p className="text-secondary">Select a topic to view its data and workspace.</p>}
          </Col>
        </Row>
        </>
      )}
      </section>
      </div>
    </div>
  )
}

export default function WindowsTopics() {
  const { session } = useAuth()
  const [params] = useSearchParams()
  const section = noteSections.find(({ id }) => id === params.get('section'))?.id ?? 'topics'
  const topic = params.get('topic')
  return session ? <WindowsTopicsForUser key={`${session.user.id}:${section}:${topic}`} userId={session.user.id}
    initialSection={section} initialTopic={topic} /> : null
}
