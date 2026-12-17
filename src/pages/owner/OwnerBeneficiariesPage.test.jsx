import { act, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import userEvent from '@testing-library/user-event'
import { api, demo, prepareOwner, renderApp } from '../../test/ownerLecturer'
it('shows one invitation per asset and retains declined/revoked history for reinvitation', async () => {
  const { v } = await prepareOwner('pending'), u = userEvent.setup()
  const i = (await api.invitations(v.id)).items.find(i => i.kind === 'BENEFICIARY')
  renderApp('/owner/beneficiaries'); await screen.findByText(i.email, { exact: true })
  await act(async () => { demo.respond(i.id, i.email, false) })
  await u.click(await screen.findByRole('button', { name: 'Mời lại' }))
  expect(screen.getByLabelText('Email người thụ hưởng')).toHaveValue(i.email)
  expect(screen.queryByLabelText(/Tỷ lệ/)).not.toBeInTheDocument()
})
it('filters invitations by their actual state and preserves existing asset/people tabs', async () => {
  await prepareOwner('pending'); const u = userEvent.setup(); renderApp('/owner/beneficiaries')
  await screen.findByText('beneficiary@example.com', { exact: true })
  await u.click(screen.getByRole('tab', { name: 'Danh sách người thụ hưởng' }))
  await u.selectOptions(screen.getByLabelText('Lọc trạng thái lời mời'), 'ACCEPTED')
  expect(await screen.findByText('Chưa có lời mời phù hợp')).toBeInTheDocument()
})
