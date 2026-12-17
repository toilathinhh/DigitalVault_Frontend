import { describe, expect, it } from 'vitest'
import { parsePercentage, canEditVault, validateDocument } from './rules'

describe('Owner rules', () => {
  it('uses exact hundredths and rejects excess precision or limits', () => {
    expect(parsePercentage('33.33') + parsePercentage('33,33') + parsePercentage('33.34')).toBe(10000)
    for (const input of ['', '0', '-1', '100.01', '20.001', 'NaN', '1e2']) expect(parsePercentage(input)).toBeNull()
    expect(parsePercentage('100.00')).toBe(10000)
  })
  it('never edits handed-over or unknown vault states', () => {
    expect(canEditVault('Draft')).toBe(true)
    expect(canEditVault('Active')).toBe(true)
    for (const state of ['UnderHandover', 'Released', 'Closed', 'FutureState', null]) expect(canEditVault(state)).toBe(false)
  })
  it('rejects invalid files before upload without claiming content verification', () => {
    expect(validateDocument({ name: 'test.exe', size: 10 })).toMatch(/định dạng/)
    expect(validateDocument({ name: 'test.pdf', type: 'application/pdf', size: 5242881 })).toMatch(/5 MB/)
    expect(validateDocument({ name: 'test.txt', type: 'text/plain', size: 12 })).toMatch(/định dạng/); expect(validateDocument({ name: 'test.pdf', type: 'application/pdf', size: 12 })).toBe('')
  })
})
