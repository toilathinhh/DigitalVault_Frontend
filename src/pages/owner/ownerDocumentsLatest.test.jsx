import { beforeEach, expect, it, vi } from 'vitest'
import { screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DEMO_PASSWORD } from '../../mocks/db'
import * as auth from '../../callapi/authApi'
import { saveTokens } from '../../utils/tokenStorage'
import { ownerDb, resetOwnerDb } from '../../mocks/ownerDb'
import { ownerApi } from '../../callapi/ownerApi'
import { renderApp } from '../../test/renderApp'

beforeEach(async () => {
  resetOwnerDb()
  const { tokens } = await auth.login('multi@example.com', DEMO_PASSWORD); saveTokens(tokens)
  ownerDb().documents.push({ id: '11', assetId: ownerDb().assets.find(a => a.vaultId === '6').id, name: 'Synthetic.png', contentType: 'image/png', size: 12, createdAt: new Date().toISOString(), documentType: 'Other' })
})

it('previews an authenticated blob with the shared modal and revokes its URL on close', async () => {
  const download = vi.spyOn(ownerApi, 'download').mockResolvedValue(new Blob(['image'], { type: 'image/png' }))
  const create = vi.fn(() => 'blob:owner-preview'), revoke = vi.fn()
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke }))
  try {
    const user = userEvent.setup(); renderApp('/owner/assets?tab=documents')
    await user.click(await screen.findByRole('button', { name: 'Xem trước', exact: true }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('img')).toHaveAttribute('src', 'blob:owner-preview')
    await user.click(within(dialog).getAllByRole('button', { name: 'Đóng', exact: true }).at(-1))
    await waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:owner-preview'))
  } finally { download.mockRestore(); vi.unstubAllGlobals() }
})

it('cancels deletion without mutating and removes only after confirmation', async () => {
  const user = userEvent.setup(); renderApp('/owner/assets?tab=documents')
  await user.click(await screen.findByRole('button', { name: 'Xóa tài liệu', exact: true }))
  await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Hủy', exact: true }))
  expect(ownerDb().documents).toHaveLength(1)
  await user.click(screen.getByRole('button', { name: 'Xóa tài liệu', exact: true }))
  await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Xác nhận xóa', exact: true }))
  await waitFor(() => expect(ownerDb().documents).toHaveLength(0))
})
