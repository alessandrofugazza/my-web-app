export const dailyTaskGroups = [
  { key: 'daily-ongoing', label: 'Ongoing tasks', list: 'regular' },
  { key: 'daily-tasks', label: 'Daily tasks', list: 'daily' },
] as const

interface DailyEntryGroup {
  key: string
  label: string
  table: string
  section: string
  param: string | null
  todoSection?: string
}

export const dailyEntryGroups: DailyEntryGroup[] = [
  ...[
    { label: 'Priorities', section: 'priorities' },
    { label: 'Effort', section: 'effort' },
    { label: 'Menial', section: 'menial' },
    { label: 'No hurry', section: 'no hurry' },
  ].map(({ label, section }) => ({
    key: `daily-todo-${section}`, label, table: 'life_todos', section, param: 'action', todoSection: section,
  })),
  { key: 'daily-training', label: 'Training', table: 'life_training', section: 'training', param: 'training' },
  { key: 'daily-decisions', label: 'Decisions', table: 'life_decisions', section: 'decisions', param: 'decision' },
  { key: 'daily-ideas', label: 'Ideas', table: 'life_ideas', section: 'ideas', param: 'idea' },
  { key: 'daily-think', label: 'Think through', table: 'life_think_through', section: 'think-through', param: 'think' },
  { key: 'daily-explore', label: 'Explore', table: 'life_explore', section: 'explore', param: 'explore' },
  { key: 'daily-proposals', label: 'Proposals', table: 'life_proposals', section: 'proposals', param: 'proposal' },
  { key: 'daily-projects', label: 'Practical projects', table: 'life_practical_projects', section: 'practical-projects', param: 'project' },
  { key: 'daily-check-out', label: 'Things to check out', table: 'note_check_entries', section: 'check-out', param: null },
]

export const dailyGroups = [...dailyTaskGroups, ...dailyEntryGroups]
