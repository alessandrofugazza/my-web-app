export type JsonObject = Record<string, unknown>

export interface WindowsTopic {
  id: string
  name: string
  priority: number | null
  details: JsonObject | null
  snapshot: JsonObject | null
  activity: unknown
}

export function isJsonObject(value: unknown): value is JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function parseWindowsTopics(value: unknown): WindowsTopic[] {
  if (!isJsonObject(value)) throw new Error('The Windows topic snapshot is not an object.')
  const { topics, details, app_state: appState } = value
  if ((topics !== null && !isJsonObject(topics))
    || (details !== null && !isJsonObject(details))
    || (appState !== null && !isJsonObject(appState))) {
    throw new Error('The Windows topic snapshot has an unsupported format.')
  }
  const topicMap = topics ?? {}
  const detailMap = details ?? {}
  const buttons = isJsonObject(appState?.buttons) ? appState.buttons : {}
  const ids = new Set([...Object.keys(topicMap), ...Object.keys(detailMap), ...Object.keys(buttons)])
  return [...ids].map((id) => {
    const snapshot = topicMap[id]
    const detail = detailMap[id]
    if ((snapshot !== undefined && !isJsonObject(snapshot)) || (detail !== undefined && !isJsonObject(detail))) {
      throw new Error(`The Windows topic "${id}" has an unsupported format.`)
    }
    return {
      id,
      name: typeof detail?.name === 'string' && detail.name.trim() ? detail.name : id,
      priority: typeof detail?.priority === 'number' ? detail.priority : null,
      details: detail ?? null,
      snapshot: snapshot ?? null,
      activity: buttons[id] ?? null,
    }
  }).sort((a, b) => (a.priority ?? Infinity) - (b.priority ?? Infinity)
    || a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
}
