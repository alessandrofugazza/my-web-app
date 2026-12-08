import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import Alert from 'react-bootstrap/Alert'
import Badge from 'react-bootstrap/Badge'
import Button from 'react-bootstrap/Button'
import Card from 'react-bootstrap/Card'
import Form from 'react-bootstrap/Form'
import ListGroup from 'react-bootstrap/ListGroup'
import Spinner from 'react-bootstrap/Spinner'
import Toast from 'react-bootstrap/Toast'
import ToastContainer from 'react-bootstrap/ToastContainer'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../AuthContext'
import CommentInput from '../components/CommentInput'
import { CommentBlock } from '../components/CommentText'
import ConfirmDeleteModal from '../components/ConfirmDeleteModal'
import { supabase } from '../supabase'
import type { LifeEntryKind } from './lifeEntryFields'
import LifeEntries from './LifeEntries'
import NoteProtocols from './NoteProtocols'
import ThingsToCheckOut from './ThingsToCheckOut'
import { emptyLifeTodoFields, lifeTodoSections, lifeTodoValues } from './lifeTodoFields'
import type { LifeTodoFields, LifeTodoSection } from './lifeTodoFields'

interface LifeTodo {
  id: string
  title: string
  comment: string | null
  section: LifeTodoSection
  priority: number | null
  is_priority: boolean
  on_hold: boolean
  completed: boolean
  revision: string
}

const columns = 'id, title, section, comment, priority, is_priority, on_hold, completed, revision'

function fieldsFor(todo: LifeTodo): LifeTodoFields {
  return {
    title: todo.title, section: todo.section, comment: todo.comment ?? '', priority: todo.priority?.toString() ?? '',
    isPriority: todo.is_priority, onHold: todo.on_hold,
  }
}

function ActionFields({ id, fields, disabled, onChange }: {
  id: string
  fields: LifeTodoFields
  disabled: boolean
  onChange: (fields: LifeTodoFields) => void
}) {
  return (
    <>
      <Form.Group controlId={`${id}-title`}>
        <Form.Label>Action</Form.Label>
        <Form.Control required maxLength={200} value={fields.title} disabled={disabled}
          onChange={(event) => onChange({ ...fields, title: event.target.value })} />
      </Form.Group>
      <Form.Group controlId={`${id}-comment`} className="mt-2">
        <Form.Label>Comment (optional)</Form.Label>
        <CommentInput value={fields.comment} maxLength={2000} disabled={disabled}
          onChange={(comment) => onChange({ ...fields, comment })} />
      </Form.Group>
      <Form.Group controlId={`${id}-rating`} className="mt-2">
        <Form.Label>Priority rating (optional)</Form.Label>
        <Form.Select value={fields.priority} disabled={disabled}
          onChange={(event) => onChange({ ...fields, priority: event.target.value })}>
          <option value="">Not set</option>
          {[1, 2, 3, 4, 5].map((rating) => <option key={rating} value={rating}>{rating}</option>)}
        </Form.Select>
      </Form.Group>
      <Form.Check id={`${id}-priority`} className="mt-2" label="Mark as priority" checked={fields.isPriority}
        disabled={disabled} onChange={(event) => onChange({ ...fields, isPriority: event.target.checked })} />
      <Form.Check id={`${id}-hold`} label="On hold" checked={fields.onHold}
        disabled={disabled} onChange={(event) => onChange({ ...fields, onHold: event.target.checked })} />
    </>
  )
}

