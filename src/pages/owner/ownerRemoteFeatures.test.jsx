import { expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { api, OwnerError, prepareOwner, renderApp } from '../../test/ownerLecturer'
it('keeps absent profile 2FA fields unknown and shows the existing security controls', async () => {
  await prepareOwner(); vi.spyOn(api, 'profile').mockResolvedValue({ fullName: 'Chủ kho', email: 'multi@example.com' })
  renderApp('/owner/security')
  expect(await screen.findByText('Chưa nhận trạng thái xác thực')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Quản lý 2FA' })).toBeDisabled()
})
it('shows a profile service failure and retries without fake profile data', async () => {
  await prepareOwner(); const original = api.profile, u = userEvent.setup()
  vi.spyOn(api, 'profile').mockRejectedValueOnce(new OwnerError('TEST_ERROR', 'Không tải được hồ sơ.', 503)).mockImplementation(original)
  renderApp('/owner/security'); await screen.findByText('Không tải được hồ sơ.')
  await u.click(screen.getByRole('button', { name: 'Thử lại' })); expect(await within(screen.getByRole('main')).findByText('Đa Vai Trò')).toBeInTheDocument()
})
it('saves versioned vault instructions with the 2000-character limit', async () => {
  const { v } = await prepareOwner('draft'), u = userEvent.setup(); renderApp('/owner/executor')
  await u.click(await screen.findByRole('button', { name: 'Cập nhật hướng dẫn' }))
  const d = screen.getByRole('dialog'), input = within(d).getByLabelText('Nội dung hướng dẫn')
  expect(input).toHaveAttribute('maxlength', '2000'); await u.type(input, 'Hướng dẫn mẫu mới')
  await u.click(within(d).getByRole('button', { name: 'Lưu hướng dẫn' }))
  expect(await screen.findByText('Hướng dẫn mẫu mới')).toBeInTheDocument()
  expect((await api.vault(v.id)).handoverInstructions).toBe('Hướng dẫn mẫu mới')
})
