import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { searchRow, searchSources, searchWindowsTopic } from './searchIndex'
import type { SearchResult, SearchSource } from './searchIndex'
import { parseWindowsTopics } from './windowsTopicSnapshot'

async function searchTable(source: SearchSource, userId: string, query: string, includeLinks: boolean, signal: AbortSignal): Promise<SearchResult[]> {
  const results: SearchResult[] = []
  let offset = 0
  let expectedCount: number | null = null
  while (true) {
    let request = supabase.from(source.table).select(source.columns.join(','), { count: 'exact' })
    if (source.ownership === 'page') request = request.eq('pages.user_id', userId)
    else if (source.ownership !== 'rls') request = request.eq('user_id', userId)
    const order = source.columns.includes('id') ? 'id' : 'topic_id'
    const { data, error, count } = await request.order(order).range(offset, offset + 999).abortSignal(signal)
      .overrideTypes<Record<string, unknown>[], { merge: false }>()
    if (error || count === null || (data.length === 0 && offset < count)) {
      throw new Error(error?.message ?? 'Could not retrieve all entries.')
    }
    if (expectedCount !== null && count !== expectedCount) {
      throw new Error('Entries changed while searching. Please search again.')
    }
    expectedCount = count
    for (const row of data) {
      const result = searchRow(source, row, query, includeLinks)
      if (result) results.push(result)
    }
    offset += data.length
    if (offset >= count) return results
  }
}

async function searchWindowsSnapshot(query: string, includeLinks: boolean, signal: AbortSignal): Promise<SearchResult[]> {
  const { data, error } = await supabase.rpc('website_load_windows_topics').abortSignal(signal)
  if (error) throw new Error(error.message)
  return parseWindowsTopics(data).flatMap((topic) => {
    const result = searchWindowsTopic(topic, query, includeLinks)
    return result ? [result] : []
  })
}

export function useSiteSearch(query: string, userId: string | undefined, includeLinks = false) {
  const [completed, setCompleted] = useState<{
    term: string; userId: string; revision: number; includeLinks: boolean; results: SearchResult[]; errors: string[]
  } | null>(null)
  const [revision, setRevision] = useState(0)
  const term = query.trim()
  const current = completed?.term === term && completed.userId === userId
    && completed.revision === revision && completed.includeLinks === includeLinks
    ? completed : null
  const loading = !!term && !!userId && !current

  useEffect(() => {
    if (!term || !userId) return
    const searchUserId = userId
    let active = true
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      async function search() {
        const jobs = [
          ...searchSources.map((source) => searchTable(source, searchUserId, term, includeLinks, controller.signal)),
          searchWindowsSnapshot(term, includeLinks, controller.signal),
        ]
        const settled = await Promise.allSettled(jobs)
        if (!active) return
        const found: SearchResult[] = []
        const failures: string[] = []
        settled.forEach((result, index) => {
          if (result.status === 'fulfilled') found.push(...result.value)
          else {
            const label = index < searchSources.length
              ? `${searchSources[index].area} — ${searchSources[index].kind}` : 'Notebook — Windows topic data'
            const detail = result.reason instanceof Error ? result.reason.message : String(result.reason)
            failures.push(`${label}: ${detail}`)
          }
        })
        found.sort((a, b) => a.area.localeCompare(b.area) || a.kind.localeCompare(b.kind) || a.title.localeCompare(b.title) || a.key.localeCompare(b.key))
        setCompleted({ term, userId: searchUserId, revision, includeLinks, results: found, errors: failures })
      }
      void search()
    }, 300)
    return () => { active = false; window.clearTimeout(timer); controller.abort() }
  }, [term, userId, revision, includeLinks])

  return {
    term, current, loading,
    reset: () => setCompleted(null),
    retry: () => setRevision((value) => value + 1),
  }
}
