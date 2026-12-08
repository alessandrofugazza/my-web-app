import { useState } from 'react'
import Alert from 'react-bootstrap/Alert'
import Button from 'react-bootstrap/Button'
import Form from 'react-bootstrap/Form'
import ListGroup from 'react-bootstrap/ListGroup'
import Spinner from 'react-bootstrap/Spinner'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../AuthContext'
import { useSiteSearch } from './useSiteSearch'

export default function SiteSearch() {
  const { session } = useAuth()
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const [shown, setShown] = useState(50)
  const [includeLinks, setIncludeLinks] = useState(false)
  const { term, current, loading, reset, retry } = useSiteSearch(query, session?.user.id, includeLinks)

  return (
    <div className="my-4">
      <h1 className="mb-4">Search</h1>
      <Form onSubmit={(event) => event.preventDefault()} className="mb-4">
        <Form.Group controlId="site-search-query">
          <Form.Label>Search saved entries</Form.Label>
          <Form.Control value={query} onChange={(event) => {
            const value = event.target.value
            if (value.trim() !== term) { reset(); setShown(50) }
            const next = new URLSearchParams(params)
            if (value) next.set('q', value)
            else next.delete('q')
            setParams(next, { replace: true })
          }} />
        </Form.Group>
        <details className="mt-3">
          <summary>Advanced settings</summary>
          <Form.Check className="mt-2" id="site-search-include-links" label="Include links"
            checked={includeLinks} onChange={(event) => {
              reset()
              setShown(50)
              setIncludeLinks(event.target.checked)
            }} />
        </details>
      </Form>
      {loading && <Spinner animation="border" role="status"><span className="visually-hidden">Searching...</span></Spinner>}
      {current && current.errors.length > 0 && <Alert variant="danger" role="alert">
        Some areas could not be searched; results are incomplete.
        <ul>{current.errors.map((error) => <li key={error}>{error}</li>)}</ul>
        <Button size="sm" variant="outline-danger" onClick={retry}>Retry</Button>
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
