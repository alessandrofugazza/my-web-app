import type { SupabaseClient } from '@supabase/supabase-js'
import { lifeEntryKinds } from './lifeEntryFields.ts'
import { combineNoteTopics } from './noteTopics.ts'
import { loadAllRows } from './paginatedRows.ts'
import { searchDestination, searchSources } from './searchIndex.ts'
import { onHoldSources } from './weeklyReviewSources.ts'
import { parseWindowsTopics } from './windowsTopicSnapshot.ts'

interface HeldRow {
  id?: string
  topic_id?: string
  title?: string
  section?: string
  comment?: string | null
  priority?: number | null
  is_priority?: boolean
  completed?: boolean
  hold_comment?: string | null
  category_id?: string | null
  relevance?: number | null
  link?: string | null
}

interface NamedRow { id: string; name: string }
interface IdeaAssignment { idea_id: string; tag_id: string }
interface TopicAssignment { topic_id: string; tag_id: string }

export interface OnHoldEntry {
  id: string
  title: string
  href: string
  topicName?: string
  comment?: string | null
  holdComment?: string | null
  priority?: number | null
  relevance?: number | null
  isPriority?: boolean
  completed?: boolean
  category?: string
  tags: string[]
  link?: string | null
}

export interface OnHoldGroup { label: string; entries: OnHoldEntry[] }

async function rows<T>(client: SupabaseClient, table: string, columns: string,
  filters: Record<string, string | boolean>, order: string[]): Promise<T[]> {
  const result = await loadAllRows<T>(client, table, columns, filters, order)
  if (result.rows === null) throw new Error(`${table}: ${result.error}`)
  return result.rows
}

function columnsFor(table: string): string {
  if (table === 'life_todos') return 'id, title, section, comment, priority, is_priority, completed'
  if (table === 'note_topic_classifications') return 'topic_id, category_id, relevance, hold_comment'
  if (table === 'note_topic_subtopics') return 'id, topic_id, title, priority, comment, hold_comment'
  if (table === 'note_check_entries') return 'id, title, priority, comment, category_id, link'
  const kind = Object.values(lifeEntryKinds).find((item) => item.table === table)
  if (!kind) throw new Error(`Unsupported on-hold source: ${table}`)
  return `id, title, comment${kind.hasPriority ? ', priority' : ''}`
}

function assignedNames(id: string, assignments: { owner: string; tag: string }[], names: Map<string, string>): string[] {
  return assignments.filter((assignment) => assignment.owner === id).map((assignment) => {
    const name = names.get(assignment.tag)
    if (!name) throw new Error('Tags changed while loading. Refresh and try again.')
    return name
  }).sort((a, b) => a.localeCompare(b))
}

function categoryName(id: string | null | undefined, names: Map<string, string>): string | undefined {
  if (!id) return undefined
  const name = names.get(id)
  if (!name) throw new Error('Categories changed while loading. Refresh and try again.')
  return name
}

export async function loadOnHoldGroups(client: SupabaseClient, userId: string): Promise<OnHoldGroup[]> {
  const groups = await Promise.all(onHoldSources.map(async (group) => ({
    ...group,
    rows: await rows<HeldRow>(client, group.source.table, columnsFor(group.source.table),
      { user_id: userId, ...group.source.filters },
      [group.source.table === 'note_topic_classifications' ? 'topic_id' : 'id']),
  })))
  const has = (table: string) => groups.some((group) => group.source.table === table && group.rows.length > 0)
  const hasTopics = has('note_topic_classifications') || has('note_topic_subtopics')
  const loadNames = (table: string, enabled: boolean) => enabled
    ? rows<NamedRow>(client, table, 'id, name', { user_id: userId }, ['id']) : Promise.resolve([])
  const [websiteTopics, windowsTopics, topicCategories, topicTags, topicAssignments, ideaTags, ideaAssignments, checkCategories] = await Promise.all([
    loadNames('website_note_topics', hasTopics),
    (async () => {
      if (!hasTopics) return []
      const { data, error } = await client.rpc('website_load_windows_topics')
      if (error) throw new Error(`Windows topics: ${error.message}`)
      return parseWindowsTopics(data)
    })(),
    loadNames('note_topic_categories', has('note_topic_classifications')),
    loadNames('note_topic_tags', has('note_topic_classifications')),
    has('note_topic_classifications')
      ? rows<TopicAssignment>(client, 'note_topic_tag_assignments', 'topic_id, tag_id', { user_id: userId }, ['topic_id', 'tag_id']) : Promise.resolve([]),
    loadNames('life_idea_tags', has('life_ideas')),
    has('life_ideas')
      ? rows<IdeaAssignment>(client, 'life_idea_tag_assignments', 'idea_id, tag_id', { user_id: userId }, ['idea_id', 'tag_id']) : Promise.resolve([]),
    loadNames('note_check_categories', has('note_check_entries')),
  ])
  const topicNames = new Map(combineNoteTopics(windowsTopics, websiteTopics).map(({ topic }) => [topic.id, topic.name]))
  const topicCategoryNames = new Map(topicCategories.map(({ id, name }) => [id, name]))
  const checkCategoryNames = new Map(checkCategories.map(({ id, name }) => [id, name]))
  const topicTagNames = new Map(topicTags.map(({ id, name }) => [id, name]))
  const ideaTagNames = new Map(ideaTags.map(({ id, name }) => [id, name]))
  const topicTagAssignments = topicAssignments.map(({ topic_id, tag_id }) => ({ owner: topic_id, tag: tag_id }))
  const ideaTagAssignments = ideaAssignments.map(({ idea_id, tag_id }) => ({ owner: idea_id, tag: tag_id }))

  return groups.flatMap((group) => {
    if (!group.rows.length) return []
    const table = group.source.table
    const searchSource = searchSources.find((source) => source.table === table)
    if (!searchSource) throw new Error(`Missing navigation for on-hold source: ${table}`)
    const entries = group.rows.map((row): OnHoldEntry => {
      const id = row.id ?? row.topic_id
      if (!id) throw new Error(`Missing identifier in ${table}.`)
      const topicName = row.topic_id ? topicNames.get(row.topic_id) ?? `Unavailable topic (${row.topic_id})` : undefined
      const title = table === 'note_topic_classifications' ? topicName : row.title
      if (!title) throw new Error(`Missing title in ${table}.`)
      return {
        id, title,
        href: searchDestination(searchSource, { ...row }).href,
        topicName: table === 'note_topic_subtopics' ? topicName : undefined,
        comment: row.comment, holdComment: row.hold_comment, priority: row.priority, relevance: row.relevance,
        isPriority: row.is_priority, completed: row.completed, link: row.link,
        category: table === 'note_topic_classifications' ? categoryName(row.category_id, topicCategoryNames)
          : table === 'note_check_entries' ? categoryName(row.category_id, checkCategoryNames) : undefined,
        tags: table === 'note_topic_classifications' ? assignedNames(id, topicTagAssignments, topicTagNames)
          : table === 'life_ideas' ? assignedNames(id, ideaTagAssignments, ideaTagNames) : [],
      }
    })
    entries.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }) || a.id.localeCompare(b.id))
    return [{ label: group.label, entries }]
  })
}
