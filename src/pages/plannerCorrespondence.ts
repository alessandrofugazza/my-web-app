import { dailyEntryGroups, dailyTaskGroups } from './dailyPlan.ts'
import type { PlannerOrders } from './plannerPreferences.ts'
import { weeklyActionGroups, weeklyReviewGroups } from './weeklyReviewSources.ts'

type SettingsSection = keyof PlannerOrders

function groupTarget(href: string): string | null {
  const [path, query] = href.split('?')
  const parameter = path === '/life' ? 'section' : path === '/todo' ? 'list' : null
  const value = parameter && new URLSearchParams(query).get(parameter)
  return value ? `${path}:${value}` : null
}

export function plannerCorrespondences(): Record<SettingsSection, Map<string, string[]>> {
  const result: Record<SettingsSection, Map<string, string[]>> = {
    daily: new Map(), actions: new Map(), reviews: new Map(),
  }
  for (const review of weeklyReviewGroups) {
    const target = groupTarget(review.href)
    if (!target) continue
    const dailyMatches = [
      ...dailyEntryGroups.filter((item) => `/life:${item.section}` === target),
      ...dailyTaskGroups.filter((item) => `/todo:${item.list}` === target),
    ]
    for (const daily of dailyMatches) {
      result.daily.set(daily.key, ['Also weekly review'])
      result.reviews.set(review.key, [...(result.reviews.get(review.key) ?? []), 'Also daily'])
    }
    for (const action of weeklyActionGroups.filter((item) => groupTarget(item.href) === target)) {
      result.actions.set(action.key, ['Also weekly review'])
      result.reviews.set(review.key, [...(result.reviews.get(review.key) ?? []), 'Also weekly to-do'])
    }
  }
  return result
}
