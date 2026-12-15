import { expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { api, prepareOwner, renderApp } from '../../test/ownerLecturer'
it.each(['vault', 'asset', 'new'])('shares the workspace vault resource on %s', async mode => {
  const { v, a } = await prepareOwner('draft'), read = vi.spyOn(api, 'vault')
  renderApp(mode === 'vault' ? `/owner/assets/vaults/${v.id}` : `/owner/assets/vaults/${v.id}/assets/${mode === 'new' ? 'new' : a.id}`)
  await screen.findByRole('heading', { name: mode === 'vault' ? v.name : mode === 'new' ? 'Thêm tài sản' : a.name, exact: true, level: 1 })
  await waitFor(() => expect(screen.queryByLabelText('Đang tải dữ liệu')).not.toBeInTheDocument())
  expect(read).toHaveBeenCalledTimes(1)
})
