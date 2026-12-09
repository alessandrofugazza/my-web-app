import type { WindowsTopic } from './windowsTopicSnapshot'

export interface SearchResult {
  key: string
  area: string
  kind: string
  title: string
  excerpt: string
  href: string
  direct: boolean
}

export interface SearchSource {
  table: string
  area: string
  kind: string
  path: string
  columns: string[]
  text: string[]
  linkFields?: string[]
  title: string
  ownership?: 'user' | 'rls' | 'page'
}

export const searchSources: SearchSource[] = [
  { table: 'todo_tasks', area: 'To-do', kind: 'Task', path: '/todo', columns: ['id', 'title', 'notes', 'list_type'], text: ['title', 'notes'], title: 'title' },
  { table: 'todo_subtasks', area: 'To-do', kind: 'Subtask', path: '/todo', columns: ['id', 'task_id', 'title', 'todo_tasks!inner(list_type)'], text: ['title'], title: 'title' },
  { table: 'life_todos', area: 'Life', kind: 'Action', path: '/life', columns: ['id', 'title', 'comment', 'section'], text: ['title', 'comment'], title: 'title' },
  { table: 'life_decisions', area: 'Life', kind: 'Decision', path: '/life', columns: ['id', 'title', 'comment'], text: ['title', 'comment'], title: 'title' },
  { table: 'life_ideas', area: 'Life', kind: 'Idea', path: '/life', columns: ['id', 'title', 'comment'], text: ['title', 'comment'], title: 'title' },
  { table: 'life_back_of_mind', area: 'Life', kind: 'Back of my mind', path: '/life', columns: ['id', 'title', 'comment'], text: ['title', 'comment'], title: 'title' },
  { table: 'life_keep_in_mind', area: 'Life', kind: 'Keep in mind', path: '/life', columns: ['id', 'title', 'comment'], text: ['title', 'comment'], title: 'title' },
  { table: 'life_think_through', area: 'Life', kind: 'Think through', path: '/life', columns: ['id', 'title', 'comment'], text: ['title', 'comment'], title: 'title' },
  { table: 'life_explore', area: 'Life', kind: 'Explore', path: '/life', columns: ['id', 'title', 'comment'], text: ['title', 'comment'], title: 'title' },
  { table: 'life_follow_up', area: 'Life', kind: 'Follow up', path: '/life', columns: ['id', 'title', 'comment'], text: ['title', 'comment'], title: 'title' },
  { table: 'life_try_again', area: 'Life', kind: 'Try again', path: '/life', columns: ['id', 'title', 'comment'], text: ['title', 'comment'], title: 'title' },
  { table: 'life_proposals', area: 'Life', kind: 'Proposal', path: '/life', columns: ['id', 'title', 'comment'], text: ['title', 'comment'], title: 'title' },
  { table: 'life_training', area: 'Life', kind: 'Training', path: '/life', columns: ['id', 'title', 'comment'], text: ['title', 'comment'], title: 'title' },
  { table: 'life_practical_projects', area: 'Life', kind: 'Practical project', path: '/life', columns: ['id', 'title', 'comment'], text: ['title', 'comment'], title: 'title' },
  { table: 'life_idea_tags', area: 'Life', kind: 'Idea tag', path: '/life', columns: ['id', 'name'], text: ['name'], title: 'name' },
  { table: 'website_note_topics', area: 'Notebook', kind: 'Topic', path: '/note-keeping', columns: ['id', 'name'], text: ['name'], title: 'name' },
  { table: 'windows_topic_entries', area: 'Notebook', kind: 'Topic entry', path: '/note-keeping', columns: ['id', 'topic_id', 'section', 'content', 'resource_comment', 'resource_link', 'resource_quote', 'resource_source_name'], text: ['content', 'resource_comment', 'resource_link', 'resource_quote', 'resource_source_name'], linkFields: ['resource_link'], title: 'content' },
  { table: 'windows_topic_notepads', area: 'Notebook', kind: 'Topic notepad', path: '/note-keeping', columns: ['topic_id', 'content'], text: ['content'], title: 'content' },
  { table: 'note_topic_subtopics', area: 'Notebook', kind: 'Subtopic', path: '/note-keeping', columns: ['id', 'topic_id', 'title', 'comment', 'hold_comment'], text: ['title', 'comment', 'hold_comment'], title: 'title' },
  { table: 'note_topic_classifications', area: 'Notebook', kind: 'Topic hold reason', path: '/note-keeping', columns: ['topic_id', 'hold_comment'], text: ['hold_comment'], title: 'hold_comment' },
  { table: 'note_topic_categories', area: 'Notebook', kind: 'Topic category', path: '/note-keeping', columns: ['id', 'name'], text: ['name'], title: 'name' },
  { table: 'note_topic_tags', area: 'Notebook', kind: 'Topic tag', path: '/note-keeping', columns: ['id', 'name'], text: ['name'], title: 'name' },
  { table: 'note_lists', area: 'Notebook', kind: 'List', path: '/note-keeping', columns: ['id', 'title', 'description'], text: ['title', 'description'], title: 'title' },
  { table: 'note_list_items', area: 'Notebook', kind: 'List item', path: '/note-keeping', columns: ['id', 'list_id', 'title', 'comment'], text: ['title', 'comment'], title: 'title' },
  { table: 'note_projects', area: 'Notebook', kind: 'Project', path: '/note-keeping', columns: ['id', 'title', 'description'], text: ['title', 'description'], title: 'title' },
  { table: 'note_project_entries', area: 'Notebook', kind: 'Project entry', path: '/note-keeping', columns: ['id', 'project_id', 'section', 'title', 'comment'], text: ['title', 'comment'], title: 'title' },
  { table: 'note_protocols', area: 'Life', kind: 'Protocol', path: '/life', columns: ['id', 'title', 'comment'], text: ['title', 'comment'], title: 'title' },
  { table: 'note_protocol_rules', area: 'Life', kind: 'Protocol rule', path: '/life', columns: ['id', 'protocol_id', 'rule'], text: ['rule'], title: 'rule' },
  { table: 'note_check_entries', area: 'Life', kind: 'Thing to check out', path: '/life', columns: ['id', 'title', 'comment', 'link'], text: ['title', 'comment', 'link'], linkFields: ['link'], title: 'title' },
  { table: 'note_check_categories', area: 'Life', kind: 'Check-out category', path: '/life', columns: ['id', 'name'], text: ['name'], title: 'name' },
  { table: 'books', area: 'Books', kind: 'Book', path: '/books', columns: ['id', 'title', 'author', 'notes'], text: ['title', 'author', 'notes'], title: 'title', ownership: 'rls' },
  { table: 'sources', area: 'Books', kind: 'Book source', path: '/books', columns: ['id', 'name'], text: ['name'], title: 'name', ownership: 'rls' },
  { table: 'genres', area: 'Books', kind: 'Genre', path: '/books', columns: ['id', 'name'], text: ['name'], title: 'name', ownership: 'rls' },
  { table: 'warehouse_items', area: 'Warehouse', kind: 'Item', path: '/warehouse', columns: ['id', 'name', 'notes'], text: ['name', 'notes'], title: 'name' },
  { table: 'warehouse_buildings', area: 'Warehouse', kind: 'Building', path: '/warehouse', columns: ['id', 'name'], text: ['name'], title: 'name' },
  { table: 'warehouse_rooms', area: 'Warehouse', kind: 'Room', path: '/warehouse', columns: ['id', 'name'], text: ['name'], title: 'name' },
  { table: 'warehouse_containers', area: 'Warehouse', kind: 'Container', path: '/warehouse', columns: ['id', 'name'], text: ['name'], title: 'name' },
  { table: 'warehouse_container_types', area: 'Warehouse', kind: 'Container type', path: '/warehouse', columns: ['id', 'name'], text: ['name'], title: 'name' },
  { table: 'pages', area: 'Extension Data', kind: 'Page', path: '/extension-data', columns: ['id', 'url'], text: ['url'], linkFields: ['url'], title: 'url' },
  { table: 'page_notes', area: 'Extension Data', kind: 'Page note', path: '/extension-data', columns: ['id', 'note', 'pages!inner(url,user_id)'], text: ['note', 'pages.url'], linkFields: ['pages.url'], title: 'note', ownership: 'page' },
  { table: 'reading_locations', area: 'Extension Data', kind: 'Reading location', path: '/extension-data', columns: ['id', 'url', 'quote', 'prefix', 'suffix'], text: ['url', 'quote', 'prefix', 'suffix'], linkFields: ['url'], title: 'url' },
]

