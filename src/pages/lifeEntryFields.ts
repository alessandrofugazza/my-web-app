export interface LifeEntryFields {
  title: string
  comment: string
  priority: string
  onHold: boolean
}

export const emptyLifeEntryFields: LifeEntryFields = { title: '', comment: '', priority: '', onHold: false }

export function lifeEntryValues(fields: LifeEntryFields, kind: 'decision' | 'idea' | 'thought' | 'reminder' | 'think' | 'explore') {
  const title = fields.title.trim()
  const article = kind === 'idea' ? 'an idea' : kind === 'decision' ? 'a decision' : kind === 'thought' ? 'a thought' : 'an entry'
  if (!title || title.length > 200) return { error: `Enter ${article} of up to 200 characters.` } as const
  if (fields.comment.length > 2000) return { error: 'Comment must be at most 2000 characters.' } as const
  if (fields.priority && !['1', '2', '3', '4', '5'].includes(fields.priority)) {
    return { error: 'Select a priority from 1 to 5.' } as const
  }
  return {
    error: null,
    values: {
      title, comment: fields.comment.trim() || null,
      priority: fields.priority ? Number(fields.priority) : null, on_hold: fields.onHold,
    },
  } as const
}
