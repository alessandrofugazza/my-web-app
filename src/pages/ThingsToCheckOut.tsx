import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import Alert from 'react-bootstrap/Alert'
import Badge from 'react-bootstrap/Badge'
import Button from 'react-bootstrap/Button'
import Card from 'react-bootstrap/Card'
import Collapse from 'react-bootstrap/Collapse'
import Form from 'react-bootstrap/Form'
import ListGroup from 'react-bootstrap/ListGroup'
import Spinner from 'react-bootstrap/Spinner'
import ConfirmDeleteModal from '../components/ConfirmDeleteModal'
import CommentInput from '../components/CommentInput'
import { CommentBlock } from '../components/CommentText'
import { supabase } from '../supabase'
import { checkOutValues, emptyCheckOutFields } from './checkOutFields'
import type { CheckOutFields } from './checkOutFields'

interface Category { id: string; name: string }
interface Entry {
  id: string
  title: string
  category_id: string | null
  priority: number | null
  comment: string | null
  link: string | null
  on_hold: boolean
  revision: string
  created_at: string
}

const entryColumns = 'id, title, category_id, priority, comment, link, on_hold, revision, created_at'

function entryFields(entry: Entry): CheckOutFields {
  return {
    title: entry.title, categoryId: entry.category_id ?? '', priority: entry.priority?.toString() ?? '',
    comment: entry.comment ?? '', link: entry.link ?? '', onHold: entry.on_hold,
  }
}

function sortedCategories(categories: Category[]) {
  return [...categories].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.id.localeCompare(b.id))
}

async function loadRows<T>(table: string, columns: string, userId: string, order: string[]) {
  const rows: T[] = []
  while (true) {
    let query = supabase.from(table).select(columns, { count: 'exact' }).eq('user_id', userId)
    for (const column of order) query = query.order(column)
    const { data, error, count } = await query.range(rows.length, rows.length + 999).overrideTypes<T[], { merge: false }>()
    if (error || count === null || (data.length === 0 && rows.length < count)) {
      return { rows: null, error: error?.message ?? 'Could not retrieve all entries.' }
    }
    rows.push(...data)
    if (rows.length >= count) return { rows, error: null }
  }
}

