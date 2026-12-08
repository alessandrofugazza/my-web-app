import assert from 'node:assert/strict'
import test from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { loadAllRows } from './paginatedRows.ts'
import { balanceWeek, localDate, weekDates } from './weeklyPlan.ts'
import { projectReviewTasks } from './weeklyReviewSources.ts'

function tasksFor(counts) {
  return counts.map((count, index) => ({ key: `task-${index}`, label: `Review ${index}`, count, links: [] }))
}

test('balances by entry count without splitting or duplicating groups', () => {
  const tasks = tasksFor([30, 20, 15, 10, 10, 10, 5, 5, 5, 5, 5, 5])
  const days = balanceWeek(tasks, new Map(), '2026-12-07')
  assert.deepEqual(days.map((day) => day.count), [30, 20, 15, 15, 15, 15, 15])
  assert.deepEqual(days.flatMap((day) => day.tasks).map((task) => task.key).sort(),
    tasks.map((task) => task.key).sort())
  for (const day of days) {
    assert.equal(day.count, day.tasks.reduce((sum, task) => sum + task.count, 0))
  }
  assert.deepEqual(balanceWeek([...tasks].reverse(), new Map(), '2026-12-07'), days)
})

test('carries all unfinished groups into remaining days and excludes empty or completed groups', () => {
  const tasks = tasksFor([100, 30, 20, 10, 0])
  const completed = new Map([['task-0', { date: '2026-12-08', count: 100 }]])
  const days = balanceWeek(tasks, completed, '2026-12-12')
  assert.deepEqual(days.map((day) => day.date), ['2026-12-12', '2026-12-13'])
  assert.deepEqual(days.map((day) => day.count), [30, 30])
  assert.deepEqual(days.flatMap((day) => day.tasks).map((task) => task.key), ['task-1', 'task-2', 'task-3'])
  tasks[0].count = 200
  assert.deepEqual(balanceWeek(tasks, completed, '2026-12-12'), days)
  const sunday = balanceWeek(tasks, completed, '2026-12-13')
  assert.equal(sunday.length, 1)
  assert.equal(sunday[0].count, 60)
})

test('rebalances changed counts but starts a fresh plan with a new weekly completion set', () => {
  const tasks = tasksFor([10, 9, 8])
  const saturday = balanceWeek(tasks, new Map(), '2026-12-12')
  assert.deepEqual(saturday.map((day) => day.count), [10, 17])
  tasks[2].count = 30
  assert.deepEqual(balanceWeek(tasks, new Map(), '2026-12-12').map((day) => day.count), [30, 19])
  const completed = new Map(tasks.map((task) => [task.key, { date: '2026-12-12', count: task.count }]))
  assert.equal(balanceWeek(tasks, completed, '2026-12-13')[0].count, 0)
  assert.equal(balanceWeek(tasks, new Map(), '2026-12-14').flatMap((day) => day.tasks).length, 3)
})

test('completed work still weighs on today instead of refilling it with future groups', () => {
  const tasks = tasksFor([30, 10, 10, 10, 10, 10, 10])
  const completed = new Map([['task-0', { date: '2026-12-07', count: 30 }]])
  tasks[0].count = 0
  const days = balanceWeek(tasks, completed, '2026-12-07')
  assert.equal(days[0].completedCount, 30)
  assert.deepEqual(days[0].tasks, [])
  assert.deepEqual(days.map((day) => day.count), [30, 10, 10, 10, 10, 10, 10])
  assert.equal(days.flatMap((day) => day.tasks).length, 6)
})

test('uses local calendar weeks across year and daylight-saving boundaries', () => {
  assert.equal(localDate(new Date(2026, 11, 8, 23, 59)), '2026-12-08')
  assert.deepEqual(weekDates('2027-01-03'), [
    '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03',
  ])
  assert.equal(weekDates('2027-01-04')[0], '2027-01-04')
  assert.deepEqual(weekDates('2026-03-29'), [
    '2026-03-23', '2026-03-24', '2026-03-25', '2026-03-26', '2026-03-27', '2026-03-28', '2026-03-29',
  ])
})

