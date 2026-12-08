export interface WeeklyTask {
  key: string
  label: string
  count: number
  links: { label: string; href: string; count: number }[]
}

export interface WeeklyCompletion {
  date: string
  count: number
}

export function localDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function weekDates(today: string): string[] {
  const date = new Date(`${today}T12:00:00`)
  date.setDate(date.getDate() - (date.getDay() + 6) % 7)
  return Array.from({ length: 7 }, () => {
    const value = localDate(date)
    date.setDate(date.getDate() + 1)
    return value
  })
}

export function balanceWeek(tasks: WeeklyTask[], completed: ReadonlyMap<string, WeeklyCompletion>, today: string) {
  const days = weekDates(today).filter((date) => date >= today)
    .map((date) => {
      const completedCount = [...completed.values()].filter((item) => item.date === date)
        .reduce((sum, item) => sum + item.count, 0)
      return { date, count: completedCount, completedCount, tasks: [] as WeeklyTask[] }
    })
  const pending = tasks.filter((task) => task.count > 0 && !completed.has(task.key))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
  // Largest groups go on the lightest day, without splitting any review.
  for (const task of pending) {
    const day = days.reduce((lightest, candidate) => candidate.count < lightest.count ? candidate : lightest)
    day.tasks.push(task)
    day.count += task.count
  }
  return days
}
