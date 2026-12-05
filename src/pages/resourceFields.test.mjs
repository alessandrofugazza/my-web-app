import assert from 'node:assert/strict'
import test from 'node:test'
import { resourceValues } from './resourceFields.ts'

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
