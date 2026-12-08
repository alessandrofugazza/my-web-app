import { useEffect, useRef, useState } from 'react'
import Alert from 'react-bootstrap/Alert'
import Badge from 'react-bootstrap/Badge'
import Button from 'react-bootstrap/Button'
import Card from 'react-bootstrap/Card'
import ListGroup from 'react-bootstrap/ListGroup'
import Spinner from 'react-bootstrap/Spinner'
import { useAuth } from '../AuthContext'
import { supabase } from '../supabase'
import { dailyGroups } from './dailyPlan'
import { loadAllRows } from './paginatedRows'
import { plannerCorrespondences } from './plannerCorrespondence'
import { movePlannerItem, orderItems, parsePlannerSettings, parsePlannerState } from './plannerPreferences'
import type { PlannerItem, PlannerOrders } from './plannerPreferences'
import { localDate } from './weeklyPlan'
import { onHoldReview, projectReviewTasks, weeklyActionGroups, weeklyReviewGroups } from './weeklyReviewSources'

type SettingsLists = Record<keyof PlannerOrders, PlannerItem[]>

const sections: { key: keyof PlannerOrders; label: string }[] = [
  { key: 'daily', label: 'Dailies' },
  { key: 'actions', label: 'To do weekly' },
  { key: 'reviews', label: 'Review weekly' },
]

const correspondences = plannerCorrespondences()

function listOrders(lists: SettingsLists): PlannerOrders {
  return {
    daily: lists.daily.map(({ key }) => key),
    actions: lists.actions.map(({ key }) => key),
    reviews: lists.reviews.map(({ key }) => key),
  }
}

