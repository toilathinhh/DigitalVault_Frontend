import { allowedAdminActions, validateAdminReason } from './adminHandover'
import { POLICY_GROUPS, SCALAR_SETTINGS, validatePolicy, validateSetting } from './adminSettings'

describe('Admin handover rules', () => {
  it.each(['Pending_Executor', 'Draft', 'Additional_Info'])('allows executor replacement for %s', status => {
    expect(allowedAdminActions({ status })).toContain('executor')
  })
  it.each(['Approved', 'In_Progress', 'Rejected', 'Declined', 'Completed', 'Cancelled', 'unknown'])('does not allow executor replacement for %s', status => {
    expect(allowedAdminActions({ status })).not.toContain('executor')
  })
  it('requires a pending review for verifier replacement and never acts on unknown states', () => {
    expect(allowedAdminActions({ status: 'Pending_Legal', reviews: [{ status: 'Pending' }] })).toContain('verifier')
    expect(allowedAdminActions({ status: 'Pending_Legal', reviews: [] })).not.toContain('verifier')
    expect(allowedAdminActions({ status: 'Completed' })).toEqual([])
    expect(allowedAdminActions({ status: 'future' })).toEqual([])
  })
  it('validates raw reason length and trimmed required input', () => {
    expect(validateAdminReason('   ')).toBeTruthy()
    expect(validateAdminReason('x'.repeat(1000))).toBe('')
    expect(validateAdminReason('x'.repeat(1001))).toBeTruthy()
  })
})

describe('Admin settings boundaries', () => {
  it('accepts only verified scalar keys, integers and ranges', () => {
    for (const [key, field] of Object.entries(SCALAR_SETTINGS)) {
      expect(validateSetting(key, String(field.min))).toBe('')
      expect(validateSetting(key, String(field.max))).toBe('')
      for (const value of ['', ' ', null, '1.5', 'NaN', String(field.min - 1), String(field.max + 1)]) expect(validateSetting(key, value)).toBeTruthy()
    }
    expect(validateSetting('unknown.key', '123')).toBeTruthy()
  })
  it('requires all typed fields without inventing defaults or cross-field rules', () => {
    for (const [group, config] of Object.entries(POLICY_GROUPS)) {
      const draft = Object.fromEntries(config.fields.map(f => [f.key, f.type === 'boolean' ? false : f.type === 'text' ? 'server value' : f.min]))
      expect(validatePolicy(group, draft)).toEqual({})
      for (const field of config.fields) {
        expect(validatePolicy(group, { ...draft, [field.key]: null })[field.key]).toBeTruthy()
        if (field.type === 'number') {
          expect(validatePolicy(group, { ...draft, [field.key]: field.min - 1 })[field.key]).toBeTruthy()
          if (field.max) expect(validatePolicy(group, { ...draft, [field.key]: field.max + 1 })[field.key]).toBeTruthy()
        }
      }
    }
    expect(validatePolicy('life', { defaultFrequencyDays: 1, defaultGracePeriodDays: 1, reminderBeforeDays: 60, executorAcceptSlaDays: 1, coolingOffHours: 0 })).toEqual({})
  })
})
