import { http, HttpResponse } from 'msw'
import { db } from '../db'
import { userFromRequest } from '../helpers'
import { findMockPlan, listAllMockPlans, paymentDb, persistPaymentDb, recordSubscription } from '../paymentDb'

// Mock Admin cho gói dịch vụ, giao dịch, đăng ký, cấu hình VNPay (khớp swagger /api/v1/admin/*). Dùng chung kho với paymentHandlers.
const API = '*/api/v1/admin'
const DAY = 86400000

const problem = (status, code, detail) => HttpResponse.json({ status, title: detail, detail, code }, { status })

function adminFrom(request) {
  const user = userFromRequest(request)
  if (!user) return { err: problem(401, 'UNAUTHENTICATED', 'Unauthorized') }
  if (!user.roles.includes('Admin')) return { err: problem(403, 'FORBIDDEN', 'Forbidden') }
  return { user }
}

const userOf = (id) => db().users.find((u) => u.id === Number(id))
const names = (id) => ({ userEmail: userOf(id)?.email ?? '', userFullName: userOf(id)?.fullName ?? '' })
const q = (request) => new URL(request.url).searchParams

function paged(items, request) {
  const page = Number(q(request).get('Page')) || 1
  const pageSize = Number(q(request).get('PageSize')) || 10
  return HttpResponse.json({ items: items.slice((page - 1) * pageSize, page * pageSize), page, pageSize, totalCount: items.length })
}

const inRange = (iso, request) => {
  const from = q(request).get('From')
  const to = q(request).get('To')
  return (!from || iso >= from) && (!to || iso <= to)
}
const matches = (text, term) => !term || text.toLowerCase().includes(term.toLowerCase())

const planDto = (p) => ({
  id: p.id, name: p.name, price: p.price, durationDays: p.durationDays, maxVaults: p.maxVaults, maxStorageBytes: p.maxStorageBytes,
  isActive: p.isActive, isFree: !(p.price > 0), activeSubscribers: activeCount(p.id), createdAt: p.createdAt, updatedAt: p.updatedAt,
})

const isActiveSub = (userId, h) => !h.cancelled && paymentDb().subscriptions[userId]?.endDate === h.expiresAt && new Date(h.expiresAt) > new Date()
const activeCount = (planId) => paymentDb().history.filter((h) => h.planId === planId && isActiveSub(h.userId, h)).length

const statusOf = (h) => (h.cancelled ? 'Cancelled' : isActiveSub(h.userId, h) ? 'Active' : 'Expired')
const subDto = (h) => ({
  subscriptionId: h.subscriptionId, userId: h.userId, ...names(h.userId), planId: h.planId, planName: findMockPlan(h.planId)?.name ?? '',
  status: statusOf(h), startsAt: h.startsAt, expiresAt: h.expiresAt, createdAt: h.createdAt, source: h.source,
})

const payDto = (t) => ({
  transactionId: t.transactionId, userId: t.userId, ...names(t.userId), planId: t.planId, planName: t.planName, amount: t.amount, status: t.status,
  txnRef: t.txnRef ?? null, vnpTransactionNo: t.vnpTransactionNo ?? (t.status === 'Success' ? `1${t.transactionId}0000` : null),
  bankCode: t.bankCode ?? null, responseCode: t.responseCode ?? null, transactionStatus: t.status === 'Success' ? '00' : null,
  failureReason: t.failureReason ?? null, confirmedBy: t.status === 'Success' ? 'IPN/Return' : null, createdAt: t.createdAt, paidAt: t.paidAt ?? null,
})

function validatePlan(body, { creating }) {
  const price = Number(body.price)
  if (!String(body.name ?? '').trim()) return 'Name is required'
  if (!(price >= 0)) return 'Price must be 0 or more'
  if (price > 0 && !(Number(body.durationDays) > 0)) return 'DurationDays must be above 0 for a paid plan'
  if (!(Number(body.maxVaults) >= 1) || !(Number(body.maxStorageBytes) > 0)) return 'Limits must be positive'
  if (creating && price === 0 && listAllMockPlans().some((p) => !(p.price > 0))) return 'Only one plan may be free'
  return ''
}

const reasonError = (body) => (!String(body.reason ?? '').trim() || String(body.reason).length > 500 ? 'Reason is required (up to 500 characters)' : '')

