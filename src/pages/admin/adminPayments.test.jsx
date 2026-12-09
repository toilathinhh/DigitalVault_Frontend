import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { createVnPayPayment } from '../../callapi/paymentApi'
import { DEMO_PASSWORD } from '../../mocks/db'
import { findMockPlan, paymentDb, persistPaymentDb, recordSubscription } from '../../mocks/paymentDb'
import { server } from '../../mocks/server'
import { renderApp } from '../../test/renderApp'

const location = () => screen.getByTestId('location').textContent
const MINH_ANH = 7 // minhanh@example.com — Chủ sở hữu

async function loginAsAdmin(user) {
  renderApp('/login')
  const form = await screen.findByRole('form', { name: 'Đăng nhập' })
  await user.click(within(form).getByLabelText('Email'))
  await user.paste('admin@example.com')
  await user.click(within(form).getByLabelText('Mật khẩu'))
  await user.paste(DEMO_PASSWORD)
  await user.click(within(form).getByRole('button', { name: 'Đăng nhập' }))
  await waitFor(() => expect(location()).toBe('/admin/users'))
}

const addTransaction = (fields) => {
  const db = paymentDb()
  const transactionId = db.nextTransactionId++
  db.transactions.unshift({ transactionId, userId: MINH_ANH, planId: 2, planName: 'Tiêu chuẩn', amount: 199000, status: 'Success', createdAt: new Date().toISOString(), txnRef: `TXN${transactionId}`, ...fields })
  persistPaymentDb()
  return transactionId
}

describe('Admin – gói dịch vụ', () => {
  it('plans_ListAddEditAndValidation', async () => {
    const user = userEvent.setup()
    await loginAsAdmin(user)
    renderApp('/admin/plans')
    const table = await screen.findByRole('table', { name: 'Danh sách gói dịch vụ' })
    expect(within(table).getByText('Tiêu chuẩn')).toBeInTheDocument()
    expect(within(table).getByText('Gia đình')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Thêm gói/ }))
    const form = await screen.findByRole('form', { name: 'Thêm gói dịch vụ' })
    await user.click(within(form).getByRole('button', { name: 'Thêm gói' }))
    expect(await within(form).findByText('Vui lòng nhập tên gói.')).toBeInTheDocument()
    expect(within(form).getByText('Số kho tối thiểu là 1.')).toBeInTheDocument()

    await user.type(within(form).getByLabelText(/Tên gói/), 'Doanh nghiệp')
    await user.type(within(form).getByLabelText(/Giá/), '499000')
    await user.clear(within(form).getByLabelText(/Thời hạn/))
    await user.type(within(form).getByLabelText(/Thời hạn/), '30')
    await user.type(within(form).getByLabelText(/Số kho/), '50')
    await user.type(within(form).getByLabelText(/Dung lượng/), '200')
    await user.click(within(form).getByRole('button', { name: 'Thêm gói' }))

    expect(await screen.findByText('Đã thêm gói "Doanh nghiệp".')).toBeInTheDocument()
    expect(paymentDb().plans.at(-1)).toMatchObject({ name: 'Doanh nghiệp', price: 499000, maxVaults: 50, maxStorageBytes: 200 * 1024 ** 3, isActive: true })

    await user.click(await screen.findByRole('button', { name: 'Sửa gói Doanh nghiệp' }))
    const edit = await screen.findByRole('form', { name: 'Sửa gói dịch vụ' })
    await user.clear(within(edit).getByLabelText(/Giá/))
    await user.type(within(edit).getByLabelText(/Giá/), '450000')
    await user.click(within(edit).getByRole('button', { name: 'Lưu thay đổi' }))
    expect(await screen.findByText('Đã lưu gói "Doanh nghiệp".')).toBeInTheDocument()
    expect(paymentDb().plans.at(-1).price).toBe(450000)
  })

  it('plans_FreePlan_PriceLockedAndSecondFreePlanRejected', async () => {
    const user = userEvent.setup()
    await loginAsAdmin(user)
    renderApp('/admin/plans')
    await user.click(await screen.findByRole('button', { name: 'Sửa gói Miễn phí' }))
    const edit = await screen.findByRole('form', { name: 'Sửa gói dịch vụ' })
    expect(within(edit).getByLabelText(/Giá/)).toBeDisabled()
    await user.click(within(edit).getByRole('button', { name: 'Hủy' }))

    await user.click(screen.getByRole('button', { name: /Thêm gói/ }))
    const form = await screen.findByRole('form', { name: 'Thêm gói dịch vụ' })
    await user.type(within(form).getByLabelText(/Tên gói/), 'Miễn phí 2')
    await user.type(within(form).getByLabelText(/Giá/), '0')
    await user.clear(within(form).getByLabelText(/Thời hạn/))
    await user.type(within(form).getByLabelText(/Thời hạn/), '0')
    await user.type(within(form).getByLabelText(/Số kho/), '1')
    await user.type(within(form).getByLabelText(/Dung lượng/), '1')
    await user.click(within(form).getByRole('button', { name: 'Thêm gói' }))
    expect(await within(form).findByText(/Only one plan may be free|một gói miễn phí/i)).toBeInTheDocument()
  })

  it('plans_Deactivate_WarnsAboutSubscribersButStillAllows', async () => {
    recordSubscription(MINH_ANH, findMockPlan(2), { source: 'Payment' })
    persistPaymentDb()
    const user = userEvent.setup()
    await loginAsAdmin(user)
    renderApp('/admin/plans')
    await user.click(await screen.findByRole('button', { name: 'Tắt gói Tiêu chuẩn' }))
    expect(await screen.findByText(/Hiện có 1 người đang dùng gói này/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Tắt gói' }))
    expect(await screen.findByText('Đã tắt gói "Tiêu chuẩn".')).toBeInTheDocument()
    expect(findMockPlan(2).isActive).toBe(false)
    expect(await screen.findByRole('button', { name: 'Bật gói Tiêu chuẩn' })).toBeInTheDocument()
  })
})

