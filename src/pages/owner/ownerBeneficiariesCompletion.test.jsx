import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { AuthContext } from '../../contexts/authContextInstance'
import { OwnerContext } from '../../contexts/ownerContext'
import { server } from '../../mocks/server'
import OwnerBeneficiariesPage from './OwnerBeneficiariesPage'

const allocation = { allocationId: 9, beneficiaryId: 4, beneficiaryName: 'Tên trong phân bổ', beneficiaryEmail: 'person@example.test', percentage: 20, version: 'version' }
const assets = [{ assetId: 3, assetName: 'Tài sản kiểm thử', category: 'Other', totalPercentage: 20, allocations: [allocation] }]
const summary = [{ beneficiaryId: 4, fullName: 'Tên từ danh sách Backend', email: 'person@example.test', assetCount: 7, totalPercentage: 85 }]
function view(vaultId = '1', ownerId = 6) {
  const vault = { id: vaultId, name: `Kho ${vaultId}`, status: 'Active' }
  return <MemoryRouter><AuthContext.Provider value={{ user: { userId: ownerId, email: 'owner@example.test' } }}><OwnerContext.Provider value={{ vaultId, vault, vaults: { data: { items: [vault] } } }}><OwnerBeneficiariesPage /></OwnerContext.Provider></AuthContext.Provider></MemoryRouter>
}
function reads({ people = summary, allocations = assets } = {}) {
  const counts = { people: 0, allocations: 0 }
  server.use(
    http.get('*/api/v1/vaults/:vaultId/beneficiaries', () => { counts.people++; return HttpResponse.json(people) }),
    http.get('*/api/v1/vaults/:vaultId/allocations', ({ params }) => { counts.allocations++; return HttpResponse.json({ vaultId: Number(params.vaultId), assets: allocations }) }),
  )
  return counts
}

