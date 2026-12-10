import { DEMO_PASSWORD } from '../../mocks/db'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { renderApp } from '../../test/renderApp'
import * as auth from '../../callapi/authApi'
import { saveTokens } from '../../utils/tokenStorage'
import { ownerDb, resetOwnerDb } from '../../mocks/ownerDb'
import { ownerApi } from '../../callapi/ownerApi'
vi.mock('../../callapi/ownerApi', async original => ({ ...await original(), ownerCapabilities: { readiness: false, executorManagement: false, instructions: true } }))
beforeEach(async () => { resetOwnerDb(); const { tokens } = await auth.login('multi@example.com', DEMO_PASSWORD); saveTokens(tokens) })
describe('Deployed capability UI guards — local MSW transport only', () => {
  it('reads readiness as advisory even with a legacy capability flag and never offers activation', async () => {
    const read = vi.spyOn(ownerApi, 'readiness')
    renderApp('/owner/assets/vaults/6')
    await screen.findByRole('heading', { name: 'Kho cá nhân', exact: true })
    await screen.findByText('Có tài sản trong kho')
    expect(screen.queryByRole('button', { name: 'Kích hoạt kho', exact: true })).not.toBeInTheDocument()
    expect(read).toHaveBeenCalled(); read.mockRestore()
  })
  it('reads an existing executor without requesting candidates or enabling mutations', async () => {
    const vault = ownerDb().vaults.find(v => v.ownerId === 6)
    ownerDb().executors[vault.id] = { current: { id: '12', userId: 2, fullName: 'Read-only executor', status: 'Pending' }, history: [] }
    const read = vi.spyOn(ownerApi, 'candidates')
    renderApp('/owner/executor'); await screen.findByRole('heading', { name: 'Read-only executor', exact: true })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Thu hồi chỉ định', exact: true })).toBeDisabled())
    expect(screen.getByRole('button', { name: 'Chỉ định người thi hành', exact: true })).toBeDisabled()
    expect(read).not.toHaveBeenCalled(); read.mockRestore()
  })
})