describe('Admin – giao dịch', () => {
  it('payments_FilterByStatusAndOpenDetail', async () => {
    addTransaction({ status: 'Success', bankCode: 'NCB', responseCode: '00' })
    addTransaction({ status: 'Failed', bankCode: 'VCB', responseCode: '24', failureReason: 'Khách hàng hủy giao dịch' })
    const user = userEvent.setup()
    await loginAsAdmin(user)
    renderApp('/admin/plans')
    await user.click(await screen.findByRole('tab', { name: 'Giao dịch' }))
    const table = await screen.findByRole('table', { name: 'Danh sách giao dịch thanh toán' })
    await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(3))

    await user.selectOptions(screen.getByLabelText('Lọc theo trạng thái giao dịch'), 'Failed')
    await waitFor(() => expect(within(screen.getByRole('table', { name: 'Danh sách giao dịch thanh toán' })).getAllByRole('row')).toHaveLength(2))
    await user.click(within(screen.getByRole('table', { name: 'Danh sách giao dịch thanh toán' })).getAllByRole('row')[1])
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText('Khách hàng hủy giao dịch')).toBeInTheDocument()
    expect(within(dialog).getByText('VCB')).toBeInTheDocument()
  })
})

describe('Admin – đăng ký gói', () => {
  it('subscriptions_GrantExtendAndCancel_RequireReasonAndUpdate', async () => {
    const user = userEvent.setup()
    await loginAsAdmin(user)
    renderApp(`/admin/subscriptions/${MINH_ANH}`)
    expect(await screen.findByRole('heading', { name: 'Gói hiện tại: Miễn phí' })).toBeInTheDocument()
    // Gói miễn phí: chưa có gia hạn / hủy.
    expect(screen.queryByRole('button', { name: /Gia hạn/ })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Tặng gói/ }))
    const grant = await screen.findByRole('form', { name: 'Tặng gói dịch vụ' })
    await user.click(within(grant).getByRole('button', { name: 'Tặng gói dịch vụ' }))
    expect(await within(grant).findByText('Vui lòng nhập lý do.')).toBeInTheDocument()
    await user.type(within(grant).getByLabelText(/Lý do/), 'Khách hàng thân thiết')
    await user.click(within(grant).getByRole('button', { name: 'Tặng gói dịch vụ' }))
    expect(await screen.findByText('Đã tặng gói dịch vụ.')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Gói hiện tại: Tiêu chuẩn' })).toBeInTheDocument()
    expect(paymentDb().history[0]).toMatchObject({ userId: MINH_ANH, source: 'AdminGrant' })

    const before = paymentDb().subscriptions[MINH_ANH].endDate
    await user.click(screen.getByRole('button', { name: /Gia hạn/ }))
    const extend = await screen.findByRole('form', { name: 'Gia hạn gói' })
    await user.type(within(extend).getByLabelText(/Số ngày gia hạn/), '10')
    await user.type(within(extend).getByLabelText(/Lý do/), 'Bù thời gian lỗi')
    await user.click(within(extend).getByRole('button', { name: 'Gia hạn gói' }))
    expect(await screen.findByText('Đã gia hạn gói.')).toBeInTheDocument()
    expect(new Date(paymentDb().subscriptions[MINH_ANH].endDate).getTime() - new Date(before).getTime()).toBe(10 * 86400000)

    await user.click(screen.getByRole('button', { name: /Hủy gói/ }))
    const cancel = await screen.findByRole('form', { name: 'Hủy gói đang dùng' })
    await user.type(within(cancel).getByLabelText(/Lý do/), 'Khách yêu cầu')
    await user.click(within(cancel).getByRole('button', { name: 'Hủy gói đang dùng' }))
    expect(await screen.findByText(/Đã hủy gói/)).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Gói hiện tại: Miễn phí' })).toBeInTheDocument()
    expect(paymentDb().history[0].cancelled).toBe(true)
  })

  it('subscriptions_ListShowsHistoryAndOpensDetail', async () => {
    recordSubscription(MINH_ANH, findMockPlan(3), { source: 'Payment' })
    persistPaymentDb()
    const user = userEvent.setup()
    await loginAsAdmin(user)
    renderApp('/admin/subscriptions')
    const table = await screen.findByRole('table', { name: 'Danh sách đăng ký gói' })
    expect(await within(table).findByText('Gia đình')).toBeInTheDocument()
    expect(within(table).getByText('Đang hiệu lực')).toBeInTheDocument()
    await user.click(within(table).getByText('Gia đình'))
    expect(await screen.findByRole('heading', { name: 'Gói hiện tại: Gia đình' })).toBeInTheDocument()
  })

  it('subscriptions_ExtendWithoutActiveSubscription_ShowsBackendError', async () => {
    server.use(http.post('*/api/v1/admin/subscriptions/:userId/extend', () => HttpResponse.json(
      { status: 404, title: 'No active subscription', code: 'NO_ACTIVE_SUBSCRIPTION' }, { status: 404 },
    )))
    recordSubscription(MINH_ANH, findMockPlan(2), { source: 'Payment' })
    persistPaymentDb()
    const user = userEvent.setup()
    await loginAsAdmin(user)
    renderApp(`/admin/subscriptions/${MINH_ANH}`)
    await user.click(await screen.findByRole('button', { name: /Gia hạn/ }))
    const extend = await screen.findByRole('form', { name: 'Gia hạn gói' })
    await user.type(within(extend).getByLabelText(/Số ngày gia hạn/), '5')
    await user.type(within(extend).getByLabelText(/Lý do/), 'Thử')
    await user.click(within(extend).getByRole('button', { name: 'Gia hạn gói' }))
    expect(await within(extend).findByRole('alert')).toBeInTheDocument()
  })
})

