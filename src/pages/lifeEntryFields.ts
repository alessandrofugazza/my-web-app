export interface LifeEntryFields {
  title: string
  comment: string
  priority: string
  onHold: boolean
}

export const emptyLifeEntryFields: LifeEntryFields = { title: '', comment: '', priority: '', onHold: false }

export const lifeEntryKinds = {
  decision: { table: 'life_decisions', plural: 'decisions', heading: 'Decisions', label: 'Decision', noun: 'decision', hasPriority: true },
  idea: { table: 'life_ideas', plural: 'ideas', heading: 'Ideas', label: 'Idea', noun: 'idea', hasPriority: true },
  thought: { table: 'life_back_of_mind', plural: 'thoughts', heading: 'Back of my mind', label: 'Thought', noun: 'thought', hasPriority: true },
  reminder: { table: 'life_keep_in_mind', plural: 'entries', heading: 'Keep in mind', label: 'Entry', noun: 'reminder', hasPriority: false },
  think: { table: 'life_think_through', plural: 'entries', heading: 'Think through', label: 'Entry', noun: 'entry', hasPriority: true },
  explore: { table: 'life_explore', plural: 'entries', heading: 'Explore', label: 'Entry', noun: 'entry', hasPriority: true },
  follow: { table: 'life_follow_up', plural: 'entries', heading: 'Follow up', label: 'Entry', noun: 'entry', hasPriority: false },
  retry: { table: 'life_try_again', plural: 'entries', heading: 'Try again', label: 'Entry', noun: 'entry', hasPriority: false },
  proposal: { table: 'life_proposals', plural: 'proposals', heading: 'Proposals', label: 'Proposal', noun: 'proposal', hasPriority: true },
  training: { table: 'life_training', plural: 'entries', heading: 'Training', label: 'Entry', noun: 'entry', hasPriority: true },
  project: { table: 'life_practical_projects', plural: 'entries', heading: 'Practical projects', label: 'Entry', noun: 'entry', hasPriority: true },
} as const
export type LifeEntryKind = keyof typeof lifeEntryKinds

export function lifeEntryValues(fields: LifeEntryFields, kind: LifeEntryKind) {
  const title = fields.title.trim()
  const article = kind === 'idea' ? 'an idea' : kind === 'decision' ? 'a decision'
    : kind === 'thought' ? 'a thought' : kind === 'proposal' ? 'a proposal' : 'an entry'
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
