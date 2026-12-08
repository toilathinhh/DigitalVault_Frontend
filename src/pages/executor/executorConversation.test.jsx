import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { DEMO_PASSWORD } from '../../mocks/db'
import { executorDb } from '../../mocks/executorDb'
import { server } from '../../mocks/server'
import { renderApp } from '../../test/renderApp'

// SignalR không chạy trong test: giữ lại các hàm xử lý để tự phát sự kiện như BE.
const hub = vi.hoisted(() => ({ handlers: null }))
vi.mock('../../callapi/conversationHub', () => ({
  subscribeConversation: (_caseId, handlers) => {
    hub.handlers = handlers
    return () => {}
  },
}))

const location = () => screen.getByTestId('location').textContent

async function openCaseAsExecutor(user, caseId, { openChat = true } = {}) {
  renderApp('/login')
  const form = await screen.findByRole('form', { name: 'Đăng nhập' })
  await user.click(within(form).getByLabelText('Email'))
  await user.paste('executor@example.com')
  await user.click(within(form).getByLabelText('Mật khẩu'))
  await user.paste(DEMO_PASSWORD)
  await user.click(within(form).getByRole('button', { name: 'Đăng nhập' }))
  await waitFor(() => expect(location()).toBe('/executor/orders'))
  renderApp(`/executor/cases/${caseId}`)
  const fab = await screen.findByRole('button', { name: /^Mở trao đổi với người thẩm định/ })
  if (!openChat) return fab
  await user.click(fab)
  return screen.findByRole('region', { name: 'Trao đổi với người thẩm định' })
}

const messageTexts = (chat) => within(within(chat).getByRole('list', { name: 'Tin nhắn' })).getAllByRole('listitem')
  .map((li) => li.textContent)

