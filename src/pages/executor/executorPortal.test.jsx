import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { DEMO_PASSWORD } from '../../mocks/db'
import { executorDb } from '../../mocks/executorDb'
import { server } from '../../mocks/server'
import { renderApp } from '../../test/renderApp'

const location = () => screen.getByTestId('location').textContent

async function loginAsExecutor(user, email = 'executor@example.com') {
  renderApp('/login')
  const form = await screen.findByRole('form', { name: 'Đăng nhập' })
  await user.click(within(form).getByLabelText('Email'))
  await user.paste(email)
  await user.click(within(form).getByLabelText('Mật khẩu'))
  await user.paste(DEMO_PASSWORD)
  await user.click(within(form).getByRole('button', { name: 'Đăng nhập' }))
  await waitFor(() => expect(location()).toBe('/executor/orders'))
  await screen.findByRole('heading', { name: 'Hồ sơ được giao' })
}

const card = (vaultName) => screen.findByRole('listitem', { name: `Kho ${vaultName}` })

describe('Cổng Người thi hành – Hồ sơ được giao', () => {
  it('executorOrders_PendingAssignment_AcceptMovesToActiveTab', async () => {
    const user = userEvent.setup()
    await loginAsExecutor(user)
    const pending = await card('Kho tiết kiệm hưu trí')
    expect(within(pending).getByText('Chờ bạn phản hồi')).toBeInTheDocument()

    await user.click(within(pending).getByRole('button', { name: 'Chấp nhận' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Chấp nhận' }))

    expect(await screen.findByText('Đã nhận phụ trách kho "Kho tiết kiệm hưu trí".')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Đang phụ trách/ })).toHaveAttribute('aria-selected', 'true')
    expect(within(await card('Kho tiết kiệm hưu trí')).getByText('Đang phụ trách')).toBeInTheDocument()
  })

  it('executorOrders_DeclineAssignment_RequiresReason', async () => {
    const user = userEvent.setup()
    await loginAsExecutor(user)
    await user.click(within(await card('Kho tiết kiệm hưu trí')).getByRole('button', { name: 'Từ chối' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Từ chối' }))
    expect(within(dialog).getByText('Vui lòng nhập lý do từ chối.')).toBeInTheDocument()

    await user.type(within(dialog).getByLabelText('Lý do từ chối'), 'Bận công tác dài ngày')
    await user.click(within(dialog).getByRole('button', { name: 'Từ chối' }))
    expect(await screen.findByText('Đã từ chối phụ trách kho "Kho tiết kiệm hưu trí".')).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: /Đã kết thúc/ }))
    expect(within(await card('Kho tiết kiệm hưu trí')).getByText('Lý do: Bận công tác dài ngày')).toBeInTheDocument()
  })

  it('executorOrders_NoPendingAssignment_OpensActiveTabWithCreateButton', async () => {
    // Như executor1 trên BE thật: không có kho chờ phản hồi, chỉ có kho đang phụ trách.
    const d = executorDb()
    d.assignments = d.assignments.filter((a) => a.status !== 'Pending')
    const user = userEvent.setup()
    await loginAsExecutor(user)

    expect(await screen.findByRole('tab', { name: /Đang phụ trách/, selected: true })).toBeInTheDocument()
    const active = await card('Kho tài liệu học tập')
    expect(within(active).getByRole('button', { name: /Tạo hồ sơ bàn giao/ })).toBeInTheDocument()

    // Người dùng tự chọn tab khác → giữ nguyên tab đó.
    await user.click(screen.getByRole('tab', { name: /Đã kết thúc/ }))
    expect(screen.getByRole('tab', { name: /Đã kết thúc/, selected: true })).toBeInTheDocument()
  })

  it('executorOrders_CreateCaseFromActiveAssignment_OpensDraftDetail', async () => {
    const user = userEvent.setup()
    await loginAsExecutor(user)
    await user.click(screen.getByRole('tab', { name: /Đang phụ trách/ }))
    await user.click(within(await card('Kho tài liệu học tập')).getByRole('button', { name: /Tạo hồ sơ bàn giao/ }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Tạo hồ sơ' }))

    await waitFor(() => expect(location()).toMatch(/^\/executor\/cases\/\d+$/))
    expect(await screen.findByRole('heading', { name: /Hồ sơ HS-2026-010/ })).toBeInTheDocument()
    expect(screen.getAllByText('Bản nháp').length).toBeGreaterThan(0)

    // Kho đã có hồ sơ → danh sách phân công không cho tạo thêm, chỉ cho mở hồ sơ đó.
    await user.click(screen.getAllByRole('link', { name: /Hồ sơ được giao/ })[0])
    await user.click(await screen.findByRole('tab', { name: /Đang phụ trách/ }))
    const vault = await card('Kho tài liệu học tập')
    expect(within(vault).getByRole('link', { name: /Mở hồ sơ HS-2026-010/ })).toBeInTheDocument()
    expect(within(vault).queryByRole('button', { name: /Tạo hồ sơ bàn giao/ })).not.toBeInTheDocument()
  })

  it('executorOrders_AcceptPendingCase_OpensDetailAsDraft', async () => {
    const user = userEvent.setup()
    await loginAsExecutor(user)
    const table = await screen.findByRole('table', { name: 'Hồ sơ cần xử lý' })
    const row = within(table).getByText('HS-2026-001').closest('tr')
    await user.click(within(row).getByRole('button', { name: 'Tiếp nhận' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Tiếp nhận' }))

    await waitFor(() => expect(location()).toBe('/executor/cases/501'))
    expect(await screen.findByRole('heading', { name: 'Hồ sơ HS-2026-001' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Gửi thẩm định/ })).toBeInTheDocument()
  })

  it('executorOrders_ApiForbidden_ShowsVietnameseErrorWithRetry', async () => {
    const user = userEvent.setup()
    await loginAsExecutor(user)
    server.use(http.get('*/api/v1/executor/assignments', () => HttpResponse.json(
      { status: 403, code: 'FORBIDDEN', detail: 'Forbidden' }, { status: 403 },
    )))
    await user.click(screen.getByRole('button', { name: /Làm mới/ }))
    expect(await screen.findByText('Bạn không có quyền thực hiện thao tác này.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Thử lại/ })).toBeInTheDocument()
  })
})

describe('Cổng Người thi hành – danh sách theo trạng thái', () => {
  it('executorLists_EachMenuShowsOnlyItsStatuses_AndSearchFilters', async () => {
    const user = userEvent.setup()
    await loginAsExecutor(user)

    await user.click(screen.getByRole('link', { name: /Chờ thẩm định/ }))
    const pendingTable = await screen.findByRole('table', { name: 'Chờ thẩm định' })
    expect(within(pendingTable).getByText('HS-2026-003')).toBeInTheDocument()
    expect(within(pendingTable).getByText('HS-2026-004')).toBeInTheDocument()
    expect(within(pendingTable).queryByText('HS-2026-005')).not.toBeInTheDocument()

    await user.type(screen.getByLabelText('Tìm hồ sơ'), 'mang xa hoi')
    await waitFor(() => expect(within(pendingTable).queryByText('HS-2026-003')).not.toBeInTheDocument())
    expect(within(pendingTable).getByText('HS-2026-004')).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: /Lịch sử hoàn tất/ }))
    const historyTable = await screen.findByRole('table', { name: 'Lịch sử hoàn tất' })
    expect(within(historyTable).getByText('HS-2026-007')).toBeInTheDocument()
    expect(within(historyTable).getByText('HS-2026-008')).toBeInTheDocument()
    // Hồ sơ của người thi hành khác không hiện.
    expect(screen.queryByText('HS-2026-009')).not.toBeInTheDocument()
  })
})

describe('Cổng Người thi hành – lọc theo trạng thái với BE', () => {
  const rejectStatus = (bad) => http.get('*/api/v1/executor/cases', ({ request }) => {
    const status = new URL(request.url).searchParams.get('Status')
    if (!bad.includes(status)) return undefined
    return HttpResponse.json(
      { status: 400, title: 'One or more validation errors occurred.', code: 'VALIDATION_FAILED', errors: { status: ['Invalid handover case status.'] } },
      { status: 400 },
    )
  })

  it('executorLists_Approved_OnlyRequestsStatusesKnownByBackend', async () => {
    const requested = []
    server.events.on('request:start', ({ request }) => {
      const url = new URL(request.url)
      if (url.pathname.endsWith('/executor/cases')) requested.push(url.searchParams.get('Status'))
    })
    const user = userEvent.setup()
    await loginAsExecutor(user)
    await user.click(screen.getByRole('link', { name: /Pháp lý đã duyệt/ }))
    const table = await screen.findByRole('table', { name: 'Pháp lý đã duyệt' })
    expect(within(table).getByText('HS-2026-005')).toBeInTheDocument()
    // BE không có trạng thái hồ sơ "Released" (gửi lên → 400) nên không còn tab/lần gọi đó.
    expect(screen.queryByRole('tab', { name: /Đã mở bàn giao/ })).not.toBeInTheDocument()
    expect(requested).not.toContain('Released')
    server.events.removeAllListeners()
  })

  it('executorLists_OneStatusRejected_StillShowsTheOthers', async () => {
    server.use(rejectStatus(['Additional_Info']))
    const user = userEvent.setup()
    await loginAsExecutor(user)
    await user.click(screen.getByRole('link', { name: /Chờ thẩm định/ }))
    const table = await screen.findByRole('table', { name: 'Chờ thẩm định' })
    expect(within(table).getByText('HS-2026-003')).toBeInTheDocument()
    expect(within(table).queryByText('HS-2026-004')).not.toBeInTheDocument()
    expect(screen.queryByText('Dữ liệu gửi lên chưa hợp lệ.')).not.toBeInTheDocument()
  })

  it('executorLists_AllStatusesRejected_ShowsError', async () => {
    server.use(rejectStatus(['Pending_Legal', 'Additional_Info', 'Rejected']))
    const user = userEvent.setup()
    await loginAsExecutor(user)
    await user.click(screen.getByRole('link', { name: /Chờ thẩm định/ }))
    expect(await screen.findByText('Dữ liệu gửi lên chưa hợp lệ.')).toBeInTheDocument()
  })
})

describe('Cổng Người thi hành – chi tiết hồ sơ', () => {
  const openCaseDetail = async (menu, caseNumber) => {
    const user = userEvent.setup()
    await loginAsExecutor(user)
    await user.click(screen.getByRole('link', { name: new RegExp(menu) }))
    await user.click(within(await screen.findByRole('table', { name: menu })).getByText(caseNumber))
    return screen.findByRole('region', { name: 'Điểm danh của chủ sở hữu' })
  }

  it('executorDetail_OwnerOverdue_ShowsProofOfLifeStatusAndDays', async () => {
    const panel = await openCaseDetail('Chờ thẩm định', 'HS-2026-004')
    expect(within(panel).getByText('Đã kích hoạt')).toBeInTheDocument()
    expect(within(panel).getByText('10 ngày')).toBeInTheDocument()
  })

  it('executorDetail_OwnerWithoutSchedule_SaysNotSet', async () => {
    const panel = await openCaseDetail('Chờ thẩm định', 'HS-2026-003')
    expect(within(panel).getByText('Chủ sở hữu chưa thiết lập lịch điểm danh.')).toBeInTheDocument()
  })

  it('executorDetail_AdditionalInfo_UploadDeathCertificateThenResubmit', async () => {
    const user = userEvent.setup()
    await loginAsExecutor(user)
    await user.click(screen.getByRole('link', { name: /Chờ thẩm định/ }))
    await user.click(within(await screen.findByRole('table', { name: 'Chờ thẩm định' })).getByText('HS-2026-004'))

    // Nhận xét của người thẩm định hiện ở khung cảnh báo trên đầu và trong mục "Thẩm định pháp lý".
    expect(await screen.findAllByText(/Bản quét giấy chứng tử bị mờ/)).toHaveLength(2)
    const file = new File(['%PDF-1.4 ban ro'], 'chung-tu-ro.pdf', { type: 'application/pdf' })
    await user.upload(screen.getByLabelText('Giấy chứng tử (không bắt buộc)'), file)
    await user.click(screen.getByRole('button', { name: 'Nộp giấy chứng tử' }))
    expect(await screen.findByText('Đã nộp "chung-tu-ro.pdf".')).toBeInTheDocument()
    const docsTable = await screen.findByRole('table', { name: 'Giấy tờ đã nộp' })
    expect(await within(docsTable).findByText('chung-tu-ro.pdf')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Gửi lại thẩm định/ }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(/Ghi chú cho người thẩm định/), 'Đã nộp bản rõ nét')
    await user.click(within(dialog).getByRole('button', { name: 'Gửi thẩm định' }))
    expect(await screen.findByText('Đã gửi hồ sơ cho người thẩm định.')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByLabelText('Giấy chứng tử (không bắt buộc)')).not.toBeInTheDocument())
    expect(screen.getAllByText('Chờ thẩm định').length).toBeGreaterThan(0)
  })

  it('executorDetail_SubmitNeedsEvidenceButNotDeathCertificate', async () => {
    const user = userEvent.setup()
    await loginAsExecutor(user)
    await user.click(within(await screen.findByRole('table', { name: 'Hồ sơ cần xử lý' })).getByText('HS-2026-002'))
    await screen.findByRole('heading', { name: 'Hồ sơ HS-2026-002' })
    // Chưa có tệp nào → chưa gửi được. Giấy chứng tử không bắt buộc: một chứng cứ bất kỳ là đủ.
    expect(screen.getByRole('button', { name: /Gửi thẩm định/ })).toBeDisabled()
    expect(screen.getByText(/ít nhất một tệp chứng cứ/)).toBeInTheDocument()
    await user.upload(screen.getByLabelText('Giấy tờ khác'), new File(['%PDF-1.4'], 'chung-cu.pdf', { type: 'application/pdf' }))
    await user.click(screen.getByRole('button', { name: 'Nộp giấy tờ' }))
    expect(await screen.findByText('Đã nộp "chung-cu.pdf".')).toBeInTheDocument()

    await waitFor(() => expect(screen.getByRole('button', { name: /Gửi thẩm định/ })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: /Gửi thẩm định/ }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Gửi thẩm định' }))
    expect(await screen.findByText('Đã gửi hồ sơ cho người thẩm định.')).toBeInTheDocument()
  })

  it('executorDetail_UploadWithoutFile_ShowsFieldError', async () => {
    const user = userEvent.setup()
    await loginAsExecutor(user)
    await user.click(within(await screen.findByRole('table', { name: 'Hồ sơ cần xử lý' })).getByText('HS-2026-002'))
    await screen.findByRole('heading', { name: 'Hồ sơ HS-2026-002' })
    await user.click(screen.getByRole('button', { name: 'Nộp giấy tờ' }))
    expect(screen.getByText('Vui lòng chọn tệp.')).toBeInTheDocument()
  })

  it('executorDetail_Approved_StartHandover_MovesToInProgress', async () => {
    const user = userEvent.setup()
    await loginAsExecutor(user)
    await user.click(screen.getByRole('link', { name: /Pháp lý đã duyệt/ }))
    await user.click(within(await screen.findByRole('table', { name: 'Pháp lý đã duyệt' })).getByText('HS-2026-005'))
    await screen.findByRole('heading', { name: 'Hồ sơ HS-2026-005' })
    // Đã duyệt → không còn ô nộp giấy tờ, chưa có tiến độ nhận.
    expect(screen.queryByLabelText('Giấy chứng tử (không bắt buộc)')).not.toBeInTheDocument()
    expect(screen.queryByText(/đã nhận/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hoàn tất bàn giao' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Bắt đầu bàn giao' }))
    const dialog = await screen.findByRole('dialog', { name: /Bắt đầu bàn giao/ })
    await user.click(within(dialog).getByRole('button', { name: 'Bắt đầu bàn giao' }))

    expect(await screen.findByText(/Đã bắt đầu bàn giao/)).toBeInTheDocument()
    // Completed is a separate server action available after release to the active assignee.
    expect(await screen.findByText('đã nhận 0/3')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Hoàn tất bàn giao' })).toBeInTheDocument()
    expect(executorDb().cases.find((c) => c.caseId === 505).status).toBe('In_Progress')
  })

  it('executorDetail_StartHandover_CoolingOff_ShowsMessage', async () => {
    server.use(http.post('*/api/v1/executor/cases/:id/release', () => HttpResponse.json(
      { status: 409, title: 'Conflict', code: 'COOLING_OFF_ACTIVE' },
      { status: 409 },
    )))
    const user = userEvent.setup()
    await loginAsExecutor(user)
    renderApp('/executor/cases/505')
    await user.click(await screen.findByRole('button', { name: 'Bắt đầu bàn giao' }))
    const dialog = await screen.findByRole('dialog', { name: /Bắt đầu bàn giao/ })
    await user.click(within(dialog).getByRole('button', { name: 'Bắt đầu bàn giao' }))
    expect(await within(dialog).findByText(/đang trong thời gian chờ/)).toBeInTheDocument()
  })

  it('executorDetail_OtherExecutorsCase_NotFound', async () => {
    const user = userEvent.setup()
    await loginAsExecutor(user)
    renderApp('/executor/cases/509')
    expect(await screen.findByText(/Không tìm thấy dữ liệu yêu cầu/)).toBeInTheDocument()
  })
})
