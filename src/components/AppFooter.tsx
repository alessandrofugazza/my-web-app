import Container from 'react-bootstrap/Container'
import { Link } from 'react-router-dom'

export default function AppFooter() {
  return (
    <footer className="bg-body-tertiary mt-auto py-3">
      <Container>
        <Link to="/site-map">Site map</Link>
      </Container>
    </footer>
  )
}
