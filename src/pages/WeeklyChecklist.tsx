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
import { loadAllRows } from './paginatedRows'
import { balanceWeek, localDate, prioritizeWeeklyTasks } from './weeklyPlan'
import type { WeeklyCompletion, WeeklyTask } from './weeklyPlan'
import type { PlannerSettings } from './plannerPreferences'
import { onHoldReview, onHoldReviewTask, onHoldSources, projectReviewTasks, weeklyActionGroups, weeklyCompletionCount, weeklyReviewGroups } from './weeklyReviewSources'
import type { ReviewSource } from './weeklyReviewSources'

async function countEntries(userId: string, source: ReviewSource): Promise<number> {
  let query = supabase.from(source.table).select('*', { count: 'exact', head: true }).eq('user_id', userId)
  for (const [field, value] of Object.entries(source.filters ?? {})) query = query.eq(field, value)
  const { count, error } = await query
  if (error || count === null) throw new Error(`${source.table}: ${error?.message ?? 'Could not count entries.'}`)
  return count
}

async function loadTasks(userId: string): Promise<WeeklyTask[]> {
  const groups = [
    ...weeklyActionGroups.map((group) => ({ group, category: 'action' as const })),
    ...weeklyReviewGroups.map((group) => ({ group, category: 'review' as const })),
  ]
  const [tasks, held, projects, projectEntries] = await Promise.all([
    Promise.all(groups.map(async ({ group, category }): Promise<WeeklyTask> => {
      const counts = await Promise.all(group.sources.map((source) => countEntries(userId, source)))
      const count = counts.reduce((total, value) => total + value, 0)
      return { key: group.key, label: group.label, category, count, links: [{ label: 'Open section', href: group.href, count }] }
    })),
    Promise.all(onHoldSources.map((group) => countEntries(userId, group.source))),
    loadAllRows<{ id: string; title: string }>(
      supabase, 'note_projects', 'id, title', { user_id: userId }, ['created_at', 'id'],
    ),
    loadAllRows<{ project_id: string }>(
      supabase, 'note_project_entries', 'project_id', { user_id: userId }, ['created_at', 'id'],
    ),
  ])
  if (projects.rows === null || projectEntries.rows === null) {
    throw new Error(`Projects: ${projects.error ?? projectEntries.error}`)
  }
  return [
    ...tasks.filter((task) => task.category === 'action'),
    onHoldReviewTask(held),
    ...tasks.filter((task) => task.category === 'review'),
    ...projectReviewTasks(projects.rows, projectEntries.rows),
  ]
}

function entryCount(count: number) {
  return `${count} ${count === 1 ? 'entry' : 'entries'}`
}

function dayLabel(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })
}

