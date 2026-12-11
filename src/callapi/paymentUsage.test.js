import * as auth from './authApi'
import * as payment from './paymentApi'
import { saveTokens } from '../utils/tokenStorage'
import { DEMO_PASSWORD } from '../mocks/db'
import { resetOwnerDb, ownerDb } from '../mocks/ownerDb'
import { ownerApi } from './ownerApi'
import { File as NodeFile } from 'node:buffer'
import { vi } from 'vitest'
afterEach(() => vi.unstubAllGlobals())
it('computes mock usage from caller vaults and uploaded documents rather than sample totals', async () => {
  resetOwnerDb()
  saveTokens((await auth.login('multi@example.com', DEMO_PASSWORD)).tokens)
  const { vaultCount } = (await payment.getMySubscription()).usage
  const own = ownerDb().vaults.find(v => v.id === '6')
  ownerDb().vaults.push({ id: '88', ownerId: own.ownerId, status: 'Active' }, { id: '89', ownerId: own.ownerId, status: 'Closed' })
  ownerDb().documents.push({ uploadedBy: own.ownerId, size: 123 }, { uploadedBy: -1, size: 999 })
  expect((await payment.getMySubscription()).usage).toEqual({ vaultCount: vaultCount + 1, storageUsedBytes: 123 })
})

it('keeps deleted uploaded bytes in quota usage like Backend while hiding the removed document', async () => {
  resetOwnerDb()
  saveTokens((await auth.login('multi@example.com', DEMO_PASSWORD)).tokens)
  const vault = (await ownerApi.vaults()).items[0], asset = (await ownerApi.assets(vault.id)).items[0]
  const file = new File(['%PDF-1.7 synthetic only'], 'synthetic.pdf', { type: 'application/pdf' })
  vi.stubGlobal('File', NodeFile)
  const document = await ownerApi.upload(vault.id, asset.id, file, 'Other')
  expect((await payment.getMySubscription()).usage.storageUsedBytes).toBe(file.size)
  await ownerApi.removeDocument(vault.id, asset.id, document.id)
  expect((await payment.getMySubscription()).usage.storageUsedBytes).toBe(file.size)
  expect((await ownerApi.documents(vault.id, asset.id)).items).toHaveLength(0)
})
