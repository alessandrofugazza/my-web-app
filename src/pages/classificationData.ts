import { isJsonObject } from './windowsTopicSnapshot.ts'

export interface TopicClassification {
  categoryId: string | null
  tagIds: string[]
  revision: string | null
}

export function parseTopicClassification(value: unknown): TopicClassification {
  if (!isJsonObject(value) || (value.category_id !== null && typeof value.category_id !== 'string')
    || (value.revision !== null && typeof value.revision !== 'string')
    || !Array.isArray(value.tag_ids) || !value.tag_ids.every((id) => typeof id === 'string')
    || (value.revision === null && (value.category_id !== null || value.tag_ids.length > 0))) {
    throw new Error('The server returned an invalid topic classification.')
  }
  return { categoryId: value.category_id, tagIds: value.tag_ids, revision: value.revision }
}

export function classificationChanged(saved: TopicClassification, categoryId: string | null, tagIds: string[]) {
  return saved.categoryId !== categoryId || saved.tagIds.length !== tagIds.length
    || saved.tagIds.some((id) => !tagIds.includes(id))
}
