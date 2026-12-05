import { isJsonObject } from './windowsTopicSnapshot.ts'

export interface TopicListClassification {
  categoryId: string | null
  tagIds: string[]
  relevance: number | null
  onHold: boolean
  holdComment: string | null
}

export interface TopicClassification extends TopicListClassification {
  revision: string | null
}

export function matchesTopicFilters(name: string, classification: TopicListClassification | undefined,
  search: string, category: string, tag: string) {
  return name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
    && (!category || (category === 'unassigned' ? !classification?.categoryId : classification?.categoryId === category))
    && (!tag || (tag === 'unassigned' ? !classification?.tagIds.length : classification?.tagIds.includes(tag)))
}

export function parseTopicClassification(value: unknown): TopicClassification {
  if (!isJsonObject(value) || (value.category_id !== null && typeof value.category_id !== 'string')
    || (value.revision !== null && typeof value.revision !== 'string')
    || !Array.isArray(value.tag_ids) || !value.tag_ids.every((id) => typeof id === 'string')
    || (value.relevance !== null && (typeof value.relevance !== 'number'
      || !Number.isInteger(value.relevance) || value.relevance < 1 || value.relevance > 5))
    || typeof value.on_hold !== 'boolean'
    || (value.hold_comment !== null && typeof value.hold_comment !== 'string')
    || (value.revision === null && (value.category_id !== null || value.tag_ids.length > 0
      || value.relevance !== null || value.on_hold || value.hold_comment !== null))) {
    throw new Error('The server returned an invalid topic classification.')
  }
  return {
    categoryId: value.category_id, tagIds: value.tag_ids, revision: value.revision,
    relevance: value.relevance, onHold: value.on_hold, holdComment: value.hold_comment,
  }
}

export function topicStatusChanged(saved: TopicClassification, relevance: number | null, onHold: boolean, comment: string) {
  return saved.relevance !== relevance || saved.onHold !== onHold || saved.holdComment !== (comment.trim() || null)
}

export function classificationChanged(saved: TopicClassification, categoryId: string | null, tagIds: string[]) {
  return saved.categoryId !== categoryId || saved.tagIds.length !== tagIds.length
    || saved.tagIds.some((id) => !tagIds.includes(id))
}
