import type { WindowsTopic } from './windowsTopicSnapshot'

export interface WebsiteTopic {
  id: string
  name: string
  priority: number | null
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
  return topics.sort((a, b) => (a.topic.priority ?? Infinity) - (b.topic.priority ?? Infinity)
    || a.topic.name.localeCompare(b.topic.name) || a.topic.id.localeCompare(b.topic.id))
}