describe('Admin – cấu hình VNPay', () => {
  it('integrations_VnPayCard_ShowsStatusAndRunsSelfCheck', async () => {
    const user = userEvent.setup()
    await loginAsAdmin(user)
    renderApp('/admin/integrations')
    const card = await screen.findByRole('region', { name: 'Cấu hình thanh toán VNPay' })
    expect(await within(card).findByText('Đã cấu hình đủ')).toBeInTheDocument()
    expect(within(card).queryByRole('alert')).not.toBeInTheDocument()
    expect(within(card).getByText('RS****YA')).toBeInTheDocument()
    await user.click(within(card).getByRole('button', { name: 'Kiểm tra cấu hình' }))
    expect(await within(card).findByText('Tự kiểm tra đạt (3/3 bước)')).toBeInTheDocument()
    expect(within(card).getByText(/Chữ ký khớp/)).toBeInTheDocument()
    // Đạt thì phần từng bước thu gọn.
    expect(within(card).getByText('Xem từng bước').closest('details')).not.toHaveAttribute('open')
  })

  it('integrations_VnPayCheckFails_OpensStepsAndMarksFailedOne', async () => {
    server.use(http.post('*/api/v1/admin/integrations/vnpay/check', () => HttpResponse.json({
      ok: false, checkedAt: '2026-12-09T10:00:00Z', note: '',
      checks: [{ name: 'TmnCode', ok: true, message: 'Đã cấu hình' }, { name: 'HashSecret', ok: false, message: 'Chưa cấu hình' }],
    })))
    const user = userEvent.setup()
    await loginAsAdmin(user)
    renderApp('/admin/integrations')
    const card = await screen.findByRole('region', { name: 'Cấu hình thanh toán VNPay' })
    await user.click(await within(card).findByRole('button', { name: 'Kiểm tra cấu hình' }))
    expect(await within(card).findByText('Tự kiểm tra chưa đạt (1/2 bước)')).toBeInTheDocument()
    expect(within(card).getByText('Xem từng bước').closest('details')).toHaveAttribute('open')
    expect(within(card).getByText(/Chưa cấu hình/).closest('li')).toHaveClass('text-danger')
  })

  it('integrations_VnPayStatusLoadFails_ShowsError', async () => {
    server.use(http.get('*/api/v1/admin/integrations/vnpay', () => HttpResponse.json({ status: 500, title: 'x' }, { status: 500 })))
    const user = userEvent.setup()
    await loginAsAdmin(user)
    renderApp('/admin/integrations')
    const card = await screen.findByRole('region', { name: 'Cấu hình thanh toán VNPay' })
    expect(await within(card).findByRole('alert')).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'Kiểm tra cấu hình' })).toBeDisabled()
  })
})

