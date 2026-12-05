import { isJsonObject } from './windowsTopicSnapshot.ts'

export interface TopicWorkspaceCounts {
  subtopics: number
  learn: number
  resources: number
  notepad: number
  check_out: number
}

export const emptyTopicWorkspaceCounts: TopicWorkspaceCounts = { subtopics: 0, learn: 0, resources: 0, notepad: 0, check_out: 0 }

export function parseTopicWorkspaceCounts(rows: unknown): Map<string, TopicWorkspaceCounts> {
  if (!Array.isArray(rows)) throw new Error('The server returned invalid topic counts.')
  const counts = new Map<string, TopicWorkspaceCounts>()
  for (const row of rows) {
    if (!isJsonObject(row) || typeof row.topic_id !== 'string' || !row.topic_id || counts.has(row.topic_id)
      || ![row.subtopics, row.learn, row.resources, row.notepad, row.check_out].every(
        (value) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0)
      || typeof row.subtopics !== 'number' || typeof row.learn !== 'number'
      || typeof row.resources !== 'number' || typeof row.notepad !== 'number' || typeof row.check_out !== 'number' || row.notepad > 1) {
      throw new Error('The server returned invalid topic counts.')
    }
    counts.set(row.topic_id, { subtopics: row.subtopics, learn: row.learn, resources: row.resources, notepad: row.notepad, check_out: row.check_out })
  }
  return counts
}
