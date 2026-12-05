import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import Alert from 'react-bootstrap/Alert'
import Button from 'react-bootstrap/Button'
import Card from 'react-bootstrap/Card'
import Form from 'react-bootstrap/Form'
import Spinner from 'react-bootstrap/Spinner'
import { supabase } from '../supabase'
import TopicLabelFields from './TopicLabelFields'
import { classificationChanged, parseTopicClassification } from './classificationData'
import type { TopicClassification as Classification } from './classificationData'
import type { useTopicLabels } from './useTopicLabels'

export default function TopicClassification({ topicId, labels, onDirtyChange, onBusyChange, onSuccess, onClassificationChange }: {
  topicId: string
  labels: ReturnType<typeof useTopicLabels>
  onDirtyChange: (dirty: boolean) => void
  onBusyChange: (busy: boolean) => void
  onSuccess: (message: string) => void
  onClassificationChange: (topicId: string, classification: Classification) => void
}) {
  const [saved, setSaved] = useState<Classification | null>(null)
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const [tagIds, setTagIds] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [creating, setCreating] = useState(false)
  const [labelDraftDirty, setLabelDraftDirty] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const assignmentDirty = saved !== null && classificationChanged(saved, categoryId, tagIds)
  const dirty = assignmentDirty || labelDraftDirty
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
          onClassificationChange(topicId, classification)
        } catch (reason) {
          setError(reason instanceof Error ? reason.message : 'Could not read the topic classification.')
        }
      }
      setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [topicId, onClassificationChange])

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
        onClassificationChange(topicId, classification)
        onSuccess('Category and tags saved.')
      } catch (reason) {
        setError(reason instanceof Error ? `${reason.message} Reload the page.` : 'Invalid save response. Reload the page.')
      }
    }
    setSaving(false)
  }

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
                <TopicLabelFields idPrefix="topic" labels={labels} categoryId={categoryId} tagIds={tagIds}
                  disabled={saving} onCategoryChange={setCategoryId} onTagsChange={setTagIds}
                  onDraftChange={setLabelDraftDirty} onCreatingChange={setCreating} />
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
