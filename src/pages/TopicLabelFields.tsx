import { useEffect, useState } from 'react'
import Alert from 'react-bootstrap/Alert'
import Button from 'react-bootstrap/Button'
import Form from 'react-bootstrap/Form'
import InputGroup from 'react-bootstrap/InputGroup'
import type { LabelKind, useTopicLabels } from './useTopicLabels'

export default function TopicLabelFields({ idPrefix, labels, categoryId, tagIds, disabled, onCategoryChange, onTagsChange, onDraftChange, onCreatingChange }: {
  idPrefix: string
  labels: ReturnType<typeof useTopicLabels>
  categoryId: string | null
  tagIds: string[]
  disabled: boolean
  onCategoryChange: (id: string | null) => void
  onTagsChange: (ids: string[]) => void
  onDraftChange: (dirty: boolean) => void
  onCreatingChange: (creating: boolean) => void
}) {
  const [newLabels, setNewLabels] = useState<Record<LabelKind, string>>({ category: '', tag: '' })
  const [creationError, setCreationError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const draftDirty = Object.values(newLabels).some((name) => name.length > 0)
  useEffect(() => { onDraftChange(draftDirty) }, [draftDirty, onDraftChange])
  useEffect(() => { onCreatingChange(creating) }, [creating, onCreatingChange])

  async function createLabel(kind: LabelKind) {
    setCreating(true)
    setCreationError(null)
    const result = await labels.mutate(kind, 'add', newLabels[kind])
    if (result.label) {
      if (kind === 'category') onCategoryChange(result.label.id)
      else onTagsChange([...tagIds, result.label.id])
      setNewLabels((current) => ({ ...current, [kind]: '' }))
    } else {
      setCreationError(result.error)
    }
    setCreating(false)
  }

  function newLabelInput(kind: LabelKind) {
    return (
      <Form.Group controlId={`${idPrefix}-new-${kind}`} className="mt-2">
        <Form.Label>New {kind}</Form.Label>
        <InputGroup>
          <Form.Control value={newLabels[kind]} maxLength={200} disabled={disabled || labels.saving || creating}
            onChange={(event) => setNewLabels((current) => ({ ...current, [kind]: event.target.value }))}
            onKeyDown={(event) => {
              if (event.key === 'Enter') { event.preventDefault(); void createLabel(kind) }
            }} />
          <Button type="button" variant="outline-primary" disabled={disabled || labels.saving || creating}
            onClick={() => void createLabel(kind)}>Add {kind}</Button>
        </InputGroup>
      </Form.Group>
    )
  }

  const missingTags = tagIds.filter((id) => !labels.tags.some((tag) => tag.id === id))
  const availableTags = [...labels.tags, ...missingTags.map((id) => ({ id, name: `Unavailable tag (${id})` }))]
  return (
    <>
      {creationError && <Alert variant="danger">{creationError}</Alert>}
      <Form.Group controlId={`${idPrefix}-category`} className="mb-3">
        <Form.Label>Category (optional)</Form.Label>
        <Form.Select value={categoryId ?? ''} disabled={disabled || labels.saving || creating}
          onChange={(event) => onCategoryChange(event.target.value || null)}>
          <option value="">No category</option>
          {categoryId && !labels.categories.some((category) => category.id === categoryId) && (
            <option value={categoryId}>Unavailable category ({categoryId})</option>
          )}
          {labels.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
        </Form.Select>
        {newLabelInput('category')}
      </Form.Group>
      <fieldset disabled={disabled || labels.saving || creating}>
        <legend className="fs-6">Tags (optional)</legend>
        {availableTags.length === 0 ? <p className="text-secondary">No tags yet.</p> : availableTags.map((tag) => (
          <Form.Check key={tag.id} id={`${idPrefix}-tag-${tag.id}`} label={tag.name}
            checked={tagIds.includes(tag.id)} onChange={(event) => {
              onTagsChange(event.target.checked ? [...tagIds, tag.id] : tagIds.filter((id) => id !== tag.id))
            }} />
        ))}
        {newLabelInput('tag')}
      </fieldset>
    </>
  )
}
