import { ASSET_FIELDS, assetFieldLabel, validateAssetFields } from './assetFields'
import { CATEGORY_LABELS } from './rules'
import { secretFromFields } from './secret'
it('covers precisely Backend categories with stable string field keys and Vietnamese labels', () => {
  expect(Object.keys(ASSET_FIELDS)).toEqual(Object.keys(CATEGORY_LABELS))
  for (const fields of Object.values(ASSET_FIELDS)) for (const f of fields) {
    expect(f.key.length).toBeLessThanOrEqual(50)
    expect(f.label).not.toBe(f.key)
  }
  expect(assetFieldLabel('EmailAccount', 'email')).toBe('Địa chỉ email')
  expect(assetFieldLabel('Other', 'Nguyên văn của tôi')).toBe('Nguyên văn của tôi')
})
it('validates only entered values without inventing chain or bank formats', () => {
  expect(validateAssetFields('EmailAccount', [])).toBe('')
  expect(validateAssetFields('EmailAccount', [{ key: 'email', value: 'invalid' }])).toContain('email')
  expect(validateAssetFields('SocialMedia', [{ key: 'profileUrl', value: 'javascript:alert(1)' }])).toContain('https')
  expect(validateAssetFields('Cryptocurrency', [{ key: 'walletAddress', value: 'chain-specific-address' }])).toBe('')
  expect(validateAssetFields('BankAccount', [{ key: 'accountNumber', value: 'AB-123' }])).toBe('')
  expect(() => secretFromFields([{ key: 'email', value: 'a' }, { key: 'email', value: 'b' }])).toThrow(/trùng/)
  expect(secretFromFields([{ key: '__proto__', value: 'synthetic' }])['__proto__']).toBe('synthetic')
})
