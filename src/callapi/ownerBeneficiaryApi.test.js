import { HttpResponse, http } from 'msw'
import { expect, it } from 'vitest'
import { server } from '../mocks/server'
import { getVaultAllocations, getVaultBeneficiaries } from './ownerBeneficiaryApi'

it.each([{ items: [] }, [null], [{ beneficiaryId: 4, fullName: 'Person', email: 'person@example.test', assetCount: 1 }]])('rejects noncanonical beneficiary summaries instead of inventing empty values: %j', async payload => {
  server.use(http.get('*/api/v1/vaults/1/beneficiaries', () => HttpResponse.json(payload)))
  await expect(getVaultBeneficiaries('1')).rejects.toMatchObject({ status: 502, code: 'OWNER_CONTRACT_MISMATCH' })
})

it('rejects allocation-only legacy payloads without issuing a second assets request', async () => {
  let assetsReads = 0
  server.use(
    http.get('*/api/v1/vaults/1/allocations', () => HttpResponse.json({ items: [] })),
    http.get('*/api/v1/vaults/1/assets', () => { assetsReads++; return HttpResponse.json({ items: [] }) }),
  )
  await expect(getVaultAllocations('1')).rejects.toMatchObject({ status: 502, code: 'OWNER_CONTRACT_MISMATCH' })
  expect(assetsReads).toBe(0)
})
