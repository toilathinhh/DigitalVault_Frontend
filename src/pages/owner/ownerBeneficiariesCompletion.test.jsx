import { expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { api, OwnerError, prepareOwner, renderApp } from '../../test/ownerLecturer'
it.each([401, 403, 404, 409, 500, 0])('shows invitation service error %s and retries without manufacturing relationships', async status => {
  await prepareOwner('pending')
  const original = api.invitations, read = vi.spyOn(api, 'invitations').mockRejectedValueOnce(new OwnerError('TEST_ERROR', 'Không tải được lời mời.', status)).mockImplementation(original)
  const u = userEvent.setup(); renderApp('/owner/beneficiaries')
  expect(await screen.findByText('Không tải được lời mời.')).toBeInTheDocument()
  await u.click(screen.getByRole('button', { name: 'Thử lại', exact: true }))
  expect(await screen.findByText('beneficiary@example.com', { exact: true })).toBeInTheDocument()
  expect(read.mock.calls.length).toBeGreaterThan(1)
})
it('does not expose invitation actions before the authoritative assets resolve', async () => {
  await prepareOwner('pending'); vi.spyOn(api, 'assetOptions').mockImplementation(() => new Promise(() => {}))
  renderApp('/owner/beneficiaries')
  expect(await screen.findByRole('button', { name: 'Mời người thụ hưởng' })).toBeDisabled()
  expect(screen.queryByRole('button', { name: 'Thu hồi lời mời' })).not.toBeInTheDocument()
})
