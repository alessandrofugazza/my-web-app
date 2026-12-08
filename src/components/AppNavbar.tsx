import { useState } from 'react'
import Button from 'react-bootstrap/Button'
import Container from 'react-bootstrap/Container'
import Form from 'react-bootstrap/Form'
import Nav from 'react-bootstrap/Nav'
import Navbar from 'react-bootstrap/Navbar'
import NavDropdown from 'react-bootstrap/NavDropdown'
import { NavLink, useLocation } from 'react-router-dom'

function SettingsLink({ onClick }: { onClick: () => void }) {
  return (
    <Nav.Link as={NavLink} to="/settings" aria-label="Settings" title="Settings" onClick={onClick} className="app-navbar-settings">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <circle cx="12" cy="12" r="7" />
        <circle cx="12" cy="12" r="2" />
        <path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" />
      </svg>
    </Nav.Link>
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
          <Form role="search" action="/search" method="get" className="app-navbar-search my-2 my-lg-0">
            <Button type="submit" variant="link" aria-label="Search">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <circle cx="10.5" cy="10.5" r="7" />
                <path d="m16 16 5 5" />
              </svg>
            </Button>
            <Form.Control type="search" name="q" aria-label="Search the website" placeholder="Search..." />
          </Form>
          <Nav className="justify-content-end d-none d-lg-flex"><SettingsLink onClick={() => setExpanded(false)} /></Nav>
        </Navbar.Collapse>
      </Container>
    </Navbar>
  )
}

export default AppNavbar
