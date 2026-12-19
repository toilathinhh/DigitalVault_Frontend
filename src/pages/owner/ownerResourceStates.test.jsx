import { act, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import { api, OwnerError, prepareOwner, renderApp } from '../../test/ownerLecturer'
it.each([-48, 48])('does not move the service clock when the browser clock shifts %s hours', async hours => {
  await prepareOwner(); const life = await api.life()
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + hours * 3600000)
  renderApp('/owner/proof-of-life'); await screen.findByText('Đang theo dõi', { exact: true })
  expect((await api.life()).nextDueAt).toBe(life.nextDueAt); expect((await api.caseOptions()).items).toHaveLength(0)
})
it('waits for asset options before showing document controls', async () => {
  const { v } = await prepareOwner(); const data = await api.assetOptions(v.id); let resolve
  vi.spyOn(api, 'assetOptions').mockImplementation(() => new Promise(r => { resolve = r }))
  renderApp('/owner/assets?tab=documents'); await screen.findByRole('heading', { name: 'Tài liệu tài sản' })
  expect(screen.queryByLabelText('Chọn tài liệu')).not.toBeInTheDocument()
  await act(async () => resolve(data)); expect(await screen.findByLabelText('Chọn tài liệu')).toBeInTheDocument()
})
it('retries failed asset options and does not claim an empty success', async () => {
  await prepareOwner(); const original = api.assetOptions, u = userEvent.setup()
  vi.spyOn(api, 'assetOptions').mockRejectedValueOnce(new OwnerError('TEST_ERROR', 'Chưa tải tài sản.', 503)).mockImplementation(original)
  renderApp('/owner/assets?tab=documents'); await screen.findByText('Chưa tải tài sản.')
  expect(screen.queryByText('Thêm tài sản trước khi quản lý tài liệu.')).not.toBeInTheDocument()
  await u.click(screen.getByRole('button', { name: 'Thử lại' })); expect(await screen.findByLabelText('Chọn tài liệu')).toBeInTheDocument()
})
it('explains the document dependency when there is no vault', async () => {
  await prepareOwner('empty'); renderApp('/owner/assets?tab=documents')
  expect(await screen.findByText('Tạo kho trước khi quản lý tài liệu.')).toBeInTheDocument()
})
