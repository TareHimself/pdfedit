const MINUTE = 60_000
const HOUR = 3_600_000
const DAY = 86_400_000
const MAX_RELATIVE_DAYS = 6

function startOfDay(time: number): number {
  const date = new Date(time)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? '' : 's'} ago`
}

export function formatRelativeTime(then: number, now: number): string {
  const elapsed = now - then
  if (elapsed < MINUTE) return 'just now'
  const daysAgo = Math.round((startOfDay(now) - startOfDay(then)) / DAY)
  if (daysAgo === 0) {
    return elapsed < HOUR ? plural(Math.floor(elapsed / MINUTE), 'minute') : plural(Math.floor(elapsed / HOUR), 'hour')
  }
  if (daysAgo === 1) {
    const time = new Date(then).toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' })
    return `Yesterday, ${time.replace(/\s?([AP])M$/, (_, half: string) => ` ${half.toLowerCase()}m`)}`
  }
  if (daysAgo <= MAX_RELATIVE_DAYS) return plural(daysAgo, 'day')
  return new Date(then).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function formatEditedTime(then: number, now: number): string {
  return `Edited ${formatRelativeTime(then, now).replace(/^Yesterday/, 'yesterday')}`
}