export const adminPaymentHandlers = [
  http.get(`${API}/integrations/vnpay`, ({ request }) => {
    const { err } = adminFrom(request)
    if (err) return err
    return HttpResponse.json({
      configured: true, missingItems: [], tmnCodeMasked: 'RS****YA', baseUrl: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html',
      returnUrl: 'https://digital-vault-psi.vercel.app/payment/vnpay-return',
      allowedReturnUrls: ['https://digital-vault-psi.vercel.app/payment/vnpay-return', 'http://localhost:50808/payment/vnpay-return'],
    })
  }),

  http.post(`${API}/integrations/vnpay/check`, ({ request }) => {
    const { err } = adminFrom(request)
    if (err) return err
    return HttpResponse.json({
      ok: true, tmnCodeMasked: 'RS****YA', baseUrl: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html',
      returnUrl: 'https://digital-vault-psi.vercel.app/payment/vnpay-return', checkedAt: new Date().toISOString(),
      checks: [{ name: 'TmnCode', ok: true, message: 'Đã cấu hình' }, { name: 'HashSecret', ok: true, message: 'Đã cấu hình' }, { name: 'Ký thử', ok: true, message: 'Chữ ký khớp' }],
      note: 'Kiểm tra nội bộ, không gọi sang VNPay.',
    })
  }),

  http.get(`${API}/subscription-plans`, ({ request }) => {
    const { err } = adminFrom(request)
    return err ?? HttpResponse.json(listAllMockPlans().map(planDto))
  }),

  http.post(`${API}/subscription-plans`, async ({ request }) => {
    const { err } = adminFrom(request)
    if (err) return err
    const body = await request.json().catch(() => ({}))
    const bad = validatePlan(body, { creating: true })
    if (bad) return problem(400, 'VALIDATION_ERROR', bad)
    const state = paymentDb()
    const now = new Date().toISOString()
    const plan = {
      id: state.nextPlanId++, name: body.name.trim(), price: Number(body.price), durationDays: Number(body.price) > 0 ? Number(body.durationDays) : 0,
      maxVaults: Number(body.maxVaults), maxStorageBytes: Number(body.maxStorageBytes), isActive: body.isActive !== false, createdAt: now, updatedAt: now,
    }
    state.plans.push(plan)
    persistPaymentDb()
    return HttpResponse.json(planDto(plan), { status: 201 })
  }),

  http.put(`${API}/subscription-plans/:id`, async ({ request, params }) => {
    const { err } = adminFrom(request)
    if (err) return err
    const plan = findMockPlan(params.id)
    if (!plan) return problem(404, 'NOT_FOUND', 'Plan not found')
    const body = await request.json().catch(() => ({}))
    const bad = validatePlan(body, { creating: false })
    if (bad) return problem(400, 'VALIDATION_ERROR', bad)
    Object.assign(plan, {
      name: body.name.trim(), price: Number(body.price), durationDays: Number(body.price) > 0 ? Number(body.durationDays) : 0,
      maxVaults: Number(body.maxVaults), maxStorageBytes: Number(body.maxStorageBytes), updatedAt: new Date().toISOString(),
    })
    persistPaymentDb()
    return HttpResponse.json(planDto(plan))
  }),

  ...['activate', 'deactivate'].map((verb) => http.post(`${API}/subscription-plans/:id/${verb}`, ({ request, params }) => {
    const { err } = adminFrom(request)
    if (err) return err
    const plan = findMockPlan(params.id)
    if (!plan) return problem(404, 'NOT_FOUND', 'Plan not found')
    plan.isActive = verb === 'activate'
    plan.updatedAt = new Date().toISOString()
    persistPaymentDb()
    return HttpResponse.json(planDto(plan))
  })),

  http.get(`${API}/payments`, ({ request }) => {
    const { err } = adminFrom(request)
    if (err) return err
    const sp = q(request)
    const rows = paymentDb().transactions.map(payDto).filter((t) => (
      (!sp.get('Status') || t.status === sp.get('Status'))
      && (!sp.get('PlanId') || t.planId === Number(sp.get('PlanId')))
      && (!sp.get('UserId') || t.userId === Number(sp.get('UserId')))
      && matches(`${t.userFullName} ${t.userEmail} ${t.txnRef ?? ''} ${t.transactionId}`, sp.get('Search'))
      && matches(t.txnRef ?? '', sp.get('TransactionCode'))
      && inRange(t.createdAt, request)
    ))
    return paged(rows, request)
  }),

  http.get(`${API}/payments/:id`, ({ request, params }) => {
    const { err } = adminFrom(request)
    if (err) return err
    const t = paymentDb().transactions.find((x) => x.transactionId === Number(params.id))
    return t ? HttpResponse.json(payDto(t)) : problem(404, 'NOT_FOUND', 'Transaction not found')
  }),

  http.get(`${API}/subscriptions`, ({ request }) => {
    const { err } = adminFrom(request)
    if (err) return err
    const sp = q(request)
    const rows = paymentDb().history.map(subDto).filter((s) => (
      (!sp.get('PlanId') || s.planId === Number(sp.get('PlanId')))
      && (!sp.get('Status') || s.status === sp.get('Status'))
      && matches(`${s.userFullName} ${s.userEmail}`, sp.get('Search'))
      && inRange(s.startsAt, request)
    ))
    return paged(rows, request)
  }),

  http.get(`${API}/subscriptions/:userId`, ({ request, params }) => {
    const { err } = adminFrom(request)
    if (err) return err
    const user = userOf(params.userId)
    if (!user) return problem(404, 'NOT_FOUND', 'User not found')
    const state = paymentDb()
    const sub = state.subscriptions[user.id]
    const live = sub && new Date(sub.endDate) > new Date() ? sub : null
    const plan = live ? findMockPlan(live.planId) : listAllMockPlans().find((p) => !(p.price > 0))
    return HttpResponse.json({
      userId: user.id, userEmail: user.email, userFullName: user.fullName,
      current: {
        planId: plan.id, planName: plan.name, isFree: !(plan.price > 0), maxVaults: plan.maxVaults, maxStorageBytes: plan.maxStorageBytes,
        startDate: live?.startDate ?? null, endDate: live?.endDate ?? null, usage: { vaultCount: 1, storageUsedBytes: 256 * 1024 * 1024 },
      },
      history: state.history.filter((h) => h.userId === user.id).map(subDto),
    })
  }),

  http.post(`${API}/subscriptions/:userId/grant`, async ({ request, params }) => {
    const { err } = adminFrom(request)
    if (err) return err
    if (!userOf(params.userId)) return problem(404, 'NOT_FOUND', 'User not found')
    const body = await request.json().catch(() => ({}))
    const plan = findMockPlan(body.planId)
    if (!plan) return problem(404, 'NOT_FOUND', 'Plan not found')
    if (!(plan.price > 0)) return problem(422, 'PLAN_NOT_PURCHASABLE', 'The free plan cannot be granted')
    const days = body.durationDays == null ? null : Number(body.durationDays)
    if (days != null && !(days >= 1 && days <= 3650)) return problem(400, 'VALIDATION_ERROR', 'DurationDays must be 1..3650')
    const bad = reasonError(body)
    if (bad) return problem(400, 'VALIDATION_ERROR', bad)
    recordSubscription(Number(params.userId), plan, { days, source: 'AdminGrant' })
    persistPaymentDb()
    return HttpResponse.json({ ok: true })
  }),

  http.post(`${API}/subscriptions/:userId/extend`, async ({ request, params }) => {
    const { err } = adminFrom(request)
    if (err) return err
    const body = await request.json().catch(() => ({}))
    const state = paymentDb()
    const sub = state.subscriptions[Number(params.userId)]
    if (!sub || new Date(sub.endDate) <= new Date()) return problem(404, 'NO_ACTIVE_SUBSCRIPTION', 'The user has no active paid subscription')
    const days = Number(body.days)
    if (!(days >= 1 && days <= 3650)) return problem(400, 'VALIDATION_ERROR', 'Days must be 1..3650')
    const bad = reasonError(body)
    if (bad) return problem(400, 'VALIDATION_ERROR', bad)
    const entry = state.history.find((h) => h.userId === Number(params.userId) && h.expiresAt === sub.endDate)
    sub.endDate = new Date(new Date(sub.endDate).getTime() + days * DAY).toISOString()
    if (entry) entry.expiresAt = sub.endDate
    persistPaymentDb()
    return HttpResponse.json({ ok: true })
  }),

  http.post(`${API}/subscriptions/:userId/cancel`, async ({ request, params }) => {
    const { err } = adminFrom(request)
    if (err) return err
    const body = await request.json().catch(() => ({}))
    const state = paymentDb()
    const sub = state.subscriptions[Number(params.userId)]
    if (!sub || new Date(sub.endDate) <= new Date()) return problem(404, 'NO_ACTIVE_SUBSCRIPTION', 'The user has no active paid subscription')
    const bad = reasonError(body)
    if (bad) return problem(400, 'VALIDATION_ERROR', bad)
    const entry = state.history.find((h) => h.userId === Number(params.userId) && h.expiresAt === sub.endDate)
    if (entry) entry.cancelled = true
    delete state.subscriptions[Number(params.userId)]
    persistPaymentDb()
    return HttpResponse.json({ ok: true })
  }),
]
