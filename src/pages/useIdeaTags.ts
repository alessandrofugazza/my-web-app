import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

export interface IdeaTag { id: string; name: string }
interface Assignment { idea_id: string; tag_id: string }

async function loadRows<T>(table: string, columns: string, order: string[], userId: string) {
  const rows: T[] = []
  while (true) {
    let query = supabase.from(table).select(columns, { count: 'exact' }).eq('user_id', userId)
    for (const column of order) query = query.order(column)
    const { data, error, count } = await query.range(rows.length, rows.length + 999).overrideTypes<T[], { merge: false }>()
    if (error || count === null || (data.length === 0 && rows.length < count)) {
      return { rows: null, error: error?.message ?? 'Could not retrieve all tags.' }
    }
    rows.push(...data)
    if (rows.length >= count) return { rows, error: null }
  }
}

function sorted(tags: IdeaTag[]) {
  return [...tags].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.id.localeCompare(b.id))
}

export function useIdeaTags(userId: string, enabled: boolean, version: number) {
  const [tags, setTags] = useState<IdeaTag[]>([])
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [loadedVersion, setLoadedVersion] = useState<number | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!enabled) return
    let active = true
    async function load() {
      const [tagResult, assignmentResult] = await Promise.all([
        loadRows<IdeaTag>('life_idea_tags', 'id, name', ['id'], userId),
        loadRows<Assignment>('life_idea_tag_assignments', 'idea_id, tag_id', ['idea_id', 'tag_id'], userId),
      ])
      if (!active) return
      if (!tagResult.rows || !assignmentResult.rows) {
        setLoadError(`Could not load idea tags: ${tagResult.error ?? assignmentResult.error}`)
      } else {
        setTags(sorted(tagResult.rows))
        setAssignments(assignmentResult.rows)
        setLoadError(null)
      }
      setLoadedVersion(version)
    }
    void load()
    return () => { active = false }
  }, [enabled, userId, version])

  async function mutate(operation: 'add' | 'edit' | 'delete', name: string, tag?: IdeaTag) {
    const trimmed = name.trim()
    if (operation !== 'delete' && (!trimmed || trimmed.length > 200)) {
      setError('Enter a tag name of up to 200 characters.')
      return null
    }
    if (operation !== 'add' && !tag) {
      setError('The selected tag is missing. Reload the page.')
      return null
    }
    setSaving(true)
    setError(null)
    const base = supabase.from('life_idea_tags')
    const query = operation === 'add' ? base.insert({ user_id: userId, name: trimmed })
      : operation === 'edit' && tag ? base.update({ name: trimmed }).eq('user_id', userId).eq('id', tag.id).eq('name', tag.name)
        : base.delete().eq('user_id', userId).eq('id', tag?.id ?? '').eq('name', tag?.name ?? '')
    const { data, error: mutationError } = await query.select('id, name').maybeSingle().overrideTypes<IdeaTag | null, { merge: false }>()
    if (mutationError) {
      const detail = mutationError.code === '23503' ? 'Remove this tag from all ideas before deleting it.'
        : mutationError.code === '23505' ? 'A tag with this name already exists.' : mutationError.message
      setError(`Could not ${operation} tag: ${detail}`)
    } else if (!data) setError('This tag changed or was removed elsewhere. Reload the page before trying again.')
    else setTags((current) => sorted(operation === 'add' ? [...current, data]
      : operation === 'edit' ? current.map((item) => item.id === data.id ? data : item)
        : current.filter((item) => item.id !== data.id)))
    setSaving(false)
    return data
  }

  function setIdeaTags(ideaId: string, ids: string[]) {
    setAssignments((current) => [...current.filter((item) => item.idea_id !== ideaId),
      ...ids.map((tagId) => ({ idea_id: ideaId, tag_id: tagId }))])
  }

  return { tags, assignments, loading: enabled && loadedVersion !== version, loadError, error, setError, saving, mutate, setIdeaTags }
}
