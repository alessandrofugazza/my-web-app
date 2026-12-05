import { isJsonObject } from './windowsTopicSnapshot.ts'

export interface TopicDeletionSummary {
  name: string
  sections: Record<string, number>
  subtopics: number
  notepad: boolean
  category: boolean
  tags: number
  status: boolean
  buffer: number
  fingerprint: string
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

export function parseTopicDeletionSummary(value: unknown): TopicDeletionSummary {
  if (!isJsonObject(value) || typeof value.name !== 'string'
    || !isJsonObject(value.sections) || !Object.values(value.sections).every(isCount)
    || !isCount(value.subtopics) || !isCount(value.tags) || !isCount(value.buffer)
    || typeof value.notepad !== 'boolean' || typeof value.category !== 'boolean' || typeof value.status !== 'boolean'
    || typeof value.fingerprint !== 'string' || !/^[0-9a-f]{32}$/.test(value.fingerprint)) {
    throw new Error('The server returned an invalid deletion summary.')
  }
  const sections: Record<string, number> = {}
  for (const [section, count] of Object.entries(value.sections)) {
    if (!isCount(count)) throw new Error('The server returned an invalid deletion summary.')
    sections[section] = count
  }
  return {
    name: value.name, sections, subtopics: value.subtopics, notepad: value.notepad,
    category: value.category, tags: value.tags, status: value.status, buffer: value.buffer,
    fingerprint: value.fingerprint,
  }
}
