import { describe, expect, it } from 'vitest'
import { formatEditedTime, formatRelativeTime } from './relativeTime'

const at = (day: number, hour: number, minute = 0): number => new Date(2026, 10, day, hour, minute).getTime()

describe('formatRelativeTime', () => {
  const now = at(12, 15, 0)

  it.each([
    [now - 5_000, 'just now'],
    [now + 30_000, 'just now'],
    [now - 60_000, '1 minute ago'],
    [now - 12 * 60_000, '12 minutes ago'],
    [at(12, 13, 30), '1 hour ago'],
    [at(12, 9, 0), '6 hours ago'],
    [at(11, 16, 10), 'Yesterday, 4:10 pm'],
    [at(11, 23, 59), 'Yesterday, 11:59 pm'],
    [at(9, 8, 0), '3 days ago'],
    [at(6, 8, 0), '6 days ago'],
    [at(5, 8, 0), 'Nov 5, 2026'],
    [new Date(2025, 11, 25, 8).getTime(), 'Dec 25, 2025']
  ])('formats %#', (then, expected) => {
    expect(formatRelativeTime(then, now)).toBe(expected)
  })

  it('treats a draft from late last night as yesterday even when it is under 24 hours old', () => {
    expect(formatRelativeTime(at(11, 23, 0), at(12, 1, 0))).toBe('Yesterday, 11:00 pm')
  })
})

describe('formatEditedTime', () => {
  const now = at(12, 15, 0)

  it('prefixes and keeps the sentence natural', () => {
    expect(formatEditedTime(now - 12 * 60_000, now)).toBe('Edited 12 minutes ago')
    expect(formatEditedTime(at(11, 16, 10), now)).toBe('Edited yesterday, 4:10 pm')
  })
})
