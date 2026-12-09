import axiosClient from './axiosClient'

// Admin: gói dịch vụ, giao dịch, đăng ký, cấu hình VNPay — swagger BE /api/v1/admin/*.

const clean = (params) => Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''))

/** GET /admin/integrations/vnpay → VnPayStatusDto { configured, missingItems[], tmnCodeMasked, baseUrl, returnUrl, allowedReturnUrls[] } */
export async function getVnPayStatus(signal) {
  const res = await axiosClient.get('/admin/integrations/vnpay', { signal })
  return res.data
}

/** POST /admin/integrations/vnpay/check → VnPayCheckResultDto { ok, checks[{name,ok,message}], tmnCodeMasked, baseUrl, returnUrl, checkedAt, note } */
export async function checkVnPay() {
  const res = await axiosClient.post('/admin/integrations/vnpay/check')
  return res.data
}

/** GET /admin/subscription-plans → AdminPlanDto[] (kể cả gói đã tắt) */
export async function listPlans(signal) {
  const res = await axiosClient.get('/admin/subscription-plans', { signal })
  return res.data
}

/** POST /admin/subscription-plans { name, price, durationDays, maxVaults, maxStorageBytes, isActive } → AdminPlanDto */
export async function createPlan(body) {
  const res = await axiosClient.post('/admin/subscription-plans', body)
  return res.data
}

/** PUT /admin/subscription-plans/{id} { name, price, durationDays, maxVaults, maxStorageBytes } → AdminPlanDto */
export async function updatePlan(id, body) {
  const res = await axiosClient.put(`/admin/subscription-plans/${id}`, body)
  return res.data
}

/** POST /admin/subscription-plans/{id}/activate | deactivate → AdminPlanDto */
export async function setPlanActive(id, active) {
  const res = await axiosClient.post(`/admin/subscription-plans/${id}/${active ? 'activate' : 'deactivate'}`)
  return res.data
}

/** GET /admin/payments?Status&PlanId&UserId&Search&TransactionCode&From&To&Page&PageSize → AdminPaymentDtoPagedResult */
export async function listPayments({ status, planId, userId, search, transactionCode, from, to, page = 1, pageSize = 10 } = {}, signal) {
  const params = clean({ Status: status, PlanId: planId, UserId: userId, Search: search, TransactionCode: transactionCode, From: from, To: to, Page: page, PageSize: pageSize })
  const res = await axiosClient.get('/admin/payments', { params, signal })
  return res.data
}

/** GET /admin/payments/{id} → AdminPaymentDto */
export async function getPayment(id) {
  const res = await axiosClient.get(`/admin/payments/${id}`)
  return res.data
}

/** GET /admin/subscriptions?PlanId&Status&Search&From&To&Page&PageSize → AdminSubscriptionDtoPagedResult */
export async function listSubscriptions({ planId, status, search, from, to, page = 1, pageSize = 10 } = {}, signal) {
  const params = clean({ PlanId: planId, Status: status, Search: search, From: from, To: to, Page: page, PageSize: pageSize })
  const res = await axiosClient.get('/admin/subscriptions', { params, signal })
  return res.data
}

/** GET /admin/subscriptions/{userId} → AdminOwnerSubscriptionDto { userId, userEmail, userFullName, current, history[] } */
export async function getOwnerSubscription(userId) {
  const res = await axiosClient.get(`/admin/subscriptions/${userId}`)
  return res.data
}

/** POST /admin/subscriptions/{userId}/grant { planId, durationDays?, reason } */
export async function grantSubscription(userId, body) {
  const res = await axiosClient.post(`/admin/subscriptions/${userId}/grant`, body)
  return res.data
}

/** POST /admin/subscriptions/{userId}/extend { days, reason } */
export async function extendSubscription(userId, body) {
  const res = await axiosClient.post(`/admin/subscriptions/${userId}/extend`, body)
  return res.data
}

/** POST /admin/subscriptions/{userId}/cancel { reason } */
export async function cancelSubscription(userId, body) {
  const res = await axiosClient.post(`/admin/subscriptions/${userId}/cancel`, body)
  return res.data
}
