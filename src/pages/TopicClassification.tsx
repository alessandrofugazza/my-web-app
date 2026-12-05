import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import Alert from 'react-bootstrap/Alert'
import Button from 'react-bootstrap/Button'
import Card from 'react-bootstrap/Card'
import Form from 'react-bootstrap/Form'
import Spinner from 'react-bootstrap/Spinner'
import { supabase } from '../supabase'
import TopicLabelFields from './TopicLabelFields'
import { classificationChanged, parseTopicClassification, topicStatusChanged } from './classificationData'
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
  const [relevance, setRelevance] = useState<number | null>(null)
  const [onHold, setOnHold] = useState(false)
  const [holdComment, setHoldComment] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [creating, setCreating] = useState(false)
  const [labelDraftDirty, setLabelDraftDirty] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const assignmentDirty = saved !== null && (classificationChanged(saved, categoryId, tagIds)
    || topicStatusChanged(saved, relevance, onHold, holdComment))
  const dirty = assignmentDirty || labelDraftDirty
  useEffect(() => { onDirtyChange(dirty) }, [dirty, onDirtyChange])
  useEffect(() => { onBusyChange(saving || creating) }, [saving, creating, onBusyChange])

  useEffect(() => {
    let active = true
    async function load() {
      const { data, error: loadError } = await supabase.rpc('website_get_topic_classification', { p_topic_id: topicId })
      if (!active) return
      if (loadError) setError(`Could not load topic details: ${loadError.message}`)
      else {
        try {
          const classification = parseTopicClassification(data)
          setSaved(classification)
          setCategoryId(classification.categoryId)
          setTagIds(classification.tagIds)
          setRelevance(classification.relevance)
          setOnHold(classification.onHold)
          setHoldComment(classification.holdComment ?? '')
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
    const { data, error: saveError } = await supabase.rpc('website_save_topic_metadata', {
      p_topic_id: topicId, p_category_id: categoryId, p_tag_ids: tagIds, p_expected_revision: saved.revision,
      p_relevance: relevance, p_on_hold: onHold, p_hold_comment: holdComment.trim() || null,
    })
    if (saveError) setError(`Could not save topic details: ${saveError.message}`)
    else {
      try {
        const classification = parseTopicClassification(data)
        setSaved(classification)
        setCategoryId(classification.categoryId)
        setTagIds(classification.tagIds)
        setRelevance(classification.relevance)
        setOnHold(classification.onHold)
        setHoldComment(classification.holdComment ?? '')
        onClassificationChange(topicId, classification)
        onSuccess('Topic details saved.')
      } catch (reason) {
        setError(reason instanceof Error ? `${reason.message} Reload the page.` : 'Invalid save response. Reload the page.')
      }
    }
    setSaving(false)
  }

  return (
    <Card className="shadow-sm border-secondary mb-3">
      <Card.Header><h3 className="h5 mb-0">Topic details</h3></Card.Header>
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
                <Form.Group controlId="topic-relevance" className="mt-3">
                  <Form.Label>Relevance (optional)</Form.Label>
                  <Form.Select value={relevance ?? ''} disabled={saving || labels.saving || creating}
                    onChange={(event) => setRelevance(event.target.value ? Number(event.target.value) : null)}>
                    <option value="">Not set</option>
                    {[1, 2, 3, 4, 5].map((rating) => <option key={rating} value={rating}>{rating}</option>)}
                  </Form.Select>
                </Form.Group>
                <Form.Check id="topic-on-hold" type="switch" className="mt-3" label="On hold"
                  checked={onHold} disabled={saving || labels.saving || creating}
                  onChange={(event) => setOnHold(event.target.checked)} />
                <Form.Group controlId="topic-hold-comment" className="mt-2">
                  <Form.Label>Reason for hold (optional)</Form.Label>
                  <Form.Control as="textarea" rows={2} maxLength={2000} value={holdComment}
                    disabled={!onHold || saving || labels.saving || creating}
                    onChange={(event) => setHoldComment(event.target.value)} />
                  <Form.Text>When off, the comment is kept for later.</Form.Text>
                </Form.Group>
                <Button type="submit" className="mt-3" disabled={saving || labels.saving || creating || !assignmentDirty}>Save topic details</Button>
                {dirty && <span className="text-secondary ms-2">Unsaved changes</span>}
                <div className="form-text">New labels are saved when added; save topic details to assign them.</div>
              </Form>
            )}
          </>
        )}
      </Card.Body>
    </Card>
  )
}
