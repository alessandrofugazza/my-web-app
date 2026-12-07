export const lifeTodoSections = [
  { id: 'effort', label: 'Effort' },
  { id: 'menial', label: 'Menial' },
  { id: 'no hurry', label: 'No hurry' },
  { id: 'priorities', label: 'Priorities' },
  { id: 'unsorted', label: 'Unsorted' },
] as const
export type LifeTodoSection = typeof lifeTodoSections[number]['id']

export interface LifeTodoFields {
  title: string
  section: LifeTodoSection
  comment: string
  priority: string
  isPriority: boolean
  onHold: boolean
}

export function emptyLifeTodoFields(section: LifeTodoSection): LifeTodoFields {
  return { title: '', section, comment: '', priority: '', isPriority: false, onHold: false }
}

export function lifeTodoValues(fields: LifeTodoFields) {
  const title = fields.title.trim()
  if (!title || title.length > 200) return { error: 'Enter an action of up to 200 characters.' } as const
  if (!lifeTodoSections.some(({ id }) => id === fields.section)) {
    return { error: 'Select a valid section.' } as const
  }
  if (fields.comment.length > 2000) return { error: 'Comment must be at most 2000 characters.' } as const
  if (fields.priority && !['1', '2', '3', '4', '5'].includes(fields.priority)) {
    return { error: 'Select a priority rating from 1 to 5.' } as const
  }
  return {
    error: null,
    values: {
      title,
      section: fields.section,
      comment: fields.comment.trim() || null,
      priority: fields.priority ? Number(fields.priority) : null,
      is_priority: fields.isPriority,
      on_hold: fields.onHold,
    },
  } as const
}
