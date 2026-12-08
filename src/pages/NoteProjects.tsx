import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import Alert from 'react-bootstrap/Alert'
import Button from 'react-bootstrap/Button'
import Card from 'react-bootstrap/Card'
import Form from 'react-bootstrap/Form'
import ListGroup from 'react-bootstrap/ListGroup'
import Spinner from 'react-bootstrap/Spinner'
import CommentInput from '../components/CommentInput'
import CommentText, { CommentBlock } from '../components/CommentText'
import ConfirmDeleteModal from '../components/ConfirmDeleteModal'
import { supabase } from '../supabase'

const projectSections = [
  { id: 'ideas', label: 'Ideas' },
  { id: 'features', label: 'Features to implement' },
  { id: 'improvements', label: 'Improvements to be made' },
  { id: 'checks', label: 'Things to check' },
  { id: 'polish', label: 'Things to polish' },
  { id: 'questions', label: 'Questions' },
] as const

type ProjectSection = typeof projectSections[number]['id']

interface NoteProject {
  id: string
  title: string
  description: string | null
  created_at: string
}

interface ProjectEntry {
  id: string
  project_id: string
  section: ProjectSection
  title: string
  comment: string | null
  priority: number | null
  created_at: string
}

const projectColumns = 'id, title, description, created_at'
const entryColumns = 'id, project_id, section, title, comment, priority, created_at'

async function loadProjectRows<T>(table: 'note_projects' | 'note_project_entries', columns: string, userId: string) {
  const rows: T[] = []
  while (true) {
    const { data, error, count } = await supabase.from(table)
      .select(columns, { count: 'exact' }).eq('user_id', userId)
      .order('created_at', { ascending: true }).order('id', { ascending: true })
      .range(rows.length, rows.length + 999).overrideTypes<T[], { merge: false }>()
    if (error || count === null || (data.length === 0 && rows.length < count)) {
      return { rows: null, error: error?.message ?? 'Could not retrieve all project data.' }
    }
    rows.push(...data)
    if (rows.length >= count) return { rows, error: null }
  }
}

function PrioritySlider({ id, value, disabled, onChange }: {
  id: string
  value: string
  disabled: boolean
  onChange: (value: string) => void
}) {
  return (
    <Form.Group controlId={id}>
      <div className="d-flex justify-content-between align-items-center gap-2">
        <Form.Label>Priority: {value || 'Not set'}</Form.Label>
        <Button type="button" variant="link" size="sm" disabled={disabled || value === ''}
          onClick={() => onChange('')} aria-label="Clear priority">Clear</Button>
      </div>
      <Form.Range min={1} max={5} step={1} value={value || '1'} disabled={disabled}
        aria-valuetext={value || 'Not set'}
        onPointerDown={(event) => {
          if (value === '' && event.button === 0) onChange(event.currentTarget.value)
        }}
        onKeyDown={(event) => {
          if (value === '' && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(event.key)) {
            onChange(event.currentTarget.value)
          }
        }}
        onChange={(event) => onChange(event.target.value)} />
    </Form.Group>
  )
}

