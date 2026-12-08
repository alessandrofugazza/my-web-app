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
import { balanceWeek, localDate, weekDates } from './weeklyPlan'
import type { WeeklyCompletion, WeeklyTask } from './weeklyPlan'
import { onHoldSources, projectReviewTasks, weeklyReviewGroups } from './weeklyReviewSources'
import type { ReviewSource } from './weeklyReviewSources'

async function countEntries(userId: string, source: ReviewSource): Promise<number> {
  let query = supabase.from(source.table).select('*', { count: 'exact', head: true }).eq('user_id', userId)
  for (const [field, value] of Object.entries(source.filters ?? {})) query = query.eq(field, value)
  const { count, error } = await query
  if (error || count === null) throw new Error(`${source.table}: ${error?.message ?? 'Could not count entries.'}`)
  return count
}

async function loadTasks(userId: string): Promise<WeeklyTask[]> {
  const [reviews, held, projects, projectEntries] = await Promise.all([
    Promise.all(weeklyReviewGroups.map(async (group) => {
      const counts = await Promise.all(group.sources.map((source) => countEntries(userId, source)))
      const count = counts.reduce((total, value) => total + value, 0)
      return { key: group.key, label: group.label, count, links: [{ label: 'Open section', href: group.href, count }] }
    })),
    Promise.all(onHoldSources.map(async (group) => ({
      label: group.label, href: group.href, count: await countEntries(userId, group.source),
    }))),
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
    reviews[0],
    {
      key: 'review-on-hold', label: 'Review all on-hold entries',
      count: held.reduce((total, group) => total + group.count, 0),
      links: held.filter((group) => group.count > 0),
    },
    ...reviews.slice(1),
    ...projectReviewTasks(projects.rows, projectEntries.rows),
  ]
}

function entryCount(count: number) {
  return `${count} ${count === 1 ? 'entry' : 'entries'}`
}

function dayLabel(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })
}

export default function WeeklyChecklist({ userId }: { userId: string }) {
  const [today, setToday] = useState(() => localDate(new Date()))
  const [version, setVersion] = useState(0)
  const [loadedVersion, setLoadedVersion] = useState<number | null>(null)
  const [loadedDate, setLoadedDate] = useState<string | null>(null)
  const [tasks, setTasks] = useState<WeeklyTask[]>([])
  const [completed, setCompleted] = useState<Map<string, WeeklyCompletion>>(new Map())
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const weekStart = weekDates(today)[0]
  const loading = version !== loadedVersion || today !== loadedDate

  useEffect(() => {
    function refresh() {
      setToday(localDate(new Date()))
      setVersion((current) => current + 1)
    }
    const timer = window.setInterval(() => setToday(localDate(new Date())), 60_000)
    window.addEventListener('focus', refresh)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [])

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const [nextTasks, result] = await Promise.all([
          loadTasks(userId),
          loadAllRows<{ task_key: string; completed_on: string; entry_count: number }>(
            supabase, 'weekly_completions', 'task_key, completed_on, entry_count',
            { user_id: userId, week_start: weekStart }, ['task_key'],
          ),
        ])
        if (result.rows === null) throw new Error(`Weekly completions: ${result.error}`)
        if (!active) return
        setTasks(nextTasks)
        setCompleted(new Map(result.rows.map((row) => [row.task_key, { date: row.completed_on, count: row.entry_count }])))
        setLoadError(null)
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : 'Could not load the weekly plan.')
      }
      if (active) {
        setLoadedVersion(version)
        setLoadedDate(today)
      }
    }
    void load()
    return () => { active = false }
  }, [userId, version, today, weekStart])

  async function toggle(task: WeeklyTask) {
    if (localDate(new Date()) !== today) {
      setToday(localDate(new Date()))
      setSaveError('The date changed. Review the refreshed plan before marking a group done.')
      return
    }
    setSaving(true)
    setSaveError(null)
    try {
      const result = completed.has(task.key)
        ? await supabase.from('weekly_completions').delete().eq('user_id', userId)
          .eq('week_start', weekStart).eq('task_key', task.key)
        : await supabase.from('weekly_completions').upsert(
          { user_id: userId, week_start: weekStart, task_key: task.key, completed_on: today, entry_count: task.count },
          { onConflict: 'user_id,week_start,task_key', ignoreDuplicates: true },
        )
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
          <Form.Check id={`weekly-${task.key}`} label={task.label} checked={completed.has(task.key)}
            disabled={saving || loading} onChange={() => void toggle(task)} />
          <Badge bg="secondary" className="text-nowrap">{entryCount(completed.get(task.key)?.count ?? task.count)}</Badge>
        </div>
        <ul className="mb-0 mt-1">
          {task.links.map((link) => <li key={link.href + link.label}>
            <Link to={link.href}>{link.label}</Link>
            {task.links.length > 1 && ` (${entryCount(link.count)})`}
          </li>)}
        </ul>
      </ListGroup.Item>
    )
  }

  const days = balanceWeek(tasks, completed, today)
  const finished = tasks.filter((task) => completed.has(task.key))
  const empty = tasks.filter((task) => task.count === 0 && !completed.has(task.key))

  return (
    <Card className="mx-auto mt-4 shadow-sm border-secondary" style={{ maxWidth: '40rem' }}>
      <Card.Header className="d-flex justify-content-between align-items-center gap-2">
        <h2 className="h5 mb-0">Weeklies</h2>
        <Button size="sm" variant="outline-secondary" disabled={loading || saving}
          onClick={() => setVersion((current) => current + 1)}>Refresh plan</Button>
      </Card.Header>
      <Card.Body>
        <p className="text-secondary">
          Do all active Try again entries, review all on-hold entries, review every Life subsection,
          review all Lists, and review each Note Keeping project each week. Each group stays together on one day.
        </p>
        <p className="small text-secondary">
          Unfinished groups are balanced by entry count across today and the remaining days.
          Counts refresh when you return here or refresh the plan. Check off a whole group once finished;
          completion is saved for the week of {weekStart} and resets Monday (local time).
          Work already completed today counts toward today's load.
          Reviews include on-hold and completed entries. Lists and Protocols include their items and rules;
          each project includes the project itself and all its subsection entries.
        </p>
        {saveError && <Alert variant="danger" role="alert">{saveError}</Alert>}
        {loadError ? <Alert variant="danger" role="alert">
          Could not load the weekly plan: {loadError} Apply the weekly completions migration if needed, then refresh the plan.
        </Alert> : loading
          ? <Spinner animation="border" role="status"><span className="visually-hidden">Loading weeklies...</span></Spinner>
          : <>
            {days.map((day) => <section key={day.date} className="mb-3" aria-label={dayLabel(day.date)}>
              <h3 className="h6">
                {day.date === today && 'Today - '}{dayLabel(day.date)}{' '}
                <span className="text-secondary">({entryCount(day.count - day.completedCount)} remaining
                  {day.completedCount > 0 && `; ${day.completedCount} completed`})</span>
              </h3>
              {day.tasks.length > 0 ? <ListGroup>{day.tasks.map(renderTask)}</ListGroup>
                : <p className="small text-secondary">No groups scheduled.</p>}
            </section>)}
            {finished.length > 0 && <section className="mb-3" aria-label="Completed this week">
              <h3 className="h6">Completed this week</h3>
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
