import { expect, it, vi } from 'vitest'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { api, OwnerError, prepareOwner, renderApp } from '../../test/ownerLecturer'
it('reads only on demand, masks the response, and removes it from the DOM on close', async () => {
  const { v, a } = await prepareOwner(), read = vi.spyOn(api, 'secret'), u = userEvent.setup()
  renderApp(`/owner/assets/vaults/${v.id}/assets/${a.id}`)
  await screen.findByRole('button', { name: 'Xem thông tin bí mật' }); expect(read).not.toHaveBeenCalled()
  await u.click(screen.getByRole('button', { name: 'Xem thông tin bí mật' }))
  const input = await screen.findByLabelText('Giá trị Nội dung mật giả lập'); expect(input).toHaveAttribute('type', 'password')
  await u.click(screen.getByRole('button', { name: 'Đóng thông tin bí mật' }))
  await waitFor(() => expect(screen.queryByLabelText('Giá trị Nội dung mật giả lập')).not.toBeInTheDocument())
})
it('ignores a pending secret response after closing the dialog', async () => {
  const { v, a } = await prepareOwner(), u = userEvent.setup(); let release, signal
  vi.spyOn(api, 'secret').mockImplementation((_v, _a, s) => { signal = s; return new Promise(resolve => { release = resolve }) })
  renderApp(`/owner/assets/vaults/${v.id}/assets/${a.id}`)
  await u.click(await screen.findByRole('button', { name: 'Xem thông tin bí mật' }))
  await u.click(screen.getByRole('button', { name: 'Đóng thông tin bí mật' })); expect(signal.aborted).toBe(true)
  await act(async () => release({ secret: { password: 'MUST_NOT_APPEAR' } }))
  expect(screen.queryByDisplayValue('MUST_NOT_APPEAR')).not.toBeInTheDocument()
})
it('replaces simulated confidential content without reading the existing secret', async () => {
  const { v, a } = await prepareOwner(), read = vi.spyOn(api, 'secret'), u = userEvent.setup()
  renderApp(`/owner/assets/vaults/${v.id}/assets/${a.id}`)
  await u.click(await screen.findByRole('button', { name: 'Thay thông tin bí mật' }))
  const d = screen.getByRole('dialog'); await u.type(within(d).getByLabelText('Nội dung mật giả lập'), 'Nội dung mới giả lập')
  await u.click(within(d).getByRole('button', { name: 'Lưu thông tin bí mật' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument()); expect(read).not.toHaveBeenCalled()
  expect((await api.secret(v.id, a.id)).secret.confidentialContent).toBe('Nội dung mới giả lập')
})
it.each([401, 403, 404, 409, 500, 0])('does not reveal a failed secret read %s and retries explicitly', async status => {
  const { v, a } = await prepareOwner(), u = userEvent.setup(), original = api.secret
  const read = vi.spyOn(api, 'secret').mockRejectedValueOnce(new OwnerError('TEST_ERROR', 'Không đọc được bí mật.', status)).mockImplementation(original)
  renderApp(`/owner/assets/vaults/${v.id}/assets/${a.id}`)
  await u.click(await screen.findByRole('button', { name: 'Xem thông tin bí mật' }))
  await u.click(await screen.findByRole('button', { name: 'Thử tải lại bí mật' }))
  expect(await screen.findByLabelText('Giá trị Nội dung mật giả lập')).toBeInTheDocument(); expect(read).toHaveBeenCalledTimes(2)
})
