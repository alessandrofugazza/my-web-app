import { useEffect, useState } from 'react'
import Alert from 'react-bootstrap/Alert'
import Badge from 'react-bootstrap/Badge'
import Button from 'react-bootstrap/Button'
import Card from 'react-bootstrap/Card'
import ListGroup from 'react-bootstrap/ListGroup'
import Spinner from 'react-bootstrap/Spinner'
import { Link } from 'react-router-dom'
import { supabase } from '../supabase'

interface DailyRow {
  label: string
  href: string
  detail: string | null
}

interface NextEntry {
  id: string
  title: string
}

const lifeTodoSections = [
  { label: 'Priorities', section: 'priorities' },
  { label: 'Effort', section: 'effort' },
  { label: 'Menial', section: 'menial' },
  { label: 'No hurry', section: 'no hurry' },
]

const entrySections = [
  { label: 'Training', table: 'life_training', section: 'training', param: 'training' },
  { label: 'Decisions', table: 'life_decisions', section: 'decisions', param: 'decision' },
  { label: 'Think through', table: 'life_think_through', section: 'think-through', param: 'think' },
  { label: 'Explore', table: 'life_explore', section: 'explore', param: 'explore' },
  { label: 'Proposals', table: 'life_proposals', section: 'proposals', param: 'proposal' },
  { label: 'Practical projects', table: 'life_practical_projects', section: 'practical-projects', param: 'project' },
]

async function countRemainingTasks(userId: string, listType: 'regular' | 'daily') {
  const { count, error } = await supabase.from('todo_tasks').select('id', { count: 'exact', head: true })
    .eq('user_id', userId).eq('list_type', listType).neq('status', 'done')
  if (error || count === null) throw new Error(error?.message ?? 'Could not count tasks.')
  return count
}

// Picks the next entry: lowest priority rating first, unrated last, oldest first on ties.
async function nextEntry(userId: string, table: string, lifeTodoSection?: string) {
  let query = supabase.from(table).select('id, title').eq('user_id', userId).eq('on_hold', false)
  if (lifeTodoSection) query = query.eq('section', lifeTodoSection).eq('completed', false)
  const { data, error } = await query
    .order('priority', { ascending: true, nullsFirst: false }).order('created_at').order('id')
    .limit(1).overrideTypes<NextEntry[], { merge: false }>()
  if (error) throw new Error(error.message)
  return data[0] ?? null
}

function taskCountRow(label: string, list: 'regular' | 'daily', count: number): DailyRow {
  return {
    label, href: `/todo?list=${list}`,
    detail: count === 0 ? null : `${count} task${count === 1 ? '' : 's'} left`,
  }
}

export default function DailyChecklist({ userId }: { userId: string }) {
  const [rows, setRows] = useState<DailyRow[]>([])
  const [loadedVersion, setLoadedVersion] = useState<number | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  const loading = loadedVersion !== version

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const [regular, daily, checkOut, ...picks] = await Promise.all([
          countRemainingTasks(userId, 'regular'),
          countRemainingTasks(userId, 'daily'),
          nextEntry(userId, 'note_check_entries'),
          ...lifeTodoSections.map(({ section }) => nextEntry(userId, 'life_todos', section)),
          ...entrySections.map(({ table }) => nextEntry(userId, table)),
        ])
        if (!active) return
        const lifeTodoRows = lifeTodoSections.map(({ label, section }, index): DailyRow => {
          const entry = picks[index]
          return {
            label,
            href: `/life?${new URLSearchParams(entry ? { section, action: entry.id } : { section })}`,
            detail: entry?.title ?? null,
          }
        })
        const entryRows = entrySections.map(({ label, section, param }, index): DailyRow => {
          const entry = picks[lifeTodoSections.length + index]
          return {
            label,
            href: `/life?${new URLSearchParams(entry ? { section, [param]: entry.id } : { section })}`,
            detail: entry?.title ?? null,
          }
        })
        setRows([
          taskCountRow('Ongoing tasks', 'regular', regular),
          taskCountRow('Daily tasks', 'daily', daily),
          ...lifeTodoRows,
          ...entryRows,
          { label: 'Things to check out', href: '/life?section=check-out', detail: checkOut?.title ?? null },
        ])
        setLoadError(null)
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : 'Could not load the dailies.')
      }
      if (active) setLoadedVersion(version)
    }
    void load()
    return () => { active = false }
  }, [userId, version])

  return (
    <Card className="mx-auto mt-4 shadow-sm border-secondary" style={{ maxWidth: '40rem' }}>
      <Card.Header><h2 className="h5 mb-0">Dailies</h2></Card.Header>
      <Card.Body>
        <p className="text-secondary">Clear both task lists, then complete the next entry of each section.</p>
        {loadError ? <Alert variant="danger" role="alert">Could not load the dailies: {loadError}{' '}
          <Button size="sm" variant="outline-danger" onClick={() => setVersion((current) => current + 1)}>Retry</Button>
        </Alert> : loading
          ? <Spinner animation="border" role="status"><span className="visually-hidden">Loading dailies...</span></Spinner>
          : <ListGroup>
            {rows.map((row) => (
              <ListGroup.Item key={row.label} className="d-flex justify-content-between align-items-center flex-wrap gap-2">
                <Link to={row.href}>{row.label}</Link>
                {row.detail === null
                  ? <Badge bg="success">Done</Badge>
                  : <span className="text-break text-end">{row.detail}</span>}
              </ListGroup.Item>
            ))}
          </ListGroup>}
      </Card.Body>
    </Card>
  )
}
