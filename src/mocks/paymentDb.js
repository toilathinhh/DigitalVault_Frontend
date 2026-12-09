// Dữ liệu giả gói dịch vụ & thanh toán VNPay theo DTO swagger /api/v1. Lưu localStorage để giữ sau F5 (chế độ mock).
const STORAGE_KEY = 'aeterna.mock.payment'
const VERSION = 1
const GB = 1024 ** 3

const PLANS = [
  { id: 1, name: 'Miễn phí', maxVaults: 1, maxStorageBytes: 1 * GB, price: 0, durationDays: 0 },
  { id: 2, name: 'Tiêu chuẩn', maxVaults: 5, maxStorageBytes: 10 * GB, price: 199000, durationDays: 30 },
  { id: 3, name: 'Gia đình', maxVaults: 20, maxStorageBytes: 100 * GB, price: 1990000, durationDays: 365 },
]

const seed = () => ({ version: VERSION, nextTransactionId: 1000, subscriptions: {}, transactions: [] })

let state = null
const hasStorage = () => {
  try {
    return typeof window !== 'undefined' && !!window.localStorage
  } catch {
    return false
  }
}

export function paymentDb() {
  if (state) return state
  if (hasStorage()) {
    try {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY))
      if (saved?.version === VERSION) {
        state = saved
        return state
      }
    } catch {
      /* hỏng → seed lại */
    }
  }
  state = seed()
  return state
}

export const persistPaymentDb = () => {
  if (hasStorage()) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(paymentDb()))
}

/** Dùng trong test để có dữ liệu sạch. */
export function resetPaymentDb() {
  state = seed()
  if (hasStorage()) window.localStorage.removeItem(STORAGE_KEY)
}

export const listMockPlans = () => PLANS
export const findMockPlan = (id) => PLANS.find((p) => p.id === Number(id))
