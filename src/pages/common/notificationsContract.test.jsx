import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { delay, http, HttpResponse } from 'msw'
import { server } from '../../mocks/server'
import { renderApp } from '../../test/renderApp'
import { DEMO_PASSWORD } from '../../mocks/db'
import { login } from '../../callapi/authApi'
import { saveTokens } from '../../utils/tokenStorage'
import { AuthContext } from '../../contexts/authContextInstance'
import NotificationsPage from './NotificationsPage'
import axiosClient from '../../callapi/axiosClient'

const row = (id, title = `Thông báo ${id}`) => ({ id, title, message: `Nội dung ${id}`, type: 'System', isRead: false, createdAt: '2026-12-09T00:00:00Z' })
async function mount() {
  saveTokens((await login('executor@example.com', DEMO_PASSWORD)).tokens)
  return renderApp('/executor/mailbox')
}

it('shows an authoritative unread count beyond this page and only contract-supported controls', async () => {
  const queries = []
  server.use(
    http.get('*/api/v1/notifications', ({ request }) => { queries.push(Object.fromEntries(new URL(request.url).searchParams)); return HttpResponse.json({ items: [row(1)], page: 1, pageSize: 6, totalCount: 20 }) }),
    http.get('*/api/v1/notifications/unread-count', () => HttpResponse.json({ count: 19 })),
  )
  await mount()
  expect(await screen.findByRole('heading', { name: 'Thông báo 1' })).toBeInTheDocument()
  expect(screen.getByRole('tab', { name: 'Chưa đọc (19)' })).toBeInTheDocument()
  expect(screen.getByText('Toàn bộ tài khoản, gồm các vai trò của bạn.')).toBeInTheDocument()
  expect(screen.queryByLabelText('Tìm kiếm thông báo')).not.toBeInTheDocument()
  expect(screen.queryByLabelText('Lọc theo phân loại')).not.toBeInTheDocument()
  expect(screen.queryByText('Cần chú ý')).not.toBeInTheDocument()
  expect(queries).toEqual([{ Page: '1', PageSize: '6' }])
})

it('ignores a late filtered response after selecting another notification filter', async () => {
  let release, started
  const delayed = new Promise(resolve => { release = resolve })
  const pending = new Promise(resolve => { started = resolve })
  server.use(
    http.get('*/api/v1/notifications', async ({ request }) => {
      const read = new URL(request.url).searchParams.get('IsRead')
      if (read === 'false') { started(); await delayed; return HttpResponse.json({ items: [row(2, 'Thông báo cũ')], page: 1, pageSize: 6, totalCount: 1 }) }
      return HttpResponse.json({ items: [{ ...row(3, read === 'true' ? 'Thông báo đã đọc' : 'Thông báo đầu'), isRead: read === 'true' }], page: 1, pageSize: 6, totalCount: 1 })
    }),
    http.get('*/api/v1/notifications/unread-count', () => HttpResponse.json({ count: 10 })),
  )
  const user = userEvent.setup(); await mount()
  await screen.findByRole('heading', { name: 'Thông báo đầu' })
  try {
    await user.click(screen.getByRole('tab', { name: /Chưa đọc/ })); await pending
    await user.click(screen.getByRole('tab', { name: 'Đã đọc' }))
    await screen.findByRole('heading', { name: 'Thông báo đã đọc' })
    await act(async () => { release(); await delayed })
    expect(screen.queryByRole('heading', { name: 'Thông báo cũ' })).not.toBeInTheDocument()
  } finally { release() }
})

it('does not reopen a closed detail when its read request completes or submit duplicate reads', async () => {
  let release, writes = 0, completed = false
  const delayed = new Promise(resolve => { release = resolve })
  server.use(
    http.get('*/api/v1/notifications', () => HttpResponse.json({ items: [row(1)], page: 1, pageSize: 6, totalCount: 1 })),
    http.get('*/api/v1/notifications/unread-count', () => HttpResponse.json({ count: completed ? 0 : 1 })),
    http.post('*/api/v1/notifications/1/read', async () => { writes++; await delayed; completed = true; return new HttpResponse(null, { status: 204 }) }),
  )
  const user = userEvent.setup(); await mount()
  await screen.findByRole('heading', { name: 'Thông báo 1' })
  try {
    await user.click(screen.getByRole('button', { name: 'Xem chi tiết' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getAllByRole('button', { name: 'Đóng', exact: true }).at(-1))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: 'Xem chi tiết' }))
    await user.click(within(await screen.findByRole('dialog')).getAllByRole('button', { name: 'Đóng', exact: true }).at(-1))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await act(async () => { release(); await delayed })
    await screen.findByRole('tab', { name: 'Chưa đọc (0)' })
    expect(writes).toBe(1)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  } finally { release() }
})

