import { useEffect, useState } from 'react'
import Alert from 'react-bootstrap/Alert'
import Button from 'react-bootstrap/Button'
import Form from 'react-bootstrap/Form'
import ListGroup from 'react-bootstrap/ListGroup'
import Spinner from 'react-bootstrap/Spinner'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../AuthContext'
import { supabase } from '../supabase'
import { searchRow, searchSources, searchWindowsTopic } from './searchIndex'
import type { SearchResult, SearchSource } from './searchIndex'
import { parseWindowsTopics } from './windowsTopicSnapshot'

async function searchTable(source: SearchSource, userId: string, query: string, signal: AbortSignal): Promise<SearchResult[]> {
  const results: SearchResult[] = []
  let offset = 0
  let expectedCount: number | null = null
  while (true) {
    let request = supabase.from(source.table).select(source.columns.join(','), { count: 'exact' })
    if (source.ownership === 'page') request = request.eq('pages.user_id', userId)
    else if (source.ownership !== 'rls') request = request.eq('user_id', userId)
    const order = source.columns.includes('id') ? 'id' : 'topic_id'
    const { data, error, count } = await request.order(order).range(offset, offset + 999).abortSignal(signal)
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

async function searchWindowsSnapshot(query: string, signal: AbortSignal): Promise<SearchResult[]> {
  const { data, error } = await supabase.rpc('website_load_windows_topics').abortSignal(signal)
  if (error) throw new Error(error.message)
  return parseWindowsTopics(data).flatMap((topic) => {
    const result = searchWindowsTopic(topic, query)
    return result ? [result] : []
  })
}

export default function SiteSearch() {
  const { session } = useAuth()
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const [completed, setCompleted] = useState<{
    term: string; userId: string; revision: number; results: SearchResult[]; errors: string[]
  } | null>(null)
  const [shown, setShown] = useState(50)
  const [revision, setRevision] = useState(0)
  const term = query.trim()
  const userId = session?.user.id
  const current = completed?.term === term && completed.userId === userId && completed.revision === revision
    ? completed : null
  const loading = !!term && !!userId && !current

  useEffect(() => {
    if (!term || !userId) return
    const searchUserId = userId
    let active = true
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      async function search() {
        const jobs = [
          ...searchSources.map((source) => searchTable(source, searchUserId, term, controller.signal)),
          searchWindowsSnapshot(term, controller.signal),
        ]
        const settled = await Promise.allSettled(jobs)
        if (!active) return
        const found: SearchResult[] = []
        const failures: string[] = []
        settled.forEach((result, index) => {
          if (result.status === 'fulfilled') found.push(...result.value)
          else {
            const label = index < searchSources.length
              ? `${searchSources[index].area} — ${searchSources[index].kind}` : 'Notebook — Windows topic data'
            const detail = result.reason instanceof Error ? result.reason.message : String(result.reason)
            failures.push(`${label}: ${detail}`)
          }
        })
        found.sort((a, b) => a.area.localeCompare(b.area) || a.kind.localeCompare(b.kind) || a.title.localeCompare(b.title) || a.key.localeCompare(b.key))
        setCompleted({ term, userId: searchUserId, revision, results: found, errors: failures })
      }
      void search()
    }, 300)
    return () => { active = false; window.clearTimeout(timer); controller.abort() }
  }, [term, userId, revision])

  return (
    <div className="my-4">
      <h1 className="mb-4">Search</h1>
      <Form onSubmit={(event) => event.preventDefault()} className="mb-4">
        <Form.Group controlId="site-search-query">
          <Form.Label>Search saved entries</Form.Label>
          <Form.Control value={query} onChange={(event) => {
            const value = event.target.value
            if (value.trim() !== term) { setCompleted(null); setShown(50) }
            const next = new URLSearchParams(params)
            if (value) next.set('q', value)
            else next.delete('q')
            setParams(next, { replace: true })
          }} />
        </Form.Group>
      </Form>
      {loading && <Spinner animation="border" role="status"><span className="visually-hidden">Searching...</span></Spinner>}
      {current && current.errors.length > 0 && <Alert variant="danger" role="alert">
        Some areas could not be searched; results are incomplete.
        <ul>{current.errors.map((error) => <li key={error}>{error}</li>)}</ul>
        <Button size="sm" variant="outline-danger" onClick={() => setRevision((value) => value + 1)}>Retry</Button>
      </Alert>}
      {term && current && <>
        <p role="status">{current.results.length} {current.results.length === 1 ? 'result' : 'results'} for “{term}”{current.errors.length > 0 ? ' (incomplete)' : ''}.</p>
        <ListGroup>
          {current.results.slice(0, shown).map((result) => (
            <ListGroup.Item key={result.key}>
              <div className="small text-secondary">{result.area} · {result.kind}</div>
              <strong className="text-break">{result.title}</strong>
              <div className="text-break" style={{ whiteSpace: 'pre-wrap' }}>{result.excerpt}</div>
              <Link to={result.href}>{result.direct ? 'Open entry' : 'Open page'}</Link>
            </ListGroup.Item>
          ))}
        </ListGroup>
        {shown < current.results.length && <Button className="mt-3" variant="outline-secondary" onClick={() => setShown((value) => value + 50)}>
          Show more
        </Button>}
      </>}
    </div>
  )
}
