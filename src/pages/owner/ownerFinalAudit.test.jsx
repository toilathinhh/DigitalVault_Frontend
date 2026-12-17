import { expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { api, demo, prepareOwner, renderApp } from '../../test/ownerLecturer'
import { getNotifications } from '../../callapi/notificationApi'
it('creates DRAFT and does not start a schedule merely by saving policy', async () => {
  const { v } = await prepareOwner('draft')
  expect(v.status).toBe('DRAFT'); expect((await api.life()).nextDueAt).toBeNull()
  renderApp(`/owner/assets/vaults/${v.id}`)
  expect(await screen.findByText('Đủ điều kiện kích hoạt')).toBeInTheDocument()
})
it('retains snapshot identity and edit locks after a case is rejected', async () => {
  const { v, c } = await prepareOwner('rejected')
  expect(c.snapshot.executorId).toBeTruthy(); expect(c.snapshot.assets[0].beneficiaryId).toBeTruthy()
  expect(() => demo.caseTransition(c.id, 'IN_HANDOVER')).toThrow()
  await expect(api.removeVault(v.id, v.version)).rejects.toMatchObject({ code: 'OWNER_LOCKED' })
})
it('keeps secret contents out of metadata, notifications and audit events', async () => {
  const { v, a } = await prepareOwner()
  const secret = await api.secret(v.id, a.id)
  const metadata = JSON.stringify([await api.assets(v.id), await getNotifications(), await api.activity()])
  expect(metadata).not.toContain(secret.secret.confidentialContent)
  expect(metadata).not.toContain('otpCode')
})
