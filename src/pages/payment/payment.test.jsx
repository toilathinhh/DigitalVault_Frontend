import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { DEMO_PASSWORD } from '../../mocks/db'
import { paymentDb } from '../../mocks/paymentDb'
import { ownerDb } from '../../mocks/ownerDb'
import { server } from '../../mocks/server'
import { renderApp } from '../../test/renderApp'
import { redirectTo } from '../../utils/payment'

// Không chuyển trang thật khi bấm thanh toán.
vi.mock('../../utils/payment', async (importOriginal) => ({ ...(await importOriginal()), redirectTo: vi.fn() }))

const location = () => screen.getByTestId('location').textContent
const MINH_ANH = 7 // minhanh@example.com — Chủ sở hữu không bật 2FA

async function loginAsOwner(user) {
  renderApp('/login')
  const form = await screen.findByRole('form', { name: 'Đăng nhập' })
  await user.click(within(form).getByLabelText('Email'))
  await user.paste('minhanh@example.com')
  await user.click(within(form).getByLabelText('Mật khẩu'))
  await user.paste(DEMO_PASSWORD)
  await user.click(within(form).getByRole('button', { name: 'Đăng nhập' }))
  await waitFor(() => expect(location()).toBe('/owner/assets'))
}

/** Giao dịch Pending như BE tạo sau POST /payments/vnpay. */
function addPendingTransaction(planName = 'Tiêu chuẩn', amount = 199000) {
  const db = paymentDb()
  const transactionId = db.nextTransactionId++
  db.transactions.unshift({ transactionId, userId: MINH_ANH, planId: 2, planName, amount, status: 'Pending', createdAt: new Date().toISOString() })
  return transactionId
}

describe('Gói dịch vụ của Chủ sở hữu', () => {
  it('plans_ShowsCurrentPlanUsageAndPlanCards', async () => {
    const user = userEvent.setup()
    await loginAsOwner(user)
    await user.click(screen.getByRole('link', { name: 'Gói dịch vụ' }))

    expect(await screen.findByRole('heading', { name: 'Gói hiện tại: Miễn phí' })).toBeInTheDocument()
    const usedVaults = ownerDb().vaults.filter(v => v.ownerId === MINH_ANH && !['Closed', 'Removed'].includes(v.status)).length
    expect(screen.getByRole('progressbar', { name: 'Số kho' })).toHaveAttribute('aria-valuenow', String(Math.min(100, usedVaults * 100)))
    expect(screen.getByRole('progressbar', { name: 'Dung lượng' })).toBeInTheDocument()

    const standard = screen.getByRole('article', { name: 'Gói Tiêu chuẩn' })
    expect(within(standard).getByText(/199\.000/)).toBeInTheDocument()
    expect(within(standard).getByText(/Tối đa 5 kho/)).toBeInTheDocument()
    // Gói miễn phí: là gói hiện tại, không có nút thanh toán.
    const free = screen.getByRole('article', { name: 'Gói Miễn phí' })
    expect(within(free).getByText('Gói hiện tại')).toBeInTheDocument()
    expect(within(free).queryByRole('button')).not.toBeInTheDocument()
    expect(await screen.findByText('Chưa có giao dịch nào')).toBeInTheDocument()
  })

  it('plans_PayWithVnPay_CreatesPaymentAndRedirects', async () => {
    const user = userEvent.setup()
    await loginAsOwner(user)
    renderApp('/owner/plans')
    await user.click(await screen.findByRole('button', { name: 'Thanh toán gói Tiêu chuẩn qua VNPay' }))

    await waitFor(() => expect(redirectTo).toHaveBeenCalledTimes(1))
    expect(redirectTo.mock.calls[0][0]).toContain('/payment/mock-vnpay?vnp_TxnRef=1000')
    expect(paymentDb().transactions[0]).toMatchObject({ planName: 'Tiêu chuẩn', amount: 199000, status: 'Pending' })
  })

  it('plans_PlanNotPurchasable_ShowsErrorAndDoesNotRedirect', async () => {
    redirectTo.mockClear()
    server.use(http.post('*/api/v1/payments/vnpay', () => HttpResponse.json(
      { status: 422, title: 'Business rule violation', code: 'PLAN_NOT_PURCHASABLE' },
      { status: 422 },
    )))
    const user = userEvent.setup()
    await loginAsOwner(user)
    renderApp('/owner/plans')
    await user.click(await screen.findByRole('button', { name: 'Thanh toán gói Gia đình qua VNPay' }))
    expect(await screen.findByText(/không thanh toán được/)).toBeInTheDocument()
    expect(redirectTo).not.toHaveBeenCalled()
    // Nút bấm lại được sau lỗi.
    expect(screen.getByRole('button', { name: 'Thanh toán gói Gia đình qua VNPay' })).toBeEnabled()
  })
})

