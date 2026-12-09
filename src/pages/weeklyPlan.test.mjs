import assert from 'node:assert/strict'
import test from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { loadAllRows } from './paginatedRows.ts'
import { addDays, balanceWeek, localDate, prioritizeWeeklyTasks } from './weeklyPlan.ts'
import { onHoldReviewTask, projectReviewTasks, weeklyCompletionCount, weeklyReviewGroups } from './weeklyReviewSources.ts'
import { movePlannerItem, orderItems, parsePlannerSettings, parsePlannerState } from './plannerPreferences.ts'
import { plannerCorrespondences } from './plannerCorrespondence.ts'

test('settings identify corresponding daily, weekly action, and review groups', () => {
  const matches = plannerCorrespondences()
  for (const key of ['daily-tasks', 'daily-todo-priorities', 'daily-todo-effort', 'daily-todo-menial', 'daily-todo-no hurry',
    'daily-training', 'daily-decisions', 'daily-ideas', 'daily-think', 'daily-explore', 'daily-proposals',
    'daily-projects', 'daily-check-out']) {
    assert.deepEqual(matches.daily.get(key), ['Also weekly review'], key)
  }
  assert.equal(matches.daily.has('daily-ongoing'), false)
  for (const key of ['do-follow-up', 'do-try-again']) assert.deepEqual(matches.actions.get(key), ['Also weekly review'])
  for (const key of ['review-daily-tasks', 'review-todo-priorities', 'review-todo-effort', 'review-todo-menial', 'review-todo-no hurry',
    'review-training', 'review-decision', 'review-idea', 'review-think', 'review-explore', 'review-proposal',
    'review-project', 'review-check-out']) {
    assert.deepEqual(matches.reviews.get(key), ['Also daily'], key)
  }
  for (const key of ['review-follow', 'review-retry']) assert.deepEqual(matches.reviews.get(key), ['Also weekly to-do'])
  for (const key of ['review-on-hold', 'review-lists', 'review-protocols', 'review-todo-unsorted',
    'review-note-project-example']) assert.equal(matches.reviews.has(key), false)
})

test('daily tasks weekly review links to the daily list and includes every task status', () => {
  const review = weeklyReviewGroups.find(({ key }) => key === 'review-daily-tasks')
  assert.equal(review.href, '/todo?list=daily')
  assert.deepEqual(review.sources, [{ table: 'todo_tasks', filters: { list_type: 'daily' } }])
})

test('on-hold review is one task when entries exist, including older completions', () => {
  const task = onHoldReviewTask([0, 36, 2])
  assert.equal(task.count, 1)
  assert.equal(task.links[0].href, '/on-hold')
  assert.equal(onHoldReviewTask([0, 0]).count, 0)
  const completed = new Map([[task.key, { date: '2026-12-07', count: weeklyCompletionCount(task.key, 36) }]])
  assert.equal(balanceWeek([task], completed, '2026-12-07', '2026-12-13')[0].completedCount, 1)
  assert.equal(weeklyCompletionCount('another-group', 36), 36)
})

test('dragging planner groups inserts before or after a target without changing other groups', () => {
  const items = ['a', 'b', 'c', 'd'].map((key) => ({ key, label: key }))
  const keys = (rows) => rows.map(({ key }) => key)
  assert.deepEqual(keys(movePlannerItem(items, 'a', 'c', true)), ['b', 'c', 'a', 'd'])
  assert.deepEqual(keys(movePlannerItem(items, 'd', 'b', false)), ['a', 'd', 'b', 'c'])
  assert.deepEqual(keys(movePlannerItem(items, 'a', 'd', true)), ['b', 'c', 'd', 'a'])
  assert.deepEqual(keys(movePlannerItem(items, 'd', 'a', false)), ['d', 'a', 'b', 'c'])
  assert.strictEqual(movePlannerItem(items, 'a', 'b', false), items)
  assert.strictEqual(movePlannerItem(items, 'a', 'a', true), items)
  assert.deepEqual(keys(items), ['a', 'b', 'c', 'd'])
})

function tasksFor(counts) {
  return counts.map((count, index) => ({ key: `task-${index}`, label: `Review ${index}`, category: 'review', count, links: [] }))
}

