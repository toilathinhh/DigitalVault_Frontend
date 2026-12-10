import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { renderApp } from '../../test/renderApp'
import * as auth from '../../callapi/authApi'
import { ownerApi } from '../../callapi/ownerApi'
import { DEMO_PASSWORD } from '../../mocks/db'
import { resetOwnerDb } from '../../mocks/ownerDb'
import { saveTokens } from '../../utils/tokenStorage'

beforeEach(async () => { resetOwnerDb(); const { tokens } = await auth.login('multi@example.com', DEMO_PASSWORD); saveTokens(tokens) })
afterEach(() => vi.restoreAllMocks())
it.each(['/owner/assets/vaults/6', '/owner/assets/vaults/6/assets/6', '/owner/assets/vaults/6/assets/new'])('shares the workspace vault resource without duplicate detail reads on %s', async route => {
  const read = vi.spyOn(ownerApi, 'vault')
  renderApp(route)
  await screen.findByRole('heading', { name: route.endsWith('/new') ? 'Thêm tài sản' : route.includes('/assets/6') ? 'Tài sản cá nhân mẫu' : 'Kho cá nhân', exact: true })
  await waitFor(() => expect(screen.queryByLabelText('Đang tải dữ liệu')).not.toBeInTheDocument())
  expect(read).toHaveBeenCalledTimes(1)
})
