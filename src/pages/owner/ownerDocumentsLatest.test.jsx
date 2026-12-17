import { File } from 'node:buffer'
import { expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { api, prepareOwner, renderApp } from '../../test/ownerLecturer'
async function documentFixture() {
  const f = await prepareOwner('draft')
  f.d = await api.upload(f.v.id, f.a.id, new File(['%PDF-1.4\nDemo'], 'demo.pdf', { type: 'application/pdf' }), 'Other', { version: f.v.version })
  return f
}
it('downloads only through the authorized service and previews using the shared modal', async () => {
  const { v, a } = await documentFixture(), u = userEvent.setup(), read = vi.spyOn(api, 'download')
  const create = vi.fn(() => 'blob:demo'), revoke = vi.fn()
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: create })
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revoke })
  renderApp(`/owner/assets?tab=documents&assetId=${a.id}&vaultId=${v.id}`)
  await u.click(await screen.findByRole('button', { name: 'Xem trước' }))
  const dialog = await screen.findByRole('dialog'); expect(read).toHaveBeenCalledTimes(1)
  await u.click(within(dialog).getAllByRole('button', { name: 'Đóng', exact: true })[0])
  await waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:demo'))
})
it('cancels deletion without a mutation and deletes only after confirmation', async () => {
  const { v, a } = await documentFixture(), u = userEvent.setup(), remove = vi.spyOn(api, 'removeDocument')
  renderApp(`/owner/assets?tab=documents&assetId=${a.id}`)
  await u.click(await screen.findByRole('button', { name: 'Xóa tài liệu' }))
  await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Hủy', exact: true }))
  expect(remove).not.toHaveBeenCalled()
  await u.click(screen.getByRole('button', { name: 'Xóa tài liệu' }))
  await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Xác nhận xóa' }))
  expect(await screen.findByText('Chưa có tài liệu liên quan')).toBeInTheDocument()
  expect((await api.documents(v.id, a.id)).items).toHaveLength(0)
})