describe('Trao đổi trong hồ sơ (Người thi hành ↔ Người thẩm định)', () => {
  it('conversation_InProgress_ShowsOldestFirstAndMarksRead', async () => {
    const user = userEvent.setup()
    const chat = await openCaseAsExecutor(user, 506)

    await within(chat).findByText(/Khi ký xong biên bản/)
    const items = messageTexts(chat)
    // BE trả mới nhất trước; khung chat hiển thị cũ → mới.
    expect(items[0]).toMatch(/hồ sơ đã mở bàn giao/)
    expect(items.at(-1)).toMatch(/Khi ký xong biên bản/)
    expect(items[0]).toMatch(/Lê Thẩm Định · Người thẩm định/)
    expect(within(chat).getByRole('button', { name: 'Tải tệp bien-ban-ban-giao.pdf' })).toBeInTheDocument()
    // Tin chưa đọc của người thẩm định được đánh dấu đã đọc.
    await waitFor(() => expect(executorDb().messages.find((m) => m.messageId === 4).isRead).toBe(true))
  })

  it('conversation_Send_EnterSendsShiftEnterAddsLine', async () => {
    const user = userEvent.setup()
    const chat = await openCaseAsExecutor(user, 506)
    const input = within(chat).getByLabelText('Nội dung tin nhắn')

    await user.type(input, 'Dòng một{Shift>}{Enter}{/Shift}Dòng hai')
    expect(input).toHaveValue('Dòng một\nDòng hai')
    await user.keyboard('{Enter}')

    await waitFor(() => expect(messageTexts(chat).at(-1)).toMatch(/Dòng một\s*Dòng hai/))
    expect(messageTexts(chat).at(-1)).toMatch(/^Bạn/)
    expect(input).toHaveValue('')
    expect(executorDb().messages.at(-1)).toMatchObject({ caseId: 506, senderId: 2, content: 'Dòng một\nDòng hai' })
  })

  it('conversation_SendRateLimited_KeepsDraft', async () => {
    server.use(http.post('*/api/v1/handover-cases/:id/conversation/messages', () => HttpResponse.json(
      { status: 429, title: 'Too Many Requests', code: 'RATE_LIMITED' },
      { status: 429 },
    )))
    const user = userEvent.setup()
    const chat = await openCaseAsExecutor(user, 506)
    const input = within(chat).getByLabelText('Nội dung tin nhắn')

    await user.type(input, 'Tin gửi lỗi')
    await user.click(within(chat).getByRole('button', { name: /Gửi/ }))

    expect(await within(chat).findByText(/Bạn thao tác quá nhanh/)).toBeInTheDocument()
    expect(input).toHaveValue('Tin gửi lỗi')
  })

  it('conversation_NotInProgress_ReadOnly', async () => {
    const user = userEvent.setup()
    const chat = await openCaseAsExecutor(user, 507)

    expect(await within(chat).findByText('Hồ sơ đã hoàn tất, cảm ơn anh.')).toBeInTheDocument()
    expect(within(chat).queryByLabelText('Nội dung tin nhắn')).not.toBeInTheDocument()
    expect(within(chat).getByText(/Hồ sơ đã kết thúc nên không gửi thêm tin nhắn/)).toBeInTheDocument()
  })

  it('conversation_PendingLegal_CanSend', async () => {
    const user = userEvent.setup()
    const chat = await openCaseAsExecutor(user, 503)
    await within(chat).findByText('Chưa có tin nhắn nào.')
    await user.type(within(chat).getByLabelText('Nội dung tin nhắn'), 'Chị cần thêm giấy tờ gì không ạ?{Enter}')
    await waitFor(() => expect(executorDb().messages.at(-1)).toMatchObject({ caseId: 503, senderId: 2, content: 'Chị cần thêm giấy tờ gì không ạ?' }))
  })

  it('conversation_Rejected_ReadOnlyLikeBackend', async () => {
    const user = userEvent.setup()
    const chat = await openCaseAsExecutor(user, 520)
    expect(await within(chat).findByText(/Hồ sơ bị từ chối nên tạm khóa trao đổi/)).toBeInTheDocument()
    expect(within(chat).queryByLabelText('Nội dung tin nhắn')).not.toBeInTheDocument()
  })

  it('conversation_SendFileWithoutText_SendsMultipartAttachment', async () => {
    const user = userEvent.setup()
    const chat = await openCaseAsExecutor(user, 506)
    const file = new File(['noi dung'], 'bien-ban-ky.pdf', { type: 'application/pdf' })
    await user.upload(within(chat).getByLabelText('Chọn tệp đính kèm'), file)
    expect(within(chat).getByRole('button', { name: 'Bỏ tệp bien-ban-ky.pdf' })).toBeInTheDocument()

    await user.click(within(chat).getByRole('button', { name: 'Gửi' }))

    expect(await within(chat).findByRole('button', { name: 'Tải tệp bien-ban-ky.pdf' })).toBeInTheDocument()
    expect(within(chat).queryByRole('button', { name: 'Bỏ tệp bien-ban-ky.pdf' })).not.toBeInTheDocument()
    expect(executorDb().messages.at(-1)).toMatchObject({ caseId: 506, messageType: 'Attachment', content: null })
  })

  it('conversation_RealtimeEvents_ShowNewMessageAndSeenImmediately', async () => {
    const user = userEvent.setup()
    const chat = await openCaseAsExecutor(user, 503)
    await within(chat).findByText('Chưa có tin nhắn nào.')
    await user.type(within(chat).getByLabelText('Nội dung tin nhắn'), 'Chị xem giúp hồ sơ.{Enter}')
    await waitFor(() => expect(messageTexts(chat).at(-1)).toMatch(/Chị xem giúp hồ sơ/))
    expect(messageTexts(chat).at(-1)).not.toMatch(/Đã xem/)

    act(() => hub.handlers.onRead({ readerId: 3, markedCount: 1, readAt: new Date().toISOString() }))
    expect(messageTexts(chat).at(-1)).toMatch(/Đã xem/)

    act(() => hub.handlers.onMessage({
      messageId: 777, senderId: 3, senderName: 'Lê Thẩm Định', senderRole: 'LegalVerifier', content: 'Tôi đang xem.',
      messageType: 'Text', attachment: null, sentAt: new Date().toISOString(), isRead: false, readAt: null,
    }))
    expect(within(chat).getByText('Tôi đang xem.')).toBeInTheDocument()
  })

  it('conversation_Draft_NotOpenYet', async () => {
    const user = userEvent.setup()
    const chat = await openCaseAsExecutor(user, 502)
    expect(await within(chat).findByText('Trao đổi sẽ mở khi hồ sơ được gửi thẩm định.')).toBeInTheDocument()
    expect(within(chat).queryByLabelText('Nội dung tin nhắn')).not.toBeInTheDocument()
  })

  it('conversation_Fab_ShowsUnreadAndOnlyMarksReadWhenOpened', async () => {
    const user = userEvent.setup()
    await openCaseAsExecutor(user, 506, { openChat: false })

    // Khung đóng: nút báo 1 tin chưa đọc, chưa đánh dấu đã đọc, khung chat chưa hiện.
    const fab = await screen.findByRole('button', { name: 'Mở trao đổi với người thẩm định (1 tin chưa đọc)' })
    expect(fab).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('region', { name: 'Trao đổi với người thẩm định' })).not.toBeInTheDocument()
    expect(executorDb().messages.find((m) => m.messageId === 4).isRead).toBe(false)

    await user.click(fab)
    const chat = await screen.findByRole('region', { name: 'Trao đổi với người thẩm định' })
    expect(within(chat).getByLabelText('Nội dung tin nhắn')).toHaveFocus()
    await waitFor(() => expect(executorDb().messages.find((m) => m.messageId === 4).isRead).toBe(true))
  })

  it('conversation_Fab_ClosesWithCloseButtonAndEscape', async () => {
    const user = userEvent.setup()
    const chat = await openCaseAsExecutor(user, 506)

    await user.click(within(chat).getByRole('button', { name: 'Đóng khung trao đổi' }))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Trao đổi với người thẩm định' })).not.toBeInTheDocument())
    const fab = screen.getByRole('button', { name: /^Mở trao đổi với người thẩm định/ })
    expect(fab).toHaveFocus()

    await user.click(fab)
    await screen.findByRole('region', { name: 'Trao đổi với người thẩm định' })
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Trao đổi với người thẩm định' })).not.toBeInTheDocument())
    expect(fab).toHaveAttribute('aria-expanded', 'false')
  })

  it('conversation_LoadOlder_FetchesNextPage', async () => {
    const d = executorDb()
    for (let i = 0; i < 22; i += 1) {
      d.messages.push({
        messageId: 200 + i, caseId: 508, senderId: 3, senderName: 'Lê Thẩm Định', senderRole: 'LegalVerifier',
        content: `Tin số ${i + 1}`, messageType: 'Text', attachment: null,
        sentAt: new Date(Date.now() - (30 - i) * 60000).toISOString(), isRead: true, readAt: null,
      })
    }
    const user = userEvent.setup()
    const chat = await openCaseAsExecutor(user, 508)

    await within(chat).findByText('Tin số 22')
    expect(within(chat).queryByText('Tin số 1')).not.toBeInTheDocument()
    await user.click(within(chat).getByRole('button', { name: 'Xem tin cũ hơn' }))

    expect(await within(chat).findByText('Tin số 1')).toBeInTheDocument()
    expect(messageTexts(chat)).toHaveLength(22)
    expect(within(chat).queryByRole('button', { name: 'Xem tin cũ hơn' })).not.toBeInTheDocument()
  })
})
