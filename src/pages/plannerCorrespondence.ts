import { dailyEntryGroups } from './dailyPlan.ts'
import type { PlannerOrders } from './plannerPreferences.ts'
import { weeklyActionGroups, weeklyReviewGroups } from './weeklyReviewSources.ts'

type SettingsSection = keyof PlannerOrders

function lifeSection(href: string): string | null {
  const [path, query] = href.split('?')
  return path === '/life' ? new URLSearchParams(query).get('section') : null
}

export function plannerCorrespondences(): Record<SettingsSection, Map<string, string[]>> {
  const result: Record<SettingsSection, Map<string, string[]>> = {
    daily: new Map(), actions: new Map(), reviews: new Map(),
  }
  for (const review of weeklyReviewGroups) {
    const section = lifeSection(review.href)
    if (!section) continue
    for (const daily of dailyEntryGroups.filter((item) => item.section === section)) {
      result.daily.set(daily.key, ['Also weekly review'])
      result.reviews.set(review.key, [...(result.reviews.get(review.key) ?? []), 'Also daily'])
    }
    for (const action of weeklyActionGroups.filter((item) => lifeSection(item.href) === section)) {
      result.actions.set(action.key, ['Also weekly review'])
      result.reviews.set(review.key, [...(result.reviews.get(review.key) ?? []), 'Also weekly to-do'])
    }
  }
  return result
}