test('schedules each project with all its subsection entries, including empty projects', () => {
  const projects = [
    { id: 'one', title: 'Same title' },
    { id: 'two', title: 'Same title' },
    { id: 'empty', title: 'Empty project' },
  ]
  const entries = [
    { project_id: 'one', section: 'ideas' },
    { project_id: 'one', section: 'questions' },
    { project_id: 'two', section: 'features' },
  ]
  const tasks = projectReviewTasks(projects, entries)
  assert.deepEqual(tasks.map(({ key, count }) => ({ key, count })), [
    { key: 'review-note-project-one', count: 3 },
    { key: 'review-note-project-two', count: 2 },
    { key: 'review-note-project-empty', count: 1 },
  ])
  assert.equal(tasks[0].label, 'Review project: Same title')
  assert.equal(tasks[0].links[0].href, '/note-keeping?section=projects&project=one')
  assert.deepEqual(balanceWeek(tasks, new Map(), '2026-12-07').flatMap((day) => day.tasks)
    .map((task) => task.key).sort(), tasks.map((task) => task.key).sort())
})

test('project completions remain independent and survive a rename or entry changes', () => {
  const projects = [{ id: 'one', title: 'Old name' }, { id: 'two', title: 'Old name' }]
  const completed = new Map([['review-note-project-one', { date: '2026-12-07', count: 2 }]])
  projects[0].title = 'New name'
  const tasks = projectReviewTasks(projects, [
    { project_id: 'one' }, { project_id: 'one' }, { project_id: 'two' },
  ])
  const days = balanceWeek(tasks, completed, '2026-12-07')
  assert.deepEqual(days.flatMap((day) => day.tasks).map((task) => task.key), ['review-note-project-two'])
  assert.equal(days[0].completedCount, 2)
  assert.equal(balanceWeek(tasks, new Map(), '2026-12-14').flatMap((day) => day.tasks).length, 2)
})

test('loads every project, project entry and completion even when the server paginates results', async () => {
  const tables = {
    note_projects: Array.from({ length: 1001 }, (_, index) => ({ id: `p${index}`, title: `Project ${index}` })),
    note_project_entries: Array.from({ length: 1201 }, () => ({ project_id: 'p1000' })),
    weekly_completions: Array.from({ length: 1001 }, (_, index) => ({
      task_key: `review-note-project-p${index}`, completed_on: '2026-12-07', entry_count: 1,
    })),
  }
  const requests = []
  const client = createClient('http://supabase.test', 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (input) => {
        const url = new URL(input.toString())
        requests.push(url)
        const rows = tables[url.pathname.split('/').pop()]
        const offset = Number(url.searchParams.get('offset') ?? 0)
        const limit = Math.min(Number(url.searchParams.get('limit') ?? 1000), 400)
        const page = rows.slice(offset, offset + limit)
        return new Response(JSON.stringify(page), {
          headers: { 'content-type': 'application/json', 'content-range': `${offset}-${offset + page.length - 1}/${rows.length}` },
        })
      },
    },
  })
  const [projects, entries, completions] = await Promise.all([
    loadAllRows(client, 'note_projects', 'id, title', { user_id: 'owner' }, ['created_at', 'id']),
    loadAllRows(client, 'note_project_entries', 'project_id', { user_id: 'owner' }, ['created_at', 'id']),
    loadAllRows(client, 'weekly_completions', 'task_key, completed_on, entry_count',
      { user_id: 'owner', week_start: '2026-12-07' }, ['task_key']),
  ])
  assert.equal(projects.error, null)
  assert.equal(entries.error, null)
  assert.equal(completions.error, null)
  assert.equal(projects.rows.length, 1001)
  assert.equal(entries.rows.length, 1201)
  assert.equal(completions.rows.length, 1001)
  assert.equal(projectReviewTasks(projects.rows, entries.rows).at(-1).count, 1202)
  assert.ok(requests.every((url) => url.searchParams.get('user_id') === 'eq.owner'))
  assert.ok(requests.filter((url) => url.pathname.endsWith('/weekly_completions'))
    .every((url) => url.searchParams.get('week_start') === 'eq.2026-12-07'))
})

test('surfaces errors instead of treating an incomplete project query as empty', async () => {
  const client = createClient('http://supabase.test', 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async () => new Response(JSON.stringify({ message: 'permission denied' }), {
        status: 403, headers: { 'content-type': 'application/json' },
      }),
    },
  })
  const result = await loadAllRows(client, 'note_projects', 'id, title', { user_id: 'owner' }, ['id'])
  assert.equal(result.rows, null)
  assert.match(result.error, /permission denied/)
})