describe('Owner beneficiaries canonical summary integration', () => {
  it('does not allow mutations when the selected off-page vault permissions are unknown', async () => {
    reads()
    const unknown = <MemoryRouter><AuthContext.Provider value={{ user: { userId: 6 } }}><OwnerContext.Provider value={{ vaultId: '99', vault: null, vaults: { data: { items: [{ id: '1', name: 'Kho trên trang hiện tại', status: 'Active' }] } } }}><OwnerBeneficiariesPage /></OwnerContext.Provider></AuthContext.Provider></MemoryRouter>
    render(unknown)
    await screen.findByText('Tài sản kiểm thử')
    expect(screen.getByRole('button', { name: 'Phân bổ tài sản', exact: true })).toBeDisabled()
    expect(screen.queryByRole('button', { name: /Sửa tỷ lệ của/ })).not.toBeInTheDocument()
  })
  it('does not present fabricated zero counts or allow edits while the authoritative sources are loading', async () => {
    let finish
    const pending = new Promise(resolve => { finish = resolve })
    reads()
    server.use(http.get('*/api/v1/vaults/:vaultId/beneficiaries', async () => { await pending; return HttpResponse.json(summary) }))
    render(view())
    expect(screen.getByText('Người thụ hưởng hiệu lực').closest('.av-stat-card')).toHaveTextContent('—')
    expect(screen.getByRole('button', { name: 'Phân bổ tài sản', exact: true })).toBeDisabled()
    finish()
    await screen.findByText('Tài sản kiểm thử')
    expect(screen.getByRole('button', { name: 'Phân bổ tài sản', exact: true })).toBeEnabled()
  })

  it('reads the dedicated summary once and uses Backend people/counts independently of allocations', async () => {
    const counts = reads()
    const user = userEvent.setup()
    render(view())
    await screen.findByText('Tài sản kiểm thử')
    await user.click(screen.getByRole('tab', { name: /Danh sách người thụ hưởng/ }))
    expect(await screen.findByText('Tên từ danh sách Backend')).toBeInTheDocument()
    expect(screen.queryByText('Tên trong phân bổ')).not.toBeInTheDocument()
    expect(screen.getByText('7 tài sản')).toBeInTheDocument()
    expect(screen.getByText('85%')).toBeInTheDocument()
    expect(counts).toEqual({ people: 1, allocations: 1 })
    await user.type(screen.getByLabelText('Tìm kiếm phân bổ hoặc người thụ hưởng'), 'Backend')
    expect(counts).toEqual({ people: 1, allocations: 1 })
  })

  it('refreshes both sources once after allocation and prevents duplicate submits', async () => {
    let changed = false, writes = 0, peopleReads = 0, allocationReads = 0
    let finish
    const pending = new Promise(resolve => { finish = resolve })
    server.use(
      http.get('*/api/v1/vaults/:vaultId/beneficiaries', () => { peopleReads++; return HttpResponse.json(changed ? [...summary, { beneficiaryId: 5, fullName: 'Người mới', email: 'new@example.test', assetCount: 1, totalPercentage: 25 }] : summary) }),
      http.get('*/api/v1/vaults/:vaultId/allocations', () => { allocationReads++; return HttpResponse.json({ vaultId: 1, assets }) }),
      http.post('*/api/v1/vaults/:vaultId/assets/:assetId/allocations', async () => { writes++; await pending; changed = true; return HttpResponse.json({ ...allocation, allocationId: 10, beneficiaryId: 5 }, { status: 201 }) }),
    )
    const user = userEvent.setup(); render(view())
    await screen.findByText('Tài sản kiểm thử')
    await user.click(screen.getByRole('button', { name: 'Phân bổ tài sản', exact: true }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(/Email người thụ hưởng/), 'new@example.test')
    await user.click(within(dialog).getByRole('button', { name: '25%', exact: true }))
    await user.dblClick(within(dialog).getByRole('button', { name: 'Lưu phân bổ' }))
    await waitFor(() => expect(writes).toBe(1)); finish()
    await screen.findByText(/Đã phân bổ 25% tài sản/)
    await user.click(screen.getByRole('tab', { name: /Danh sách người thụ hưởng/ }))
    expect(await screen.findByText('Người mới')).toBeInTheDocument()
    expect({ peopleReads, allocationReads, writes }).toEqual({ peopleReads: 2, allocationReads: 2, writes: 1 })
  })

  it('drops a pending previous vault/account response and clears prior summary immediately', async () => {
    let finish
    const pending = new Promise(resolve => { finish = resolve })
    server.use(
      http.get('*/api/v1/vaults/:vaultId/beneficiaries', async ({ params }) => { if (params.vaultId === '1') { await pending; return HttpResponse.json(summary) } return HttpResponse.json([{ ...summary[0], fullName: 'Người của kho mới' }]) }),
      http.get('*/api/v1/vaults/:vaultId/allocations', ({ params }) => HttpResponse.json({ vaultId: Number(params.vaultId), assets })),
    )
    const user = userEvent.setup(); const result = render(view())
    await user.click(screen.getByRole('tab', { name: /Danh sách người thụ hưởng/ }))
    result.rerender(view('2', 7))
    finish()
    await user.click(screen.getByRole('tab', { name: /Danh sách người thụ hưởng/ }))
    expect(await screen.findByText('Người của kho mới')).toBeInTheDocument()
    expect(screen.queryByText('Tên từ danh sách Backend')).not.toBeInTheDocument()
  })

  it.each([401, 403, 404, 409, 500, 0])('shows summary error %s without replacing it with allocation-derived people, and retries', async status => {
    let fail = true
    reads()
    server.use(http.get('*/api/v1/vaults/:vaultId/beneficiaries', () => fail ? status === 0 ? HttpResponse.error() : HttpResponse.json({ status }, { status }) : HttpResponse.json(summary)))
    const user = userEvent.setup(); render(view())
    const alert = await screen.findByRole('alert')
    expect(alert).not.toBeEmptyDOMElement()
    expect(screen.queryByText('Tên từ danh sách Backend')).not.toBeInTheDocument()
    fail = false
    await user.click(screen.getByRole('button', { name: 'Thử lại' }))
    await user.click(screen.getByRole('tab', { name: /Danh sách người thụ hưởng/ }))
    expect(await screen.findByText('Tên từ danh sách Backend')).toBeInTheDocument()
  })

  it('does not manufacture people from allocations when the summary endpoint returns an empty list', async () => {
    reads({ people: [] })
    const user = userEvent.setup(); render(view())
    await screen.findByText('Tài sản kiểm thử')
    await user.click(screen.getByRole('tab', { name: /Danh sách người thụ hưởng/ }))
    expect(await screen.findByText('Chưa có người thụ hưởng nào trong kho')).toBeInTheDocument()
    expect(screen.queryByText('Tên trong phân bổ')).not.toBeInTheDocument()
  })

  it('refreshes an edited allocation version after conflict without automatically replaying the mutation', async () => {
    let writes = 0, changed = false, submittedVersion
    server.use(
      http.get('*/api/v1/vaults/:vaultId/beneficiaries', () => HttpResponse.json(summary)),
      http.get('*/api/v1/vaults/:vaultId/allocations', () => HttpResponse.json({ vaultId: 1, assets: [{ ...assets[0], allocations: [{ ...allocation, version: changed ? 'new-version' : 'version' }] }] })),
      http.put('*/api/v1/vaults/:vaultId/allocations/:allocationId', async ({ request }) => {
        writes++; submittedVersion = (await request.json()).version
        if (writes === 1) { changed = true; return HttpResponse.json({ code: 'CONCURRENCY_CONFLICT' }, { status: 409 }) }
        return HttpResponse.json({ ...allocation, version: 'new-version' })
      }),
    )
    const user = userEvent.setup(); render(view())
    await user.click(await screen.findByRole('button', { name: 'Sửa tỷ lệ của Tên trong phân bổ tại Tài sản kiểm thử' }))
    const dialog = await screen.findByRole('dialog')
    const input = within(dialog).getByLabelText(/Tỷ lệ phân bổ mới/)
    await user.clear(input); await user.type(input, '30')
    await user.click(within(dialog).getByRole('button', { name: 'Cập nhật tỷ lệ' }))
    expect(await within(dialog).findByRole('alert')).not.toBeEmptyDOMElement()
    expect(writes).toBe(1)
    await waitFor(() => expect(screen.queryByLabelText('Đang tải dữ liệu phân bổ')).not.toBeInTheDocument())
    expect(input).toHaveValue(30)
    await user.click(within(dialog).getByRole('button', { name: 'Cập nhật tỷ lệ' }))
    await screen.findByText(/Đã cập nhật tỷ lệ phân bổ/)
    expect(submittedVersion).toBe('new-version')
    expect(writes).toBe(2)
  })
})
