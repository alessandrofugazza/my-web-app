import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import Alert from 'react-bootstrap/Alert'
import Button from 'react-bootstrap/Button'
import Card from 'react-bootstrap/Card'
import Form from 'react-bootstrap/Form'
import Spinner from 'react-bootstrap/Spinner'
import { supabase } from '../supabase'
import { classificationChanged, parseTopicClassification } from './classificationData'
import type { TopicClassification as Classification } from './classificationData'
import type { useTopicLabels } from './useTopicLabels'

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
  const [error, setError] = useState<string | null>(null)
  const dirty = saved !== null && classificationChanged(saved, categoryId, tagIds)
  useEffect(() => { onDirtyChange(dirty) }, [dirty, onDirtyChange])
  useEffect(() => { onBusyChange(saving) }, [saving, onBusyChange])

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

  const missingTags = tagIds.filter((id) => !labels.tags.some((tag) => tag.id === id))
  const availableTags = [...labels.tags, ...missingTags.map((id) => ({ id, name: `Unavailable tag (${id})` }))]
  return (
    <Card className="shadow-sm border-secondary mb-3">
      <Card.Header><h3 className="h5 mb-0">Category and tags</h3></Card.Header>
      <Card.Body>
        {loading || labels.loading ? <Spinner animation="border" role="status"><span className="visually-hidden">Loading category and tags...</span></Spinner> : (
          <>
            {error && <Alert variant="danger">{error}</Alert>}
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
                </Form.Group>
                <fieldset disabled={saving || labels.saving}>
                  <legend className="fs-6">Tags (optional)</legend>
                  {availableTags.length === 0 ? <p className="text-secondary">No tags yet. Add one above.</p> : availableTags.map((tag) => (
                    <Form.Check key={tag.id} id={`topic-tag-${tag.id}`} label={tag.name}
                      checked={tagIds.includes(tag.id)} onChange={(event) => {
                        setTagIds((current) => event.target.checked ? [...current, tag.id] : current.filter((id) => id !== tag.id))
                      }} />
                  ))}
                </fieldset>
                <Button type="submit" className="mt-3" disabled={saving || labels.saving || !dirty}>Save category and tags</Button>
                {dirty && <span className="text-secondary ms-2">Unsaved changes</span>}
              </Form>
            )}
          </>
        )}
      </Card.Body>
    </Card>
  )
}
