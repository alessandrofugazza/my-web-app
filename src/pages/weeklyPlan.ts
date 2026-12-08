import { orderItems } from './plannerPreferences.ts'
import type { PlannerOrders } from './plannerPreferences.ts'

export interface WeeklyTask {
  key: string
  label: string
  count: number
  category: 'action' | 'review'
  links: { label: string; href: string; count: number }[]
}

export interface WeeklyCompletion {
  date: string
  count: number
}

export function prioritizeWeeklyTasks(tasks: WeeklyTask[], orders: Pick<PlannerOrders, 'actions' | 'reviews'>): WeeklyTask[] {
  return [
    ...orderItems(tasks.filter((task) => task.category === 'action'), orders.actions),
    ...orderItems(tasks.filter((task) => task.category === 'review'), orders.reviews),
  ]
}

export function localDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function addDays(value: string, days: number): string {
  const date = new Date(`${value}T12:00:00`)
  date.setDate(date.getDate() + days)
  return localDate(date)
}

export function balanceWeek(
  tasks: WeeklyTask[], completed: ReadonlyMap<string, WeeklyCompletion>,
  today: string, cycleEnd: string, skippedToday = false,
) {
  if (cycleEnd < today) throw new Error('The weekly cycle has ended. Refresh the planner.')
  const dates: string[] = []
  for (let date = today; date <= cycleEnd; date = addDays(date, 1)) dates.push(date)
  const days = dates
    .map((date) => {
      const completedCount = [...completed.values()].filter((item) => item.date === date)
        .reduce((sum, item) => sum + item.count, 0)
      return { date, count: completedCount, completedCount, skipped: skippedToday && date === today, tasks: [] as WeeklyTask[] }
    })
  const pending = tasks.filter((task) => task.count > 0 && !completed.has(task.key))
  const workdays = days.filter((day) => !day.skipped)
  let remaining = pending.reduce((sum, task) => sum + task.count, 0)
  let next = 0
  // Keep priority order and choose each day's whole-group prefix closest to its share.
  for (const [index, day] of workdays.entries()) {
    const completedAhead = workdays.slice(index).reduce((sum, item) => sum + item.completedCount, 0)
    const target = Math.max(0, (remaining + completedAhead) / (workdays.length - index) - day.completedCount)
    const lastDay = index === workdays.length - 1
    let assigned = 0
    while (next < pending.length) {
      const task = pending[next]
      if (!lastDay && (assigned > 0 || day.completedCount > 0)
        && Math.abs(target - assigned) <= Math.abs(target - assigned - task.count)) break
      day.tasks.push(task)
      day.count += task.count
      assigned += task.count
      next++
      if (!lastDay && assigned >= target) break
    }
    remaining -= assigned
  }
  return days
}
