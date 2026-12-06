import assert from 'node:assert/strict'
import test from 'node:test'
import { emptyResourceDetails, resourceDetailsValues, resourceValues, retainedResourceSource, topicCheckOutValues } from './resourceFields.ts'

test('resource details are optional and normalized', () => {
  assert.deepEqual(resourceValues({ comment: '  ', relevance: '', link: '' }).values, {
    resource_comment: null, resource_relevance: null, resource_link: null,
  })
  assert.deepEqual(resourceValues({ comment: '  Useful  ', relevance: '5', link: ' https://example.com ' }).values, {
    resource_comment: 'Useful', resource_relevance: 5, resource_link: 'https://example.com',
  })
})

test('rejects invalid relevance and non-web links', () => {
  for (const link of ['javascript:alert(1)', 'https://example.com/foo bar', 'not a url']) {
    assert.ok(resourceValues({ comment: '', relevance: '', link }).error)
  }
  for (const relevance of ['0', '6', '1.5']) {
    assert.ok(resourceValues({ comment: '', relevance, link: '' }).error)
  }
})

test('validates quote and source while retaining a deleted source name', () => {
  assert.deepEqual(resourceDetailsValues({ ...emptyResourceDetails, quote: '  A passage  ', sourceId: 'book' }, ['book']).values, {
    resource_comment: null, resource_relevance: null, resource_link: null,
    resource_quote: '  A passage  ', resource_source_id: 'book', resource_source_name: null,
  })
  assert.deepEqual(resourceDetailsValues({ ...emptyResourceDetails, sourceId: retainedResourceSource }, [], 'Old book').values, {
    resource_comment: null, resource_relevance: null, resource_link: null,
    resource_quote: null, resource_source_id: null, resource_source_name: 'Old book',
  })
  assert.ok(resourceDetailsValues({ ...emptyResourceDetails, sourceId: retainedResourceSource }, []).error)
  assert.ok(resourceDetailsValues({ ...emptyResourceDetails, sourceId: 'missing' }, []).error)
  assert.ok(resourceDetailsValues({ ...emptyResourceDetails, quote: 'x'.repeat(10001) }, []).error)
})

test('validates and normalizes topic check-out entries', () => {
  assert.deepEqual(topicCheckOutValues('  Explore  ', { comment: '  Details ', link: ' https://example.com ' }).values, {
    content: 'Explore', resource_comment: 'Details', resource_relevance: null, resource_link: 'https://example.com',
  })
  assert.ok(topicCheckOutValues('  ', { comment: '', link: '' }).error)
  assert.ok(topicCheckOutValues('x'.repeat(201), { comment: '', link: '' }).error)
  assert.ok(topicCheckOutValues('Title', { comment: 'x'.repeat(2001), link: '' }).error)
  assert.ok(topicCheckOutValues('Title', { comment: '', link: 'javascript:alert(1)' }).error)
  assert.ok(topicCheckOutValues('Title', { comment: '', link: `https://example.com/${'x'.repeat(2048)}` }).error)
})
