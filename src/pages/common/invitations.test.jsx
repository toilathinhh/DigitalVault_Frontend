import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import * as auth from '../../callapi/authApi'
import { DEMO_PASSWORD, db } from '../../mocks/db'
import { invitationDb } from '../../mocks/invitationDb'
import { ownerDb, resetOwnerDb } from '../../mocks/ownerDb'
import { server } from '../../mocks/server'
import { renderApp } from '../../test/renderApp'
import { clearPendingInvitation, savePendingInvitation } from '../../utils/invitation'
import { saveTokens } from '../../utils/tokenStorage'

const location = () => screen.getByTestId('location').textContent
const MINH_ANH = 'minhanh@example.com'

beforeEach(() => resetOwnerDb())
afterEach(() => clearPendingInvitation())

/** Lời mời đang chờ như BE tạo sau khi Chủ kho gửi. */
function seedInvitation(email = MINH_ANH, extra = {}) {
  const item = {
    id: 1, token: 'token-abc', vaultId: '1', ownerId: 1, email, status: 'Pending',
    createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 86400000).toISOString(), ...extra,
  }
  invitationDb().items.push(item)
  return item
}

async function fillLogin(user, email) {
  const form = await screen.findByRole('form', { name: 'Đăng nhập' })
  await user.click(within(form).getByLabelText('Email'))
  await user.paste(email)
  await user.click(within(form).getByLabelText('Mật khẩu'))
  await user.paste(DEMO_PASSWORD)
  await user.click(within(form).getByRole('button', { name: 'Đăng nhập' }))
}

async function signInDirectly(email) {
  const result = await auth.login(email, DEMO_PASSWORD)
  saveTokens(result.tokens)
}

describe('Trang lời mời', () => {
  it('invitationLink_Anonymous_LoginReturnsToInvitationAndAcceptGrantsExecutor', async () => {
    seedInvitation()
    const user = userEvent.setup()
    const calls = []
    server.events.on('request:start', ({ request }) => calls.push(new URL(request.url).pathname))
    renderApp('/invitations?token=token-abc')
    expect(await screen.findByText('m***@example.com')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Đồng ý' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Đăng nhập' }))
    await fillLogin(user, MINH_ANH)
    await waitFor(() => expect(location()).toBe('/invitations'))
    await user.click(await screen.findByRole('button', { name: 'Đồng ý' }))

    expect(await screen.findByText(/Bạn đã là người thi hành của kho/)).toBeInTheDocument()
    expect(db().users.find((u) => u.email === MINH_ANH).roles).toContain('Executor')
    // BE không trả token mới khi đồng ý → FE phải refresh rồi mới lấy vai trò.
    const accept = calls.findIndex((p) => p.endsWith('/accept'))
    expect(calls.slice(accept).filter((p) => p.endsWith('/auth/refresh'))).toHaveLength(1)
    server.events.removeAllListeners()
    expect(ownerDb().executors['1'].current).toMatchObject({ status: 'Active' })
    await user.click(screen.getByRole('link', { name: 'Vào cổng Người thi hành' }))
    await waitFor(() => expect(location()).toMatch(/^\/executor\//))
  })

  it('invitationLink_WrongAccount_ShowsMaskedEmailHint', async () => {
    seedInvitation('someone.else@example.com')
    await signInDirectly(MINH_ANH)
    const user = userEvent.setup()
    renderApp('/invitations?token=token-abc')
    await user.click(await screen.findByRole('button', { name: 'Đồng ý' }))
    expect(await screen.findByText(/không đúng email được mời/)).toBeInTheDocument()
    expect(invitationDb().items[0].status).toBe('Pending')
  })

  it('invitationLink_UnknownTokenOrAnswered_ExplainsInsteadOfButtons', async () => {
    renderApp('/invitations?token=nope')
    expect(await screen.findByText(/Đường dẫn lời mời không đúng/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Đồng ý' })).not.toBeInTheDocument()
  })

  it('invitationLink_Decline_MarksDeclined', async () => {
    seedInvitation()
    await signInDirectly(MINH_ANH)
    const user = userEvent.setup()
    renderApp('/invitations?token=token-abc')
    await user.click(await screen.findByRole('button', { name: 'Từ chối' }))
    expect(await screen.findByText('Bạn đã từ chối lời mời.')).toBeInTheDocument()
    expect(invitationDb().items[0].status).toBe('Declined')
  })

  it('invitations_WithoutToken_OwnerGoesToExecutorPage', async () => {
    await signInDirectly(MINH_ANH)
    renderApp('/invitations')
    await waitFor(() => expect(location()).toBe('/owner/executor'))
  })

  it('invitations_WithoutToken_AnonymousGoesToLogin', async () => {
    renderApp('/invitations')
    await waitFor(() => expect(location()).toBe('/login'))
  })
})

describe('Đăng ký xong vào luôn (vd Google không 2FA)', () => {
  it('registerPage_AuthenticatedWithPendingInvitation_GoesToInvitations', async () => {
    savePendingInvitation('token-abc')
    await signInDirectly(MINH_ANH)
    renderApp('/register')
    await waitFor(() => expect(location()).toBe('/invitations'))
  })

  it('registerPage_AuthenticatedWithoutInvitation_GoesToPortalHome', async () => {
    await signInDirectly(MINH_ANH)
    renderApp('/register')
    await waitFor(() => expect(location()).toMatch(/^\/owner\//))
  })
})

// Chủ kho gửi / thu hồi lời mời: xem components/owner/OwnerRemoteSentInvitations.test.jsx (trang Người thi hành đã thiết kế lại).
