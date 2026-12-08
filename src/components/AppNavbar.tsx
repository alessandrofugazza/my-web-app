import { useEffect, useRef, useState } from 'react'
import Button from 'react-bootstrap/Button'
import Container from 'react-bootstrap/Container'
import Form from 'react-bootstrap/Form'
import Nav from 'react-bootstrap/Nav'
import Navbar from 'react-bootstrap/Navbar'
import NavDropdown from 'react-bootstrap/NavDropdown'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../AuthContext'
import { useSiteSearch } from '../pages/useSiteSearch'

function NavbarSearch({ onNavigate }: { onNavigate: () => void }) {
  const { session } = useAuth()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const searchArea = useRef<HTMLDivElement>(null)
  const { term, current, loading, reset, retry } = useSiteSearch(open ? query : '', session?.user.id)
  const visible = open && !!term
  const searchHref = `/search?${new URLSearchParams({ q: term })}`

  useEffect(() => {
    if (!open) return
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !searchArea.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [open])

  return (
    <div ref={searchArea} className="app-navbar-search-area my-2 my-lg-0"
      onBlur={(event) => {
        if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
      onKeyDown={(event) => { if (event.key === 'Escape') setOpen(false) }}>
      <Form role="search" action="/search" method="get" className="app-navbar-search">
        <Button type="submit" variant="link" aria-label="Search">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="7" />
            <path d="m16 16 5 5" />
          </svg>
        </Button>
        <Form.Control type="search" name="q" aria-label="Search the website" placeholder="Search..."
          aria-controls={visible ? 'navbar-search-results' : undefined} value={query}
          onFocus={() => { reset(); setOpen(true) }}
          onClick={() => { if (!open) { reset(); setOpen(true) } }}
          onChange={(event) => {
            if (event.target.value.trim() !== query.trim()) reset()
            setQuery(event.target.value)
            setOpen(true)
          }} />
      </Form>
      {visible && <section id="navbar-search-results" className="app-navbar-search-results" aria-label="Search suggestions">
        {!session ? <p className="p-3 mb-0">Sign in to search saved entries.</p>
          : loading ? <p className="p-3 mb-0" role="status">Searching...</p>
          : current && <>
            <p className="small text-body-secondary px-3 pt-2 mb-1" role="status">
              {current.results.length} {current.results.length === 1 ? 'result' : 'results'}
              {current.errors.length > 0 && ' (incomplete)'}
            </p>
            {current.errors.length > 0 && <div className="px-3 py-2 text-danger" role="alert">
              Some areas could not be searched.
              <ul className="small mb-2">{current.errors.map((error) => <li key={error}>{error}</li>)}</ul>
              <Button type="button" size="sm" variant="outline-danger" onClick={retry}>Retry</Button>
            </div>}
            <ul className="list-unstyled mb-0">
              {current.results.slice(0, 8).map((result) => <li key={result.key}>
                <Link className="app-navbar-search-result" to={result.href}
                  onClick={(event) => { if (!event.defaultPrevented) { setOpen(false); onNavigate() } }}>
                  <span className="small text-body-secondary">{result.area} · {result.kind}</span>
                  <strong className="text-break">{result.title}</strong>
                  <span className="small text-break">{result.excerpt}</span>
                </Link>
              </li>)}
            </ul>
            <Link className="app-navbar-search-result border-top" to={searchHref}
              onClick={(event) => { if (!event.defaultPrevented) { setOpen(false); onNavigate() } }}>
              Open full search
            </Link>
          </>}
      </section>}
    </div>
  )
}

function SettingsLink({ onClick }: { onClick: () => void }) {
  const { session, loading } = useAuth()
  const status = loading ? 'Checking sign-in' : session ? 'Signed in' : 'Signed out'
  return (
    <div className="d-flex align-items-center gap-1">
      <span className={`small text-nowrap ${session && !loading ? 'text-success-emphasis' : 'text-body-secondary'}`} role="status">{status}</span>
      <Nav.Link as={NavLink} to="/settings" aria-label="Settings" title="Settings" onClick={onClick} className="app-navbar-settings">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="7" />
          <circle cx="12" cy="12" r="2" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" />
        </svg>
      </Nav.Link>
    </div>
  )
}

function AppNavbar() {
  const [expanded, setExpanded] = useState(false)
  const { pathname } = useLocation()

  return (
    <Navbar expand="lg" expanded={expanded} onToggle={setExpanded} onSelect={() => setExpanded(false)}
      className="app-navbar mb-4">
      <Container fluid>
        <Navbar.Brand as={NavLink} to="/" className="d-lg-none" onClick={() => setExpanded(false)}>My Web App</Navbar.Brand>
        <div className="d-flex align-items-center gap-2 d-lg-none">
          <SettingsLink onClick={() => setExpanded(false)} />
          <Navbar.Toggle aria-controls="main-navbar" aria-expanded={expanded} />
        </div>
        <Navbar.Collapse id="main-navbar">
          <Nav className="align-items-lg-center">
            <Navbar.Brand as={NavLink} to="/" className="d-none d-lg-inline" onClick={() => setExpanded(false)}>
              My Web App
            </Navbar.Brand>
            <Nav.Link as={NavLink} to="/" end eventKey="home">Home</Nav.Link>
            <NavDropdown title="Organization" id="organization-menu"
              active={['/todo', '/note-keeping', '/life', '/warehouse'].includes(pathname)}>
              <NavDropdown.Item as={NavLink} to="/todo" eventKey="todo">To-do</NavDropdown.Item>
              <NavDropdown.Item as={NavLink} to="/note-keeping" eventKey="notebook">Notebook</NavDropdown.Item>
              <NavDropdown.Item as={NavLink} to="/life" eventKey="life">Life</NavDropdown.Item>
              <NavDropdown.Item as={NavLink} to="/warehouse" eventKey="warehouse">Warehouse</NavDropdown.Item>
            </NavDropdown>
            <NavDropdown title="Extra" id="extra-menu"
              active={['/bg-music', '/books', '/smoking-recovery', '/extension-data'].includes(pathname)}>
              <NavDropdown.Item as={NavLink} to="/bg-music" eventKey="music">Background Music</NavDropdown.Item>
              <NavDropdown.Item as={NavLink} to="/books" eventKey="books">Books</NavDropdown.Item>
              <NavDropdown.Item as={NavLink} to="/smoking-recovery" eventKey="recovery">Recovery</NavDropdown.Item>
              <NavDropdown.Item as={NavLink} to="/extension-data" eventKey="extension">Extension Data</NavDropdown.Item>
            </NavDropdown>
          </Nav>
          <NavbarSearch onNavigate={() => setExpanded(false)} />
          <Nav className="justify-content-end d-none d-lg-flex"><SettingsLink onClick={() => setExpanded(false)} /></Nav>
        </Navbar.Collapse>
      </Container>
    </Navbar>
  )
}

export default AppNavbar
