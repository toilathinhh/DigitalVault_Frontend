import axiosClient from './axiosClient'

// Gói dịch vụ và thanh toán VNPay — tag Subscriptions + Payments trong swagger BE /api/v1 (chỉ dành cho Chủ sở hữu).

/** GET /subscription-plans → SubscriptionPlanDto[] { id, name, maxVaults, maxStorageBytes, price, durationDays } */
export async function listPlans() {
  const res = await axiosClient.get('/subscription-plans')
  return res.data
}

/** GET /me/subscription → MySubscriptionDto { planId, planName, isFree, maxVaults, maxStorageBytes, startDate, endDate, usage } */
export async function getMySubscription(signal) {
  const res = await (signal ? axiosClient.get('/me/subscription', { signal }) : axiosClient.get('/me/subscription'))
  return res.data
}

/**
 * POST /payments/vnpay { planId, returnUrl? } → VnPayPaymentDto { transactionId, paymentUrl, amount, expiresAt }.
 * `returnUrl`: trang VNPay đưa người dùng về (phải nằm trong allowedReturnUrls của BE) — để thử ở localhost.
 * Nếu BE từ chối returnUrl (400) thì gửi lại KHÔNG kèm để BE dùng địa chỉ mặc định.
 * Lỗi: 422 PLAN_NOT_PURCHASABLE (gói miễn phí…), 404, 429 RATE_LIMITED, 503 PAYMENT_NOT_CONFIGURED.
 */
export async function createVnPayPayment(planId, { returnUrl } = {}) {
  try {
    const res = await axiosClient.post('/payments/vnpay', returnUrl ? { planId, returnUrl } : { planId })
    return res.data
  } catch (err) {
    if (returnUrl && err?.status === 400) {
      const res = await axiosClient.post('/payments/vnpay', { planId })
      return res.data
    }
    throw err
  }
}

/** Địa chỉ trang kết quả của chính nơi đang chạy FE (localhost hay production). */
export const currentReturnUrl = () => `${window.location.origin}/payment/vnpay-return`

/**
 * GET /payments/vnpay/return — FE chuyển NGUYÊN chuỗi query `vnp_*` mà VNPay gắn vào link trả về.
 * Giữ nguyên chuỗi gốc (không parse lại) để BE kiểm chữ ký đúng. Gọi lại nhiều lần vẫn an toàn (idempotent).
 * → PaymentResultDto { transactionId, status: Pending|Success|Failed, planName, amount, paidAt, responseCode, message }.
 * Lỗi: 400 INVALID_PAYMENT_SIGNATURE / INVALID_PAYMENT_AMOUNT, 404, 503.
 * @param {string} search chuỗi query của trang, ví dụ "?vnp_Amount=...&vnp_SecureHash=..."
 */
export async function finalizeVnPayReturn(search) {
  const query = search?.startsWith('?') ? search : `?${search ?? ''}`
  const res = await axiosClient.get(`/payments/vnpay/return${query}`)
  return res.data
}

/** GET /payments?Page&PageSize → PaymentListItemDtoPagedResult (mới nhất trước) */
export async function listPayments({ page = 1, pageSize = 10 } = {}) {
  const res = await axiosClient.get('/payments', { params: { Page: page, PageSize: pageSize } })
  return res.data
}
