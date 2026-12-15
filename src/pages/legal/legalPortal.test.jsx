import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { DEMO_PASSWORD } from '../../mocks/db'
import { executorDb } from '../../mocks/executorDb'
import { server } from '../../mocks/server'
import { renderApp } from '../../test/renderApp'

const location = () => screen.getByTestId('location').textContent
const caseStatus = (caseId) => executorDb().cases.find((c) => c.caseId === caseId).status

async function loginAsVerifier(user) {
  renderApp('/login')
  const form = await screen.findByRole('form', { name: 'Đăng nhập' })
  await user.click(within(form).getByLabelText('Email'))
  await user.paste('verifier@example.com')
  await user.click(within(form).getByLabelText('Mật khẩu'))
  await user.paste(DEMO_PASSWORD)
  await user.click(within(form).getByRole('button', { name: 'Đăng nhập' }))
  await waitFor(() => expect(location()).toBe('/verifier/pending'))
}

async function openCase(user, caseId) {
  await loginAsVerifier(user)
  renderApp(`/verifier/cases/${caseId}`)
  return screen.findByRole('heading', { level: 1, name: /^Hồ sơ HS-2026-/ })
}

describe('Cổng Người thẩm định – danh sách', () => {
  it('legalLists_EachMenuShowsItsStatuses', async () => {
    const user = userEvent.setup()
    await loginAsVerifier(user)

    const pending = await screen.findByRole('table', { name: 'Hồ sơ chờ thẩm định' })
    expect(await within(pending).findByText('HS-2026-003')).toBeInTheDocument()
    expect(within(pending).queryByText('HS-2026-004')).not.toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: /Yêu cầu bổ sung/ }))
    expect(await within(await screen.findByRole('table', { name: 'Yêu cầu bổ sung' })).findByText('HS-2026-004')).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: /Hồ sơ bị từ chối/ }))
    expect(await within(await screen.findByRole('table', { name: 'Hồ sơ bị từ chối' })).findByText('HS-2026-020')).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: /^Đã duyệt/ }))
    const approved = await screen.findByRole('table', { name: 'Đã duyệt' })
    expect(await within(approved).findByText('HS-2026-005')).toBeInTheDocument()
    expect(within(approved).getByText('HS-2026-006')).toBeInTheDocument()
    expect(within(approved).getByText('HS-2026-007')).toBeInTheDocument()
    // Hồ sơ chưa gửi thẩm định không hiện với người thẩm định.
    expect(screen.queryByText('HS-2026-002')).not.toBeInTheDocument()
  })

  it('legalHistory_FiltersByDecision', async () => {
    const user = userEvent.setup()
    await loginAsVerifier(user)
    await user.click(screen.getByRole('link', { name: /Lịch sử thẩm định/ }))
    const table = await screen.findByRole('table', { name: 'Lịch sử thẩm định' })
    expect(await within(table).findByText('HS-2026-020')).toBeInTheDocument()
    expect(within(table).getByText('HS-2026-005')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Từ chối' }))
    // Đang tải lại thì DataTable vẽ bảng mới → tìm lại bảng sau khi lọc.
    await waitFor(() => expect(within(screen.getByRole('table', { name: 'Lịch sử thẩm định' })).getByText('HS-2026-020')).toBeInTheDocument())
    expect(within(screen.getByRole('table', { name: 'Lịch sử thẩm định' })).queryByText('HS-2026-005')).not.toBeInTheDocument()
  })
})

