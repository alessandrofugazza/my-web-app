import assert from 'node:assert/strict'
import test from 'node:test'
import { commentParts } from './commentLinks.ts'

test('renders labeled and plain web links while preserving surrounding text', () => {
  assert.deepEqual(commentParts('Read [React](https://react.dev/learn) - next!\nhttps://example.com.'), [
    { text: 'Read ' }, { text: 'React', href: 'https://react.dev/learn' },
    { text: ' - next!\n' }, { text: 'https://example.com', href: 'https://example.com' }, { text: '.' },
  ])
})

test('leaves unsafe links and HTML as text', () => {
  const text = '<script>alert(1)</script> [bad](javascript:alert(1)) [file](file:///C:/test)'
  assert.deepEqual(commentParts(text), [{ text }])
})

test('keeps balanced URL parentheses and separates prose punctuation', () => {
  assert.deepEqual(commentParts('(https://example.com/wiki/Thing_(test)).'), [
    { text: '(' }, { text: 'https://example.com/wiki/Thing_(test)', href: 'https://example.com/wiki/Thing_(test)' },
    { text: ').' },
  ])
})
