import { http, HttpResponse } from 'msw'
import { findMockPlan, listAllMockPlans, listMockPlans, paymentDb, persistPaymentDb, recordSubscription } from '../paymentDb'
import { ownerDb } from '../ownerDb'
import { userFromRequest } from '../helpers'

// Mock gọn cho tag Subscriptions + Payments (chỉ Chủ sở hữu). Cổng VNPay giả nằm ở trang /payment/mock-vnpay.
const API = '*/api/v1'

function problem(status, code, detail) {
  return HttpResponse.json({ status, title: detail, detail, ...(code ? { code } : {}) }, { status })
}

function ownerFrom(request) {
  const user = userFromRequest(request)
  if (!user) return { err: problem(401, 'UNAUTHENTICATED', 'Unauthorized') }
  if (!user.roles.includes('Owner')) return { err: problem(403, 'FORBIDDEN', 'Forbidden') }
  return { user }
}

const freePlan = () => listAllMockPlans().find((p) => !(p.price > 0))

function currentSubscription(userId) {
  const sub = paymentDb().subscriptions[userId]
  if (sub && new Date(sub.endDate) > new Date()) return sub
  return null
}

const toListItem = (t) => ({
  transactionId: t.transactionId, planName: t.planName, amount: t.amount, paymentMethod: 'VNPay', status: t.status,
  transactionCode: t.transactionCode ?? null, createdAt: t.createdAt, paidAt: t.paidAt ?? null,
  failureReason: t.failureReason ?? null, bankCode: t.bankCode ?? null,
})

export const paymentHandlers = [
  http.get(`${API}/subscription-plans`, ({ request }) => {
    const user = userFromRequest(request)
    return user ? HttpResponse.json(listMockPlans()) : problem(401, 'UNAUTHENTICATED', 'Unauthorized')
  }),

  http.get(`${API}/me/subscription`, ({ request }) => {
    const { user, err } = ownerFrom(request)
    if (err) return err
    const sub = currentSubscription(user.id)
    const plan = sub ? findMockPlan(sub.planId) : freePlan()
    return HttpResponse.json({
      planId: plan.id, planName: plan.name, isFree: !(plan.price > 0), maxVaults: plan.maxVaults, maxStorageBytes: plan.maxStorageBytes,
      startDate: sub?.startDate ?? null, endDate: sub?.endDate ?? null,
      usage: { vaultCount: ownerDb().vaults.filter(v => v.ownerId === user.id && !['Closed', 'Removed'].includes(v.status)).length, storageUsedBytes: ownerDb().documents.filter(d => d.uploadedBy === user.id).reduce((sum, d) => sum + d.size, ownerDb().deletedDocumentUsage?.[user.id] || 0) },
    })
  }),

  http.post(`${API}/payments/vnpay`, async ({ request }) => {
    const { user, err } = ownerFrom(request)
    if (err) return err
    const { planId, returnUrl } = await request.json().catch(() => ({}))
    if (returnUrl && !/^https?:\/\/(localhost(:\d+)?|digital-vault-psi\.vercel\.app)\//.test(returnUrl)) return problem(400, 'INVALID_RETURN_URL', 'Return URL is not allowed')
    const plan = findMockPlan(planId)
    if (!plan || !plan.isActive) return problem(404, 'NOT_FOUND', 'Plan not found')
    if (!(plan.price > 0)) return problem(422, 'PLAN_NOT_PURCHASABLE', 'The plan cannot be purchased')
    const db = paymentDb()
    const transactionId = db.nextTransactionId++
    const now = new Date()
    db.transactions.unshift({
      transactionId, userId: user.id, planId: plan.id, planName: plan.name, amount: plan.price, status: 'Pending', createdAt: now.toISOString(), txnRef: `TXN${transactionId}`,
    })
    persistPaymentDb()
    return HttpResponse.json({
      transactionId, amount: plan.price, expiresAt: new Date(now.getTime() + 15 * 60000).toISOString(),
      paymentUrl: `${new URL(request.url).origin}/payment/mock-vnpay?vnp_TxnRef=${transactionId}&vnp_Amount=${plan.price * 100}`,
    })
  }),

  // FE chuyển nguyên query `vnp_*`. Mock: vnp_SecureHash=invalid → chữ ký sai; vnp_ResponseCode=00 → thành công.
  http.get(`${API}/payments/vnpay/return`, ({ request }) => {
    const { user, err } = ownerFrom(request)
    if (err) return err
    const q = new URL(request.url).searchParams
    if (q.get('vnp_SecureHash') === 'invalid') return problem(400, 'INVALID_PAYMENT_SIGNATURE', 'Invalid signature')
    const txn = paymentDb().transactions.find((t) => t.transactionId === Number(q.get('vnp_TxnRef')) && t.userId === user.id)
    if (!txn) return problem(404, 'NOT_FOUND', 'Transaction not found')
    const code = q.get('vnp_ResponseCode')
    if (txn.status === 'Pending') {
      if (code === 'pending') {
        return HttpResponse.json({ transactionId: txn.transactionId, status: 'Pending', planName: txn.planName, amount: txn.amount, paidAt: null, responseCode: null, message: 'Giao dịch đang được xử lý.' })
      }
      txn.responseCode = code
      if (code === '00') {
        const now = new Date()
        txn.status = 'Success'
        txn.paidAt = now.toISOString()
        txn.transactionCode = `VNP${txn.transactionId}`
        txn.bankCode = q.get('vnp_BankCode') || 'NCB'
        recordSubscription(user.id, findMockPlan(txn.planId), { source: 'Payment' })
      } else {
        txn.status = 'Failed'
        txn.bankCode = q.get('vnp_BankCode') || null
        txn.failureReason = code === '24' ? 'Khách hàng hủy giao dịch' : 'Giao dịch không thành công'
      }
      persistPaymentDb()
    }
    return HttpResponse.json({
      transactionId: txn.transactionId, status: txn.status, planName: txn.planName, amount: txn.amount, paidAt: txn.paidAt ?? null,
      responseCode: txn.responseCode ?? null,
      message: txn.status === 'Success' ? 'Thanh toán thành công.' : 'Khách hàng đã hủy hoặc thanh toán không thành công.',
    })
  }),

  http.get(`${API}/payments`, ({ request }) => {
    const { user, err } = ownerFrom(request)
    if (err) return err
    const url = new URL(request.url)
    const page = Number(url.searchParams.get('Page')) || 1
    const pageSize = Number(url.searchParams.get('PageSize')) || 10
    const mine = paymentDb().transactions.filter((t) => t.userId === user.id)
    return HttpResponse.json({ items: mine.slice((page - 1) * pageSize, page * pageSize).map(toListItem), page, pageSize, totalCount: mine.length })
  }),
]
