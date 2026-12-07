import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import Alert from 'react-bootstrap/Alert'
import Button from 'react-bootstrap/Button'
import Form from 'react-bootstrap/Form'
import ListGroup from 'react-bootstrap/ListGroup'
import Spinner from 'react-bootstrap/Spinner'
import { Link } from 'react-router-dom'
import { useAuth } from '../AuthContext'
import { supabase } from '../supabase'
import { searchRow, searchSources, searchWindowsTopic } from './searchIndex'
import type { SearchResult, SearchSource } from './searchIndex'
import { parseWindowsTopics } from './windowsTopicSnapshot'

async function searchTable(source: SearchSource, userId: string, query: string): Promise<SearchResult[]> {
  const results: SearchResult[] = []
  let offset = 0
  let expectedCount: number | null = null
  while (true) {
    let request = supabase.from(source.table).select(source.columns.join(','), { count: 'exact' })
    if (source.ownership === 'page') request = request.eq('pages.user_id', userId)
    else if (source.ownership !== 'rls') request = request.eq('user_id', userId)
    const order = source.columns.includes('id') ? 'id' : 'topic_id'
    const { data, error, count } = await request.order(order).range(offset, offset + 999)
      .overrideTypes<Record<string, unknown>[], { merge: false }>()
    if (error || count === null || (data.length === 0 && offset < count)) {
      throw new Error(error?.message ?? 'Could not retrieve all entries.')
    }
    if (expectedCount !== null && count !== expectedCount) {
      throw new Error('Entries changed while searching. Please search again.')
    }
    expectedCount = count
    for (const row of data) {
      const result = searchRow(source, row, query)
      if (result) results.push(result)
    }
    offset += data.length
    if (offset >= count) return results
  }
}

async function searchWindowsSnapshot(query: string): Promise<SearchResult[]> {
  const { data, error } = await supabase.rpc('website_load_windows_topics')
  if (error) throw new Error(error.message)
  return parseWindowsTopics(data).flatMap((topic) => {
    const result = searchWindowsTopic(topic, query)
    return result ? [result] : []
  })
}

export default function SiteSearch() {
  const { session } = useAuth()
  const [query, setQuery] = useState('')
  const [searched, setSearched] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [shown, setShown] = useState(50)
  const requestId = useRef(0)

  async function search(event: FormEvent) {
    event.preventDefault()
    const term = query.trim()
    if (!term || !session) return
    const id = ++requestId.current
    setLoading(true)
    setSearched(term)
    setResults([])
    setErrors([])
    setShown(50)
    const jobs = [
      ...searchSources.map(async (source) => ({
        label: `${source.area} — ${source.kind}`,
        results: await searchTable(source, session.user.id, term),
      })),
      (async () => ({ label: 'Note Keeping — Windows topic data', results: await searchWindowsSnapshot(term) }))(),
    ]
    const settled = await Promise.allSettled(jobs)
    if (id !== requestId.current) return
    const found: SearchResult[] = []
    const failures: string[] = []
    settled.forEach((result, index) => {
      if (result.status === 'fulfilled') found.push(...result.value.results)
      else {
        const label = index < searchSources.length
          ? `${searchSources[index].area} — ${searchSources[index].kind}` : 'Note Keeping — Windows topic data'
        const detail = result.reason instanceof Error ? result.reason.message : String(result.reason)
        failures.push(`${label}: ${detail}`)
      }
    })
    found.sort((a, b) => a.area.localeCompare(b.area) || a.kind.localeCompare(b.kind) || a.title.localeCompare(b.title) || a.key.localeCompare(b.key))
    setResults(found)
    setErrors(failures)
    setLoading(false)
  }

  return (
    <div className="my-4">
      <h1 className="mb-4">Search</h1>
      <Form onSubmit={(event) => void search(event)} className="mb-4">
        <Form.Group controlId="site-search-query">
          <Form.Label>Search saved entries</Form.Label>
          <div className="d-flex gap-2">
            <Form.Control value={query} onChange={(event) => setQuery(event.target.value)} required />
            <Button type="submit" disabled={loading || !query.trim()}>Search</Button>
          </div>
        </Form.Group>
      </Form>
      {loading && <Spinner animation="border" role="status"><span className="visually-hidden">Searching...</span></Spinner>}
      {!loading && errors.length > 0 && <Alert variant="danger" role="alert">
        Some areas could not be searched; results are incomplete.
        <ul className="mb-0">{errors.map((error) => <li key={error}>{error}</li>)}</ul>
      </Alert>}
      {!loading && searched && <>
        <p role="status">{results.length} {results.length === 1 ? 'result' : 'results'} for “{searched}”{errors.length > 0 ? ' (incomplete)' : ''}.</p>
        <ListGroup>
          {results.slice(0, shown).map((result) => (
            <ListGroup.Item key={result.key}>
              <div className="small text-secondary">{result.area} · {result.kind}</div>
              <strong className="text-break">{result.title}</strong>
              <div className="text-break" style={{ whiteSpace: 'pre-wrap' }}>{result.excerpt}</div>
              <Link to={result.href}>{result.direct ? 'Open entry' : 'Open page'}</Link>
            </ListGroup.Item>
          ))}
        </ListGroup>
        {shown < results.length && <Button className="mt-3" variant="outline-secondary" onClick={() => setShown((current) => current + 50)}>
          Show more
        </Button>}
      </>}
    </div>
  )
}
