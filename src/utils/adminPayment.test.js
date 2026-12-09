import { describe, expect, it } from 'vitest'
import { dayEndIso, dayStartIso, planFormToBody, planToForm, validateDays, validatePlanForm, validateReason } from './adminPayment'

const okForm = { name: 'Gói Vàng', price: '299000', durationDays: '30', maxVaults: '5', maxStorageGb: '10' }

describe('Kiểm tra form gói dịch vụ', () => {
  it('validatePlanForm_ValidPaidPlan_NoErrors', () => {
    expect(validatePlanForm(okForm)).toEqual({})
  })

  it('validatePlanForm_RequiredAndRanges_ReturnsFieldErrors', () => {
    const errors = validatePlanForm({ name: ' ', price: '-5', durationDays: '', maxVaults: '0', maxStorageGb: '0' })
    expect(Object.keys(errors).sort()).toEqual(['maxStorageGb', 'maxVaults', 'name', 'price'])
  })

  it('validatePlanForm_PaidPlanWithoutDuration_RequiresDuration', () => {
    expect(validatePlanForm({ ...okForm, durationDays: '0' }).durationDays).toMatch(/lớn hơn 0 ngày/)
    // Giá 0 (miễn phí) thì thời hạn 0 là hợp lệ.
    expect(validatePlanForm({ ...okForm, price: '0', durationDays: '0' })).toEqual({})
  })

  it('validatePlanForm_FreePlan_IgnoresPriceAndDuration', () => {
    expect(validatePlanForm({ ...okForm, price: '', durationDays: '' }, { isFree: true })).toEqual({})
    expect(planFormToBody(okForm, { isFree: true })).toMatchObject({ price: 0, durationDays: 0 })
  })

  it('planFormToBody_ConvertsGbToBytesAndNumbers', () => {
    expect(planFormToBody({ ...okForm, name: ' Gói Vàng ', maxStorageGb: '1.5' })).toEqual({
      name: 'Gói Vàng', price: 299000, durationDays: 30, maxVaults: 5, maxStorageBytes: 1.5 * 1024 ** 3,
    })
    expect(planToForm({ name: 'A', price: 1, durationDays: 2, maxVaults: 3, maxStorageBytes: 2 * 1024 ** 3, isActive: false })).toMatchObject({ maxStorageGb: '2', isActive: false })
  })

  it('validateReason_RequiredAndMax500', () => {
    expect(validateReason('  ')).toBeTruthy()
    expect(validateReason('a'.repeat(501))).toBeTruthy()
    expect(validateReason('Tặng khách VIP')).toBe('')
  })

  it('validateDays_Range1To3650_OptionalAllowsEmpty', () => {
    expect(validateDays('')).toBeTruthy()
    expect(validateDays('', { optional: true })).toBe('')
    expect(validateDays('0')).toBeTruthy()
    expect(validateDays('3651')).toBeTruthy()
    expect(validateDays('30')).toBe('')
  })

  it('dayRange_EmptyIsUndefinedAndEndAfterStart', () => {
    expect(dayStartIso('')).toBeUndefined()
    expect(new Date(dayEndIso('2026-12-09')).getTime()).toBeGreaterThan(new Date(dayStartIso('2026-12-09')).getTime())
  })
})