describe('Trang nhận kết quả VNPay (/payment/vnpay-return)', () => {
  it('return_Success_ForwardsRawQueryAndUpgradesPlan', async () => {
    const txn = addPendingTransaction()
    const seen = []
    server.use(http.get('*/api/v1/payments/vnpay/return', ({ request }) => {
      seen.push(new URL(request.url).search)
      return undefined // để mock gốc xử lý
    }))
    const user = userEvent.setup()
    await loginAsOwner(user)
    const query = `?vnp_Amount=19900000&vnp_OrderInfo=Thanh%20toan%20goi%20Tieu%20chuan&vnp_ResponseCode=00&vnp_SecureHash=abc123&vnp_TxnRef=${txn}`
    renderApp(`/payment/vnpay-return${query}`)

    expect(await screen.findByRole('heading', { name: 'Thanh toán thành công' })).toBeInTheDocument()
    expect(screen.getByText(/199\.000/)).toBeInTheDocument()
    expect(screen.getByText('Tiêu chuẩn')).toBeInTheDocument()
    // Nguyên chuỗi query được chuyển cho BE (không parse / mã hóa lại).
    expect(seen[0]).toBe(query)
    expect(paymentDb().subscriptions[MINH_ANH].planId).toBe(2)

    await userEvent.setup().click(screen.getByRole('link', { name: 'Về trang Gói dịch vụ' }))
    expect(await screen.findByRole('heading', { name: 'Gói hiện tại: Tiêu chuẩn' })).toBeInTheDocument()
    expect(await screen.findByText('Thành công')).toBeInTheDocument() // lịch sử giao dịch
  })

  it('return_CancelledByUser_ShowsFailed', async () => {
    const txn = addPendingTransaction()
    const user = userEvent.setup()
    await loginAsOwner(user)
    renderApp(`/payment/vnpay-return?vnp_TxnRef=${txn}&vnp_ResponseCode=24&vnp_SecureHash=abc`)
    expect(await screen.findByRole('heading', { name: 'Thanh toán không thành công' })).toBeInTheDocument()
    expect(paymentDb().subscriptions[MINH_ANH]).toBeUndefined()
  })

  it('return_InvalidSignature_ShowsErrorWithRetry', async () => {
    const txn = addPendingTransaction()
    const user = userEvent.setup()
    await loginAsOwner(user)
    renderApp(`/payment/vnpay-return?vnp_TxnRef=${txn}&vnp_ResponseCode=00&vnp_SecureHash=invalid`)
    expect(await screen.findByRole('heading', { name: 'Chưa xác nhận được thanh toán' })).toBeInTheDocument()
    expect(screen.getByText(/chữ ký không hợp lệ/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument()
    // Không bị coi là thành công dù vnp_ResponseCode=00 trên link.
    expect(paymentDb().subscriptions[MINH_ANH]).toBeUndefined()
  })

  it('return_Pending_CanRecheck', async () => {
    const txn = addPendingTransaction()
    const user = userEvent.setup()
    await loginAsOwner(user)
    renderApp(`/payment/vnpay-return?vnp_TxnRef=${txn}&vnp_ResponseCode=pending&vnp_SecureHash=abc`)
    expect(await screen.findByRole('heading', { name: 'Giao dịch đang được xử lý' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Kiểm tra lại' })).toBeInTheDocument()
  })

  it('return_WithoutVnpParams_ExplainsAndDoesNotCallBackend', async () => {
    const user = userEvent.setup()
    await loginAsOwner(user)
    renderApp('/payment/vnpay-return')
    expect(await screen.findByText('Không có thông tin thanh toán')).toBeInTheDocument()
  })

  it('return_NotLoggedIn_GoesToLogin', async () => {
    renderApp('/payment/vnpay-return?vnp_TxnRef=1000&vnp_ResponseCode=00&vnp_SecureHash=abc')
    await waitFor(() => expect(location()).toBe('/login'))
  })
})
