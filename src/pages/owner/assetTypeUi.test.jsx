import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { renderApp } from '../../test/renderApp'
import * as auth from '../../callapi/authApi'
import { ownerApi } from '../../callapi/ownerApi'
import { DEMO_PASSWORD } from '../../mocks/db'
import { resetOwnerDb } from '../../mocks/ownerDb'
import { saveTokens } from '../../utils/tokenStorage'
let vaultId
beforeEach(async () => { resetOwnerDb(); saveTokens((await auth.login('multi@example.com', DEMO_PASSWORD)).tokens); vaultId = (await ownerApi.vaults()).items[0].id })
afterEach(() => vi.restoreAllMocks())
it('validates an email, reviews masked typed fields, and reads them back only on request', async () => {
  const user = userEvent.setup(), create = vi.spyOn(ownerApi, 'createAsset'), read = vi.spyOn(ownerApi, 'secret')
  renderApp(`/owner/assets/vaults/${vaultId}/assets/new`)
  await user.click(await screen.findByRole('radio', { name: 'Tài khoản email' }))
  await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))
  await user.type(screen.getByLabelText('Tên tài sản'), 'Email synthetic')
  await user.type(screen.getByLabelText('Địa chỉ email'), 'bad')
  await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))
  expect(screen.queryByRole('heading', { name: 'Rà soát trước khi lưu' })).not.toBeInTheDocument()
  await user.clear(screen.getByLabelText('Địa chỉ email'))
  await user.type(screen.getByLabelText('Địa chỉ email'), 'synthetic@example.com')
  await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))
  expect(screen.getByText('Địa chỉ email')).toBeInTheDocument()
  expect(screen.queryByText('synthetic@example.com')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Lưu hồ sơ' }))
  await screen.findByRole('heading', { name: 'Email synthetic' })
  expect(create.mock.calls[0][1]).toMatchObject({ description: '', secret: { email: 'synthetic@example.com' } })
  expect(read).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Xem thông tin bí mật' }))
  const dialog = await screen.findByRole('dialog')
  expect(await within(dialog).findByLabelText('Giá trị Địa chỉ email')).toHaveValue('synthetic@example.com')
  await user.click(within(dialog).getByRole('button', { name: 'Đóng thông tin bí mật' }))
  await waitFor(() => expect(screen.queryByDisplayValue('synthetic@example.com')).not.toBeInTheDocument())
  expect(JSON.stringify({ ...localStorage })).not.toContain('synthetic@example.com')
})
it('shows allocation and actual security flags instead of the redundant summary', async () => {
  renderApp('/owner/assets')
  await screen.findByRole('heading', { name: 'Kho tài sản số' })
  expect(await screen.findByRole('columnheader', { name: 'Phân bổ' })).toBeInTheDocument()
  expect(screen.getByRole('columnheader', { name: 'Bảo mật' })).toBeInTheDocument()
  expect(screen.queryByText('Luôn được che')).not.toBeInTheDocument()
})
