import { useEffect, useState } from 'react'
import Alert from 'react-bootstrap/Alert'
import Badge from 'react-bootstrap/Badge'
import Button from 'react-bootstrap/Button'
import Card from 'react-bootstrap/Card'
import ListGroup from 'react-bootstrap/ListGroup'
import Spinner from 'react-bootstrap/Spinner'
import { Link } from 'react-router-dom'
import { supabase } from '../supabase'
import { dailyEntryGroups, dailyTaskGroups } from './dailyPlan'
import { orderItems } from './plannerPreferences'

interface DailyRow {
  key: string
  label: string
  href: string
  detail: string | null
}

interface NextEntry {
  id: string
  title: string
}

async function countRemainingTasks(userId: string, listType: 'regular' | 'daily') {
  const { count, error } = await supabase.from('todo_tasks').select('id', { count: 'exact', head: true })
    .eq('user_id', userId).eq('list_type', listType).neq('status', 'done')
  if (error || count === null) throw new Error(error?.message ?? 'Could not count tasks.')
  return count
}

// Picks the next entry: lowest priority rating first, unrated last, oldest first on ties.
async function nextEntry(userId: string, table: string, lifeTodoSection?: string) {
  let query = supabase.from(table).select('id, title').eq('user_id', userId).eq('on_hold', false)
  if (lifeTodoSection) query = query.eq('section', lifeTodoSection).eq('completed', false)
  const { data, error } = await query
    .order('priority', { ascending: true, nullsFirst: false }).order('created_at').order('id')
    .limit(1).overrideTypes<NextEntry[], { merge: false }>()
  if (error) throw new Error(error.message)
  return data[0] ?? null
}

export default function DailyChecklist({ userId, order, skipped }: {
  userId: string; order: string[]; skipped: boolean
}) {
  const [rows, setRows] = useState<DailyRow[]>([])
  const [loadedVersion, setLoadedVersion] = useState<number | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  const loading = loadedVersion !== version

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const [counts, picks] = await Promise.all([
          Promise.all(dailyTaskGroups.map(({ list }) => countRemainingTasks(userId, list))),
          Promise.all(dailyEntryGroups.map(({ table, todoSection }) => nextEntry(userId, table, todoSection))),
        ])
        if (!active) return
        const entryRows = dailyEntryGroups.map(({ key, label, section, param }, index): DailyRow => {
          const entry = picks[index]
          const params = new URLSearchParams({ section })
          if (entry && param) params.set(param, entry.id)
          return {
            key, label, href: `/life?${params}`,
            detail: entry?.title ?? null,
          }
        })
        const taskRows = dailyTaskGroups.map(({ key, label, list }, index): DailyRow => {
          const count = counts[index]
          return {
            key, label, href: `/todo?list=${list}`,
            detail: count === 0 ? null : `${count} task${count === 1 ? '' : 's'} left`,
          }
        })
        setRows([...taskRows, ...entryRows])
        setLoadError(null)
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : 'Could not load the dailies.')
      }
      if (active) setLoadedVersion(version)
    }
    void load()
    return () => { active = false }
  }, [userId, version])

  return (
    <Card className="mx-auto mt-4 shadow-sm border-secondary" style={{ maxWidth: '40rem' }}>
      <Card.Header><h2 className="h5 mb-0">Dailies</h2></Card.Header>
      <Card.Body>
        <p className="text-secondary">Follow your priority order: clear each task list and complete the next entry of each other section.</p>
        {skipped ? <Alert variant="info">Today is skipped. Dailies resume tomorrow without an extra catch-up list.</Alert>
          : loadError ? <Alert variant="danger" role="alert">Could not load the dailies: {loadError}{' '}
          <Button size="sm" variant="outline-danger" onClick={() => setVersion((current) => current + 1)}>Retry</Button>
        </Alert> : loading
          ? <Spinner animation="border" role="status"><span className="visually-hidden">Loading dailies...</span></Spinner>
          : <ListGroup>
            {orderItems(rows, order).map((row) => (
              <ListGroup.Item key={row.key} className="d-flex justify-content-between align-items-center flex-wrap gap-2">
                <Link to={row.href}>{row.label}</Link>
                {row.detail === null
                  ? <Badge bg="success">Done</Badge>
                  : <span className="text-break text-end">{row.detail}</span>}
              </ListGroup.Item>
            ))}
          </ListGroup>}
      </Card.Body>
    </Card>
  )
}
