import { beforeEach, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DEMO_PASSWORD } from '../../mocks/db'
import * as auth from '../../callapi/authApi'
import { saveTokens } from '../../utils/tokenStorage'
import { resetOwnerDb, ownerDb } from '../../mocks/ownerDb'
import { renderApp } from '../../test/renderApp'
import { ownerApi } from '../../callapi/ownerApi'

const caseId = '1'
beforeEach(async () => {
  resetOwnerDb()
  const result = await auth.login('owner@example.com', DEMO_PASSWORD)
  saveTokens(await auth.verifyTwoFactor(result.challenge.challengeId, '123456'))
})

it('requests an OTP, rejects a wrong code, then halts and refreshes server state', async () => {
  const user = userEvent.setup()
  renderApp('/owner/handovers/' + caseId)
  await user.click(await screen.findByRole('button', { name: 'Dừng hồ sơ', exact: true }))
  const dialog = await screen.findByRole('dialog')
  await user.type(within(dialog).getByLabelText('Lý do dừng'), 'Xác nhận kết nối')
  await user.click(within(dialog).getByRole('button', { name: 'Yêu cầu OTP' }))
  await user.type(within(dialog).getByLabelText('Mã OTP'), '000000')
  await user.click(within(dialog).getByRole('button', { name: 'Xác nhận dừng' }))
  expect(await within(dialog).findByRole('alert')).toHaveTextContent(/Mã xác nhận không đúng hoặc đã hết hạn/)
  await user.clear(within(dialog).getByLabelText('Mã OTP'))
  await user.type(within(dialog).getByLabelText('Mã OTP'), '123456')
  await user.click(within(dialog).getByRole('button', { name: 'Xác nhận dừng' }))
  expect(await screen.findByRole('status')).toHaveTextContent(/Đã dừng/)
  expect(ownerDb().cases[0].status).toBe('Cancelled')
  expect(ownerDb().vaults.find(v => v.id === ownerDb().cases[0].vaultId).status).toBe('Active')
  expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('Xác nhận kết nối')
})

it.each(['Approved', 'In_Progress', 'Completed', 'FutureState'])('does not allow halt for %s', async status => {
  ownerDb().cases[0].status = status
  renderApp('/owner/handovers/' + caseId)
  expect(await screen.findByRole('button', { name: 'Dừng hồ sơ', exact: true })).toBeDisabled()
})

it('cancels a pending OTP request and discards a stale response', async () => {
  let signal, release
  const spy = vi.spyOn(ownerApi, 'requestHaltOtp').mockImplementation(options => { signal = options.signal; return new Promise(resolve => { release = resolve }) })
  try {
    const user = userEvent.setup(); renderApp('/owner/handovers/' + caseId)
    await user.click(await screen.findByRole('button', { name: 'Dừng hồ sơ', exact: true }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Yêu cầu OTP', exact: true }))
    await user.click(within(dialog).getByRole('button', { name: 'Hủy', exact: true }))
    expect(signal.aborted).toBe(true)
    release({ expiresAt: new Date(Date.now() + 60000).toISOString() })
    expect(screen.queryByLabelText('Mã OTP')).not.toBeInTheDocument()
  } finally { spy.mockRestore() }
})

it.each([403, 404, 429, 0])('keeps halt unsuccessful on HTTP/network %s', async status => {
  const requestOtp = vi.spyOn(ownerApi, 'requestHaltOtp').mockResolvedValue({ expiresAt: new Date(Date.now() + 60000).toISOString() })
  const halt = vi.spyOn(ownerApi, 'haltCase').mockRejectedValue(Object.assign(new Error('Halt rejected'), { status }))
  try {
    const user = userEvent.setup(); renderApp('/owner/handovers/' + caseId)
    await user.click(await screen.findByRole('button', { name: 'Dừng hồ sơ', exact: true }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Lý do dừng'), 'Synthetic reason')
    await user.click(within(dialog).getByRole('button', { name: 'Yêu cầu OTP', exact: true }))
    await user.type(within(dialog).getByLabelText('Mã OTP'), '123456')
    await user.click(within(dialog).getByRole('button', { name: 'Xác nhận dừng', exact: true }))
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument()
    expect(ownerDb().cases[0].status).toBe('Pending_Legal')
    expect(screen.queryByText(/Đã dừng hồ sơ/)).not.toBeInTheDocument()
  } finally { requestOtp.mockRestore(); halt.mockRestore() }
})
