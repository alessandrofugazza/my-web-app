import assert from 'node:assert/strict'
import test from 'node:test'
import { searchRow, searchSources, searchWindowsTopic } from './searchIndex.ts'
import { siteMap } from './siteMapData.ts'

const source = (table) => searchSources.find((item) => item.table === table)

test('site map uses the Notebook name and excludes the removed Progress page', () => {
  assert.equal(siteMap.find((item) => item.href === '/note-keeping')?.label, 'Notebook')
  assert.equal(siteMap.some((item) => item.href === '/progress'), false)
})

test('matches case-insensitively in task notes and targets the correct list and task', () => {
  const result = searchRow(source('todo_tasks'), { id: 't', title: 'Task', notes: 'A useful NOTE', list_type: 'daily' }, 'note')
  assert.equal(result.title, 'Task')
  assert.match(result.excerpt, /NOTE/)
  assert.equal(result.href, '/todo?list=daily&task=t')
  assert.equal(result.direct, true)
  assert.equal(searchRow(source('todo_tasks'), { id: 't', title: 'Task', notes: 'abc' }, 'not there'), null)
  assert.equal(searchRow(source('todo_tasks'), { id: 't', title: 'Task' }, '   '), null)
})

test('links topic entries, buffer notes and subtopics to their visible entries', () => {
  const entry = searchRow(source('windows_topic_entries'), { id: 'e', topic_id: 'topic', section: 'less_relevant_sources', content: 'Example' }, 'example')
  assert.equal(entry.area, 'Notebook')
  assert.equal(entry.href, '/note-keeping?topic=topic&entry=e')
  assert.equal(entry.direct, true)
  const buffer = searchRow(source('windows_topic_entries'), { id: 'b', section: 'buffer', content: 'Example' }, 'example')
  assert.equal(buffer.href, '/note-keeping?section=buffer&entry=b')
  const subtopic = searchRow(source('note_topic_subtopics'), { id: 's', topic_id: 'topic', title: 'Example' }, 'example')
  assert.equal(subtopic.href, '/note-keeping?topic=topic&subtopic=s')
  const origin = searchRow(source('windows_topic_entries'), { id: 'o', topic_id: 'topic', section: 'resource_origins', content: 'Example' }, 'example')
  assert.equal(origin.direct, false)
  assert.equal(origin.href, '/note-keeping?topic=topic')
})

test('finds buffer notes by their optional comment', () => {
  const result = searchRow(source('windows_topic_entries'), {
    id: 'b', section: 'buffer', content: 'A note', resource_comment: 'Additional context',
  }, 'context')
  assert.equal(result.title, 'A note')
  assert.equal(result.href, '/note-keeping?section=buffer&entry=b')
  assert.equal(result.excerpt, 'Additional context')
})

test('searches Windows snapshot text values without matching structural keys', () => {
  const topic = { id: 'windows topic', name: 'Topic', snapshot: { savedTabs: [{ title: 'Interesting page' }] }, details: null, activity: null }
  const result = searchWindowsTopic(topic, 'interesting')
  assert.equal(result.area, 'Notebook')
  assert.equal(result.excerpt, 'Interesting page')
  assert.equal(result.href, '/note-keeping?topic=windows+topic')
  assert.equal(searchWindowsTopic(topic, 'savedTabs'), null)
  assert.equal(searchWindowsTopic(topic, '  '), null)
})

test('targets the parent task for subtasks and escapes identifiers', () => {
  const result = searchRow(source('todo_subtasks'), { id: 'sub', task_id: 'p & q', title: 'Find me', todo_tasks: { list_type: 'regular' } }, 'find')
  assert.equal(result.href, '/todo?list=regular&task=p+%26+q&subtask=sub')
})

test('finds comments and nested extension URLs and distinguishes page navigation', () => {
  const action = searchRow(source('life_todos'), { id: 'a', title: 'Action', section: 'no hurry', comment: 'Details' }, 'details')
  assert.equal(action.href, '/life?section=no+hurry&action=a')
  const note = searchRow(source('page_notes'), { id: 2, note: 'Text', pages: { url: 'https://example.test' } }, 'example', true)
  assert.equal(note.direct, false)
  assert.equal(note.href, '/extension-data')
})

test('excludes link fields by default but includes them when enabled', () => {
  const examples = [
    ['windows_topic_entries', { id: 'a', content: 'Recipe', resource_link: 'example.test' }, 'recipe'],
    ['note_check_entries', { id: 'b', title: 'Recipe', link: 'example.test' }, 'recipe'],
    ['pages', { id: 'c', url: 'example.test' }, null],
    ['page_notes', { id: 'd', note: 'Recipe', pages: { url: 'example.test' } }, 'recipe'],
    ['reading_locations', { id: 'e', url: 'example.test', quote: 'Recipe' }, 'recipe'],
  ]
  for (const [table, row, nonLinkText] of examples) {
    assert.equal(searchRow(source(table), row, 'example'), null, table)
    assert.ok(searchRow(source(table), row, 'example', true), table)
    if (nonLinkText) assert.ok(searchRow(source(table), row, nonLinkText), table)
  }
})

test('ignores embedded URLs without hiding other text or joining text across the URL', () => {
  const row = { id: 'a', title: 'Recipe', notes: 'Before https://example.test/recipe after' }
  assert.equal(searchRow(source('todo_tasks'), row, 'example'), null)
  assert.ok(searchRow(source('todo_tasks'), row, 'example', true))
  assert.ok(searchRow(source('todo_tasks'), row, 'recipe'))
  assert.equal(searchRow(source('todo_tasks'), row, 'before after'), null)
  const result = searchRow(source('todo_tasks'), row, 'after')
  assert.equal(result.excerpt, row.notes)
})

