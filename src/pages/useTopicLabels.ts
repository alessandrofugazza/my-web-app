import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

export type LabelKind = 'category' | 'tag'
export interface TopicLabel { id: string; name: string }

const tables: Record<LabelKind, string> = { category: 'note_topic_categories', tag: 'note_topic_tags' }

async function loadLabels(kind: LabelKind, userId: string) {
  const labels: TopicLabel[] = []
  while (true) {
    const { data, error, count } = await supabase.from(tables[kind])
      .select('id, name', { count: 'exact' }).eq('user_id', userId).order('id')
      .range(labels.length, labels.length + 999).overrideTypes<TopicLabel[], { merge: false }>()
    if (error || count === null || (data.length === 0 && labels.length < count)) {
      return { labels: null, error: error?.message ?? 'Could not retrieve all entries.' }
    }
    labels.push(...data)
    if (labels.length >= count) return { labels, error: null }
  }
}

function sorted(labels: TopicLabel[]) {
  return [...labels].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.id.localeCompare(b.id))
}

export function useTopicLabels(userId: string, onSuccess: (message: string) => void, revision: number) {
  const [categories, setCategories] = useState<TopicLabel[]>([])
  const [tags, setTags] = useState<TopicLabel[]>([])
  const [loadedRevision, setLoadedRevision] = useState<number | null>(null)
  const loading = loadedRevision !== revision
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    async function load() {
      const [categoryResult, tagResult] = await Promise.all([loadLabels('category', userId), loadLabels('tag', userId)])
      if (!active) return
      if (categoryResult.error || tagResult.error || !categoryResult.labels || !tagResult.labels) {
        setLoadError(`Could not load categories and tags: ${categoryResult.error ?? tagResult.error}`)
      } else {
        setCategories(sorted(categoryResult.labels))
        setTags(sorted(tagResult.labels))
        setLoadError(null)
      }
      setLoadedRevision(revision)
    }
    void load()
    return () => { active = false }
  }, [userId, revision])

  async function mutate(kind: LabelKind, operation: 'add' | 'edit' | 'delete', name: string, label?: TopicLabel) {
    const trimmed = name.trim()
    if (operation !== 'delete' && (!trimmed || trimmed.length > 200)) {
      const message = 'Enter a name of up to 200 characters.'
      setError(message)
      return { label: null, error: message }
    }
    if (operation !== 'add' && !label) {
      const message = 'The selected item is missing. Reload the page.'
      setError(message)
      return { label: null, error: message }
    }
    setSaving(true)
    setError(null)
    const base = supabase.from(tables[kind])
    let query
    if (operation === 'add') query = base.insert({ user_id: userId, name: trimmed })
    else if (label && operation === 'edit') query = base.update({ name: trimmed }).eq('id', label.id).eq('user_id', userId).eq('name', label.name)
    else if (label) query = base.delete().eq('id', label.id).eq('user_id', userId).eq('name', label.name)
    else {
      setSaving(false)
      const message = 'The selected item is missing. Reload the page.'
      setError(message)
      return { label: null, error: message }
    }
    const { data, error: mutationError } = await query.select('id, name').maybeSingle().overrideTypes<TopicLabel | null, { merge: false }>()
    let message: string | null = null
    if (mutationError) {
      const detail = mutationError.code === '23503'
        ? 'This item is assigned to a topic. Remove all assignments before deleting it.'
        : mutationError.code === '23505' ? 'An item with this name already exists.' : mutationError.message
      message = `Could not ${operation} ${kind}: ${detail}`
    } else if (!data) {
      message = 'This item changed or was removed elsewhere. Reload the page before trying again.'
    } else {
      const setItems = kind === 'category' ? setCategories : setTags
      setItems((current) => sorted(operation === 'add' ? [...current, data]
        : operation === 'edit' ? current.map((item) => item.id === data.id ? data : item)
          : current.filter((item) => item.id !== data.id)))
      onSuccess(`${kind === 'category' ? 'Category' : 'Tag'} ${operation === 'add' ? 'added' : operation === 'edit' ? 'updated' : 'deleted'}.`)
    }
    if (message) setError(message)
    setSaving(false)
    return { label: message ? null : data, error: message }
  }

  return { categories, tags, loading, loadError, error, setError, saving, mutate }
}
