import { useEffect, useState } from 'react'
import Alert from 'react-bootstrap/Alert'
import Badge from 'react-bootstrap/Badge'
import Button from 'react-bootstrap/Button'
import Card from 'react-bootstrap/Card'
import Form from 'react-bootstrap/Form'
import ListGroup from 'react-bootstrap/ListGroup'
import Spinner from 'react-bootstrap/Spinner'
import { Link } from 'react-router-dom'
import { supabase } from '../supabase'
import { dailyEntryGroups, dailyTaskGroups } from './dailyPlan'
import { loadAllRows } from './paginatedRows'
import { orderItems } from './plannerPreferences'
import { localDate } from './weeklyPlan'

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

export default function DailyChecklist({ userId, today, cycleStart, order, skipped, blocked, onBusyChange }: {
  userId: string; today: string; cycleStart: string; order: string[]; skipped: boolean
  blocked: boolean; onBusyChange: (busy: boolean) => void
}) {
  const [rows, setRows] = useState<DailyRow[]>([])
  const [completed, setCompleted] = useState<Set<string>>(new Set())
  const [loadedVersion, setLoadedVersion] = useState<number | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [version, setVersion] = useState(0)
  const loading = loadedVersion !== version

  useEffect(() => {
    onBusyChange(saving)
    return () => { onBusyChange(false) }
  }, [saving, onBusyChange])

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const [counts, picks, completions] = await Promise.all([
          Promise.all(dailyTaskGroups.map(({ list }) => countRemainingTasks(userId, list))),
          Promise.all(dailyEntryGroups.map(({ table, todoSection }) => nextEntry(userId, table, todoSection))),
          loadAllRows<{ task_key: string }>(supabase, 'daily_completions', 'task_key',
            { user_id: userId, completed_on: today }, ['task_key']),
        ])
        if (completions.rows === null) throw new Error(`Daily completions: ${completions.error}`)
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
        setCompleted(new Set(completions.rows.map((row) => row.task_key)))
        setLoadError(null)
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : 'Could not load the dailies.')
      }
      if (active) setLoadedVersion(version)
    }
    void load()
    return () => { active = false }
  }, [userId, today, version])

  async function toggle(row: DailyRow) {
    if (localDate(new Date()) !== today) {
      setSaveError('The date changed. Refresh the planner before marking a group done.')
      return
    }
    const checked = !completed.has(row.key)
    setSaving(true)
    setSaveError(null)
    try {
      const { error } = await supabase.rpc('website_set_daily_completion', {
        p_cycle_start: cycleStart, p_today: today, p_task_key: row.key, p_completed: checked,
      })
      if (error) throw new Error(error.message)
      setCompleted((current) => {
        const next = new Set(current)
        if (checked) next.add(row.key)
        else next.delete(row.key)
        return next
      })
    } catch (error) {
      setSaveError(`Could not save daily completion: ${error instanceof Error ? error.message : 'Unknown error.'}`)
    }
    setSaving(false)
  }

  return (
    <Card className="mx-auto mt-4 shadow-sm border-secondary" style={{ maxWidth: '40rem' }}>
      <Card.Header><h2 className="h5 mb-0">Dailies</h2></Card.Header>
      <Card.Body>
        <p className="text-secondary">Follow your priority order: clear each task list and complete the next entry of each other section.</p>
        <p className="small text-secondary">
          Check off groups for today; this does not change their entries. Empty groups are checked automatically.
        </p>
        {saveError && <Alert variant="danger" role="alert">{saveError}</Alert>}
        {skipped ? <Alert variant="info">Today is skipped. Dailies resume tomorrow without an extra catch-up list.</Alert>
          : loadError ? <Alert variant="danger" role="alert">Could not load the dailies: {loadError}{' '}
          Apply the daily completions migration if needed, then retry.{' '}
          <Button size="sm" variant="outline-danger" onClick={() => setVersion((current) => current + 1)}>Retry</Button>
        </Alert> : loading
          ? <Spinner animation="border" role="status"><span className="visually-hidden">Loading dailies...</span></Spinner>
          : <ListGroup>
            {orderItems(rows, order).map((row) => (
              <ListGroup.Item key={row.key} className="d-flex justify-content-between align-items-center flex-wrap gap-2">
                <div className="d-flex align-items-center gap-2">
                  <Form.Check type="checkbox" id={`daily-${row.key}`} aria-label={`Complete ${row.label} for today`}
                    checked={row.detail === null || completed.has(row.key)}
                    disabled={row.detail === null || saving || blocked}
                    onChange={() => void toggle(row)} />
                  <Link to={row.href}>{row.label}</Link>
                </div>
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
