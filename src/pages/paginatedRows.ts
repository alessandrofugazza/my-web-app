import type { SupabaseClient } from '@supabase/supabase-js'

export async function loadAllRows<T>(
  client: SupabaseClient,
  table: string,
  columns: string,
  filters: Record<string, string | boolean>,
  order: readonly string[],
): Promise<{ rows: T[]; error: null } | { rows: null; error: string }> {
  const rows: T[] = []
  while (true) {
    let query = client.from(table).select(columns, { count: 'exact' })
    for (const [field, value] of Object.entries(filters)) query = query.eq(field, value)
    for (const field of order) query = query.order(field, { ascending: true })
    const { data, error, count } = await query
      .range(rows.length, rows.length + 999).overrideTypes<T[], { merge: false }>()
    if (error || count === null || !data || (data.length === 0 && rows.length < count)) {
      return { rows: null, error: error?.message ?? `Could not retrieve all ${table} data.` }
    }
    rows.push(...data)
    if (rows.length >= count) return { rows, error: null }
  }
}