test('balances entry counts while keeping groups whole and in priority order', () => {
  const tasks = tasksFor([9, 1, 7, 3, 6, 4, 10, 2])
  const days = balanceWeek(tasks, new Map(), '2026-12-11', '2026-12-13')
  assert.deepEqual(days.map((day) => day.count), [17, 13, 12])
  assert.deepEqual(days.flatMap((day) => day.tasks).map((task) => task.key).sort(),
    tasks.map((task) => task.key).sort())
  assert.deepEqual(days.flatMap((day) => day.tasks), tasks)
  for (const day of days) {
    assert.equal(day.count, day.tasks.reduce((sum, task) => sum + task.count, 0))
  }
  assert.equal(balanceWeek([...tasks].reverse(), new Map(), '2026-12-11', '2026-12-13')[0].tasks[0].key, tasks.at(-1).key)
})

test('carries all unfinished groups into remaining days and excludes empty or completed groups', () => {
  const tasks = tasksFor([100, 30, 20, 10, 0])
  const completed = new Map([['task-0', { date: '2026-12-08', count: 100 }]])
  const days = balanceWeek(tasks, completed, '2026-12-12', '2026-12-13')
  assert.deepEqual(days.map((day) => day.date), ['2026-12-12', '2026-12-13'])
  assert.deepEqual(days.map((day) => day.count), [30, 30])
  assert.deepEqual(days.flatMap((day) => day.tasks).map((task) => task.key), ['task-1', 'task-2', 'task-3'])
  tasks[0].count = 200
  assert.deepEqual(balanceWeek(tasks, completed, '2026-12-12', '2026-12-13'), days)
  const sunday = balanceWeek(tasks, completed, '2026-12-13', '2026-12-13')
  assert.equal(sunday.length, 1)
  assert.equal(sunday[0].count, 60)
})

test('rebalances changed counts but starts a fresh plan with a new weekly completion set', () => {
  const tasks = tasksFor([10, 9, 8])
  const saturday = balanceWeek(tasks, new Map(), '2026-12-12', '2026-12-13')
  assert.deepEqual(saturday.map((day) => day.count), [10, 17])
  tasks[2].count = 30
  assert.deepEqual(balanceWeek(tasks, new Map(), '2026-12-12', '2026-12-13').map((day) => day.count), [19, 30])
  const completed = new Map(tasks.map((task) => [task.key, { date: '2026-12-12', count: task.count }]))
  assert.equal(balanceWeek(tasks, completed, '2026-12-13', '2026-12-13')[0].count, 0)
  assert.equal(balanceWeek(tasks, new Map(), '2026-12-14', '2026-12-20').flatMap((day) => day.tasks).length, 3)
})

test('completed work still weighs on today instead of refilling it with future groups', () => {
  const tasks = tasksFor([30, 10, 10, 10, 10, 10, 10])
  const completed = new Map([['task-0', { date: '2026-12-07', count: 30 }]])
  tasks[0].count = 0
  const days = balanceWeek(tasks, completed, '2026-12-07', '2026-12-13')
  assert.equal(days[0].completedCount, 30)
  assert.deepEqual(days[0].tasks, [])
  assert.deepEqual(days.map((day) => day.count), [30, 10, 10, 10, 10, 10, 10])
  assert.equal(days.flatMap((day) => day.tasks).length, 6)
})

test('uses local calendar days across year and daylight-saving boundaries', () => {
  assert.equal(localDate(new Date(2026, 11, 8, 23, 59)), '2026-12-08')
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  assert.equal(addDays('2026-03-28', 2), '2026-03-30')
  assert.equal(addDays('2026-10-24', 2), '2026-10-26')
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
  assert.deepEqual(balanceWeek(tasks, new Map(), '2026-12-07', '2026-12-13').flatMap((day) => day.tasks)
    .map((task) => task.key).sort(), tasks.map((task) => task.key).sort())
})

test('project completions remain independent and survive a rename or entry changes', () => {
  const projects = [{ id: 'one', title: 'Old name' }, { id: 'two', title: 'Old name' }]
  const completed = new Map([['review-note-project-one', { date: '2026-12-07', count: 2 }]])
  projects[0].title = 'New name'
  const tasks = projectReviewTasks(projects, [
    { project_id: 'one' }, { project_id: 'one' }, { project_id: 'two' },
  ])
  const days = balanceWeek(tasks, completed, '2026-12-07', '2026-12-13')
  assert.deepEqual(days.flatMap((day) => day.tasks).map((task) => task.key), ['review-note-project-two'])
  assert.equal(days[0].completedCount, 2)
  assert.equal(balanceWeek(tasks, new Map(), '2026-12-14', '2026-12-20').flatMap((day) => day.tasks).length, 2)
})