export default function WeeklyChecklist({ userId, today, cycleStart, cycleEnd, skipped, settings, blocked, onBusyChange }: {
  userId: string; today: string; cycleStart: string; cycleEnd: string; skipped: boolean
  settings: PlannerSettings; blocked: boolean; onBusyChange: (busy: boolean) => void
}) {
  const [version, setVersion] = useState(0)
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [tasks, setTasks] = useState<WeeklyTask[]>([])
  const [completed, setCompleted] = useState<Map<string, WeeklyCompletion>>(new Map())
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const loadKey = `${version}:${today}:${cycleStart}:${cycleEnd}`
  const loading = loadKey !== loadedKey

  useEffect(() => {
    onBusyChange(saving)
    return () => { onBusyChange(false) }
  }, [saving, onBusyChange])

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const [nextTasks, result] = await Promise.all([
          loadTasks(userId),
          loadAllRows<{ task_key: string; completed_on: string; entry_count: number }>(
            supabase, 'weekly_completions', 'task_key, completed_on, entry_count',
            { user_id: userId, cycle_start: cycleStart }, ['task_key'],
          ),
        ])
        if (result.rows === null) throw new Error(`Weekly completions: ${result.error}`)
        if (!active) return
        setTasks(nextTasks)
        setCompleted(new Map(result.rows.map((row) => [row.task_key, {
          date: row.completed_on, count: weeklyCompletionCount(row.task_key, row.entry_count),
        }])))
        setLoadError(null)
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : 'Could not load the weekly plan.')
      }
      if (active) {
        setLoadedKey(loadKey)
      }
    }
    void load()
    return () => { active = false }
  }, [userId, loadKey, cycleStart])

  async function toggle(task: WeeklyTask) {
    if (localDate(new Date()) !== today) {
      setSaveError('The date changed. Refresh the planner before marking a group done.')
      return
    }
    setSaving(true)
    setSaveError(null)
    try {
      const result = await supabase.rpc('website_set_planner_completion', {
        p_cycle_start: cycleStart, p_today: today, p_task_key: task.key,
        p_entry_count: task.count, p_completed: !completed.has(task.key),
      })
      if (result.error) throw new Error(result.error.message)
      setVersion((current) => current + 1)
    } catch (error) {
      setSaveError(`Could not save weekly completion: ${error instanceof Error ? error.message : 'Unknown error.'}`)
    }
    setSaving(false)
  }

  function renderTask(task: WeeklyTask) {
    return (
      <ListGroup.Item key={task.key}>
        <div className="d-flex justify-content-between align-items-start gap-2">
          {task.key === onHoldReview.key ? <div className="d-flex align-items-center gap-2">
            <Form.Check id={`weekly-${task.key}`} aria-label={task.label} checked={completed.has(task.key)}
              disabled={saving || loading || skipped || blocked} onChange={() => void toggle(task)} />
            <Link to={onHoldReview.href}>{task.label}</Link>
          </div> : <Form.Check id={`weekly-${task.key}`} label={task.label} checked={completed.has(task.key)}
            disabled={saving || loading || skipped || blocked} onChange={() => void toggle(task)} />}
          <Badge bg="secondary" className="text-nowrap">{task.key === onHoldReview.key
            ? '1 task' : entryCount(completed.get(task.key)?.count ?? task.count)}</Badge>
        </div>
        {task.key !== onHoldReview.key && <ul className="mb-0 mt-1">
          {task.links.map((link) => <li key={link.href + link.label}>
            <Link to={link.href}>{link.label}</Link>
            {task.links.length > 1 && ` (${entryCount(link.count)})`}
          </li>)}
        </ul>}
      </ListGroup.Item>
    )
  }

  const ordered = prioritizeWeeklyTasks(tasks, settings)
  const days = balanceWeek(ordered, completed, today, cycleEnd, skipped)
  const finished = ordered.filter((task) => completed.has(task.key))
  const empty = ordered.filter((task) => task.count === 0 && !completed.has(task.key))

  return (
    <Card className="mx-auto mt-4 shadow-sm border-secondary" style={{ maxWidth: '40rem' }}>
      <Card.Header className="d-flex justify-content-between align-items-center gap-2">
        <h2 className="h5 mb-0">Weeklies</h2>
        <Button size="sm" variant="outline-secondary" disabled={loading || saving || blocked}
          onClick={() => setVersion((current) => current + 1)}>Refresh plan</Button>
      </Card.Header>
      <Card.Body>
        <p className="text-secondary">
          Do all active Try again and Follow up entries, review Daily tasks, review all on-hold entries, review every Life subsection,
          review all Lists, and review each Notebook project each week. Each group stays together on one day.
        </p>
        <p className="small text-secondary">
          Weekly actions come before reviews. Your settings order puts important unfinished groups on earlier days;
          entry counts balance the workload without splitting groups; the on-hold review counts as one task.
          Counts refresh when you return here or refresh the plan. Check off a whole group once finished;
          completion is saved for the cycle {cycleStart} through {cycleEnd} (local time).
          Skipping a day extends this cycle instead of compressing its remaining work.
          Work already completed today counts toward today's load.
          Reviews include on-hold and completed entries. Lists and Protocols include their items and rules;
          each project includes the project itself and all its subsection entries.
        </p>
        {saveError && <Alert variant="danger" role="alert">{saveError}</Alert>}
        {loadError ? <Alert variant="danger" role="alert">
          Could not load the weekly plan: {loadError} Apply the planner settings and cycles migration if needed, then refresh the planner.
        </Alert> : loading
          ? <Spinner animation="border" role="status"><span className="visually-hidden">Loading weeklies...</span></Spinner>
          : <>
            {days.map((day) => <section key={day.date} className="mb-3" aria-label={dayLabel(day.date)}>
              <h3 className="h6">
                {day.date === today && 'Today - '}{dayLabel(day.date)}{' '}
                <span className="text-secondary">({day.count - day.completedCount} remaining
                  {day.completedCount > 0 && `; ${day.completedCount} completed`})</span>
              </h3>
              {day.skipped ? <p className="small text-secondary">Day skipped. Unfinished groups have moved to later days.</p>
                : day.tasks.length > 0 ? <ListGroup>{day.tasks.map(renderTask)}</ListGroup>
                : <p className="small text-secondary">No groups scheduled.</p>}
            </section>)}
            {finished.length > 0 && <section className="mb-3" aria-label="Completed this cycle">
              <h3 className="h6">Completed this cycle</h3>
              <ListGroup>{finished.map(renderTask)}</ListGroup>
            </section>}
            {empty.length > 0 && <details>
              <summary className="text-secondary">Nothing to do ({empty.length} groups)</summary>
              <ul>{empty.map((task) => <li key={task.key}>{task.label} - no entries</li>)}</ul>
            </details>}
          </>}
      </Card.Body>
    </Card>
  )
}
