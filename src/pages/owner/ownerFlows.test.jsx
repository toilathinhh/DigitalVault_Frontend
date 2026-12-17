import { expect, it } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { api, prepareOwner, renderApp } from '../../test/ownerLecturer'
it('requires handover instructions before continuing the existing asset wizard', async () => {
  const { v } = await prepareOwner('draft'), u = userEvent.setup(); renderApp(`/owner/assets/vaults/${v.id}/assets/new`)
  await u.click(await screen.findByRole('button', { name: 'Tiếp tục' }))
  await u.type(screen.getByLabelText('Tên tài sản'), 'Chưa có hướng dẫn')
  await u.click(screen.getByRole('button', { name: 'Tiếp tục' }))
  expect(screen.getByLabelText('Hướng dẫn bàn giao (bắt buộc)')).toHaveAccessibleDescription(/Hướng dẫn bàn giao bắt buộc/)
  expect(screen.getByLabelText('Tên tài sản')).not.toHaveAttribute('aria-invalid')
})

it.each(['create', 'edit'])('places identifier validation on its own field during %s and saves after correction', async mode => {
  const { v, a } = await prepareOwner('draft'), user = userEvent.setup()
  renderApp(`/owner/assets/vaults/${v.id}/assets/${mode === 'create' ? 'new' : a.id}`)
  if (mode === 'create') {
    await user.click(await screen.findByRole('button', { name: 'Tiếp tục', exact: true }))
    await user.type(screen.getByLabelText('Hướng dẫn bàn giao (bắt buộc)'), 'Liên hệ nhà cung cấp.')
  } else {
    await user.click(await screen.findByRole('button', { name: 'Chỉnh sửa', exact: true }))
  }
  const form = mode === 'edit' ? within(await screen.findByRole('dialog')) : screen
  const name = form.getByLabelText('Tên tài sản', { exact: true })
  const identifier = form.getByLabelText('Định danh đã che bớt', { exact: true })
  const ordinaryName = 'Hồ sơ bảo hiểm gia đình'
  await user.clear(name)
  await user.type(name, ordinaryName)
  await user.clear(identifier)
  await user.type(identifier, '12345678')
  const submit = form.getByRole('button', { name: mode === 'edit' ? 'Lưu thay đổi' : 'Tiếp tục', exact: true })
  await user.click(submit)
  expect(identifier).toHaveClass('is-invalid')
  expect(identifier).toHaveAttribute('aria-invalid', 'true')
  expect(identifier).toHaveAccessibleDescription(/Chỉ nhập định danh đã che bớt/)
  expect(identifier).toHaveAttribute('placeholder', 'Ví dụ: •••• 1234')
  expect(name).toHaveValue(ordinaryName)
  expect(name).not.toHaveClass('is-invalid')
  expect(name).not.toHaveAttribute('aria-invalid')
  expect(name).not.toHaveAccessibleDescription()

  await user.type(identifier, '9')
  expect(identifier).toHaveAttribute('aria-invalid', 'true')
  await user.clear(identifier)
  await user.type(identifier, '•••• 1234')
  expect(identifier).not.toHaveAttribute('aria-invalid')
  expect(form.queryByText(/Chỉ nhập định danh đã che bớt/)).not.toBeInTheDocument()
  await user.click(submit)
  if (mode === 'create') await user.click(await screen.findByRole('button', { name: 'Lưu hồ sơ', exact: true }))
  expect(await screen.findByRole('heading', { name: ordinaryName, exact: true })).toBeInTheDocument()
  expect((await api.assets(v.id)).items).toContainEqual(expect.objectContaining({ name: ordinaryName, maskedIdentifier: '•••• 1234' }))
})
it('cancels asset removal without reading a secret or mutating the service', async () => {
  const { v, a } = await prepareOwner(), u = userEvent.setup(); renderApp(`/owner/assets/vaults/${v.id}/assets/${a.id}`)
  await u.click(await screen.findByRole('button', { name: 'Gỡ hồ sơ tài sản' }))
  await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Hủy', exact: true }))
  expect((await api.assets(v.id)).items).toHaveLength(1)
  expect((await api.activity()).items.some(e => e.action === 'READ_SECRET')).toBe(false)
})
it('keeps the same single vault across the existing Owner navigation', async () => {
  const { v } = await prepareOwner(), u = userEvent.setup(); renderApp('/owner/assets')
  await screen.findByRole('columnheader', { name: 'Người thụ hưởng' })
  await u.click(screen.getByRole('link', { name: 'Người thi hành', exact: true }))
  expect(await screen.findByRole('heading', { name: 'Trung tâm lời mời', exact: true })).toBeInTheDocument()
  expect(screen.getByLabelText('Kho đang quản lý')).toHaveValue(v.id)
})
