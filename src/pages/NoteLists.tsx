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

interface NoteList {
  id: string
  title: string
  description: string | null
  created_at: string
}

interface NoteListItem {
  id: string
  list_id: string
  title: string
  is_marked: boolean
  comment: string | null
  created_at: string
}

const listColumns = 'id, title, description, created_at'
const itemColumns = 'id, list_id, title, is_marked, comment, created_at'

async function loadRows<T>(table: 'note_lists' | 'note_list_items', columns: string, userId: string) {
  const rows: T[] = []
  while (true) {
    const { data, error, count } = await supabase.from(table)
      .select(columns, { count: 'exact' }).eq('user_id', userId)
      .order('created_at', { ascending: true }).order('id', { ascending: true })
      .range(rows.length, rows.length + 999).overrideTypes<T[], { merge: false }>()
    if (error || count === null || (data.length === 0 && rows.length < count)) {
      return { rows: null, error: error?.message ?? 'Could not retrieve all list data.' }
    }
    rows.push(...data)
    if (rows.length >= count) return { rows, error: null }
  }
}

export default function NoteLists({ userId, onDirtyChange, onBusyChange, onSuccess, onStatusChange }: {
  userId: string
  onDirtyChange: (dirty: boolean) => void
  onBusyChange: (busy: boolean) => void
  onSuccess: (message: string) => void
  onStatusChange: (count: number | null, hasError: boolean) => void
}) {
  const [lists, setLists] = useState<NoteList[]>([])
  const [items, setItems] = useState<NoteListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [editingList, setEditingList] = useState<NoteList | null>(null)
  const [editListTitle, setEditListTitle] = useState('')
  const [editListDescription, setEditListDescription] = useState('')
  const [addingItemTo, setAddingItemTo] = useState<string | null>(null)
  const [itemTitle, setItemTitle] = useState('')
  const [itemComment, setItemComment] = useState('')
  const [editingItem, setEditingItem] = useState<NoteListItem | null>(null)
  const [editItemTitle, setEditItemTitle] = useState('')
  const [editItemComment, setEditItemComment] = useState('')
  const [pendingDelete, setPendingDelete] = useState<{ type: 'list'; row: NoteList } | { type: 'item'; row: NoteListItem } | null>(null)

  const dirty = title.length > 0 || description.length > 0
    || (!!editingList && (editListTitle !== editingList.title || editListDescription !== (editingList.description ?? '')))
    || (addingItemTo !== null && (itemTitle.length > 0 || itemComment.length > 0))
    || (!!editingItem && (editItemTitle !== editingItem.title || editItemComment !== (editingItem.comment ?? '')))

  useEffect(() => { onDirtyChange(dirty) }, [dirty, onDirtyChange])
  useEffect(() => { onBusyChange(saving) }, [saving, onBusyChange])

  useEffect(() => {
    let active = true
    async function load() {
      const [listResult, itemResult] = await Promise.all([
        loadRows<NoteList>('note_lists', listColumns, userId),
        loadRows<NoteListItem>('note_list_items', itemColumns, userId),
      ])
      if (!active) return
      if (listResult.rows === null || itemResult.rows === null) {
        setLoadError(`Could not load lists: ${listResult.error ?? itemResult.error}`)
      } else {
        setLists(listResult.rows)
        setItems(itemResult.rows)
        setLoadError(null)
      }
      setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [userId])

  useEffect(() => { onStatusChange(loading || loadError ? null : lists.length, !!loadError) },
    [loading, loadError, lists.length, onStatusChange])

  async function addList(event: FormEvent) {
    event.preventDefault()
    const trimmedTitle = title.trim()
    if (!trimmedTitle) { setError('Enter a list title.'); return }
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await supabase.from('note_lists')
      .insert({ user_id: userId, title: trimmedTitle, description: description.trim() || null })
      .select(listColumns).single().overrideTypes<NoteList, { merge: false }>()
    if (saveError) setError(`Could not add list: ${saveError.message}`)
    else {
      setLists((current) => [...current, data])
      setTitle('')
      setDescription('')
      onSuccess('List added.')
    }
    setSaving(false)
  }

  async function saveList(event: FormEvent) {
    event.preventDefault()
    if (!editingList) return
    const trimmedTitle = editListTitle.trim()
    if (!trimmedTitle) { setError('Enter a list title.'); return }
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await supabase.from('note_lists')
      .update({ title: trimmedTitle, description: editListDescription.trim() || null })
      .eq('id', editingList.id).eq('user_id', userId).select(listColumns)
      .maybeSingle().overrideTypes<NoteList | null, { merge: false }>()
    if (saveError) setError(`Could not save list: ${saveError.message}`)
    else if (!data) setError('This list changed or was removed elsewhere. Reload the page before trying again.')
    else {
      setLists((current) => current.map((list) => list.id === data.id ? data : list))
      setEditingList(null)
      onSuccess('List saved.')
    }
    setSaving(false)
  }

  async function addItem(event: FormEvent) {
    event.preventDefault()
    if (!addingItemTo) return
    const trimmedTitle = itemTitle.trim()
    if (!trimmedTitle) { setError('Enter a list item.'); return }
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await supabase.from('note_list_items')
      .insert({ user_id: userId, list_id: addingItemTo, title: trimmedTitle, comment: itemComment.trim() || null })
      .select(itemColumns).single().overrideTypes<NoteListItem, { merge: false }>()
    if (saveError) setError(`Could not add item: ${saveError.message}`)
    else {
      setItems((current) => [...current, data])
      setItemTitle('')
      setItemComment('')
      setAddingItemTo(null)
      onSuccess('List item added.')
    }
    setSaving(false)
  }

  async function saveItem(event: FormEvent) {
    event.preventDefault()
    if (!editingItem) return
    const trimmedTitle = editItemTitle.trim()
    if (!trimmedTitle) { setError('Enter a list item.'); return }
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await supabase.from('note_list_items')
      .update({ title: trimmedTitle, comment: editItemComment.trim() || null })
      .eq('id', editingItem.id).eq('user_id', userId).select(itemColumns)
      .maybeSingle().overrideTypes<NoteListItem | null, { merge: false }>()
    if (saveError) setError(`Could not save item: ${saveError.message}`)
    else if (!data) setError('This item changed or was removed elsewhere. Reload the page before trying again.')
    else {
      setItems((current) => current.map((item) => item.id === data.id ? data : item))
      setEditingItem(null)
      onSuccess('List item saved.')
    }
    setSaving(false)
  }

  async function toggleItem(item: NoteListItem) {
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await supabase.from('note_list_items')
      .update({ is_marked: !item.is_marked }).eq('id', item.id).eq('user_id', userId)
      .select(itemColumns).maybeSingle().overrideTypes<NoteListItem | null, { merge: false }>()
    if (saveError) setError(`Could not update item: ${saveError.message}`)
    else if (!data) setError('This item changed or was removed elsewhere. Reload the page before trying again.')
    else setItems((current) => current.map((row) => row.id === data.id ? data : row))
    setSaving(false)
  }

  async function deleteEntry() {
    if (!pendingDelete) return
    setSaving(true)
    setError(null)
    const table = pendingDelete.type === 'list' ? 'note_lists' : 'note_list_items'
    const id = pendingDelete.row.id
    const { data, error: deleteError } = await supabase.from(table).delete()
      .eq('id', id).eq('user_id', userId).select('id').maybeSingle()
    if (deleteError) setError(`Could not delete ${pendingDelete.type}: ${deleteError.message}`)
    else if (!data) setError(`This ${pendingDelete.type} changed or was removed elsewhere. Reload the page before trying again.`)
    else if (pendingDelete.type === 'list') {
      setLists((current) => current.filter((list) => list.id !== id))
      setItems((current) => current.filter((item) => item.list_id !== id))
      setPendingDelete(null)
      onSuccess('List deleted.')
    } else {
      setItems((current) => current.filter((item) => item.id !== id))
      setPendingDelete(null)
      onSuccess('List item deleted.')
    }
    setSaving(false)
  }

  const loadingContent = loading && <Card.Body><Spinner animation="border" size="sm" role="status"><span className="visually-hidden">Loading lists...</span></Spinner></Card.Body>
  return (
    <Card className="shadow-sm border-secondary mb-4">
      <Card.Header><h2 className="h5 mb-0">Lists</h2></Card.Header>
      {loadingContent}
      {loadError && <Card.Body><Alert variant="danger" className="mb-0">{loadError} Reload the page to try again.</Alert></Card.Body>}
      {!loading && !loadError && (
        <Card.Body>
          {error && !pendingDelete && <Alert variant="danger" dismissible onClose={() => setError(null)}>{error}</Alert>}
          <Form onSubmit={(event) => void addList(event)} className="mb-4">
            <Form.Group controlId="new-note-list-title" className="mb-2">
              <Form.Label>New list</Form.Label>
              <Form.Control value={title} maxLength={200} disabled={saving} onChange={(event) => setTitle(event.target.value)} placeholder="List title" required />
            </Form.Group>
            <Form.Group controlId="new-note-list-description" className="mb-2">
              <Form.Label>Description <span className="text-secondary">(optional)</span></Form.Label>
              <CommentInput value={description} maxLength={2000} disabled={saving} onChange={setDescription} aria-label="List description" />
            </Form.Group>
            <Button type="submit" disabled={saving}>Add list</Button>
          </Form>
          {lists.length === 0 ? <p className="text-secondary mb-0">No lists yet.</p> : (
            <div className="d-flex flex-column gap-3">
              {lists.map((list) => {
                const listItems = items.filter((item) => item.list_id === list.id)
                return (
                  <Card key={list.id} className="border-secondary">
                    <Card.Header className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                      <div>
                        <h3 className="h5 mb-0">{list.title}</h3>
                        <span className="small text-secondary">{listItems.length} {listItems.length === 1 ? 'item' : 'items'}</span>
                      </div>
                      <div className="d-flex gap-2">
                        <Button size="sm" variant="outline-primary" disabled={saving || editingList !== null || editingItem !== null}
                          onClick={() => { setError(null); setEditingList(list); setEditListTitle(list.title); setEditListDescription(list.description ?? '') }}>Edit list</Button>
                        <Button size="sm" variant="outline-danger" disabled={saving || editingList !== null || editingItem !== null}
                          onClick={() => { setError(null); setPendingDelete({ type: 'list', row: list }) }}>Delete list</Button>
                      </div>
                    </Card.Header>
                    <Card.Body>
                      {editingList?.id === list.id ? (
                        <Form onSubmit={(event) => void saveList(event)} className="mb-3">
                          <Form.Group controlId={`edit-list-title-${list.id}`} className="mb-2">
                            <Form.Label>List title</Form.Label>
                            <Form.Control value={editListTitle} maxLength={200} disabled={saving} onChange={(event) => setEditListTitle(event.target.value)} required />
                          </Form.Group>
                          <Form.Group controlId={`edit-list-description-${list.id}`} className="mb-2">
                            <Form.Label>Description <span className="text-secondary">(optional)</span></Form.Label>
                            <CommentInput value={editListDescription} maxLength={2000} disabled={saving} onChange={setEditListDescription} aria-label="List description" />
                          </Form.Group>
                          <div className="d-flex gap-2">
                            <Button size="sm" type="submit" disabled={saving}>Save list</Button>
                            <Button size="sm" type="button" variant="outline-secondary" disabled={saving} onClick={() => setEditingList(null)}>Cancel</Button>
                          </div>
                        </Form>
                      ) : list.description && (
                        <div className="mb-3 text-break" style={{ whiteSpace: 'pre-wrap' }}><CommentText text={list.description} /></div>
                      )}
                      {listItems.length > 0 && (
                        <ListGroup className="mb-3">
                          {listItems.map((item) => (
                            <ListGroup.Item key={item.id}>
                              {editingItem?.id === item.id ? (
                                <Form onSubmit={(event) => void saveItem(event)}>
                                  <Form.Group controlId={`edit-list-item-title-${item.id}`} className="mb-2">
                                    <Form.Label>Item</Form.Label>
                                    <Form.Control value={editItemTitle} maxLength={500} disabled={saving} onChange={(event) => setEditItemTitle(event.target.value)} required />
                                  </Form.Group>
                                  <Form.Group controlId={`edit-list-item-comment-${item.id}`} className="mb-2">
                                    <Form.Label>Comment <span className="text-secondary">(optional)</span></Form.Label>
                                    <CommentInput value={editItemComment} maxLength={2000} disabled={saving} onChange={setEditItemComment} aria-label="List item comment" />
                                  </Form.Group>
                                  <div className="d-flex gap-2">
                                    <Button size="sm" type="submit" disabled={saving}>Save item</Button>
                                    <Button size="sm" type="button" variant="outline-secondary" disabled={saving} onClick={() => setEditingItem(null)}>Cancel</Button>
                                  </div>
                                </Form>
                              ) : (
                                <div className="d-flex flex-wrap justify-content-between align-items-start gap-2">
                                  <div className="d-flex align-items-start gap-2">
                                    <Form.Check type="checkbox" className="mt-1" id={`mark-list-item-${item.id}`}
                                      label={<span className={item.is_marked ? 'text-decoration-line-through text-secondary' : ''}><CommentText text={item.title} /></span>}
                                      checked={item.is_marked} disabled={saving || editingList !== null || editingItem !== null}
                                      onChange={() => void toggleItem(item)} />
                                    {item.comment && <div className="ms-2"><CommentBlock label="Comment" text={item.comment} /></div>}
                                  </div>
                                  <div className="d-flex gap-2">
                                    <Button size="sm" variant="outline-primary" disabled={saving || editingList !== null || editingItem !== null}
                                      onClick={() => { setError(null); setEditingItem(item); setEditItemTitle(item.title); setEditItemComment(item.comment ?? '') }}>Edit</Button>
                                    <Button size="sm" variant="outline-danger" disabled={saving || editingList !== null || editingItem !== null}
                                      onClick={() => { setError(null); setPendingDelete({ type: 'item', row: item }) }}>Delete</Button>
                                  </div>
                                </div>
                              )}
                            </ListGroup.Item>
                          ))}
                        </ListGroup>
                      )}
                      {addingItemTo === list.id ? (
                        <Form onSubmit={(event) => void addItem(event)}>
                          <Form.Group controlId={`new-list-item-title-${list.id}`} className="mb-2">
                            <Form.Label>New item</Form.Label>
                            <Form.Control value={itemTitle} maxLength={500} disabled={saving} onChange={(event) => setItemTitle(event.target.value)} required />
                          </Form.Group>
                          <Form.Group controlId={`new-list-item-comment-${list.id}`} className="mb-2">
                            <Form.Label>Comment <span className="text-secondary">(optional)</span></Form.Label>
                            <CommentInput value={itemComment} maxLength={2000} disabled={saving} onChange={setItemComment} aria-label="List item comment" />
                          </Form.Group>
                          <div className="d-flex gap-2">
                            <Button size="sm" type="submit" disabled={saving}>Add item</Button>
                            <Button size="sm" type="button" variant="outline-secondary" disabled={saving} onClick={() => { setAddingItemTo(null); setItemTitle(''); setItemComment('') }}>Cancel</Button>
                          </div>
                        </Form>
                      ) : (
                        <Button size="sm" variant="outline-primary" disabled={saving || editingList !== null || editingItem !== null}
                          onClick={() => { setError(null); setAddingItemTo(list.id) }}>Add item</Button>
                      )}
                    </Card.Body>
                  </Card>
                )
              })}
            </div>
          )}
        </Card.Body>
      )}
      <ConfirmDeleteModal show={pendingDelete !== null}
        message={pendingDelete?.type === 'list'
          ? `Delete "${pendingDelete.row.title}" and all its items permanently?`
          : `Delete "${pendingDelete?.row.title ?? 'this item'}" permanently?`}
        error={error} busy={saving} onCancel={() => { setPendingDelete(null); setError(null) }} onConfirm={() => void deleteEntry()} />
    </Card>
  )
}
