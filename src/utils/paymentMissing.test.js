import { formatVnd, formatStorage, formatDuration, isFreePlan, usagePercent } from './payment'
it.each([null, undefined, '', ' '])('never turns missing payment data %s into zero or a free plan', value => {
  expect(formatVnd(value)).toBe('Chưa có dữ liệu')
  expect(formatStorage(value)).toBe('Chưa có dữ liệu')
  expect(formatDuration(value)).toBe('Chưa có dữ liệu')
  expect(isFreePlan({ price: value })).toBe(false)
  expect(usagePercent(value, 5)).toBeNull()
})
it('keeps actual zero prices and usage and rejects invalid limits', () => {
  expect(isFreePlan({ price: 0 })).toBe(true)
  expect(usagePercent(0, 5)).toBe(0)
  expect(usagePercent(1, null)).toBeNull()
  expect(formatDuration(0)).toBe('Không giới hạn thời gian')
})