function SettingsForUser({ userId, email }: { userId: string; email: string | undefined }) {
  const [version, setVersion] = useState(0)
  const [loadedVersion, setLoadedVersion] = useState<number | null>(null)
  const [lists, setLists] = useState<SettingsLists | null>(null)
  const [revision, setRevision] = useState('')
  const [savedOrder, setSavedOrder] = useState('')
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const [logoutError, setLogoutError] = useState<string | null>(null)
  const dragged = useRef<{ section: keyof SettingsLists; key: string } | null>(null)
  const [dropHint, setDropHint] = useState<{ section: keyof SettingsLists; key: string; after: boolean } | null>(null)
  const loading = version !== loadedVersion
  const busy = saving || loggingOut
  const dirty = lists !== null && JSON.stringify(listOrders(lists)) !== savedOrder

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const today = localDate(new Date())
        const [result, projects] = await Promise.all([
          supabase.rpc('website_planner_state', { p_today: today }),
          loadAllRows<{ id: string; title: string }>(
            supabase, 'note_projects', 'id, title', { user_id: userId }, ['created_at', 'id'],
          ),
        ])
        if (result.error) throw new Error(result.error.message)
        if (projects.rows === null) throw new Error(projects.error)
        const { settings } = parsePlannerState(result.data, today)
        const next: SettingsLists = {
          daily: orderItems(dailyGroups, settings.daily),
          actions: orderItems(weeklyActionGroups, settings.actions),
          reviews: orderItems([onHoldReview, ...weeklyReviewGroups, ...projectReviewTasks(projects.rows, [])], settings.reviews),
        }
        if (active) {
          setLists(next)
          setRevision(settings.revision)
          setSavedOrder(JSON.stringify(listOrders(next)))
          setLoadError(null)
          setSaveError(null)
          setSaved(false)
        }
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : 'Could not load planner settings.')
      }
      if (active) setLoadedVersion(version)
    }
    void load()
    return () => { active = false }
  }, [userId, version])

  useEffect(() => {
    if (!dirty) return
    function warn(event: BeforeUnloadEvent) { event.preventDefault() }
    function warnOnNavigation(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      if (!(event.target instanceof Element)) return
      const link = event.target.closest('a[href]')
      if (!(link instanceof HTMLAnchorElement) || (link.target && link.target !== '_self') || link.hasAttribute('download')) return
      if (link.href !== window.location.href && !window.confirm('Discard unsaved planner settings?')) event.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    document.addEventListener('click', warnOnNavigation, true)
    return () => {
      window.removeEventListener('beforeunload', warn)
      document.removeEventListener('click', warnOnNavigation, true)
    }
  }, [dirty])

  function move(section: keyof SettingsLists, index: number, direction: -1 | 1) {
    setLists((current) => {
      if (!current) return current
      const next = [...current[section]]
      const [item] = next.splice(index, 1)
      next.splice(index + direction, 0, item)
      return { ...current, [section]: next }
    })
    setSaved(false)
  }

  function drop(section: keyof SettingsLists, sourceKey: string, targetKey: string, after: boolean) {
    setLists((current) => {
      if (!current) return current
      const next = movePlannerItem(current[section], sourceKey, targetKey, after)
      return next === current[section] ? current : { ...current, [section]: next }
    })
    setSaved(false)
  }

  async function save() {
    if (!lists) return
    setSaving(true)
    setSaveError(null)
    setSaved(false)
    try {
      const orders = listOrders(lists)
      const { data, error } = await supabase.rpc('website_save_planner_settings', {
        p_revision: revision, p_daily_order: orders.daily,
        p_action_order: orders.actions, p_review_order: orders.reviews,
      })
      if (error) throw new Error(error.message)
      const settings = parsePlannerSettings(data)
      setRevision(settings.revision)
      setSavedOrder(JSON.stringify({ daily: settings.daily, actions: settings.actions, reviews: settings.reviews }))
      setSaved(true)
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Could not save planner settings.')
    }
    setSaving(false)
  }

  async function logout() {
    if (dirty && !window.confirm('Discard unsaved planner settings and log out?')) return
    setLoggingOut(true)
    setLogoutError(null)
    try {
      const { error } = await supabase.auth.signOut()
      if (error) throw error
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : String(error))
    } finally {
      setLoggingOut(false)
    }
  }

  return (
    <div className="mx-auto" style={{ maxWidth: '48rem' }}>
      <h1 className="h3">Settings</h1>
      <Card className="mb-4">
        <Card.Body>
          <Card.Title as="h2" className="h5">Account</Card.Title>
          <Card.Text className="text-break">{email ? `Signed in as ${email}` : 'Signed in'}</Card.Text>
          {logoutError && <Alert variant="danger" role="alert">Could not log out: {logoutError}</Alert>}
          <Button variant="outline-danger" onClick={() => void logout()} disabled={loggingOut || saving}>
            {loggingOut ? 'Logging out…' : 'Logout'}
          </Button>
        </Card.Body>
      </Card>
      <h2 className="h5">Planner priorities</h2>
      <p className="text-secondary">
        Drag the handle or use the Up/Down buttons to reorder groups within each list. The top is most important. Dailies follow this order;
        weekly actions are scheduled before reviews, with each list's top unfinished groups on earlier days.
        Groups remain together and their entry counts balance the daily workload.
      </p>
      <p className="small text-secondary">
        These priorities are saved to your account. Newly added projects appear at the end of Review weekly.
        They do not change the priority ratings of individual entries. Tags show corresponding groups in the other lists.
      </p>
      <div className="d-flex gap-2 mb-3">
        <Button onClick={() => void save()} disabled={loading || busy || !!loadError || !dirty}>
          {saving ? 'Saving...' : 'Save priorities'}
        </Button>
        <Button variant="outline-secondary" disabled={loading || busy} onClick={() => {
          if (!dirty || window.confirm('Discard unsaved planner settings and reload?')) setVersion((current) => current + 1)
        }}>Reload settings</Button>
      </div>
      {saveError && <Alert variant="danger">Could not save priorities: {saveError}</Alert>}
      {saved && <Alert variant="success">Planner priorities saved.</Alert>}
      {loadError ? <Alert variant="danger">
        Could not load settings: {loadError} Apply the planner settings and cycles migration if needed, then reload.
      </Alert> : loading ? <Spinner animation="border" role="status">
        <span className="visually-hidden">Loading settings...</span>
      </Spinner> : lists && sections.map(({ key, label }) => (
        <Card key={key} as="section" aria-label={label} className="mb-4 border-secondary">
          <Card.Header><h2 className="h5 mb-0">{label}</h2></Card.Header>
          <ListGroup variant="flush">
            {lists[key].map((item, index) => (
              <ListGroup.Item key={item.key}
                className={`d-flex justify-content-between align-items-center gap-2 ${
                  dropHint?.section === key && dropHint.key === item.key ? (dropHint.after ? 'todo-drop-after' : 'todo-drop-before') : ''
                }`}
                onDragOver={(event) => {
                  if (busy || dragged.current?.section !== key || dragged.current.key === item.key) return
                  event.preventDefault()
                  event.dataTransfer.dropEffect = 'move'
                  const bounds = event.currentTarget.getBoundingClientRect()
                  const after = event.clientY >= bounds.top + bounds.height / 2
                  setDropHint((current) => current?.section === key && current.key === item.key && current.after === after
                    ? current : { section: key, key: item.key, after })
                }}
                onDragLeave={(event) => {
                  if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDropHint(null)
                }}
                onDrop={(event) => {
                  const source = dragged.current
                  if (busy || !source || source.section !== key || source.key === item.key) return
                  event.preventDefault()
                  const bounds = event.currentTarget.getBoundingClientRect()
                  drop(key, source.key, item.key, event.clientY >= bounds.top + bounds.height / 2)
                  dragged.current = null
                  setDropHint(null)
                }}>
                <div className="d-flex align-items-center gap-2" style={{ minWidth: 0 }}>
                  <Button type="button" size="sm" variant="outline-secondary" className="todo-drag-handle flex-shrink-0"
                    draggable={!busy} disabled={busy} aria-label={`Drag to reorder: ${item.label}`} title="Drag to reorder"
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = 'move'
                      event.dataTransfer.setData('text/plain', item.key)
                      dragged.current = { section: key, key: item.key }
                    }}
                    onDragEnd={() => { dragged.current = null; setDropHint(null) }}>
                    <span aria-hidden="true">⋮⋮</span>
                  </Button>
                  <div className="d-flex flex-wrap align-items-center gap-2" style={{ minWidth: 0 }}>
                    <span className="text-break">{index + 1}. {item.label}</span>
                    {correspondences[key].get(item.key)?.map((tag) => <Badge key={tag} bg="secondary">{tag}</Badge>)}
                  </div>
                </div>
                <div className="d-flex flex-shrink-0 gap-1">
                  <Button size="sm" variant="outline-secondary" disabled={busy || index === 0}
                    aria-label={`Move ${item.label} up`} onClick={() => move(key, index, -1)}>Up</Button>
                  <Button size="sm" variant="outline-secondary" disabled={busy || index === lists[key].length - 1}
                    aria-label={`Move ${item.label} down`} onClick={() => move(key, index, 1)}>Down</Button>
                </div>
              </ListGroup.Item>
            ))}
          </ListGroup>
        </Card>
      ))}
    </div>
  )
}

export default function PlannerSettings() {
  const { session } = useAuth()
  return session ? <SettingsForUser key={session.user.id} userId={session.user.id} email={session.user.email} /> : null
}
