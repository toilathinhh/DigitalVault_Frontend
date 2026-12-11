import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import App from '../../App'
import { AuthProvider } from '../../contexts/AuthContext'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../test/renderApp'
import * as auth from '../../callapi/authApi'
import { ownerApi } from '../../callapi/ownerApi'
import { DEMO_PASSWORD } from '../../mocks/db'
import { resetOwnerDb } from '../../mocks/ownerDb'
import { server } from '../../mocks/server'
import { saveTokens } from '../../utils/tokenStorage'

let vault, asset
afterEach(() => vi.restoreAllMocks())
beforeEach(async () => {
  resetOwnerDb()
  const { tokens } = await auth.login('multi@example.com', DEMO_PASSWORD)
  saveTokens(tokens)
  vault = (await ownerApi.vaults()).items[0]
  asset = await ownerApi.createAsset(vault.id, { name: 'Secret lifecycle fixture', category: 'Other', secret: { password: 'synthetic-sensitive-value' } })
})
const mount = () => renderApp(`/owner/assets/vaults/${vault.id}/assets/${asset.id}`)
const storage = () => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } })

describe('Owner secret lifecycle with synthetic transport', () => {
  it('sends exactly one audited wire request per explicit open or retry under root StrictMode', async () => {
    let requests = 0
    server.use(http.get('*/api/v1/vaults/:v/assets/:a/secret', () => {
      requests++
      return requests === 1 ? HttpResponse.json({ code: 'DATA_STORE_ERROR' }, { status: 500 }) : HttpResponse.json({ secret: {} })
    }))
    const user = userEvent.setup()
    render(<StrictMode><MemoryRouter initialEntries={[`/owner/assets/vaults/${vault.id}/assets/${asset.id}`]}><AuthProvider><App /></AuthProvider></MemoryRouter></StrictMode>)
    await user.click(await screen.findByRole('button', { name: 'Xem thông tin bí mật', exact: true }))
    const dialog = await screen.findByRole('dialog')
    await within(dialog).findByRole('alert')
    expect(requests).toBe(1)
    await user.click(within(dialog).getByRole('button', { name: 'Thử tải lại bí mật' }))
    await within(dialog).findByText('Tài sản chưa có thông tin bí mật.')
    expect(requests).toBe(2)
  })
  it('reads only on demand, masks values, and erases the view on close without persistence', async () => {
    const read = vi.spyOn(ownerApi, 'secret'), user = userEvent.setup()
    mount()
    const open = await screen.findByRole('button', { name: 'Xem thông tin bí mật', exact: true })
    expect(screen.getByText('Bí mật chỉ hiện khi bấm Xem.')).toBeInTheDocument()
    expect(read).not.toHaveBeenCalled()
    await user.dblClick(open)
    const dialog = await screen.findByRole('dialog')
    const value = await within(dialog).findByLabelText('Giá trị password')
    expect(value).toHaveAttribute('type', 'password')
    expect(value).toHaveValue('synthetic-sensitive-value')
    expect(read).toHaveBeenCalledTimes(1)
    await user.click(within(dialog).getByRole('button', { name: 'Hiện giá trị' }))
    expect(value).toHaveAttribute('type', 'text')
    await user.click(within(dialog).getByRole('button', { name: 'Đóng thông tin bí mật' }))
    expect(screen.queryByDisplayValue('synthetic-sensitive-value')).not.toBeInTheDocument()
    expect(storage()).not.toContain('synthetic-sensitive-value')
    read.mockRestore()
  })

  it('ignores a pending reveal after its dialog closes and aborts its request', async () => {
    let release
    const read = vi.spyOn(ownerApi, 'secret').mockImplementation(() => new Promise(resolve => { release = resolve }))
    const user = userEvent.setup(); mount()
    await user.click(await screen.findByRole('button', { name: 'Xem thông tin bí mật', exact: true }))
    await screen.findByLabelText('Đang tải thông tin bí mật')
    await user.click(screen.getByRole('button', { name: 'Đóng thông tin bí mật' }))
    await act(async () => release({ secret: { password: 'late-synthetic-secret' } }))
    expect(screen.queryByDisplayValue('late-synthetic-secret')).not.toBeInTheDocument()
    expect(read.mock.calls[0][2].aborted).toBe(true)
    read.mockRestore()
  })

  it('replaces and explicitly clears secret without reading the current value', async () => {
    const read = vi.spyOn(ownerApi, 'secret'), user = userEvent.setup(); mount()
    await user.click(await screen.findByRole('button', { name: 'Thay thông tin bí mật' }))
    let dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Thêm trường bí mật' }))
    await user.type(within(dialog).getByLabelText('Tên trường bí mật 1'), 'login')
    await user.type(within(dialog).getByLabelText('Giá trị bí mật 1'), 'replacement-synthetic-only')
    await user.dblClick(within(dialog).getByRole('button', { name: 'Lưu thông tin bí mật' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(read).not.toHaveBeenCalled()
    expect(await ownerApi.secret(vault.id, asset.id)).toEqual({ secret: { login: 'replacement-synthetic-only' } })
    await user.click(screen.getByRole('button', { name: 'Xóa thông tin bí mật', exact: true }))
    dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Xác nhận xóa bí mật' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await ownerApi.secret(vault.id, asset.id)).toEqual({ secret: {} })
    expect(storage()).not.toContain('replacement-synthetic-only')
    read.mockRestore()
  })

  it('does not replay a conflicting secret update or lose the masked draft', async () => {
    let writes = 0
    server.use(http.put('*/api/v1/vaults/:v/assets/:a', () => { writes++; return HttpResponse.json({ code: 'CONCURRENCY_CONFLICT' }, { status: 409 }) }))
    const user = userEvent.setup(); mount()
    await user.click(await screen.findByRole('button', { name: 'Thay thông tin bí mật' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Thêm trường bí mật' }))
    await user.type(within(dialog).getByLabelText('Tên trường bí mật 1'), 'login')
    await user.type(within(dialog).getByLabelText('Giá trị bí mật 1'), 'draft-synthetic-only')
    await user.click(within(dialog).getByRole('button', { name: 'Lưu thông tin bí mật' }))
    await within(dialog).findByRole('alert')
    expect(writes).toBe(1)
    expect(within(dialog).getByLabelText('Giá trị bí mật 1')).toHaveValue('draft-synthetic-only')
    expect(within(dialog).getByLabelText('Giá trị bí mật 1')).toHaveAttribute('type', 'password')
    await user.click(within(dialog).getByRole('button', { name: 'Hủy', exact: true }))
    expect(screen.queryByDisplayValue('draft-synthetic-only')).not.toBeInTheDocument()
  })

  it('allows secret entry during asset creation and never exposes it on review or metadata', async () => {
    const user = userEvent.setup(); renderApp(`/owner/assets/vaults/${vault.id}/assets/new`)
    await user.click(await screen.findByRole('button', { name: 'Tiếp tục', exact: true }))
    await user.type(screen.getByLabelText('Tên tài sản'), 'Created with synthetic secret')
    await user.click(screen.getByRole('button', { name: 'Thêm trường bí mật' }))
    await user.type(screen.getByLabelText('Tên trường bí mật 1'), 'login')
    await user.type(screen.getByLabelText('Giá trị bí mật 1'), 'creation-synthetic-only')
    await user.click(screen.getByRole('button', { name: 'Tiếp tục', exact: true }))
    expect(screen.queryByDisplayValue('creation-synthetic-only')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Lưu hồ sơ', exact: true }))
    await screen.findByRole('heading', { name: 'Created with synthetic secret' })
    const created = (await ownerApi.assets(vault.id)).items.find(a => a.name === 'Created with synthetic secret')
    expect(await ownerApi.secret(vault.id, created.id)).toEqual({ secret: { login: 'creation-synthetic-only' } })
    expect(storage()).not.toContain('creation-synthetic-only')
  })

  it.each([401, 403, 404, 409, 500, 0])('handles secret read failure %i and retries only when requested', async status => {
    const read = vi.spyOn(ownerApi, 'secret').mockRejectedValueOnce(Object.assign(new Error('synthetic-failure'), { status })).mockResolvedValueOnce({ secret: {} })
    const user = userEvent.setup(); mount()
    await user.click(await screen.findByRole('button', { name: 'Xem thông tin bí mật', exact: true }))
    const dialog = await screen.findByRole('dialog')
    await within(dialog).findByRole('alert')
    expect(read).toHaveBeenCalledTimes(1)
    await user.click(within(dialog).getByRole('button', { name: 'Thử tải lại bí mật' }))
    await within(dialog).findByText('Tài sản chưa có thông tin bí mật.')
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('does not navigate back to an asset after a delayed create finishes on another page', async () => {
    let release
    vi.spyOn(ownerApi, 'createAsset').mockImplementationOnce(() => new Promise(resolve => { release = resolve }))
    const user = userEvent.setup(); renderApp(`/owner/assets/vaults/${vault.id}/assets/new`)
    await user.click(await screen.findByRole('button', { name: 'Tiếp tục', exact: true }))
    await user.type(screen.getByLabelText('Tên tài sản'), 'Pending synthetic asset')
    await user.click(screen.getByRole('button', { name: 'Tiếp tục', exact: true }))
    await user.click(screen.getByRole('button', { name: 'Lưu hồ sơ', exact: true }))
    await user.click(screen.getByRole('link', { name: 'Người thi hành', exact: true }))
    await screen.findByRole('heading', { name: 'Người thi hành', exact: true })
    await act(async () => release({ id: '999' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/owner/executor')
  })
})
