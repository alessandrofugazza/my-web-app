import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import Alert from 'react-bootstrap/Alert'
import Button from 'react-bootstrap/Button'
import Card from 'react-bootstrap/Card'
import Form from 'react-bootstrap/Form'
import InputGroup from 'react-bootstrap/InputGroup'
import Spinner from 'react-bootstrap/Spinner'
import { supabase } from '../supabase'
import { classificationChanged, parseTopicClassification } from './classificationData'
import type { TopicClassification as Classification } from './classificationData'
import type { LabelKind, useTopicLabels } from './useTopicLabels'

export default function TopicClassification({ topicId, labels, onDirtyChange, onBusyChange, onSuccess }: {
  topicId: string
  labels: ReturnType<typeof useTopicLabels>
  onDirtyChange: (dirty: boolean) => void
  onBusyChange: (busy: boolean) => void
  onSuccess: (message: string) => void
}) {
  const [saved, setSaved] = useState<Classification | null>(null)
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const [tagIds, setTagIds] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [creating, setCreating] = useState(false)
  const [newLabels, setNewLabels] = useState<Record<LabelKind, string>>({ category: '', tag: '' })
  const [creationError, setCreationError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const assignmentDirty = saved !== null && classificationChanged(saved, categoryId, tagIds)
  const dirty = assignmentDirty || Object.values(newLabels).some((name) => name.length > 0)
  useEffect(() => { onDirtyChange(dirty) }, [dirty, onDirtyChange])
  useEffect(() => { onBusyChange(saving || creating) }, [saving, creating, onBusyChange])

  useEffect(() => {
    let active = true
    async function load() {
      const { data, error: loadError } = await supabase.rpc('website_get_topic_classification', { p_topic_id: topicId })
      if (!active) return
      if (loadError) setError(`Could not load topic category and tags: ${loadError.message}`)
      else {
        try {
          const classification = parseTopicClassification(data)
          setSaved(classification)
          setCategoryId(classification.categoryId)
          setTagIds(classification.tagIds)
        } catch (reason) {
          setError(reason instanceof Error ? reason.message : 'Could not read the topic classification.')
        }
      }
      setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [topicId])

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!saved) return
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await supabase.rpc('website_save_topic_classification', {
      p_topic_id: topicId, p_category_id: categoryId, p_tag_ids: tagIds, p_expected_revision: saved.revision,
    })
    if (saveError) setError(`Could not save category and tags: ${saveError.message}`)
    else {
      try {
        const classification = parseTopicClassification(data)
        setSaved(classification)
        setCategoryId(classification.categoryId)
        setTagIds(classification.tagIds)
        onSuccess('Category and tags saved.')
      } catch (reason) {
        setError(reason instanceof Error ? `${reason.message} Reload the page.` : 'Invalid save response. Reload the page.')
      }
    }
    setSaving(false)
  }

  async function createLabel(kind: LabelKind) {
    setCreating(true)
    setCreationError(null)
    const result = await labels.mutate(kind, 'add', newLabels[kind])
    if (result.label) {
      const id = result.label.id
      if (kind === 'category') setCategoryId(id)
      else setTagIds((current) => [...current, id])
      setNewLabels((current) => ({ ...current, [kind]: '' }))
    } else {
      setCreationError(result.error)
    }
    setCreating(false)
  }

  function newLabelInput(kind: LabelKind) {
    return (
      <Form.Group controlId={`inline-topic-${kind}`} className="mt-2">
        <Form.Label>New {kind}</Form.Label>
        <InputGroup>
          <Form.Control value={newLabels[kind]} maxLength={200} disabled={saving || labels.saving || creating}
            onChange={(event) => setNewLabels((current) => ({ ...current, [kind]: event.target.value }))}
            onKeyDown={(event) => {
              if (event.key === 'Enter') { event.preventDefault(); void createLabel(kind) }
            }} />
          <Button type="button" variant="outline-primary" disabled={saving || labels.saving || creating}
            onClick={() => void createLabel(kind)}>Add {kind}</Button>
        </InputGroup>
      </Form.Group>
    )
  }

  const missingTags = tagIds.filter((id) => !labels.tags.some((tag) => tag.id === id))
  const availableTags = [...labels.tags, ...missingTags.map((id) => ({ id, name: `Unavailable tag (${id})` }))]
  return (
    <Card className="shadow-sm border-secondary mb-3">
      <Card.Header><h3 className="h5 mb-0">Category and tags</h3></Card.Header>
      <Card.Body>
        {loading || labels.loading ? <Spinner animation="border" role="status"><span className="visually-hidden">Loading category and tags...</span></Spinner> : (
          <>
            {error && <Alert variant="danger">{error}</Alert>}
            {creationError && <Alert variant="danger">{creationError}</Alert>}
            {labels.loadError && <Alert variant="danger">Categories and tags could not be loaded. Reload the page.</Alert>}
            {saved && !labels.loadError && (
              <Form onSubmit={(event) => void save(event)}>
                <Form.Group controlId="topic-category" className="mb-3">
                  <Form.Label>Category (optional)</Form.Label>
                  <Form.Select value={categoryId ?? ''} disabled={saving || labels.saving}
                    onChange={(event) => setCategoryId(event.target.value || null)}>
                    <option value="">No category</option>
                    {categoryId && !labels.categories.some((category) => category.id === categoryId) && (
                      <option value={categoryId}>Unavailable category ({categoryId})</option>
                    )}
                    {labels.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                  </Form.Select>
                  {newLabelInput('category')}
                </Form.Group>
                <fieldset disabled={saving || labels.saving}>
                  <legend className="fs-6">Tags (optional)</legend>
                  {availableTags.length === 0 ? <p className="text-secondary">No tags yet.</p> : availableTags.map((tag) => (
                    <Form.Check key={tag.id} id={`topic-tag-${tag.id}`} label={tag.name}
                      checked={tagIds.includes(tag.id)} onChange={(event) => {
                        setTagIds((current) => event.target.checked ? [...current, tag.id] : current.filter((id) => id !== tag.id))
                      }} />
                  ))}
                  {newLabelInput('tag')}
                </fieldset>
                <Button type="submit" className="mt-3" disabled={saving || labels.saving || creating || !assignmentDirty}>Save category and tags</Button>
                {dirty && <span className="text-secondary ms-2">Unsaved changes</span>}
                <div className="form-text">New labels are saved when added; save category and tags to assign them to this topic.</div>
              </Form>
            )}
          </>
        )}
      </Card.Body>
    </Card>
  )
}
