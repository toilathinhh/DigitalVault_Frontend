// Dữ liệu giả gói dịch vụ & thanh toán VNPay theo DTO swagger /api/v1. Lưu localStorage để giữ sau F5 (chế độ mock).
const STORAGE_KEY = 'aeterna.mock.payment'
const VERSION = 2
const GB = 1024 ** 3

const T0 = '2026-01-01T00:00:00.000Z'
const seedPlans = () => [
  { id: 1, name: 'Miễn phí', maxVaults: 1, maxStorageBytes: 1 * GB, price: 0, durationDays: 0, isActive: true, createdAt: T0, updatedAt: T0 },
  { id: 2, name: 'Tiêu chuẩn', maxVaults: 5, maxStorageBytes: 10 * GB, price: 199000, durationDays: 30, isActive: true, createdAt: T0, updatedAt: T0 },
  { id: 3, name: 'Gia đình', maxVaults: 20, maxStorageBytes: 100 * GB, price: 1990000, durationDays: 365, isActive: true, createdAt: T0, updatedAt: T0 },
]

// plans: danh mục gói (Admin sửa được). subscriptions: gói HIỆN TẠI theo userId (Chủ sở hữu đọc). history: mọi lần đăng ký (Admin đọc).
const seed = () => ({ version: VERSION, nextTransactionId: 1000, nextPlanId: 4, nextSubscriptionId: 1, plans: seedPlans(), subscriptions: {}, history: [], transactions: [] })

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

/** Gói Chủ sở hữu nhìn thấy: chỉ gói đang bật. */
export const listMockPlans = () => paymentDb().plans.filter((p) => p.isActive)
/** Mọi gói (kể cả đã tắt) — Admin và tra cứu theo id. */
export const listAllMockPlans = () => paymentDb().plans
export const findMockPlan = (id) => paymentDb().plans.find((p) => p.id === Number(id))

/** Ghi nhận một lần đăng ký: cập nhật gói hiện tại và thêm vào lịch sử. */
export function recordSubscription(userId, plan, { days, source }) {
  const db = paymentDb()
  const now = new Date()
  const startsAt = now.toISOString()
  const expiresAt = new Date(now.getTime() + (days ?? plan.durationDays) * 86400000).toISOString()
  db.subscriptions[userId] = { planId: plan.id, startDate: startsAt, endDate: expiresAt, source }
  db.history.unshift({ subscriptionId: db.nextSubscriptionId++, userId, planId: plan.id, startsAt, expiresAt, createdAt: startsAt, source, cancelled: false })
  return db.subscriptions[userId]
}