const lifeEntrySections: { view: string; kind: LifeEntryKind; param: string; label: string; icon: string }[] = [
  { view: 'decisions', kind: 'decision', param: 'decision', label: 'Decisions', icon: 'M12 20v-8 M12 12 5 5 M12 12l7-7 M5 9V5h4 M15 5h4v4' },
  { view: 'ideas', kind: 'idea', param: 'idea', label: 'Ideas', icon: 'M9 18h6 M10 21h4 M9 15c-1-2-3-3-3-6a6 6 0 0 1 12 0c0 3-2 4-3 6z' },
  { view: 'back-of-my-mind', kind: 'thought', param: 'thought', label: 'Back of my mind', icon: 'M4 5h16v11H9l-5 4z M8 10h8 M8 13h5' },
  { view: 'keep-in-mind', kind: 'reminder', param: 'reminder', label: 'Keep in mind', icon: 'M12 3a7 7 0 0 1 7 7c0 2-1 3.5-2 5l-1 2h-8l-1-2c-1-1.5-2-3-2-5a7 7 0 0 1 7-7z M10 21h4 M12 8v4 M12 14h.01' },
  { view: 'think-through', kind: 'think', param: 'think', label: 'Think through', icon: 'M4 5h16v11H9l-5 4z M8.5 10.5h.01 M12 10.5h.01 M15.5 10.5h.01' },
  { view: 'explore', kind: 'explore', param: 'explore', label: 'Explore', icon: 'M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18z M15.5 8.5l-2 5-5 2 2-5z' },
  { view: 'follow-up', kind: 'follow', param: 'follow', label: 'Follow up', icon: 'M9 17l-5-5 5-5 M4 12h11a5 5 0 0 1 0 10h-3' },
  { view: 'try-again', kind: 'retry', param: 'retry', label: 'Try again', icon: 'M20 12a8 8 0 1 1-2.3-5.7 M20 4v7h-7' },
  { view: 'proposals', kind: 'proposal', param: 'proposal', label: 'Proposals', icon: 'M9 3h6v4H9z M5 5h14v16H5z M9 12h6 M9 16h4' },
  { view: 'training', kind: 'training', param: 'training', label: 'Training', icon: 'M6 7v10 M18 7v10 M3 9v6 M21 9v6 M6 12h12' },
  { view: 'practical-projects', kind: 'project', param: 'project', label: 'Practical projects', icon: 'M3 8h18v12H3z M9 8V5h6v3 M3 13h18' },
]