const lifeEntryRoutes: Record<string, { section: string; param: string }> = {
  life_decisions: { section: 'decisions', param: 'decision' },
  life_ideas: { section: 'ideas', param: 'idea' },
  life_back_of_mind: { section: 'back-of-my-mind', param: 'thought' },
  life_keep_in_mind: { section: 'keep-in-mind', param: 'reminder' },
  life_think_through: { section: 'think-through', param: 'think' },
  life_explore: { section: 'explore', param: 'explore' },
  life_follow_up: { section: 'follow-up', param: 'follow' },
  life_try_again: { section: 'try-again', param: 'retry' },
  life_proposals: { section: 'proposals', param: 'proposal' },
  life_training: { section: 'training', param: 'training' },
  life_practical_projects: { section: 'practical-projects', param: 'project' },
}

function textAt(row: Record<string, unknown>, path: string): string {
  let value: unknown = row
  for (const part of path.split('.')) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return ''
    value = (value as Record<string, unknown>)[part]
  }
  return typeof value === 'string' ? value : ''
}

function excerptFor(text: string, index: number, needle: string): string {
  const start = Math.max(0, index - 80)
  const end = Math.min(text.length, index + needle.length + 120)
  return `${start ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`
}

function stringValues(value: unknown, includeLinks: boolean): string[] {
  if (typeof value === 'string') return [value]
  if (Array.isArray(value)) return value.flatMap((item) => stringValues(item, includeLinks))
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([key, item]) => {
    const linkField = /(?:^|_)(?:url|uri|link|href)$/i.test(key) || /(?:Url|Uri|Link|Href)$/.test(key)
    if (!includeLinks && typeof item === 'string' && linkField) return []
    return stringValues(item, includeLinks)
  })
  return []
}

