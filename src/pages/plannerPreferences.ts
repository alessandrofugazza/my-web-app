import { isJsonObject } from './windowsTopicSnapshot.ts'

export interface PlannerItem {
  key: string
  label: string
}

export interface PlannerOrders {
  daily: string[]
  actions: string[]
  reviews: string[]
}

export interface PlannerSettings extends PlannerOrders {
  revision: string
}

export interface PlannerCycle {
  start: string
  end: string
}

export interface PlannerState {
  settings: PlannerSettings
  cycle: PlannerCycle
  skippedToday: boolean
}

export function orderItems<T extends PlannerItem>(items: readonly T[], order: readonly string[]): T[] {
  const positions = new Map(order.map((key, index) => [key, index]))
  return items.map((item, index) => ({ item, rank: positions.get(item.key) ?? order.length + index }))
    .sort((a, b) => a.rank - b.rank).map(({ item }) => item)
}

export function movePlannerItem<T extends PlannerItem>(items: T[], sourceKey: string, targetKey: string, after: boolean): T[] {
  const sourceIndex = items.findIndex((item) => item.key === sourceKey)
  const targetIndex = items.findIndex((item) => item.key === targetKey)
  if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) return items
  const insertionIndex = targetIndex + (after ? 1 : 0) - (sourceIndex < targetIndex ? 1 : 0)
  if (sourceIndex === insertionIndex) return items
  const next = [...items]
  const [item] = next.splice(sourceIndex, 1)
  next.splice(insertionIndex, 0, item)
  return next
}

function isOrder(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((key) => typeof key === 'string' && key.length > 0 && key.length <= 100)
    && new Set(value).size === value.length
}

export function parsePlannerSettings(value: unknown): PlannerSettings {
  if (!isJsonObject(value) || !isOrder(value.daily_order) || !isOrder(value.action_order)
    || !isOrder(value.review_order) || typeof value.revision !== 'string' || !value.revision) {
    throw new Error('The server returned invalid planner settings.')
  }
  return { daily: value.daily_order, actions: value.action_order, reviews: value.review_order, revision: value.revision }
}

function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T12:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function parsePlannerState(value: unknown, today: string): PlannerState {
  if (!isJsonObject(value) || !isJsonObject(value.cycle) || !isDate(value.cycle.start_date)
    || !isDate(value.cycle.end_date) || value.cycle.start_date > today || value.cycle.end_date < today
    || typeof value.skipped_today !== 'boolean' || (value.skipped_today && value.cycle.end_date === today)) {
    throw new Error('The server returned an invalid weekly cycle.')
  }
  return {
    settings: parsePlannerSettings(value.settings),
    cycle: { start: value.cycle.start_date, end: value.cycle.end_date },
    skippedToday: value.skipped_today,
  }
}
