import { expect, it } from 'vitest'
import * as auth from '../../callapi/authApi'
import axiosClient from '../../callapi/axiosClient'
import { DEMO_PASSWORD, db } from '../../mocks/db'
import { executorDb } from '../../mocks/executorDb'
import { notificationInbox } from '../../mocks/notificationInbox'
import { saveTokens } from '../../utils/tokenStorage'

async function signIn(email) {
  const { tokens, challenge } = await auth.login(email, DEMO_PASSWORD)
  saveTokens(tokens || await auth.verifyTwoFactor(challenge.challengeId, '123456'))
}
const receipt = grantId => axiosClient.post(`/beneficiary/inheritances/${grantId}/receipt`, { note: 'Synthetic receipt check' })
function linkedGrant(grantId, beneficiaryUserId, status = 'In_Progress') {
  const c = executorDb().cases.find(row => row.caseId === 506)
  return { grantId, assetId: 101, assetName: 'Synthetic linked asset', beneficiaryUserId, beneficiaryName: 'Synthetic beneficiary', vaultId: c.vaultId, vaultName: c.vaultName, ownerName: c.ownerName, caseId: c.caseId, caseNumber: c.caseNumber, requestStatus: c.status, vaultStatus: 'Released', status, timeline: [], receiptCode: `SYN-${grantId}` }
}
const executorUser = id => db().users.find(user => user.id === id)

it('does not auto-complete or close the vault when the final beneficiary receipt is confirmed', async () => {
  await signIn('beneficiary@example.com')
  const grants = db().beneficiaryGrants.filter(row => row.caseId === 301 && row.beneficiaryUserId === 4)
  await receipt(grants[0].grantId)
  const { data } = await receipt(grants[1].grantId)
  expect(data).toMatchObject({ grantStatus: 'Received', requestStatus: 'In_Progress', requestAutoCompleted: false })
  expect(grants.every(row => row.vaultStatus === 'Released')).toBe(true)
  expect(grants.some(row => row.timeline.some(event => event.toStatus === 'Completed'))).toBe(false)
  // Reused case numbers are not an identity link: case301/vault10 differs from Executor case503/vault16.
  expect(notificationInbox(executorUser(2)).some(row => row.type === 'AllReceiptsConfirmed')).toBe(false)
  expect(executorDb().cases.find(row => row.caseId === 503).status).toBe('Pending_Legal')
})

it('waits for every beneficiary of the exact linked case and sends the final-receipt notice only to its assigned Executor', async () => {
  const grants = [linkedGrant(801, 4), linkedGrant(802, 7)]
  db().beneficiaryGrants = grants
  executorUser(7).roles = ['Beneficiary']
  await signIn('beneficiary@example.com')
  await receipt(801)
  expect(notificationInbox(executorUser(2)).some(row => row.type === 'AllReceiptsConfirmed')).toBe(false)
  await signIn('minhanh@example.com')
  await receipt(802)
  const notifications = notificationInbox(executorUser(2)).filter(row => row.type === 'AllReceiptsConfirmed')
  expect(notifications).toHaveLength(1)
  expect(notifications[0]).toMatchObject({ relatedEntityType: 'HandoverRequest', relatedEntityId: 506 })
  expect(notificationInbox(executorUser(6)).some(row => row.type === 'AllReceiptsConfirmed')).toBe(false)
  expect(executorDb().cases.find(row => row.caseId === 506).status).toBe('In_Progress')
  expect(grants.every(row => row.requestStatus === 'In_Progress' && row.vaultStatus === 'Released')).toBe(true)
  await expect(receipt(802)).rejects.toMatchObject({ status: 409 })
  expect(notificationInbox(executorUser(2)).filter(row => row.type === 'AllReceiptsConfirmed')).toHaveLength(1)
})

it('allows the assigned Active Executor to complete an In_Progress case even when receipts are outstanding and persists linked state only', async () => {
  const linked = linkedGrant(801, 4)
  const unrelated = { ...linkedGrant(802, 4), caseId: 999, vaultId: 99 }
  db().beneficiaryGrants = [linked, unrelated]
  await signIn('executor@example.com')
  const { data } = await axiosClient.post('/executor/cases/506/complete')
  expect(data.status).toBe('Completed')
  expect(linked).toMatchObject({ status: 'In_Progress', requestStatus: 'Completed', vaultStatus: 'Closed' })
  expect(unrelated).toMatchObject({ status: 'In_Progress', requestStatus: 'In_Progress', vaultStatus: 'Released' })
  const saved = JSON.parse(localStorage.getItem('aeterna.mock.executor'))
  expect(saved.cases.find(row => row.caseId === 506).status).toBe('Completed')
  expect(saved.assignments.find(row => row.vaultId === 19 && row.executorId === 2)).toMatchObject({ status: 'Completed', endedAt: expect.any(String) })
  const savedShared = JSON.parse(localStorage.getItem('aeterna.mock.db'))
  expect(savedShared.beneficiaryGrants.find(row => row.grantId === 801).vaultStatus).toBe('Closed')
})
