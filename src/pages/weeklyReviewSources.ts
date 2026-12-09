import { lifeEntryKinds } from './lifeEntryFields.ts'
import { lifeTodoSections } from './lifeTodoFields.ts'
import type { WeeklyTask } from './weeklyPlan.ts'

export interface ReviewSource {
  table: string
  filters?: Record<string, string | boolean>
}

interface ReviewGroup {
  key: string
  label: string
  href: string
  sources: ReviewSource[]
}

const entrySections = {
  decision: 'decisions', idea: 'ideas', thought: 'back-of-my-mind', reminder: 'keep-in-mind',
  think: 'think-through', explore: 'explore', follow: 'follow-up', retry: 'try-again',
  proposal: 'proposals', training: 'training', project: 'practical-projects',
}

export const lifeReviews: ReviewGroup[] = [
  ...lifeTodoSections.map(({ id, label }) => ({
    key: `review-todo-${id}`, label: `Review To do: ${label}`,
    href: `/life?${new URLSearchParams({ section: id })}`,
    sources: [{ table: 'life_todos', filters: { section: id } }],
  })),
  ...Object.entries(lifeEntryKinds).map(([kind, config]) => ({
    key: `review-${kind}`, label: `Review ${config.heading}`,
    href: `/life?section=${entrySections[kind as keyof typeof entrySections]}`,
    sources: [{ table: config.table }],
  })),
  {
    key: 'review-protocols', label: 'Review Protocols', href: '/life?section=protocols',
    sources: [{ table: 'note_protocols' }, { table: 'note_protocol_rules' }],
  },
  {
    key: 'review-check-out', label: 'Review Things to check out', href: '/life?section=check-out',
    sources: [{ table: 'note_check_entries' }],
  },
]

export const weeklyActionGroups: ReviewGroup[] = [
  {
    key: 'do-try-again', label: 'Do all Try again entries', href: '/life?section=try-again',
    sources: [{ table: 'life_try_again', filters: { on_hold: false } }],
  },
  {
    key: 'do-follow-up', label: 'Do all Follow up entries', href: '/life?section=follow-up',
    sources: [{ table: 'life_follow_up', filters: { on_hold: false } }],
  },
]

export const onHoldReview = { key: 'review-on-hold', label: 'Review all on-hold entries', href: '/on-hold' }

export function onHoldReviewTask(counts: readonly number[]): WeeklyTask {
  const count = counts.some((value) => value > 0) ? 1 : 0
  return {
    key: onHoldReview.key, label: onHoldReview.label, category: 'review', count,
    links: [{ label: 'Review on-hold entries', href: onHoldReview.href, count }],
  }
}

export function weeklyCompletionCount(key: string, count: number): number {
  return key === onHoldReview.key ? 1 : count
}

export const weeklyReviewGroups: ReviewGroup[] = [
  {
    key: 'review-daily-tasks', label: 'Review Daily tasks', href: '/todo?list=daily',
    sources: [{ table: 'todo_tasks', filters: { list_type: 'daily' } }],
  },
  ...lifeReviews,
  {
    key: 'review-lists', label: 'Review all Lists', href: '/note-keeping?section=lists',
    sources: [{ table: 'note_lists' }, { table: 'note_list_items' }],
  },
]

export function projectReviewTasks(
  projects: readonly { id: string; title: string }[],
  entries: readonly { project_id: string }[],
): WeeklyTask[] {
  const counts = new Map<string, number>()
  for (const entry of entries) counts.set(entry.project_id, (counts.get(entry.project_id) ?? 0) + 1)
  return projects.map((project) => {
    const count = 1 + (counts.get(project.id) ?? 0)
    const href = `/note-keeping?${new URLSearchParams({ section: 'projects', project: project.id })}`
    return {
      key: `review-note-project-${project.id}`, label: `Review project: ${project.title}`, count, category: 'review',
      links: [{ label: 'Open project', href, count }],
    }
  })
}

export const onHoldSources: { label: string; href: string; source: ReviewSource }[] = [
  ...lifeReviews.filter((group) => group.key !== 'review-protocols').flatMap((group) =>
    group.sources.map((source) => ({
      label: group.label.replace(/^Review /, ''), href: group.href,
      source: { ...source, filters: { ...source.filters, on_hold: true } },
    }))),
  {
    label: 'Notebook: Topics', href: '/note-keeping?section=topics',
    source: { table: 'note_topic_classifications', filters: { on_hold: true } },
  },
  {
    label: 'Notebook: Subtopics', href: '/note-keeping?section=topics',
    source: { table: 'note_topic_subtopics', filters: { on_hold: true } },
  },
]
