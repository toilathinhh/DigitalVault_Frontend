import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../../mocks/server'
import { AuthContext } from '../../contexts/authContextInstance'
import OwnerReceivedInvitations from './OwnerReceivedInvitations'

it.each([
  ['Chấp nhận', 'Xác nhận chấp nhận', 'accept', 'Đã chấp nhận lời mời.'],
  ['Từ chối', 'Xác nhận từ chối', 'decline', 'Đã từ chối lời mời.'],
])('confirms %s against the recipient endpoint and refreshes the list', async (button, confirm, action, notice) => {
  let pending = true
  let mutationCount = 0
  server.use(
    http.get('*/api/v1/invitations', () => HttpResponse.json(pending ? [{
      id: 17, type: 'Executor', ownerName: 'Nguyễn An', vaultName: 'Kho gia đình', status: 'Pending',
      createdAt: '2026-12-14T12:00:00Z', expiresAt: '2026-12-21T12:00:00Z',
    }] : [])),
    http.post(`*/api/v1/invitations/17/${action}`, async ({ request }) => {
      expect(await request.text()).toBe('')
      mutationCount += 1
      pending = false
      return HttpResponse.json({ invitationId: 17, status: action === 'accept' ? 'Accepted' : 'Declined' })
    }),
  )
  const user = userEvent.setup()
  render(<AuthContext.Provider value={{ user: { userId: 6 } }}><OwnerReceivedInvitations /></AuthContext.Provider>)
  expect(await screen.findByRole('heading', { name: 'Nguyễn An' })).toBeInTheDocument()
  expect(screen.getByText('Kho gia đình')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: button, exact: true }))
  expect(mutationCount).toBe(0)
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: confirm }))
  expect(await screen.findByText(notice)).toBeInTheDocument()
  expect(await screen.findByText('Chưa có lời mời cần phản hồi.')).toBeInTheDocument()
  expect(mutationCount).toBe(1)
})
