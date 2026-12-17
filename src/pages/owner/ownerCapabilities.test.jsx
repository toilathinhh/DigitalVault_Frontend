import { expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { api, OwnerError, prepareOwner, renderApp } from '../../test/ownerLecturer'
import { createRemoteOwnerService } from '../../services/owner/contract'
it('offers activation only when the actual readiness requirements pass', async () => {
  const { v } = await prepareOwner('draft'); renderApp(`/owner/assets/vaults/${v.id}`)
  await waitFor(() => expect(screen.getByRole('button', { name: 'Kích hoạt kế hoạch' })).toBeEnabled())
})
it('shows an explicit unavailable executor operation and never requests a public picker', async () => {
  await prepareOwner(); vi.spyOn(api, 'executor').mockRejectedValue(new OwnerError('OWNER_UNAVAILABLE', 'Chưa kết nối người thi hành.', 503))
  renderApp('/owner/executor'); expect(await screen.findByText('Chưa kết nối người thi hành.')).toBeInTheDocument()
  expect(screen.queryByLabelText('Tìm người thi hành')).not.toBeInTheDocument()
  await expect(createRemoteOwnerService().invite()).rejects.toMatchObject({ code: 'OWNER_UNAVAILABLE' })
})