function LifeTodos({ userId, initialSection, targetAction, entryTargets, initialView }: {
  userId: string; initialSection: LifeTodoSection; targetAction: string | null
  entryTargets: Record<string, string | null>
  initialView: string
}) {
  const [todos, setTodos] = useState<LifeTodo[]>([])
  const [section, setSection] = useState<LifeTodoSection>(initialSection)
  const [view, setView] = useState(initialView)
  const navigated = useRef(false)
  const [drafts, setDrafts] = useState<Record<LifeTodoSection, LifeTodoFields>>({
    effort: emptyLifeTodoFields('effort'),
    menial: emptyLifeTodoFields('menial'),
    'no hurry': emptyLifeTodoFields('no hurry'),
    priorities: emptyLifeTodoFields('priorities'),
    unsorted: emptyLifeTodoFields('unsorted'),
  })
  const [editing, setEditing] = useState<LifeTodo | null>(null)
  const [edit, setEdit] = useState<LifeTodoFields>(emptyLifeTodoFields('effort'))
  const [pendingDelete, setPendingDelete] = useState<LifeTodo | null>(null)
  const [version, setVersion] = useState(0)
  const [loadedVersion, setLoadedVersion] = useState<number | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [checkOutDirty, setCheckOutDirty] = useState(false)
  const [checkOutBusy, setCheckOutBusy] = useState(false)
  const [checkOutLoadError, setCheckOutLoadError] = useState<string | null>(null)
  const [protocolsStatus, setProtocolsStatus] = useState<{ count: number | null; hasError: boolean }>({ count: null, hasError: false })
  const [protocolsDirty, setProtocolsDirty] = useState(false)
  const [protocolsBusy, setProtocolsBusy] = useState(false)
  const handleProtocolsStatus = useCallback((count: number | null, hasError: boolean) => {
    setProtocolsStatus({ count, hasError })
  }, [])
  const [notifications, setNotifications] = useState<{ id: number; message: string }[]>([])
  const nextNotificationId = useRef(0)
  const notifySuccess = useCallback((message: string) => {
    const id = nextNotificationId.current++
    setNotifications((current) => [...current, { id, message }])
  }, [])
  const loading = version !== loadedVersion

  useEffect(() => {
    if (!checkOutDirty && !protocolsDirty) return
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
        && !window.confirm('Discard unsaved Life changes?')) {
        event.preventDefault()
      }
    }
    window.addEventListener('beforeunload', warn)
    document.addEventListener('click', warnOnNavigation, true)
    return () => {
      window.removeEventListener('beforeunload', warn)
      document.removeEventListener('click', warnOnNavigation, true)
    }
  }, [checkOutDirty, protocolsDirty])

  useEffect(() => {
    let active = true
    async function load() {
      const rows: LifeTodo[] = []
      while (true) {
        const { data, error: queryError, count } = await supabase.from('life_todos')
          .select(columns, { count: 'exact' }).eq('user_id', userId)
          .order('created_at', { ascending: false }).order('id')
          .range(rows.length, rows.length + 999).overrideTypes<LifeTodo[], { merge: false }>()
        if (!active) return
        if (queryError || count === null || (data.length === 0 && rows.length < count)) {
          setLoadError(`Could not load Life actions: ${queryError?.message ?? 'Could not retrieve all actions.'}`)
          setLoadedVersion(version)
          return
        }
        rows.push(...data)
        if (rows.length >= count) break
      }
      setTodos(rows)
      setLoadError(null)
      setLoadedVersion(version)
    }
    void load()
    return () => { active = false }
  }, [userId, version])

  useEffect(() => {
    if (loading || loadError || !targetAction || navigated.current) return
    const target = document.getElementById(`life-action-${targetAction}`)
    if (target) {
      navigated.current = true
      target.focus({ preventScroll: true })
      target.scrollIntoView({ block: 'center' })
    }
  }, [loading, loadError, targetAction])

  async function save(event: FormEvent, fields: LifeTodoFields, todo?: LifeTodo) {
    event.preventDefault()
    const validated = lifeTodoValues(fields)
    if (validated.error) { setError(validated.error); return }
    setSaving(true)
    setError(null)
    setSuccess(null)
    const result = todo
      ? await supabase.from('life_todos').update({
        title: validated.values.title, comment: validated.values.comment, priority: validated.values.priority,
        is_priority: validated.values.is_priority, on_hold: validated.values.on_hold,
      })
        .eq('user_id', userId).eq('id', todo.id).eq('revision', todo.revision)
        .select(columns).maybeSingle().overrideTypes<LifeTodo | null, { merge: false }>()
      : await supabase.from('life_todos').insert({ ...validated.values, user_id: userId })
        .select(columns).single().overrideTypes<LifeTodo, { merge: false }>()
    if (result.error) setError(`Could not save action: ${result.error.message}`)
    else if (!result.data) setError('This action changed or was removed elsewhere. Reload the page before trying again.')
    else {
      const saved = result.data
      setTodos((current) => todo ? current.map((item) => item.id === todo.id ? saved : item) : [saved, ...current])
      if (todo) {
        setEditing(null)
      } else {
        setDrafts((current) => ({ ...current, [saved.section]: emptyLifeTodoFields(saved.section) }))
      }
      setSuccess(todo ? 'Action updated.' : 'Action added.')
    }
    setSaving(false)
  }

  async function toggle(todo: LifeTodo, field: 'completed' | 'is_priority' | 'on_hold') {
    setSaving(true)
    setError(null)
    setSuccess(null)
    const result = await supabase.from('life_todos').update({ [field]: !todo[field] })
      .eq('user_id', userId).eq('id', todo.id).eq('revision', todo.revision)
      .select(columns).maybeSingle().overrideTypes<LifeTodo | null, { merge: false }>()
    if (result.error) setError(`Could not update action: ${result.error.message}`)
    else if (!result.data) setError('This action changed or was removed elsewhere. Reload the page before trying again.')
    else {
      const saved = result.data
      setTodos((current) => current.map((item) => item.id === todo.id ? saved : item))
      setSuccess('Action updated.')
    }
    setSaving(false)
  }

  async function remove() {
    if (!pendingDelete) return
    setSaving(true)
    setError(null)
    const result = await supabase.from('life_todos').delete()
      .eq('user_id', userId).eq('id', pendingDelete.id).eq('revision', pendingDelete.revision).select('id').maybeSingle()
    if (result.error) setError(`Could not delete action: ${result.error.message}`)
    else if (!result.data) setError('This action changed or was removed elsewhere. Reload the page before trying again.')
    else {
      setTodos((current) => current.filter((item) => item.id !== pendingDelete.id))
      if (pendingDelete.section === 'unsorted' && !todos.some((item) => item.section === 'unsorted' && item.id !== pendingDelete.id)) {
        setSection('effort')
      }
      setPendingDelete(null)
      setSuccess('Action deleted.')
    }
    setSaving(false)
  }

  function renderList(items: LifeTodo[]) {
    return (
      <ListGroup>
        {items.map((todo) => (
          <ListGroup.Item key={todo.id} id={`life-action-${todo.id}`} tabIndex={-1}>
            {editing?.id === todo.id ? (
              <Form onSubmit={(event) => void save(event, edit, todo)}>
                <ActionFields id={`edit-life-${todo.id}`} fields={edit} disabled={saving} onChange={setEdit} />
                <div className="d-flex gap-2 mt-2">
                  <Button type="submit" size="sm" disabled={saving}>Save</Button>
                  <Button type="button" size="sm" variant="outline-secondary" disabled={saving}
                    onClick={() => { setEditing(null); setError(null) }}>Cancel</Button>
                </div>
              </Form>
            ) : (
              <>
                <Form.Check id={`life-completed-${todo.id}`} label={todo.title} checked={todo.completed}
                  disabled={saving || editing !== null} onChange={() => void toggle(todo, 'completed')} />
                {todo.comment && <CommentBlock text={todo.comment} />}
                <div className="d-flex flex-wrap gap-2 mt-2">
                  {todo.priority !== null && <Badge bg="secondary">Rating: {todo.priority}/5</Badge>}
                  {todo.is_priority && <Badge bg="warning" text="dark">Priority</Badge>}
                  {todo.on_hold && <Badge bg="secondary">On hold</Badge>}
                </div>
                <div className="d-flex flex-wrap gap-2 mt-2">
                  <Button size="sm" variant="outline-secondary" disabled={saving || editing !== null}
                    aria-label={`${todo.is_priority ? 'Unmark priority' : 'Mark priority'}: ${todo.title}`}
                    onClick={() => void toggle(todo, 'is_priority')}>{todo.is_priority ? 'Remove priority' : 'Mark priority'}</Button>
                  <Button size="sm" variant="outline-secondary" disabled={saving || editing !== null}
                    aria-label={`${todo.on_hold ? 'Remove hold' : 'Put on hold'}: ${todo.title}`}
                    onClick={() => void toggle(todo, 'on_hold')}>{todo.on_hold ? 'Remove hold' : 'Put on hold'}</Button>
                  <Button size="sm" variant="outline-primary" disabled={saving || editing !== null}
                    aria-label={`Edit action: ${todo.title}`}
                    onClick={() => { setEditing(todo); setEdit(fieldsFor(todo)); setError(null); setSuccess(null) }}>Edit</Button>
                  <Button size="sm" variant="outline-danger" disabled={saving || editing !== null}
                    aria-label={`Delete action: ${todo.title}`}
                    onClick={() => { setPendingDelete(todo); setError(null); setSuccess(null) }}>Delete</Button>
                </div>
              </>
            )}
          </ListGroup.Item>
        ))}
      </ListGroup>
    )
  }

  const remaining = todos.filter((todo) => !todo.completed)
  const sectionTodos = todos.filter((todo) => todo.section === section)
  const sectionRemaining = sectionTodos.filter((todo) => !todo.completed)
  const completed = sectionTodos.filter((todo) => todo.completed)
  const sectionLabel = lifeTodoSections.find((item) => item.id === section)?.label
  return (
    <>
      <h1 className="mb-4">Life</h1>
      <nav className="note-section-grid life-section-grid mb-4" aria-label="Life sections">
        <Button type="button" className="note-section-button" variant={view === 'todo' ? 'primary' : 'outline-secondary'}
          aria-pressed={view === 'todo'} aria-controls="life-section-todo" onClick={() => setView('todo')}>
          <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 5h16M4 12h16M4 19h16 M2 5h.01M2 12h.01M2 19h.01" />
          </svg>
          <span>To do</span>
          {!loading && !loadError && remaining.length > 0 && <span className="small">{remaining.length} remaining</span>}
          {loadError && <span className="small">Load error</span>}
        </Button>
        {lifeEntrySections.map(({ view: id, label, icon }) => (
          <Button key={id} type="button" className="note-section-button" variant={view === id ? 'primary' : 'outline-secondary'}
            aria-pressed={view === id} aria-controls={`life-section-${id}`} onClick={() => setView(id)}>
            <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d={icon} />
            </svg>
            <span>{label}</span>
          </Button>
        ))}
        <Button type="button" className="note-section-button" variant={view === 'protocols' ? 'primary' : 'outline-secondary'}
          aria-pressed={view === 'protocols'} aria-controls="life-section-protocols" onClick={() => setView('protocols')}>
          <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 3h12v18H6z M9 7h6M9 11h6M9 15h6" />
          </svg>
          <span>Protocols</span>
          {protocolsStatus.count !== null && protocolsStatus.count > 0 && (
            <span className="small">{protocolsStatus.count} {protocolsStatus.count === 1 ? 'protocol' : 'protocols'}</span>
          )}
          {protocolsDirty && <span className="small">Unsaved changes</span>}
          {protocolsStatus.hasError && <span className="small">Load error</span>}
        </Button>
        <Button type="button" className="note-section-button" variant={view === 'check-out' ? 'primary' : 'outline-secondary'}
          aria-pressed={view === 'check-out'} aria-controls="life-section-check-out" onClick={() => setView('check-out')}>
          <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16z M17 17l4 4" />
          </svg>
          <span>Things to check out</span>
          {checkOutDirty && <span className="small">Unsaved changes</span>}
          {checkOutLoadError && <span className="small">Load error</span>}
        </Button>
      </nav>
      <div id="life-section-todo" hidden={view !== 'todo'}>
      <Card className="shadow-sm border-secondary mb-4">
        <Card.Header><h2 className="h5 mb-0">To do</h2></Card.Header>
        <Card.Body>
          {loading ? <Spinner animation="border" role="status"><span className="visually-hidden">Loading actions...</span></Spinner>
            : loadError ? <Alert variant="danger" role="alert">{loadError}{' '}
              <Button size="sm" variant="outline-danger" onClick={() => setVersion((current) => current + 1)}>Retry</Button>
            </Alert> : (
              <>
                {error && !pendingDelete && <Alert variant="danger" role="alert" dismissible onClose={() => setError(null)}>{error}</Alert>}
                {success && <Alert variant="success" role="status" dismissible onClose={() => setSuccess(null)}>{success}</Alert>}
                <nav aria-label="To do sections" className="d-flex flex-wrap gap-2 mb-4">
                  {lifeTodoSections.filter(({ id }) => id !== 'unsorted' || todos.some((todo) => todo.section === 'unsorted'))
                    .map(({ id, label }) => (
                      <Button key={id} type="button" variant={section === id ? 'primary' : 'outline-secondary'}
                        aria-pressed={section === id} aria-controls="life-todo-section"
                        disabled={saving || editing !== null}
                        onClick={() => { setSection(id); setError(null); setSuccess(null) }}>
                        {label} ({todos.filter((todo) => todo.section === id && !todo.completed).length})
                      </Button>
                    ))}
                </nav>
                <section id="life-todo-section" aria-labelledby="life-todo-section-heading">
                <h3 id="life-todo-section-heading" className="h5">{sectionLabel}</h3>
                {section === 'unsorted' ? <p className="text-secondary">Actions saved before sections were introduced.</p> : (
                  <Form onSubmit={(event) => void save(event, drafts[section])} className="mb-4">
                    <h4 className="h6">Add an action</h4>
                    <ActionFields id="new-life" fields={drafts[section]} disabled={saving}
                      onChange={(fields) => setDrafts((current) => ({ ...current, [section]: fields }))} />
                    <Button type="submit" className="mt-3" disabled={saving || editing !== null}>Add action</Button>
                  </Form>
                )}
                <h4 className="h6">Actions to do</h4>
                {sectionRemaining.length ? renderList(sectionRemaining) : <p className="text-secondary">No actions to do in this section yet.</p>}
                {completed.length > 0 && <div className="mt-4"><h4 className="h6">Completed</h4>{renderList(completed)}</div>}
                </section>
              </>
            )}
        </Card.Body>
      </Card>
      </div>
      {lifeEntrySections.map(({ view: id, kind }) => (
        <div key={id} id={`life-section-${id}`} hidden={view !== id}>
          <LifeEntries userId={userId} kind={kind} targetEntry={entryTargets[kind] ?? null} />
        </div>
      ))}
      <div id="life-section-protocols" hidden={view !== 'protocols'}>
        <NoteProtocols userId={userId} onDirtyChange={setProtocolsDirty} onBusyChange={setProtocolsBusy}
          onSuccess={notifySuccess} onStatusChange={handleProtocolsStatus} />
      </div>
      <div id="life-section-check-out" hidden={view !== 'check-out'}>
        <ThingsToCheckOut userId={userId} onDirtyChange={setCheckOutDirty} onBusyChange={setCheckOutBusy}
          onSuccess={notifySuccess} onLoadErrorChange={setCheckOutLoadError} />
      </div>
      <ToastContainer position="bottom-end" className="position-fixed p-3" style={{ zIndex: 1100 }} aria-live="polite">
        {(checkOutBusy || protocolsBusy) && (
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
      <ConfirmDeleteModal show={pendingDelete !== null} message={`Permanently delete "${pendingDelete?.title ?? ''}"?`}
        error={error} busy={saving} onCancel={() => { setPendingDelete(null); setError(null) }} onConfirm={() => void remove()} />
    </>
  )
}

export default function Life() {
  const { session } = useAuth()
  const [params] = useSearchParams()
  const initialSection = lifeTodoSections.find(({ id }) => id === params.get('section'))?.id ?? 'effort'
  const section = params.get('section')
  const initialView = section === 'check-out' || section === 'protocols' || lifeEntrySections.some(({ view }) => view === section) ? section ?? 'todo' : 'todo'
  const entryTargets = Object.fromEntries(lifeEntrySections.map(({ kind, param }) => [kind, params.get(param)]))
  return session ? <LifeTodos
    key={`${session.user.id}:${initialSection}:${initialView}:${params.get('action')}:${lifeEntrySections.map(({ param }) => params.get(param)).join(':')}`}
    userId={session.user.id} initialSection={initialSection} initialView={initialView}
    targetAction={params.get('action')} entryTargets={entryTargets} /> : null
}
