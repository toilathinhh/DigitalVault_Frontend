import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import * as auth from '../../callapi/authApi'
import { DEMO_PASSWORD, db } from '../../mocks/db'
import { invitationDb } from '../../mocks/invitationDb'
import { ownerDb, resetOwnerDb } from '../../mocks/ownerDb'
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
    renderApp('/invitations?token=token-abc')
    expect(await screen.findByText('m***@example.com')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Đồng ý' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Đăng nhập' }))
    await fillLogin(user, MINH_ANH)
    await waitFor(() => expect(location()).toBe('/invitations'))
    await user.click(await screen.findByRole('button', { name: 'Đồng ý' }))

    expect(await screen.findByText(/Bạn đã là người thi hành của kho/)).toBeInTheDocument()
    expect(db().users.find((u) => u.email === MINH_ANH).roles).toContain('Executor')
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

  it('invitationList_Decline_RemovesFromList', async () => {
    seedInvitation()
    await signInDirectly(MINH_ANH)
    const user = userEvent.setup()
    renderApp('/invitations')
    await user.click(await screen.findByRole('button', { name: 'Từ chối' }))
    expect(await screen.findByText('Bạn đã từ chối lời mời.')).toBeInTheDocument()
    expect(await screen.findByText('Bạn không có lời mời nào đang chờ.')).toBeInTheDocument()
    expect(invitationDb().items[0].status).toBe('Declined')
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

describe('Chủ kho mời người thi hành qua email', () => {
  it('ownerExecutor_InviteThenRevoke', async () => {
    const result = await auth.login('owner@example.com', DEMO_PASSWORD)
    saveTokens(await auth.verifyTwoFactor(result.challenge.challengeId, '123456'))
    const user = userEvent.setup()
    renderApp('/owner/executor')
    const form = await screen.findByRole('form', { name: 'Mời người thi hành qua email' })

    await user.click(within(form).getByRole('button', { name: 'Gửi lời mời' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()

    await user.type(within(form).getByLabelText('Email người thi hành'), 'ban.moi@example.com')
    await user.click(within(form).getByRole('button', { name: 'Gửi lời mời' }))
    expect(await screen.findByText('ban.moi@example.com')).toBeInTheDocument()
    expect(invitationDb().items.at(-1)).toMatchObject({ email: 'ban.moi@example.com', status: 'Pending' })

    await user.click(screen.getByRole('button', { name: 'Thu hồi lời mời' }))
    await waitFor(() => expect(screen.getByRole('form', { name: 'Mời người thi hành qua email' })).toBeInTheDocument())
    expect(invitationDb().items.at(-1).status).toBe('Revoked')
  })
})
