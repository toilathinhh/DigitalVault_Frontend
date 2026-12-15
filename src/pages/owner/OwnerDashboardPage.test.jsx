import { expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { api, OwnerError, prepareOwner, renderApp } from '../../test/ownerLecturer'
it('shows the single-vault summary and policy dates supplied by the service', async () => {
  await prepareOwner('active'); renderApp('/owner/dashboard')
  expect(await screen.findByText('Người nhận theo tài sản')).toBeInTheDocument()
  expect(screen.getByText('Đã chấp nhận')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Quản lý kho và kích hoạt →' })).toBeInTheDocument()
  expect(screen.getByText('executor@example.com', { exact: true })).toBeInTheDocument()
  expect(screen.queryByText(/100%/)).not.toBeInTheDocument()
})
it('activates and checks in directly from the existing dashboard with service-owned dates', async () => {
  await prepareOwner('draft'); const u = userEvent.setup(); renderApp('/owner/dashboard')
  const activate = await screen.findByRole('button', { name: 'Kích hoạt kế hoạch' })
  await waitFor(() => expect(activate).toBeEnabled()); await u.click(activate)
  await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Kích hoạt', exact: true }))
  await screen.findByText('Đã kích hoạt kế hoạch.')
  const checkIn = screen.getByRole('button', { name: 'Xác nhận kết nối' })
  await waitFor(() => expect(checkIn).toBeEnabled()); await u.click(checkIn)
  await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Gửi xác nhận' }))
  expect(await screen.findByText('Đã ghi nhận xác nhận hoạt động.')).toBeInTheDocument()
  expect((await api.life()).status).toBe('ACTIVE')
})
it('offers vault creation for a genuinely empty account', async () => {
  await prepareOwner('empty'); renderApp('/owner/dashboard')
  expect(await screen.findByRole('link', { name: 'Tạo kho đầu tiên' })).toBeInTheDocument()
})
it.each([403, 404, 409, 500])('renders a dashboard error %s and retries without fabricated counts', async status => {
  await prepareOwner(); const original = api.dashboard
  vi.spyOn(api, 'dashboard').mockRejectedValueOnce(new OwnerError('TEST_ERROR', 'Không tải được tổng quan.', status)).mockImplementation(original)
  const u = userEvent.setup(); renderApp('/owner/dashboard')
  expect(await screen.findByText('Không tải được tổng quan.')).toBeInTheDocument()
  expect(screen.queryByText('Người nhận theo tài sản')).not.toBeInTheDocument()
  await u.click(screen.getByRole('button', { name: 'Thử lại' })); expect(await screen.findByText('Người nhận theo tài sản')).toBeInTheDocument()
})