export default function NoteProjects({ userId, onDirtyChange, onBusyChange, onSuccess, onStatusChange }: {
  userId: string
  onDirtyChange: (dirty: boolean) => void
  onBusyChange: (busy: boolean) => void
  onSuccess: (message: string) => void
  onStatusChange: (count: number | null, hasError: boolean) => void
}) {
  const [projects, setProjects] = useState<NoteProject[]>([])
  const [entries, setEntries] = useState<ProjectEntry[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null)
  const [activeSections, setActiveSections] = useState<Record<string, ProjectSection>>({})
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [editingProject, setEditingProject] = useState<NoteProject | null>(null)
  const [editProjectTitle, setEditProjectTitle] = useState('')
  const [editProjectDescription, setEditProjectDescription] = useState('')
  const [addingEntry, setAddingEntry] = useState<{ projectId: string; section: ProjectSection } | null>(null)
  const [entryTitle, setEntryTitle] = useState('')
  const [entryComment, setEntryComment] = useState('')
  const [entryPriority, setEntryPriority] = useState('')
  const [editingEntry, setEditingEntry] = useState<ProjectEntry | null>(null)
  const [editEntryTitle, setEditEntryTitle] = useState('')
  const [editEntryComment, setEditEntryComment] = useState('')
  const [editEntryPriority, setEditEntryPriority] = useState('')
  const [pendingDelete, setPendingDelete] = useState<
    { type: 'project'; row: NoteProject } | { type: 'entry'; row: ProjectEntry } | null
  >(null)

  const dirty = title.length > 0 || description.length > 0
    || (!!editingProject && (editProjectTitle !== editingProject.title
      || editProjectDescription !== (editingProject.description ?? '')))
    || (addingEntry !== null && (entryTitle.length > 0 || entryComment.length > 0 || entryPriority.length > 0))
    || (!!editingEntry && (editEntryTitle !== editingEntry.title
      || editEntryComment !== (editingEntry.comment ?? '')
      || editEntryPriority !== (editingEntry.priority?.toString() ?? '')))

  useEffect(() => { onDirtyChange(dirty) }, [dirty, onDirtyChange])
  useEffect(() => { onBusyChange(saving) }, [saving, onBusyChange])

  useEffect(() => {
    let active = true
    async function load() {
      const [projectResult, entryResult] = await Promise.all([
        loadProjectRows<NoteProject>('note_projects', projectColumns, userId),
        loadProjectRows<ProjectEntry>('note_project_entries', entryColumns, userId),
      ])
      if (!active) return
      if (projectResult.rows === null || entryResult.rows === null) {
        setLoadError(`Could not load projects: ${projectResult.error ?? entryResult.error}`)
      } else {
        setProjects(projectResult.rows)
        setSelectedProjectId((current) => current && projectResult.rows.some(({ id }) => id === current)
          ? current : projectResult.rows[0]?.id ?? null)
        setEntries(entryResult.rows)
        setLoadError(null)
      }
      setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [userId])

  useEffect(() => { onStatusChange(loading || loadError ? null : projects.length, !!loadError) },
    [loading, loadError, projects.length, onStatusChange])

  async function addProject(event: FormEvent) {
    event.preventDefault()
    const trimmedTitle = title.trim()
    if (!trimmedTitle) { setError('Enter a project title.'); return }
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await supabase.from('note_projects')
      .insert({ user_id: userId, title: trimmedTitle, description: description.trim() || null })
      .select(projectColumns).single().overrideTypes<NoteProject, { merge: false }>()
    if (saveError) setError(`Could not add project: ${saveError.message}`)
    else {
      setProjects((current) => [...current, data])
      setSelectedProjectId((current) => current ?? data.id)
      setTitle('')
      setDescription('')
      onSuccess('Project added.')
    }
    setSaving(false)
  }

  async function saveProject(event: FormEvent) {
    event.preventDefault()
    if (!editingProject) return
    const trimmedTitle = editProjectTitle.trim()
    if (!trimmedTitle) { setError('Enter a project title.'); return }
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await supabase.from('note_projects')
      .update({ title: trimmedTitle, description: editProjectDescription.trim() || null })
      .eq('id', editingProject.id).eq('user_id', userId).select(projectColumns)
      .maybeSingle().overrideTypes<NoteProject | null, { merge: false }>()
    if (saveError) setError(`Could not save project: ${saveError.message}`)
    else if (!data) setError('This project changed or was removed elsewhere. Reload the page before trying again.')
    else {
      setProjects((current) => current.map((project) => project.id === data.id ? data : project))
      setEditingProject(null)
      onSuccess('Project saved.')
    }
    setSaving(false)
  }

  async function addEntry(event: FormEvent) {
    event.preventDefault()
    if (!addingEntry) return
    const trimmedTitle = entryTitle.trim()
    if (!trimmedTitle) { setError('Enter an entry title.'); return }
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await supabase.from('note_project_entries')
      .insert({
        user_id: userId,
        project_id: addingEntry.projectId,
        section: addingEntry.section,
        title: trimmedTitle,
        comment: entryComment.trim() || null,
        priority: entryPriority ? Number(entryPriority) : null,
      }).select(entryColumns).single().overrideTypes<ProjectEntry, { merge: false }>()
    if (saveError) setError(`Could not add entry: ${saveError.message}`)
    else {
      setEntries((current) => [...current, data])
      setEntryTitle('')
      setEntryComment('')
      setEntryPriority('')
      setAddingEntry(null)
      onSuccess('Project entry added.')
    }
    setSaving(false)
  }

  async function saveEntry(event: FormEvent) {
    event.preventDefault()
    if (!editingEntry) return
    const trimmedTitle = editEntryTitle.trim()
    if (!trimmedTitle) { setError('Enter an entry title.'); return }
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await supabase.from('note_project_entries')
      .update({
        title: trimmedTitle,
        comment: editEntryComment.trim() || null,
        priority: editEntryPriority ? Number(editEntryPriority) : null,
      })
      .eq('id', editingEntry.id).eq('user_id', userId).select(entryColumns)
      .maybeSingle().overrideTypes<ProjectEntry | null, { merge: false }>()
    if (saveError) setError(`Could not save entry: ${saveError.message}`)
    else if (!data) setError('This entry changed or was removed elsewhere. Reload the page before trying again.')
    else {
      setEntries((current) => current.map((entry) => entry.id === data.id ? data : entry))
      setEditingEntry(null)
      onSuccess('Project entry saved.')
    }
    setSaving(false)
  }

  async function deleteEntry() {
    if (!pendingDelete) return
    setSaving(true)
    setError(null)
    const table = pendingDelete.type === 'project' ? 'note_projects' : 'note_project_entries'
    const id = pendingDelete.row.id
    const { data, error: deleteError } = await supabase.from(table).delete()
      .eq('id', id).eq('user_id', userId).select('id').maybeSingle()
    if (deleteError) setError(`Could not delete ${pendingDelete.type}: ${deleteError.message}`)
    else if (!data) setError(`This ${pendingDelete.type} changed or was removed elsewhere. Reload the page before trying again.`)
    else if (pendingDelete.type === 'project') {
      const remainingProjects = projects.filter((project) => project.id !== id)
      setProjects(remainingProjects)
      if (selectedProjectId === id) setSelectedProjectId(remainingProjects[0]?.id ?? null)
      setEntries((current) => current.filter((entry) => entry.project_id !== id))
      if (addingEntry?.projectId === id) {
        setAddingEntry(null)
        setEntryTitle('')
        setEntryComment('')
        setEntryPriority('')
      }
      setPendingDelete(null)
      onSuccess('Project deleted.')
    } else {
      setEntries((current) => current.filter((entry) => entry.id !== id))
      setPendingDelete(null)
      onSuccess('Project entry deleted.')
    }
    setSaving(false)
  }

  return (
    <Card className="shadow-sm border-secondary mb-4">
      <Card.Header><h2 className="h5 mb-0">Projects</h2></Card.Header>
      {loading && <Card.Body><Spinner animation="border" size="sm" role="status"><span className="visually-hidden">Loading projects...</span></Spinner></Card.Body>}
      {loadError && <Card.Body><Alert variant="danger" className="mb-0">{loadError} Reload the page to try again.</Alert></Card.Body>}
      {!loading && !loadError && (
        <Card.Body>
          {error && !pendingDelete && <Alert variant="danger" dismissible onClose={() => setError(null)}>{error}</Alert>}
          <Form onSubmit={(event) => void addProject(event)} className="mb-4">
            <Form.Group controlId="new-note-project-title" className="mb-2">
              <Form.Label>New project</Form.Label>
              <Form.Control value={title} maxLength={200} disabled={saving}
                onChange={(event) => setTitle(event.target.value)} placeholder="Project title" required />
            </Form.Group>
            <Form.Group controlId="new-note-project-description" className="mb-2">
              <Form.Label>Description <span className="text-secondary">(optional)</span></Form.Label>
              <CommentInput value={description} maxLength={2000} disabled={saving}
                onChange={setDescription} aria-label="Project description" />
            </Form.Group>
            <Button type="submit" disabled={saving}>Add project</Button>
          </Form>
          {projects.length === 0 ? <p className="text-secondary mb-0">No projects yet.</p> : (
            <>
              <div className="row g-2 mb-4" role="group" aria-label="Select a project">
                {projects.map((project) => {
                  const selected = project.id === selectedProjectId
                  return (
                    <div className="col-6 col-md-4 col-lg-3" key={project.id}>
                      <Button type="button" className="project-selector-button"
                        variant={selected ? 'primary' : 'outline-secondary'}
                        aria-pressed={selected}
                        disabled={saving || (!selected && (editingProject !== null || editingEntry !== null || addingEntry !== null))}
                        onClick={() => setSelectedProjectId(project.id)}>
                        <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none"
                          stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M3 6h7l2 2h9v12H3z M3 6V4h8l2 2" />
                        </svg>
                        <span>{project.title}</span>
                      </Button>
                    </div>
                  )
                })}
              </div>
              <div className="d-flex flex-column gap-3">
              {projects.filter((project) => project.id === selectedProjectId).map((project) => {
                const activeSection = activeSections[project.id] ?? 'ideas'
                const sectionEntries = entries.filter((entry) =>
                  entry.project_id === project.id && entry.section === activeSection)
                  .sort((left, right) => (left.priority ?? 6) - (right.priority ?? 6)
                    || left.created_at.localeCompare(right.created_at) || left.id.localeCompare(right.id))
                return (
                  <Card key={project.id} className="border-secondary">
                    <Card.Header className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                      <div>
                        <h3 className="h5 mb-0">{project.title}</h3>
                        <span className="small text-secondary">
                          {entries.filter((entry) => entry.project_id === project.id).length} entries
                        </span>
                      </div>
                      <div className="d-flex gap-2">
                        <Button size="sm" variant="outline-primary" disabled={saving || editingProject !== null || editingEntry !== null}
                          onClick={() => {
                            setError(null)
                            setEditingProject(project)
                            setEditProjectTitle(project.title)
                            setEditProjectDescription(project.description ?? '')
                          }}>Edit project</Button>
                        <Button size="sm" variant="outline-danger" disabled={saving || editingProject !== null || editingEntry !== null}
                          onClick={() => { setError(null); setPendingDelete({ type: 'project', row: project }) }}>Delete project</Button>
                      </div>
                    </Card.Header>
                    <Card.Body>
                      {editingProject?.id === project.id ? (
                        <Form onSubmit={(event) => void saveProject(event)} className="mb-3">
                          <Form.Group controlId={`edit-project-title-${project.id}`} className="mb-2">
                            <Form.Label>Project title</Form.Label>
                            <Form.Control value={editProjectTitle} maxLength={200} disabled={saving}
                              onChange={(event) => setEditProjectTitle(event.target.value)} required />
                          </Form.Group>
                          <Form.Group controlId={`edit-project-description-${project.id}`} className="mb-2">
                            <Form.Label>Description <span className="text-secondary">(optional)</span></Form.Label>
                            <CommentInput value={editProjectDescription} maxLength={2000} disabled={saving}
                              onChange={setEditProjectDescription} aria-label="Project description" />
                          </Form.Group>
                          <div className="d-flex gap-2">
                            <Button size="sm" type="submit" disabled={saving}>Save project</Button>
                            <Button size="sm" type="button" variant="outline-secondary" disabled={saving}
                              onClick={() => setEditingProject(null)}>Cancel</Button>
                          </div>
                        </Form>
                      ) : project.description && (
                        <div className="mb-3 text-break" style={{ whiteSpace: 'pre-wrap' }}>
                          <CommentText text={project.description} />
                        </div>
                      )}
                      <nav className="d-flex flex-wrap gap-2 mb-3" aria-label={`${project.title} subsections`}>
                        {projectSections.map(({ id, label }) => {
                          const count = entries.filter((entry) => entry.project_id === project.id && entry.section === id).length
                          return (
                            <Button key={id} size="sm" type="button" variant={activeSection === id ? 'primary' : 'outline-secondary'}
                              aria-pressed={activeSection === id} disabled={saving || editingProject !== null || editingEntry !== null}
                              onClick={() => setActiveSections((current) => ({ ...current, [project.id]: id }))}>
                              {label}{count > 0 ? ` (${count})` : ''}
                            </Button>
                          )
                        })}
                      </nav>
                      <section aria-label={projectSections.find(({ id }) => id === activeSection)?.label}>
                        <h4 className="h6">{projectSections.find(({ id }) => id === activeSection)?.label}</h4>
                        {sectionEntries.length === 0 ? <p className="text-secondary">No entries yet.</p> : (
                          <ListGroup className="mb-3">
                            {sectionEntries.map((entry) => (
                              <ListGroup.Item key={entry.id}>
                                {editingEntry?.id === entry.id ? (
                                  <Form onSubmit={(event) => void saveEntry(event)}>
                                    <Form.Group controlId={`edit-project-entry-title-${entry.id}`} className="mb-2">
                                      <Form.Label>Entry title</Form.Label>
                                      <Form.Control value={editEntryTitle} maxLength={500} disabled={saving}
                                        onChange={(event) => setEditEntryTitle(event.target.value)} required />
                                    </Form.Group>
                                    <Form.Group controlId={`edit-project-entry-comment-${entry.id}`} className="mb-2">
                                      <Form.Label>Comment <span className="text-secondary">(optional)</span></Form.Label>
                                      <CommentInput value={editEntryComment} maxLength={2000} disabled={saving}
                                        onChange={setEditEntryComment} aria-label="Project entry comment" />
                                    </Form.Group>
                                    <PrioritySlider id={`edit-project-entry-priority-${entry.id}`} value={editEntryPriority}
                                      disabled={saving} onChange={setEditEntryPriority} />
                                    <div className="d-flex gap-2">
                                      <Button size="sm" type="submit" disabled={saving}>Save entry</Button>
                                      <Button size="sm" type="button" variant="outline-secondary" disabled={saving}
                                        onClick={() => setEditingEntry(null)}>Cancel</Button>
                                    </div>
                                  </Form>
                                ) : (
                                  <div className="d-flex flex-wrap justify-content-between align-items-start gap-2">
                                    <div className="text-break">
                                      <div><CommentText text={entry.title} /></div>
                                      {entry.comment && <CommentBlock label="Comment" text={entry.comment} />}
                                      {entry.priority !== null && <div className="small text-secondary mt-1">Priority: {entry.priority}/5</div>}
                                    </div>
                                    <div className="d-flex gap-2">
                                      <Button size="sm" variant="outline-primary" disabled={saving || editingProject !== null || editingEntry !== null}
                                        onClick={() => {
                                          setError(null)
                                          setEditingEntry(entry)
                                          setEditEntryTitle(entry.title)
                                          setEditEntryComment(entry.comment ?? '')
                                          setEditEntryPriority(entry.priority?.toString() ?? '')
                                        }}>Edit</Button>
                                      <Button size="sm" variant="outline-danger" disabled={saving || editingProject !== null || editingEntry !== null}
                                        onClick={() => { setError(null); setPendingDelete({ type: 'entry', row: entry }) }}>Delete</Button>
                                    </div>
                                  </div>
                                )}
                              </ListGroup.Item>
                            ))}
                          </ListGroup>
                        )}
                        {addingEntry?.projectId === project.id && addingEntry.section === activeSection ? (
                          <Form onSubmit={(event) => void addEntry(event)}>
                            <Form.Group controlId={`new-project-entry-title-${project.id}`} className="mb-2">
                              <Form.Label>New entry</Form.Label>
                              <Form.Control value={entryTitle} maxLength={500} disabled={saving}
                                onChange={(event) => setEntryTitle(event.target.value)} required />
                            </Form.Group>
                            <Form.Group controlId={`new-project-entry-comment-${project.id}`} className="mb-2">
                              <Form.Label>Comment <span className="text-secondary">(optional)</span></Form.Label>
                              <CommentInput value={entryComment} maxLength={2000} disabled={saving}
                                onChange={setEntryComment} aria-label="Project entry comment" />
                            </Form.Group>
                            <PrioritySlider id={`new-project-entry-priority-${project.id}`} value={entryPriority}
                              disabled={saving} onChange={setEntryPriority} />
                            <div className="d-flex gap-2">
                              <Button size="sm" type="submit" disabled={saving}>Add entry</Button>
                              <Button size="sm" type="button" variant="outline-secondary" disabled={saving}
                                onClick={() => { setAddingEntry(null); setEntryTitle(''); setEntryComment(''); setEntryPriority('') }}>Cancel</Button>
                            </div>
                          </Form>
                        ) : (
                          <Button size="sm" variant="outline-primary" disabled={saving || editingProject !== null || editingEntry !== null}
                            onClick={() => {
                              setError(null)
                              setAddingEntry({ projectId: project.id, section: activeSection })
                              setEntryTitle('')
                              setEntryComment('')
                              setEntryPriority('')
                            }}>Add entry</Button>
                        )}
                      </section>
                    </Card.Body>
                  </Card>
                )
              })}
              </div>
            </>
          )}
        </Card.Body>
      )}
      <ConfirmDeleteModal show={pendingDelete !== null}
        message={pendingDelete?.type === 'project'
          ? `Delete "${pendingDelete.row.title}" and all its entries permanently?`
          : `Delete "${pendingDelete?.row.title ?? 'this entry'}" permanently?`}
        error={error} busy={saving} onCancel={() => { setPendingDelete(null); setError(null) }} onConfirm={() => void deleteEntry()} />
    </Card>
  )
}
