import type { WindowsTopic } from './windowsTopicSnapshot'
import { matchesTopicFilters } from './classificationData.ts'
import type { TopicListClassification } from './classificationData.ts'

export interface WebsiteTopic {
  id: string
  name: string
}

export type NoteTopic =
  | { source: 'windows'; topic: WindowsTopic }
  | { source: 'website'; topic: WebsiteTopic }

export type WindowsAssociationFilter = 'all' | 'windows' | 'website'
export type TopicSort = 'name' | 'relevance-desc' | 'relevance-asc'

function compareTopicNames(a: NoteTopic, b: NoteTopic): number {
  return a.topic.name.localeCompare(b.topic.name, undefined, { sensitivity: 'base' })
    || a.topic.id.localeCompare(b.topic.id)
}

export function filterNoteTopics(topics: NoteTopic[], classifications: ReadonlyMap<string, TopicListClassification> | null,
  search: string, category: string, tag: string, association: WindowsAssociationFilter): NoteTopic[] {
  return topics.filter(({ topic, source }) =>
    (association === 'all' || association === source)
    && matchesTopicFilters(topic.name, classifications?.get(topic.id), search, category, tag))
}

export function countUnratedWebsiteTopics(topics: NoteTopic[], classifications: ReadonlyMap<string, TopicListClassification>): number {
  return topics.filter(({ topic, source }) =>
    source === 'website' && (classifications.get(topic.id)?.relevance ?? null) === null).length
}

export function sortNoteTopics(topics: NoteTopic[], classifications: ReadonlyMap<string, TopicListClassification>, sort: TopicSort): NoteTopic[] {
  return [...topics].sort((a, b) => {
    if (sort !== 'name') {
      const aRelevance = classifications.get(a.topic.id)?.relevance ?? null
      const bRelevance = classifications.get(b.topic.id)?.relevance ?? null
      if (aRelevance === null && bRelevance !== null) return 1
      if (aRelevance !== null && bRelevance === null) return -1
      if (aRelevance !== null && bRelevance !== null && aRelevance !== bRelevance) {
        return sort === 'relevance-desc' ? bRelevance - aRelevance : aRelevance - bRelevance
      }
    }
    return compareTopicNames(a, b)
  })
}

export function combineNoteTopics(windows: WindowsTopic[], website: WebsiteTopic[]): NoteTopic[] {
  const windowsIds = new Set(windows.map((topic) => topic.id))
  if (website.some((topic) => windowsIds.has(topic.id))) {
    throw new Error('A website topic conflicts with a Windows topic ID. Contact support before editing either topic.')
  }

  const topics: NoteTopic[] = [
    ...windows.map((topic): NoteTopic => ({ source: 'windows', topic })),
    ...website.map((topic): NoteTopic => ({ source: 'website', topic })),
  ]
  return topics.sort(compareTopicNames)
}

export function renameWebsiteTopic(topics: NoteTopic[], updated: WebsiteTopic): NoteTopic[] {
  return combineNoteTopics(
    topics.filter((item) => item.source === 'windows').map((item) => item.topic),
    topics.filter((item) => item.source === 'website')
      .map((item) => item.topic.id === updated.id ? updated : item.topic),
  )
}
