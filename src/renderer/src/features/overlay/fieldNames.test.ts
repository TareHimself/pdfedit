import { describe, expect, it } from 'vitest'
import { createFormField, createImageObject } from '@/store/factories'
import { nextFieldName } from './fieldNames'

const rect = { xPt: 0, yPt: 0, widthPt: 10, heightPt: 10 }

describe('nextFieldName', () => {
  it('starts at Field1', () => {
    expect(nextFieldName({})).toBe('Field1')
  })

  it('skips names in use on any page and ignores non-fields', () => {
    const objects = {
      a: [createFormField('text', 'Field1', rect), createImageObject(rect, 'x')],
      b: [createFormField('text', 'Field2', rect)]
    }
    expect(nextFieldName(objects)).toBe('Field3')
  })

  it('reuses a freed name', () => {
    expect(nextFieldName({ a: [createFormField('text', 'Field2', rect)] })).toBe('Field1')
  })
})
