import assert from 'node:assert/strict'
import test from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { loadOnHoldGroups } from './onHoldData.ts'

function clientFor(tables, requests, failedTable) {
  return createClient('http://supabase.test', 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (input) => {
        const url = new URL(input.toString())
        requests.push(url)
        const table = url.pathname.split('/').pop()
        if (table === failedTable) return new Response(JSON.stringify({ message: 'permission denied' }), {
          status: 403, headers: { 'content-type': 'application/json' },
        })
        if (table === 'website_load_windows_topics') return Response.json({
          topics: { windows: {} }, details: { windows: { name: 'Windows topic' } }, app_state: {},
        })
        let data = tables[table] ?? []
        for (const [field, value] of url.searchParams) {
          if (value.startsWith('eq.')) data = data.filter((row) => String(row[field]) === value.slice(3))
        }
        const offset = Number(url.searchParams.get('offset') ?? 0)
        const limit = Math.min(Number(url.searchParams.get('limit') ?? 1000), 2)
        const page = data.slice(offset, offset + limit)
        return new Response(JSON.stringify(page), {
          headers: { 'content-type': 'application/json', 'content-range': `${offset}-${offset + page.length - 1}/${data.length}` },
        })
      },
    },
  })
}

test('loads held entries with their details, labels and direct destinations', async () => {
  const held = (data) => ({ user_id: 'owner', on_hold: true, ...data })
  const tables = {
    life_todos: [
      held({ id: 'todo', title: 'Action', section: 'effort', priority: 2, comment: 'Details', is_priority: true, completed: true }),
      held({ id: 'other', title: 'Other user', section: 'effort', user_id: 'another' }),
      held({ id: 'active', title: 'Not held', section: 'effort', on_hold: false }),
    ],
    life_ideas: [held({ id: 'idea', title: 'Idea', priority: 1, comment: 'Idea details' })],
    life_follow_up: [held({ id: 'follow', title: 'Follow up', comment: 'Call again' })],
    note_check_entries: [held({ id: 'check', title: 'Article', category_id: 'cc', priority: 4, link: 'https://example.test', comment: 'Read' })],
    note_topic_classifications: [held({ topic_id: 'windows', category_id: 'tc', relevance: 3, hold_comment: 'Wait' })],
    note_topic_subtopics: [held({ id: 'sub', topic_id: 'website', title: 'Subtopic', priority: 5, comment: 'Learn', hold_comment: 'Later' })],
    website_note_topics: [{ user_id: 'owner', id: 'website', name: 'Website topic' }],
    note_topic_categories: [{ user_id: 'owner', id: 'tc', name: 'Topic category' }],
    note_topic_tags: [{ user_id: 'owner', id: 'tt', name: 'Topic tag' }],
    note_topic_tag_assignments: [{ user_id: 'owner', topic_id: 'windows', tag_id: 'tt' }],
    life_idea_tags: [{ user_id: 'owner', id: 'it', name: 'Idea tag' }],
    life_idea_tag_assignments: [{ user_id: 'owner', idea_id: 'idea', tag_id: 'it' }],
    note_check_categories: [{ user_id: 'owner', id: 'cc', name: 'Reading' }],
  }
  const requests = []
  const groups = await loadOnHoldGroups(clientFor(tables, requests), 'owner')
  const entries = new Map(groups.map((group) => [group.label, group.entries]))
  assert.equal(entries.get('To do: Effort').length, 1)
  assert.deepEqual(entries.get('To do: Effort')[0], {
    id: 'todo', title: 'Action', href: '/life?section=effort&action=todo',
    topicName: undefined, comment: 'Details', holdComment: undefined, priority: 2, relevance: undefined,
    isPriority: true, completed: true, link: undefined, category: undefined, tags: [],
  })
  assert.deepEqual(entries.get('Ideas')[0].tags, ['Idea tag'])
  assert.equal(entries.get('Ideas')[0].href, '/life?section=ideas&idea=idea')
  assert.equal(entries.get('Follow up')[0].href, '/life?section=follow-up&follow=follow')
  assert.equal(entries.get('Things to check out')[0].category, 'Reading')
  assert.equal(entries.get('Things to check out')[0].link, 'https://example.test')
  const topic = entries.get('Notebook: Topics')[0]
  assert.equal(topic.title, 'Windows topic')
  assert.equal(topic.href, '/note-keeping?topic=windows')
  assert.equal(topic.holdComment, 'Wait')
  assert.equal(topic.relevance, 3)
  assert.equal(topic.category, 'Topic category')
  assert.deepEqual(topic.tags, ['Topic tag'])
  const subtopic = entries.get('Notebook: Subtopics')[0]
  assert.equal(subtopic.topicName, 'Website topic')
  assert.equal(subtopic.holdComment, 'Later')
  assert.equal(subtopic.href, '/note-keeping?topic=website&subtopic=sub')
  assert.ok(requests.filter((url) => !url.pathname.includes('/rpc/')).every((url) => url.searchParams.get('user_id') === 'eq.owner'))
})

test('returns no groups when there are no held entries and surfaces loading failures', async () => {
  const requests = []
  assert.deepEqual(await loadOnHoldGroups(clientFor({}, requests), 'owner'), [])
  assert.equal(requests.some((url) => url.pathname.includes('/rpc/')), false)
  await assert.rejects(loadOnHoldGroups(clientFor({}, [], 'note_topic_subtopics'), 'owner'), /permission denied/)
})