test('excludes nested snapshot link fields and URLs while retaining other snapshot text', () => {
  const topic = {
    id: 't', name: 'Topic',
    snapshot: { savedTabs: [{ title: 'Interesting page', url: 'example.test' }], sourceLink: 'example.test', note: 'See https://example.test for details', curl: 'Curl exercise' },
    details: null, activity: null,
  }
  assert.equal(searchWindowsTopic(topic, 'example'), null)
  assert.ok(searchWindowsTopic(topic, 'example', true))
  assert.ok(searchWindowsTopic(topic, 'interesting'))
  assert.ok(searchWindowsTopic(topic, 'details'))
  assert.ok(searchWindowsTopic(topic, 'exercise'))
})

test('opens a priorities action in its Life section', () => {
  const action = searchRow(source('life_todos'), { id: 'a', title: 'Action', section: 'priorities' }, 'action')
  assert.equal(action.href, '/life?section=priorities&action=a')
  assert.equal(action.direct, true)
})

test('finds a decision by comment and opens it directly', () => {
  const result = searchRow(source('life_decisions'), { id: 'd', title: 'Choice', comment: 'Consider the options' }, 'options')
  assert.equal(result.href, '/life?section=decisions&decision=d')
  assert.equal(result.direct, true)
  assert.equal(result.excerpt, 'Consider the options')
})

test('finds an idea by comment and opens it directly', () => {
  const result = searchRow(source('life_ideas'), { id: 'i', title: 'Project', comment: 'Future possibility' }, 'possibility')
  assert.equal(result.href, '/life?section=ideas&idea=i')
  assert.equal(result.direct, true)
  assert.equal(result.excerpt, 'Future possibility')
})

test('finds an idea tag and opens Ideas', () => {
  const result = searchRow(source('life_idea_tags'), { id: 't', name: 'Creative' }, 'creative')
  assert.equal(result.href, '/life?section=ideas')
  assert.equal(result.direct, false)
})

test('finds a back-of-my-mind entry by comment and opens it directly', () => {
  const result = searchRow(source('life_back_of_mind'), { id: 'm', title: 'Thought', comment: 'Remember this later' }, 'later')
  assert.equal(result.href, '/life?section=back-of-my-mind&thought=m')
  assert.equal(result.direct, true)
  assert.equal(result.excerpt, 'Remember this later')
})

test('finds a keep-in-mind entry and opens it directly', () => {
  const result = searchRow(source('life_keep_in_mind'), { id: 'k', title: 'Note', comment: 'Important detail' }, 'detail')
  assert.equal(result.href, '/life?section=keep-in-mind&reminder=k')
  assert.equal(result.direct, true)
  assert.equal(result.excerpt, 'Important detail')
})

test('finds a think-through entry and opens it directly', () => {
  const result = searchRow(source('life_think_through'), { id: 'q', title: 'Question', comment: 'Needs thought' }, 'needs')
  assert.equal(result.href, '/life?section=think-through&think=q')
  assert.equal(result.direct, true)
  assert.equal(result.excerpt, 'Needs thought')
})

test('finds an explore entry and opens it directly', () => {
  const result = searchRow(source('life_explore'), { id: 'x', title: 'Topic', comment: 'Worth exploring' }, 'worth')
  assert.equal(result.href, '/life?section=explore&explore=x')
  assert.equal(result.direct, true)
  assert.equal(result.excerpt, 'Worth exploring')
})

test('opens follow-up, try-again, proposal and training entries directly', () => {
  assert.equal(searchRow(source('life_follow_up'), { id: 'f', title: 'Call back' }, 'call').href, '/life?section=follow-up&follow=f')
  assert.equal(searchRow(source('life_try_again'), { id: 'r', title: 'Recipe' }, 'recipe').href, '/life?section=try-again&retry=r')
  assert.equal(searchRow(source('life_proposals'), { id: 'p', title: 'Plan' }, 'plan').href, '/life?section=proposals&proposal=p')
  const training = searchRow(source('life_training'), { id: 't', title: 'Squats', comment: 'Form drills' }, 'drills')
  assert.equal(training.href, '/life?section=training&training=t')
  assert.equal(training.direct, true)
  const project = searchRow(source('life_practical_projects'), { id: 'w', title: 'Shelf' }, 'shelf')
  assert.equal(project.href, '/life?section=practical-projects&project=w')
  assert.equal(project.direct, true)
})

test('opens protocols and protocol rules in the Life page', () => {
  const protocol = searchRow(source('note_protocols'), { id: 'p', title: 'Morning routine' }, 'morning')
  assert.equal(protocol.href, '/life?section=protocols')
  assert.equal(protocol.area, 'Life')
  const rule = searchRow(source('note_protocol_rules'), { id: 'r', protocol_id: 'p', rule: 'No phone' }, 'phone')
  assert.equal(rule.href, '/life?section=protocols')
})

test('opens things to check out in the Life page', () => {
  const entry = searchRow(source('note_check_entries'), { id: 'c', title: 'A talk', comment: 'Watch soon' }, 'watch')
  assert.equal(entry.href, '/life?section=check-out')
  assert.equal(entry.area, 'Life')
  const category = searchRow(source('note_check_categories'), { id: 'g', name: 'Videos' }, 'videos')
  assert.equal(category.href, '/life?section=check-out')
})