function EntryFields({ id, fields, categories, disabled, onChange, onManageCategories }: {
  id: string
  fields: CheckOutFields
  categories: Category[]
  disabled: boolean
  onChange: (fields: CheckOutFields) => void
  onManageCategories: () => void
}) {
  return (
    <>
      <Form.Group controlId={`${id}-title`}>
        <Form.Label>Title</Form.Label>
        <Form.Control value={fields.title} maxLength={200} required disabled={disabled}
          onChange={(event) => onChange({ ...fields, title: event.target.value })} />
      </Form.Group>
      <Form.Group controlId={`${id}-category`} className="mt-2">
        <Form.Label>Category (optional)</Form.Label>
        <Form.Select value={fields.categoryId} disabled={disabled}
          onChange={(event) => onChange({ ...fields, categoryId: event.target.value })}>
          <option value="">No category</option>
          {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
        </Form.Select>
        <Button type="button" size="sm" variant="link" className="px-0" disabled={disabled} onClick={onManageCategories}>
          Create or manage categories
        </Button>
      </Form.Group>
      <Form.Group controlId={`${id}-priority`} className="mt-2">
        <Form.Label>Priority (optional)</Form.Label>
        <Form.Select value={fields.priority} disabled={disabled}
          onChange={(event) => onChange({ ...fields, priority: event.target.value })}>
          <option value="">Not set</option>
          {[1, 2, 3, 4, 5].map((priority) => <option key={priority} value={priority}>{priority}</option>)}
        </Form.Select>
      </Form.Group>
      <Form.Group controlId={`${id}-comment`} className="mt-2">
        <Form.Label>Comment or details (optional)</Form.Label>
        <CommentInput maxLength={2000} value={fields.comment} disabled={disabled}
          onChange={(comment) => onChange({ ...fields, comment })} />
      </Form.Group>
      <Form.Group controlId={`${id}-link`} className="mt-2">
        <Form.Label>Link (optional)</Form.Label>
        <Form.Control type="url" maxLength={2048} value={fields.link} disabled={disabled}
          onChange={(event) => onChange({ ...fields, link: event.target.value })} />
      </Form.Group>
      <Form.Check id={`${id}-hold`} type="switch" className="mt-2" label="On hold" checked={fields.onHold}
        disabled={disabled} onChange={(event) => onChange({ ...fields, onHold: event.target.checked })} />
    </>
  )
}

export default function ThingsToCheckOut({ userId, onDirtyChange, onBusyChange, onSuccess, onLoadErrorChange }: {
  userId: string
  onDirtyChange: (dirty: boolean) => void
  onBusyChange: (busy: boolean) => void
  onSuccess: (message: string) => void
  onLoadErrorChange: (error: string | null) => void
}) {
  const [categoriesOpen, setCategoriesOpen] = useState(false)
  const [categoryTarget, setCategoryTarget] = useState<'new' | 'edit'>('new')
  const [categories, setCategories] = useState<Category[]>([])
  const [entries, setEntries] = useState<Entry[]>([])
  const [draft, setDraft] = useState<CheckOutFields>(emptyCheckOutFields)
  const [editing, setEditing] = useState<Entry | null>(null)
  const [edit, setEdit] = useState<CheckOutFields>(emptyCheckOutFields)
  const [categoryDraft, setCategoryDraft] = useState('')
  const [editingCategory, setEditingCategory] = useState<Category | null>(null)
  const [categoryName, setCategoryName] = useState('')
  const [pendingDelete, setPendingDelete] = useState<{ kind: 'entry'; entry: Entry } | { kind: 'category'; category: Category } | null>(null)
  const [revision, setRevision] = useState(0)
  const [loadedRevision, setLoadedRevision] = useState<number | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const loading = loadedRevision !== revision
  const dirty = JSON.stringify(draft) !== JSON.stringify(emptyCheckOutFields) || categoryDraft.length > 0
    || (editing !== null && JSON.stringify(edit) !== JSON.stringify(entryFields(editing)))
    || (editingCategory !== null && categoryName !== editingCategory.name)

  useEffect(() => { onDirtyChange(dirty) }, [dirty, onDirtyChange])
  useEffect(() => { onBusyChange(saving) }, [saving, onBusyChange])
  useEffect(() => { onLoadErrorChange(loadError) }, [loadError, onLoadErrorChange])

  useEffect(() => {
    let active = true
    async function load() {
      const [categoryResult, entryResult] = await Promise.all([
        loadRows<Category>('note_check_categories', 'id, name', userId, ['id']),
        loadRows<Entry>('note_check_entries', entryColumns, userId, ['created_at', 'id']),
      ])
      if (!active) return
      if (!categoryResult.rows || !entryResult.rows) {
        setLoadError(`Could not load things to check out: ${categoryResult.error ?? entryResult.error}`)
      } else if (entryResult.rows.some((entry) => entry.category_id !== null
        && !categoryResult.rows.some((category) => category.id === entry.category_id))) {
        setLoadError('Categories changed while loading. Try again.')
      } else {
        setCategories(sortedCategories(categoryResult.rows))
        setEntries(entryResult.rows.reverse())
        setLoadError(null)
      }
      setLoadedRevision(revision)
    }
    void load()
    return () => { active = false }
  }, [userId, revision])

  async function saveCategory(event: FormEvent, category?: Category) {
    event.preventDefault()
    const name = (category ? categoryName : categoryDraft).trim()
    if (!name || name.length > 200) { setError('Enter a category name of up to 200 characters.'); return }
    setSaving(true)
    setError(null)
    const result = category
      ? await supabase.from('note_check_categories').update({ name })
        .eq('user_id', userId).eq('id', category.id).eq('name', category.name)
        .select('id, name').maybeSingle().overrideTypes<Category | null, { merge: false }>()
      : await supabase.from('note_check_categories').insert({ user_id: userId, name })
        .select('id, name').single().overrideTypes<Category, { merge: false }>()
    if (result.error) setError(`Could not save category: ${result.error.code === '23505' ? 'A category with this name already exists.' : result.error.message}`)
    else if (!result.data) setError('This category changed or was removed elsewhere. Reload the page before trying again.')
    else {
      const saved = result.data
      setCategories((current) => sortedCategories(category
        ? current.map((item) => item.id === category.id ? saved : item) : [...current, saved]))
      if (category) setEditingCategory(null)
      else {
        setCategoryDraft('')
        if (categoryTarget === 'edit' && editing) setEdit((current) => ({ ...current, categoryId: saved.id }))
        else setDraft((current) => ({ ...current, categoryId: saved.id }))
      }
      onSuccess(category ? 'Category updated.' : 'Category added.')
    }
    setSaving(false)
  }

  async function saveEntry(event: FormEvent, fields: CheckOutFields, entry?: Entry) {
    event.preventDefault()
    const validated = checkOutValues(fields, categories.map(({ id }) => id))
    if (validated.error) { setError(validated.error); return }
    setSaving(true)
    setError(null)
    const result = entry
      ? await supabase.from('note_check_entries').update(validated.values)
        .eq('user_id', userId).eq('id', entry.id).eq('revision', entry.revision)
        .select(entryColumns).maybeSingle().overrideTypes<Entry | null, { merge: false }>()
      : await supabase.from('note_check_entries').insert({ ...validated.values, user_id: userId })
        .select(entryColumns).single().overrideTypes<Entry, { merge: false }>()
    if (result.error) setError(`Could not save entry: ${result.error.message}`)
    else if (!result.data) setError('This entry changed or was removed elsewhere. Reload the page before trying again.')
    else {
      const saved = result.data
      setEntries((current) => entry ? current.map((item) => item.id === entry.id ? saved : item) : [saved, ...current])
      if (entry) setEditing(null)
      else setDraft(emptyCheckOutFields)
      onSuccess(entry ? 'Entry updated.' : 'Entry added.')
    }
    setSaving(false)
  }

  async function toggleHold(entry: Entry) {
    setSaving(true)
    setError(null)
    const result = await supabase.from('note_check_entries').update({ on_hold: !entry.on_hold })
      .eq('user_id', userId).eq('id', entry.id).eq('revision', entry.revision)
      .select(entryColumns).maybeSingle().overrideTypes<Entry | null, { merge: false }>()
    if (result.error) setError(`Could not update entry: ${result.error.message}`)
    else if (!result.data) setError('This entry changed or was removed elsewhere. Reload the page before trying again.')
    else {
      const saved = result.data
      setEntries((current) => current.map((item) => item.id === entry.id ? saved : item))
      onSuccess('Entry updated.')
    }
    setSaving(false)
  }

  async function remove() {
    if (!pendingDelete) return
    setSaving(true)
    setError(null)
    if (pendingDelete.kind === 'entry') {
      const entry = pendingDelete.entry
      const result = await supabase.from('note_check_entries').delete()
        .eq('user_id', userId).eq('id', entry.id).eq('revision', entry.revision).select('id').maybeSingle()
      if (result.error) setError(`Could not delete entry: ${result.error.message}`)
      else if (!result.data) setError('This entry changed or was removed elsewhere. Reload the page before trying again.')
      else {
        setEntries((current) => current.filter((item) => item.id !== entry.id))
        setPendingDelete(null)
        onSuccess('Entry deleted.')
      }
    } else {
      const category = pendingDelete.category
      const result = await supabase.from('note_check_categories').delete()
        .eq('user_id', userId).eq('id', category.id).eq('name', category.name).select('id').maybeSingle()
      if (result.error) setError(result.error.code === '23503'
        ? 'This category is assigned to an entry. Remove all assignments before deleting it.'
        : `Could not delete category: ${result.error.message}`)
      else if (!result.data) setError('This category changed or was removed elsewhere. Reload the page before trying again.')
      else {
        setCategories((current) => current.filter((item) => item.id !== category.id))
        setDraft((current) => current.categoryId === category.id ? { ...current, categoryId: '' } : current)
        setEdit((current) => current.categoryId === category.id ? { ...current, categoryId: '' } : current)
        setPendingDelete(null)
        onSuccess('Category deleted.')
      }
    }
    setSaving(false)
  }

  return (
    <Card className="shadow-sm border-secondary mb-4">
      <Card.Header>
        <h2 className="h5 mb-0">Things to check out</h2>
      </Card.Header>
          <Card.Body>
            {loading ? <Spinner animation="border" role="status"><span className="visually-hidden">Loading things to check out...</span></Spinner>
              : loadError ? <Alert variant="danger">{loadError} <Button size="sm" variant="outline-danger"
                onClick={() => setRevision((current) => current + 1)}>Retry</Button></Alert> : (
                <>
                  {error && !pendingDelete && <Alert variant="danger" dismissible onClose={() => setError(null)}>{error}</Alert>}
                  <Button type="button" size="sm" variant="outline-secondary" className="mb-3"
                    aria-expanded={categoriesOpen} aria-controls="check-out-categories"
                    onClick={() => setCategoriesOpen(!categoriesOpen)}>
                    {categoriesOpen ? 'Hide categories' : 'Manage categories'}
                  </Button>
                  <Collapse in={categoriesOpen}>
                    <div id="check-out-categories">
                      <h3 className="h6">Categories</h3>
                      <Form onSubmit={(event) => void saveCategory(event)} className="mb-3">
                        <Form.Group controlId="new-check-out-category-name">
                          <Form.Label>New category</Form.Label>
                          <Form.Control value={categoryDraft} maxLength={200} disabled={saving}
                            onChange={(event) => setCategoryDraft(event.target.value)} />
                        </Form.Group>
                        <Button type="submit" size="sm" className="mt-2" disabled={saving}>Add category</Button>
                        <Form.Text className="d-block">New categories are selected for {categoryTarget === 'edit' && editing ? 'the entry being edited' : 'the new entry'}.</Form.Text>
                      </Form>
                      {categories.length === 0 ? <p className="text-secondary">No categories yet.</p> : (
                        <ListGroup className="mb-3">
                          {categories.map((category) => (
                            <ListGroup.Item key={category.id}>
                              {editingCategory?.id === category.id ? (
                                <Form onSubmit={(event) => void saveCategory(event, category)}>
                                  <Form.Group controlId={`edit-check-out-category-${category.id}`}>
                                    <Form.Label>Category name</Form.Label>
                                    <Form.Control value={categoryName} maxLength={200} disabled={saving}
                                      onChange={(event) => setCategoryName(event.target.value)} />
                                  </Form.Group>
                                  <div className="d-flex gap-2 mt-2">
                                    <Button type="submit" size="sm" disabled={saving}>Save</Button>
                                    <Button type="button" size="sm" variant="outline-secondary" disabled={saving}
                                      onClick={() => { setEditingCategory(null); setError(null) }}>Cancel</Button>
                                  </div>
                                </Form>
                              ) : (
                                <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                                  <span className="text-break">{category.name}</span>
                                  <div className="d-flex gap-2">
                                    <Button size="sm" variant="outline-primary" disabled={saving || editingCategory !== null}
                                      aria-label={`Edit category: ${category.name}`}
                                      onClick={() => { setEditingCategory(category); setCategoryName(category.name); setError(null) }}>Edit</Button>
                                    <Button size="sm" variant="outline-danger" disabled={saving || editingCategory !== null}
                                      aria-label={`Delete category: ${category.name}`}
                                      onClick={() => { setError(null); setPendingDelete({ kind: 'category', category }) }}>Delete</Button>
                                  </div>
                                </div>
                              )}
                            </ListGroup.Item>
                          ))}
                        </ListGroup>
                      )}
                    </div>
                  </Collapse>
                  <Form onSubmit={(event) => void saveEntry(event, draft)} className="mb-3">
                    <h3 className="h6">Add an entry</h3>
                    <EntryFields id="new-check-out" fields={draft} categories={categories} disabled={saving}
                      onChange={setDraft} onManageCategories={() => { setCategoryTarget('new'); setCategoriesOpen(true) }} />
                    <Button type="submit" className="mt-2" disabled={saving}>Add entry</Button>
                  </Form>
                  {entries.length === 0 ? <p className="text-secondary mb-0">Nothing to check out yet.</p> : (
                    <ListGroup>
                      {entries.map((entry) => (
                        <ListGroup.Item key={entry.id}>
                          {editing?.id === entry.id ? (
                            <Form onSubmit={(event) => void saveEntry(event, edit, entry)}>
                              <EntryFields id={`edit-check-out-${entry.id}`} fields={edit} categories={categories}
                                disabled={saving} onChange={setEdit} onManageCategories={() => { setCategoryTarget('edit'); setCategoriesOpen(true) }} />
                              <div className="d-flex gap-2 mt-2">
                                <Button type="submit" size="sm" disabled={saving}>Save</Button>
                                <Button type="button" size="sm" variant="outline-secondary" disabled={saving}
                                  onClick={() => { setEditing(null); setError(null) }}>Cancel</Button>
                              </div>
                            </Form>
                          ) : (
                            <>
                              <strong className="text-break">{entry.title}</strong>
                              {entry.on_hold && <Badge bg="secondary" className="ms-2">On hold</Badge>}
                              {entry.category_id !== null && <div>Category: {categories.find((category) => category.id === entry.category_id)?.name ?? 'Unavailable category'}</div>}
                              {entry.priority !== null && <div>Priority: {entry.priority}/5</div>}
                              {entry.comment && <CommentBlock label="Details" text={entry.comment} />}
                              {entry.link && <div className="text-break">Link: <a href={entry.link} target="_blank" rel="noopener noreferrer">{entry.link}</a></div>}
                              <div className="d-flex gap-2 mt-2">
                                <Button size="sm" variant="outline-secondary" disabled={saving || editing !== null}
                                  aria-label={`${entry.on_hold ? 'Remove hold' : 'Put on hold'}: ${entry.title}`}
                                  onClick={() => void toggleHold(entry)}>{entry.on_hold ? 'Remove hold' : 'Put on hold'}</Button>
                                <Button size="sm" variant="outline-primary" disabled={saving || editing !== null}
                                  aria-label={`Edit entry: ${entry.title}`}
                                  onClick={() => { setEditing(entry); setEdit(entryFields(entry)); setCategoryTarget('edit'); setError(null) }}>Edit</Button>
                                <Button size="sm" variant="outline-danger" disabled={saving || editing !== null}
                                  aria-label={`Delete entry: ${entry.title}`}
                                  onClick={() => { setError(null); setPendingDelete({ kind: 'entry', entry }) }}>Delete</Button>
                              </div>
                            </>
                          )}
                        </ListGroup.Item>
                      ))}
                    </ListGroup>
                  )}
                </>
              )}
          </Card.Body>
      <ConfirmDeleteModal show={pendingDelete !== null}
        message={pendingDelete?.kind === 'category'
          ? `Delete category "${pendingDelete.category.name}"? Categories assigned to entries cannot be deleted.`
          : `Permanently delete "${pendingDelete?.entry.title ?? ''}"?`}
        error={error} busy={saving} onCancel={() => { setPendingDelete(null); setError(null) }} onConfirm={() => void remove()} />
    </Card>
  )
}
