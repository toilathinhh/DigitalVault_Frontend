import { expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { api, OwnerError, prepareOwner, renderApp } from '../../test/ownerLecturer'
it.each(['approved', 'released', 'completed'])('offers OTP report-active for %s cases', async scenario => {
  const { c } = await prepareOwner(scenario); renderApp(`/owner/handovers/${c.id}`)
  expect(await screen.findByRole('button', { name: 'Báo còn hoạt động', exact: true })).toBeEnabled()
})
it.each([403, 404, 429, 0])('keeps report-active unsuccessful after service error %s', async status => {
  const { c } = await prepareOwner('case'), u = userEvent.setup()
  vi.spyOn(api, 'haltCase').mockRejectedValue(new OwnerError('TEST_ERROR', 'Chưa xác thực báo hoạt động.', status))
  renderApp(`/owner/handovers/${c.id}`)
  await u.click(await screen.findByRole('button', { name: 'Báo còn hoạt động', exact: true }))
  const d = screen.getByRole('dialog'); await u.click(within(d).getByRole('button', { name: 'Yêu cầu OTP' }))
  await within(d).findByText(/Mã mô phỏng đã sẵn sàng/); await u.type(within(d).getByLabelText('Mã OTP'), '123456')
  await u.click(within(d).getByRole('button', { name: 'Báo còn hoạt động', exact: true }))
  expect(await within(d).findByRole('alert')).toBeInTheDocument()
  expect((await api.caseOptions()).items[0].status).toBe('WAITING_FOR_EVIDENCE')
})
