import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter } from 'react-router-dom'
import { server } from '../../mocks/server'
import { AuthContext } from '../../contexts/authContextInstance'
import OwnerRemoteSentInvitations from './OwnerRemoteSentInvitations'

it('sends and revokes an executor invitation using the selected vault and refreshed server status', async () => {
  let latest = null
  server.use(
    http.get('*/api/v1/vaults', () => HttpResponse.json({ items: [{ id: 12, name: 'Kho riêng', status: 'Active' }], totalCount: 1 })),
    http.get('*/api/v1/vaults/12/executor', () => HttpResponse.json({
      current: null, history: [], pendingInvitation: latest?.status === 'Pending' ? latest : null, latestInvitation: latest,
    })),
    http.post('*/api/v1/vaults/12/executor-invitations', async ({ request }) => {
      expect(await request.json()).toEqual({ email: 'executor@example.com' })
      latest = { id: 81, status: 'Pending', email: 'executor@example.com' }
      return HttpResponse.json(latest, { status: 201 })
    }),
    http.delete('*/api/v1/vaults/12/executor-invitations/81', () => {
      latest = { ...latest, status: 'Revoked' }
      return new HttpResponse(null, { status: 204 })
    }),
  )
  render(<MemoryRouter><AuthContext.Provider value={{ user: { userId: 6 } }}><OwnerRemoteSentInvitations /></AuthContext.Provider></MemoryRouter>)
  const user = userEvent.setup()
  const invite = await screen.findByRole('button', { name: 'Mời người thi hành' })
  await screen.findByText('Kho này chưa có lời mời người thi hành.')
  await user.click(invite)
  let dialog = within(screen.getByRole('dialog'))
  await user.type(dialog.getByLabelText('Email người thi hành'), 'executor@example.com')
  await user.click(dialog.getByRole('button', { name: 'Gửi lời mời' }))
  await user.click(await screen.findByRole('button', { name: 'Thu hồi lời mời', exact: true }))
  dialog = within(screen.getByRole('dialog'))
  await user.click(dialog.getByRole('button', { name: 'Xác nhận thu hồi' }))
  expect(await screen.findByText('Đã thu hồi lời mời.')).toBeInTheDocument()
  expect(await screen.findByText('Đã thu hồi', { exact: true })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Thu hồi lời mời', exact: true })).not.toBeInTheDocument()
})

it('keeps a deep-linked vault outside the current page in the invitation context', async () => {
  server.use(
    http.get('*/api/v1/vaults', () => HttpResponse.json({ items: [{ id: 12, name: 'Kho trong trang', status: 'Active' }], totalCount: 21 })),
    http.get('*/api/v1/vaults/42', () => HttpResponse.json({ id: 42, name: 'Kho theo liên kết', status: 'Active' })),
    http.get('*/api/v1/vaults/42/executor', () => HttpResponse.json({ current: null, history: [] })),
  )
  render(<MemoryRouter initialEntries={['/owner/executor?vaultId=42']}><AuthContext.Provider value={{ user: { userId: 6 } }}><OwnerRemoteSentInvitations /></AuthContext.Provider></MemoryRouter>)
  expect(await screen.findByText('Kho này chưa có lời mời người thi hành.')).toBeInTheDocument()
  expect(screen.getByRole('combobox', { name: 'Kho đang quản lý' })).toHaveValue('42')
})
