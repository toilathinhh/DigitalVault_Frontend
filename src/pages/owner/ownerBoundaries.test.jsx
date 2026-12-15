import { expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { api, demo, prepareOwner, renderApp } from '../../test/ownerLecturer'
it('allows only one vault and includes all assets in the document selector beyond page twenty', async () => {
  const { v, a } = await prepareOwner('draft')
  for (let n = 0; n < 21; n++) await api.createAsset(v.id, { name: `Tài sản ${n}`, category: 'Document', handoverInstructions: 'Hướng dẫn mẫu', vaultVersion: (await api.vault(v.id)).version })
  expect((await api.assets(v.id)).items).toHaveLength(20)
  await expect(api.createVault({ name: 'Kho khác' })).rejects.toMatchObject({ code: 'OWNER_ONE_VAULT' })
  renderApp(`/owner/assets?tab=documents&assetId=${a.id}`)
  expect(await screen.findByRole('option', { name: 'Tài sản 20' })).toBeInTheDocument()
})
it('does not create a second open case on repeated overdue ticks', async () => {
  await prepareOwner('case'); demo.advance(100 * 86400000); demo.advance(100 * 86400000)
  expect((await api.cases()).items).toHaveLength(1)
  renderApp('/owner/handovers')
  expect(await screen.findByRole('link', { name: 'Xem tiến trình →' })).toBeInTheDocument()
})