it('does not show a previous account response or detail after the caller changes', async () => {
  let release, started, requestCount = 0
  const delayed = new Promise(resolve => { release = resolve })
  const pending = new Promise(resolve => { started = resolve })
  server.use(
    http.get('*/api/v1/notifications', async () => {
      requestCount++
      if (requestCount === 1) { started(); await delayed; return HttpResponse.json({ items: [row(1, 'Tài khoản trước')], totalCount: 1, page: 1, pageSize: 6 }) }
      return HttpResponse.json({ items: [row(2, 'Tài khoản mới')], totalCount: 1, page: 1, pageSize: 6 })
    }),
    http.get('*/api/v1/notifications/unread-count', () => HttpResponse.json({ count: 1 })),
  )
  saveTokens({ accessToken: 'mock-first', user: { id: 2, roles: ['Executor'] } })
  const view = render(<AuthContext.Provider value={{ user: { userId: 2 } }}><NotificationsPage /></AuthContext.Provider>)
  try {
    await pending
    saveTokens({ accessToken: 'mock-second', user: { id: 3, roles: ['LegalVerifier'] } })
    view.rerender(<AuthContext.Provider value={{ user: { userId: 3 } }}><NotificationsPage /></AuthContext.Provider>)
    await screen.findByRole('heading', { name: 'Tài khoản mới' })
    await act(async () => { release(); await delayed })
    expect(screen.queryByText('Tài khoản trước')).not.toBeInTheDocument()
  } finally { release() }
})

it.each([403, 404, 409, 500, 0])('shows a recoverable list error for status %s without manufacturing counters', async status => {
  server.use(
    http.get('*/api/v1/notifications', () => status ? HttpResponse.json({ title: 'Failure', status }, { status }) : HttpResponse.error()),
    http.get('*/api/v1/notifications/unread-count', () => HttpResponse.json({ count: 30 })),
  )
  const user = userEvent.setup(); await mount()
  const retry = await screen.findByRole('button', { name: 'Thử lại' })
  expect(screen.getByRole('tab', { name: 'Chưa đọc (—)' })).toBeInTheDocument()
  server.use(http.get('*/api/v1/notifications', () => HttpResponse.json({ items: [], totalCount: 0, page: 1, pageSize: 6 })))
  await user.click(retry)
  expect(await screen.findByRole('heading', { name: 'Không có thông báo phù hợp' })).toBeInTheDocument()
  expect(screen.getByRole('tab', { name: 'Chưa đọc (30)' })).toBeInTheDocument()
})

it('returns an expired authenticated notification session to sign-in after refresh cannot recover it', async () => {
  server.use(
    http.get('*/api/v1/notifications', () => HttpResponse.json({ code: 'UNAUTHENTICATED' }, { status: 401 })),
    http.post('*/api/v1/auth/refresh', () => HttpResponse.json({ code: 'INVALID_REFRESH_TOKEN' }, { status: 401 })),
  )
  await mount()
  expect(await screen.findByRole('form', { name: 'Đăng nhập' })).toBeInTheDocument()
  expect(screen.getByTestId('location')).toHaveTextContent('/login')
})

it('shows a retry state after an actual transport timeout without keeping a stale list', async () => {
  const originalTimeout = axiosClient.defaults.timeout
  axiosClient.defaults.timeout = 25
  server.use(
    http.get('*/api/v1/notifications', async () => { await delay(150); return HttpResponse.json({ items: [row(1)], totalCount: 1, page: 1, pageSize: 6 }) }),
    http.get('*/api/v1/notifications/unread-count', () => HttpResponse.json({ count: 1 })),
  )
  saveTokens({ accessToken: 'mock-timeout', user: { id: 2, roles: ['Executor'] } })
  try {
    render(<AuthContext.Provider value={{ user: { userId: 2 } }}><NotificationsPage /></AuthContext.Provider>)
    expect(await screen.findByRole('button', { name: 'Thử lại' })).toBeInTheDocument()
    expect(screen.getByText('Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Thông báo 1' })).not.toBeInTheDocument()
  } finally { axiosClient.defaults.timeout = originalTimeout }
})
