import { describe, expect, it } from 'vitest'
import { folderLabel } from './folderLabel'

const HOME = 'C:\\Users\\Ada'

describe('folderLabel', () => {
  it('shows the last two folders inside the home folder without the home name', () => {
    expect(folderLabel('C:\\Users\\Ada\\Documents\\Housing', HOME)).toBe('Documents \u203a Housing')
    expect(folderLabel('/home/ada/Documents/Housing/2026', '/home/ada')).toBe('Housing \u203a 2026')
  })

  it('shows one folder when it sits directly in the home folder', () => {
    expect(folderLabel('C:\\Users\\Ada\\Downloads', HOME)).toBe('Downloads')
  })

  it('never names the home folder itself', () => {
    expect(folderLabel(HOME, HOME)).toBe('your home folder')
  })

  it('uses the last two folders outside the home folder', () => {
    expect(folderLabel('D:\\Work\\Clients\\Acme', HOME)).toBe('Clients \u203a Acme')
    expect(folderLabel('D:\\', HOME)).toBe('the top level of a drive')
  })
})