test('applies saved ranks, always puts actions before reviews, and appends new groups', () => {
  const tasks = tasksFor([1, 2, 3, 4, 5])
  tasks[1].category = 'action'
  tasks[3].category = 'action'
  const ordered = prioritizeWeeklyTasks(tasks, {
    actions: ['task-3', 'task-1'], reviews: ['deleted-project', 'task-2', 'task-0'],
  })
  assert.deepEqual(ordered.map((task) => task.key), ['task-3', 'task-1', 'task-2', 'task-0', 'task-4'])
  assert.deepEqual(balanceWeek(ordered, new Map(), '2026-12-07', '2026-12-13')
    .flatMap((day) => day.tasks), ordered)
  assert.deepEqual(orderItems(tasks, ['task-4', 'task-0']).map((task) => task.key),
    ['task-4', 'task-0', 'task-1', 'task-2', 'task-3'])
})

test('repeated skips extend the cycle without stacking or burying the top unfinished group', () => {
  const tasks = tasksFor([10, 10, 10, 10, 10, 10, 10])
  let today = '2026-12-07'
  let end = '2026-12-13'
  for (let skipped = 0; skipped < 3; skipped++) {
    end = addDays(end, 1)
    const days = balanceWeek(tasks, new Map(), today, end, true)
    assert.deepEqual(days[0].tasks, [])
    assert.equal(days[0].skipped, true)
    assert.deepEqual(days.slice(1).map((day) => day.count), [10, 10, 10, 10, 10, 10, 10])
    assert.equal(days[1].tasks[0].key, tasks[0].key)
    assert.equal(days[1].date, addDays(today, 1))
    today = addDays(today, 1)
  }
  const completed = new Map([[tasks[0].key, { date: today, count: 10 }]])
  const resumed = balanceWeek(tasks, completed, today, end)
  assert.deepEqual(resumed.flatMap((day) => day.tasks).map((task) => task.key), tasks.slice(1).map((task) => task.key))
  assert.equal(resumed[0].completedCount, 10)
})

test('a Sunday skip stays in the same extended cycle and preserves completed work', () => {
  const tasks = tasksFor([4, 6])
  const completed = new Map([[tasks[0].key, { date: '2026-12-13', count: 4 }]])
  const days = balanceWeek(tasks, completed, '2026-12-13', '2026-12-14', true)
  assert.equal(days[0].completedCount, 4)
  assert.deepEqual(days[0].tasks, [])
  assert.equal(days[1].date, '2026-12-14')
  assert.deepEqual(days[1].tasks, [tasks[1]])
})

test('validates persisted priorities and extended cycles instead of silently defaulting', () => {
  const settings = { daily_order: ['daily-ideas'], action_order: ['do-follow-up'], review_order: [], revision: 'r' }
  assert.deepEqual(parsePlannerSettings(settings).daily, ['daily-ideas'])
  assert.throws(() => parsePlannerSettings({ ...settings, daily_order: ['same', 'same'] }), /invalid planner settings/)
  assert.throws(() => parsePlannerSettings({ ...settings, action_order: null }), /invalid planner settings/)
  const state = { settings, cycle: { start_date: '2026-12-07', end_date: '2026-12-15' }, skipped_today: true }
  assert.equal(parsePlannerState(state, '2026-12-14').cycle.start, '2026-12-07')
  assert.throws(() => parsePlannerState(state, '2026-12-16'), /invalid weekly cycle/)
  assert.throws(() => parsePlannerState(state, '2026-12-15'), /invalid weekly cycle/)
  assert.throws(() => parsePlannerState({ ...state, cycle: { start_date: '2026-02-30', end_date: '2026-12-15' } }, '2026-12-08'),
    /invalid weekly cycle/)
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
      { user_id: 'owner', cycle_start: '2026-12-07' }, ['task_key']),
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
    .every((url) => url.searchParams.get('cycle_start') === 'eq.2026-12-07'))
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
