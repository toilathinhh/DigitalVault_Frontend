import { expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { api, prepareOwner, renderApp } from '../../test/ownerLecturer'
it('fetches active types through the service and retains the typed wizard controls', async () => {
  const { v } = await prepareOwner('draft'), read = vi.spyOn(api, 'assetTypes'), u = userEvent.setup()
  renderApp(`/owner/assets/vaults/${v.id}/assets/new`)
  expect(await screen.findByRole('radio', { name: 'Tài khoản ngân hàng', exact: true })).toBeInTheDocument()
  expect(screen.queryByRole('radio', { name: 'Loại đã ngừng sử dụng' })).not.toBeInTheDocument()
  expect(read).toHaveBeenCalled()
  await u.click(screen.getByRole('button', { name: 'Tiếp tục' }))
  for (const label of ['Tên tài sản', 'Nhà cung cấp', 'Định danh đã che bớt', 'Nội dung mật giả lập', 'Hướng dẫn bàn giao (bắt buộc)']) expect(screen.getByLabelText(label, { exact: true })).toBeInTheDocument()
  expect(screen.getByLabelText('Số tài khoản', { exact: true })).toHaveAttribute('type', 'password')
})
it('renders a beneficiary relationship and actual secret flag instead of percentage allocation', async () => {
  await prepareOwner(); renderApp('/owner/assets')
  expect(await screen.findByRole('columnheader', { name: 'Người thụ hưởng' })).toBeInTheDocument()
  expect(await screen.findByText(/beneficiary@example.com/)).toBeInTheDocument()
  expect(screen.getByText('Đã có thông tin bảo mật')).toBeInTheDocument()
  expect(screen.queryByRole('columnheader', { name: 'Phân bổ' })).not.toBeInTheDocument()
})