describe('Cổng Người thẩm định – quyết định', () => {
  it('legalDetail_Approve_HidesDecisionButtonsAndUpdatesCase', async () => {
    const user = userEvent.setup()
    await openCase(user, 503)
    // Ghi chú của người thi hành hiện ở khung cảnh báo và trong "Các vòng thẩm định".
    expect(screen.getAllByText(/Đã đủ giấy chứng tử bản sao có chứng thực/)).toHaveLength(2)

    await user.click(screen.getByRole('button', { name: 'Duyệt' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Duyệt hồ sơ' }))

    expect(await screen.findByText(/Đã duyệt hồ sơ/)).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Duyệt' })).not.toBeInTheDocument())
    // BE dừng ở Đã duyệt; người thi hành bấm "Bắt đầu bàn giao" mới sang Đang bàn giao.
    expect(caseStatus(503)).toBe('Approved')
  })

  it('legalDetail_ApproveCaseWithoutDeathCertificate_Succeeds', async () => {
    const user = userEvent.setup()
    // Hồ sơ không nộp giấy chứng tử (không bắt buộc).
    const c = executorDb().cases.find((x) => x.caseId === 503)
    c.documents = c.documents.map((d) => ({ ...d, documentType: 'SupportingEvidence' }))
    await openCase(user, 503)

    await user.click(screen.getByRole('button', { name: 'Duyệt' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByPlaceholderText(/Giấy tờ hợp lệ/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Duyệt hồ sơ' }))
    expect(await screen.findByText(/Đã duyệt hồ sơ/)).toBeInTheDocument()
    expect(caseStatus(503)).toBe('Approved')
  })

  it('legalDetail_NoEvidence_CannotApprove', async () => {
    const user = userEvent.setup()
    executorDb().cases.find((x) => x.caseId === 503).documents = []
    await openCase(user, 503)
    expect(screen.getByRole('button', { name: 'Duyệt' })).toBeDisabled()
  })

  it('legalDetail_RejectAndRequestInfo_RequireComment', async () => {
    const user = userEvent.setup()
    await openCase(user, 503)

    await user.click(screen.getByRole('button', { name: 'Từ chối' }))
    let dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Từ chối' }))
    expect(within(dialog).getByText('Vui lòng nhập nhận xét cho người thi hành.')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Hủy' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Yêu cầu bổ sung' }))
    dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Cần bổ sung gì'), 'Nộp bản giấy chứng tử có dấu đỏ.')
    await user.click(within(dialog).getByRole('button', { name: 'Gửi yêu cầu' }))

    expect(await screen.findByText(/Đã gửi yêu cầu bổ sung/)).toBeInTheDocument()
    expect(caseStatus(503)).toBe('Additional_Info')
    expect(executorDb().cases.find((c) => c.caseId === 503).reviews[0].comment).toBe('Nộp bản giấy chứng tử có dấu đỏ.')
  })

  it('legalDetail_Conflict409_ShowsMessageAndReloads', async () => {
    server.use(http.post('*/api/v1/legal/cases/:id/approve', () => HttpResponse.json(
      { status: 409, title: 'Conflict', code: 'CONCURRENCY_CONFLICT' },
      { status: 409 },
    )))
    const user = userEvent.setup()
    await openCase(user, 503)
    await user.click(screen.getByRole('button', { name: 'Duyệt' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Duyệt hồ sơ' }))
    expect(await within(dialog).findByText(/Hồ sơ vừa được cập nhật ở nơi khác/)).toBeInTheDocument()
    expect(caseStatus(503)).toBe('Pending_Legal')
  })

  it('legalDetail_NotAwaitingDecision_NoDecisionButtons', async () => {
    const user = userEvent.setup()
    await openCase(user, 505)
    expect(screen.getByText('Lần 1')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Duyệt' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Từ chối' })).not.toBeInTheDocument()
  })

  it('legalDetail_VerifySignature_ShowsResult', async () => {
    const user = userEvent.setup()
    await openCase(user, 503)
    await user.click(screen.getByRole('button', { name: 'Kiểm tra chữ ký giay-chung-tu.pdf' }))
    expect(await screen.findByText('Chữ ký hợp lệ')).toBeInTheDocument()
  })

  it('legalDetail_VerifySignature_ShowsLastResultFromBackendAfterReopen', async () => {
    const user = userEvent.setup()
    await openCase(user, 503)
    await user.click(screen.getByRole('button', { name: 'Kiểm tra chữ ký giay-chung-tu.pdf' }))
    await screen.findByText('Chữ ký hợp lệ')

    // Mở lại hồ sơ: BE trả lastSignatureVerification → kết quả hiện ngay, nút đổi thành "Kiểm tra lại".
    cleanup()
    renderApp('/verifier/cases/503')
    expect(await screen.findByText('Chữ ký hợp lệ')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Kiểm tra lại chữ ký giay-chung-tu.pdf' })).toBeInTheDocument()

    // Tệp nộp lại là giấy tờ mới, BE chưa có kết quả → phải kiểm tra lại.
    cleanup()
    delete executorDb().cases.find((c) => c.caseId === 503).documents[0].lastSignatureVerification
    renderApp('/verifier/cases/503')
    expect(await screen.findByRole('button', { name: 'Kiểm tra chữ ký giay-chung-tu.pdf' })).toBeInTheDocument()
    expect(screen.queryByText('Chữ ký hợp lệ')).not.toBeInTheDocument()
  })

  it('legalDetail_InProgress_ChatWithExecutor', async () => {
    const user = userEvent.setup()
    await openCase(user, 506)
    await user.click(screen.getByRole('button', { name: /^Mở trao đổi với người thi hành/ }))
    const chat = await screen.findByRole('region', { name: 'Trao đổi với người thi hành' })
    await within(chat).findByText(/hẹn chi nhánh ngân hàng/)

    await user.type(within(chat).getByLabelText('Nội dung tin nhắn'), 'Đã nhận biên bản, cảm ơn anh.{Enter}')
    await waitFor(() => expect(executorDb().messages.at(-1)).toMatchObject({ caseId: 506, senderId: 3, senderRole: 'LegalVerifier' }))
  })
})
