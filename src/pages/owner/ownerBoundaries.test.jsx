import { DEMO_PASSWORD } from '../../mocks/db'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../test/renderApp'
import { server } from '../../mocks/server'
import { ownerDb, resetOwnerDb } from '../../mocks/ownerDb'
import * as auth from '../../callapi/authApi'
import { saveTokens } from '../../utils/tokenStorage'

beforeEach(async () => {
  resetOwnerDb()
  const { tokens } = await auth.login('multi@example.com', DEMO_PASSWORD)
  saveTokens(tokens)
})

describe('Owner independent features and vault pagination', () => {
  it('allows life confirmation even when the vault list is unavailable', async () => {
    server.use(http.get('*/api/v1/vaults', () => HttpResponse.json({ message: 'Vault service unavailable' }, { status: 503 })))
    const user = userEvent.setup(); renderApp('/owner/proof-of-life')
    await user.click(await screen.findByRole('button', { name: 'Tôi vẫn đang hoạt động', exact: true }))
    await user.click(await screen.findByRole('button', { name: 'Gửi xác nhận', exact: true }))
    expect(await screen.findByText('Đã ghi nhận xác nhận hoạt động.')).toBeInTheDocument()
  })
  it('paginates vaults and uses the selected vault permissions beyond the first page', async () => {
    const template = ownerDb().vaults.find(v => v.ownerId === 6)
    ownerDb().vaults = Array.from({ length: 21 }, (_, i) => ({ ...template, id: String(i + 20), name: `Kho số ${i + 1}` }))
    const user = userEvent.setup(); renderApp('/owner/assets/vaults')
    await user.click(await screen.findByRole('button', { name: 'Kho tiếp theo', exact: true }))
    expect(await screen.findByRole('heading', { name: 'Kho số 21', exact: true })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Chi tiết kho', exact: true }))
    await user.click(await screen.findByRole('link', { name: 'Mở tài sản', exact: true }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Thêm tài sản', exact: true })).toBeEnabled())
    expect(screen.getByLabelText('Kho đang quản lý')).toHaveDisplayValue('Kho số 21')
  })
  it('includes assets beyond the first API page in the document picker', async () => {
    const template = ownerDb().assets.find(a => a.vaultId === '6')
    ownerDb().assets = Array.from({ length: 101 }, (_, i) => ({ ...template, id: String(i + 20), name: `Tài sản số ${i + 1}` }))
    renderApp('/owner/assets?tab=documents')
    expect(await screen.findByRole('option', { name: 'Tài sản số 101', exact: true })).toBeInTheDocument()
  })
  it('paginates handover cases and translates their timeline status', async () => {
    const vault = ownerDb().vaults.find(v => v.ownerId === 6)
    ownerDb().cases = Array.from({ length: 21 }, (_, i) => ({ id: String(i + 20), ownerId: 6, vaultId: vault.id, vaultName: `Kho hồ sơ ${i + 1}`, status: 'Pending_Legal', createdAt: new Date().toISOString() }))
    const user = userEvent.setup(); renderApp('/owner/handovers')
    await user.click(await screen.findByRole('button', { name: 'Hồ sơ tiếp theo', exact: true }))
    expect(await screen.findByText('Kho hồ sơ 21', { exact: true })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Xem tiến trình →', exact: true }))
    expect(await screen.findByRole('heading', { name: 'Tiến trình bàn giao', exact: true })).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByText('Chờ xác minh pháp lý').length).toBe(2))
    expect(screen.queryByText('Pending_Legal')).not.toBeInTheDocument()
  })
  it('paginates personal activity instead of hiding records after twenty', async () => {
    ownerDb().events = Array.from({ length: 21 }, (_, i) => ({ id: crypto.randomUUID(), ownerId: 6, action: `Thao tác ${i + 1}`, outcome: 'Success', occurredAt: new Date().toISOString() }))
    const user = userEvent.setup(); renderApp('/owner/activity-log')
    await user.click(await screen.findByRole('button', { name: 'Hoạt động tiếp theo', exact: true }))
    expect(await screen.findByText('Thao tác 21', { exact: true })).toBeInTheDocument()
  })
})