function matchText(values: string[], needle: string, includeLinks: boolean): { text: string; index: number } | null {
  for (const text of values) {
    const searchable = includeLinks ? text : text.replace(/\b(?:https?:\/\/|www\.)[^\s<>"']+/gi, (url) => '\0'.repeat(url.length))
    const index = searchable.toLocaleLowerCase().indexOf(needle)
    if (index >= 0) return { text, index }
  }
  return null
}

export function searchWindowsTopic(topic: WindowsTopic, query: string, includeLinks = false): SearchResult | null {
  const needle = query.trim().toLocaleLowerCase()
  if (!needle) return null
  const match = matchText(stringValues([topic.name, topic.snapshot, topic.details, topic.activity], includeLinks), needle, includeLinks)
  if (!match) return null
  return {
    key: `windows:${topic.id}`, area: 'Notebook', kind: 'Windows topic data', title: topic.name,
    excerpt: excerptFor(match.text, match.index, needle), href: `/note-keeping?${new URLSearchParams({ topic: topic.id })}`, direct: false,
  }
}

export function searchRow(source: SearchSource, row: Record<string, unknown>, query: string, includeLinks = false): SearchResult | null {
  const needle = query.trim().toLocaleLowerCase()
  if (!needle) return null
  const fields = includeLinks ? source.text : source.text.filter((field) => !source.linkFields?.includes(field))
  const match = matchText(fields.map((field) => textAt(row, field)), needle, includeLinks)
  if (!match) return null
  const id = String(row.id ?? row.topic_id ?? '')
  if (!id) throw new Error(`Missing identifier in ${source.kind}.`)
  const { href, direct } = searchDestination(source, row)
  return { key: `${source.table}:${id}`, area: source.area, kind: source.kind, title: textAt(row, source.title) || source.kind,
    excerpt: excerptFor(match.text, match.index, needle), href, direct }
}

export function searchDestination(source: SearchSource, row: Record<string, unknown>): { href: string; direct: boolean } {
  const id = String(row.id ?? row.topic_id ?? '')
  if (!id) throw new Error(`Missing identifier in ${source.kind}.`)
  const params = new URLSearchParams()
  let direct = false
  if (source.table === 'todo_tasks' || source.table === 'todo_subtasks') {
    const list = source.table === 'todo_tasks' ? row.list_type : (row.todo_tasks as { list_type?: unknown } | null)?.list_type
    const task = source.table === 'todo_tasks' ? row.id : row.task_id
    if ((list === 'regular' || list === 'daily') && typeof task === 'string') {
      params.set('list', list)
      params.set('task', task)
      if (source.table === 'todo_subtasks') params.set('subtask', id)
      direct = true
    }
  } else if (source.table === 'life_todos' && typeof row.section === 'string') {
    params.set('section', row.section)
    params.set('action', id)
    direct = true
  } else if (source.table in lifeEntryRoutes) {
    const route = lifeEntryRoutes[source.table]
    params.set('section', route.section)
    params.set(route.param, id)
    direct = true
  } else if (source.table === 'life_idea_tags') {
    params.set('section', 'ideas')
  } else if (source.table === 'website_note_topics' || source.table === 'windows_topic_entries'
    || source.table === 'windows_topic_notepads' || source.table === 'note_topic_subtopics'
    || source.table === 'note_topic_classifications') {
    if (source.table === 'windows_topic_entries' && row.section === 'buffer') {
      params.set('section', 'buffer')
      params.set('entry', id)
      direct = true
    } else {
      const topic = source.table === 'website_note_topics' ? row.id : row.topic_id
      if (typeof topic === 'string') params.set('topic', topic)
      if (source.table === 'windows_topic_entries' && row.section !== 'resource_origins' && typeof topic === 'string') {
        params.set('entry', id)
        direct = true
      } else if (source.table === 'note_topic_subtopics' && typeof topic === 'string') {
        params.set('subtopic', id)
        direct = true
      }
    }
  } else if (source.table === 'note_lists' || source.table === 'note_list_items') params.set('section', 'lists')
  else if (source.table === 'note_projects' || source.table === 'note_project_entries') params.set('section', 'projects')
  else if (source.table === 'note_protocols' || source.table === 'note_protocol_rules') params.set('section', 'protocols')
  else if (source.table === 'note_check_entries' || source.table === 'note_check_categories') params.set('section', 'check-out')
  return { href: `${source.path}${params.size ? `?${params}` : ''}`, direct }
}

