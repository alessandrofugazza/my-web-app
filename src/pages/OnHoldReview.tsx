import { useEffect, useState } from 'react'
import Alert from 'react-bootstrap/Alert'
import Badge from 'react-bootstrap/Badge'
import Button from 'react-bootstrap/Button'
import Card from 'react-bootstrap/Card'
import ListGroup from 'react-bootstrap/ListGroup'
import Spinner from 'react-bootstrap/Spinner'
import { Link } from 'react-router-dom'
import { useAuth } from '../AuthContext'
import { CommentBlock } from '../components/CommentText'
import { supabase } from '../supabase'
import { loadOnHoldGroups } from './onHoldData'
import type { OnHoldGroup } from './onHoldData'

function OnHoldReviewForUser({ userId }: { userId: string }) {
  const [version, setVersion] = useState(0)
  const [loadedVersion, setLoadedVersion] = useState<number | null>(null)
  const [groups, setGroups] = useState<OnHoldGroup[]>([])
  const [error, setError] = useState<string | null>(null)
  const loading = version !== loadedVersion

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const result = await loadOnHoldGroups(supabase, userId)
        if (active) { setGroups(result); setError(null) }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : String(reason))
      }
      if (active) setLoadedVersion(version)
    }
    void load()
    return () => { active = false }
  }, [userId, version])

  const total = groups.reduce((count, group) => count + group.entries.length, 0)
  return (
    <div className="mx-auto my-4" style={{ maxWidth: '48rem' }}>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h1 className="h3 mb-0">Review all on-hold entries</h1>
        <Button size="sm" variant="outline-secondary" disabled={loading} onClick={() => setVersion((value) => value + 1)}>
          Refresh
        </Button>
      </div>
      <p className="text-secondary">Entries are grouped by section. Open an entry to make changes; this page is read-only.</p>
      <p><Link to="/">Back to plan</Link></p>
      {loading ? <Spinner animation="border" role="status"><span className="visually-hidden">Loading on-hold entries...</span></Spinner>
        : error ? <Alert variant="danger" role="alert">Could not load on-hold entries: {error}</Alert>
        : total === 0 ? <p role="status">No entries are on hold.</p>
        : <>
          <p role="status">{total} {total === 1 ? 'entry' : 'entries'} on hold.</p>
          {groups.map((group) => <Card as="section" className="mb-4 border-secondary" key={group.label}>
            <Card.Header><h2 className="h5 mb-0">{group.label} <Badge bg="secondary">{group.entries.length}</Badge></h2></Card.Header>
            <ListGroup variant="flush">
              {group.entries.map((entry) => <ListGroup.Item key={entry.id}>
                <h3 className="h6 text-break"><Link to={entry.href}>{entry.title}</Link></h3>
                {entry.topicName && <p className="mb-1">Topic: {entry.topicName}</p>}
                {entry.priority != null && <p className="mb-1">Priority: {entry.priority}</p>}
                {entry.relevance != null && <p className="mb-1">Relevance: {entry.relevance}</p>}
                {entry.isPriority && <p className="mb-1">Marked as priority</p>}
                {entry.completed != null && <p className="mb-1">Status: {entry.completed ? 'Done' : 'Not done'}</p>}
                {entry.category && <p className="mb-1">Category: {entry.category}</p>}
                {entry.tags.length > 0 && <p className="mb-1">Tags: {entry.tags.join(', ')}</p>}
                {entry.comment && <CommentBlock text={entry.comment} />}
                {entry.holdComment && <CommentBlock text={entry.holdComment} label="Reason for hold" />}
                {entry.link && <p className="mb-1 text-break">Link: <a href={entry.link} target="_blank" rel="noopener noreferrer">{entry.link}</a></p>}
              </ListGroup.Item>)}
            </ListGroup>
          </Card>)}
        </>}
    </div>
  )
}

export default function OnHoldReview() {
  const { session } = useAuth()
  return session ? <OnHoldReviewForUser key={session.user.id} userId={session.user.id} /> : null
}
