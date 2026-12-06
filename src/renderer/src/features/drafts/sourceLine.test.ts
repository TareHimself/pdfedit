import { describe, expect, it } from 'vitest'
import { formatSourceLine } from './sourceLine'

describe('formatSourceLine', () => {
  it.each([
    [{ kind: 'file', folder: 'Documents › Housing' }, 'From Documents › Housing'],
    [{ kind: 'created', creation: { kind: 'images', count: 6 } }, 'New document from 6 scanned images'],
    [{ kind: 'created', creation: { kind: 'images', count: 1 } }, 'New document from 1 scanned image'],
    [{ kind: 'created', creation: { kind: 'files', count: 3 } }, 'New document from 3 files'],
    [{ kind: 'blank' }, 'New blank document']
  ] as const)('words %#', (source, expected) => {
    expect(formatSourceLine(source)).toBe(expected)
  })
})