describe('Chủ sở hữu – returnUrl khi thanh toán', () => {
  it('createVnPayPayment_SendsReturnUrl', async () => {
    let body
    server.use(http.post('*/api/v1/payments/vnpay', async ({ request }) => {
      body = await request.json()
      return HttpResponse.json({ transactionId: 1, paymentUrl: 'https://pay', amount: 1, expiresAt: '2026-01-01T00:00:00Z' })
    }))
    await createVnPayPayment(2, { returnUrl: 'http://localhost:50808/payment/vnpay-return' })
    expect(body).toEqual({ planId: 2, returnUrl: 'http://localhost:50808/payment/vnpay-return' })
  })

  it('createVnPayPayment_ReturnUrlRejected_RetriesWithoutIt', async () => {
    const bodies = []
    server.use(http.post('*/api/v1/payments/vnpay', async ({ request }) => {
      const body = await request.json()
      bodies.push(body)
      if (body.returnUrl) return HttpResponse.json({ status: 400, title: 'Return URL not allowed' }, { status: 400 })
      return HttpResponse.json({ transactionId: 2, paymentUrl: 'https://pay', amount: 1, expiresAt: '2026-01-01T00:00:00Z' })
    }))
    const result = await createVnPayPayment(2, { returnUrl: 'http://evil.example/x' })
    expect(result.transactionId).toBe(2)
    expect(bodies).toEqual([{ planId: 2, returnUrl: 'http://evil.example/x' }, { planId: 2 }])
  })
})
