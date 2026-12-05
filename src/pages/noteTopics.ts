import type { WindowsTopic } from './windowsTopicSnapshot'

export interface WebsiteTopic {
  id: string
  name: string
}

export type NoteTopic =
  | { source: 'windows'; topic: WindowsTopic }
  | { source: 'website'; topic: WebsiteTopic }

export function combineNoteTopics(windows: WindowsTopic[], website: WebsiteTopic[]): NoteTopic[] {
  const windowsIds = new Set(windows.map((topic) => topic.id))
  if (website.some((topic) => windowsIds.has(topic.id))) {
    throw new Error('A website topic conflicts with a Windows topic ID. Contact support before editing either topic.')
  }

  const topics: NoteTopic[] = [
    ...windows.map((topic): NoteTopic => ({ source: 'windows', topic })),
    ...website.map((topic): NoteTopic => ({ source: 'website', topic })),
  ]
  return topics.sort((a, b) => a.topic.name.localeCompare(b.topic.name, undefined, { sensitivity: 'base' })
    || a.topic.id.localeCompare(b.topic.id))
}

export function renameWebsiteTopic(topics: NoteTopic[], updated: WebsiteTopic): NoteTopic[] {
  return combineNoteTopics(
    topics.filter((item) => item.source === 'windows').map((item) => item.topic),
    topics.filter((item) => item.source === 'website')
      .map((item) => item.topic.id === updated.id ? updated : item.topic),
  )
}
