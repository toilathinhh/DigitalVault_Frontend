import { afterEach, vi } from 'vitest'
import { login } from '../callapi/authApi'
import { DEMO_PASSWORD } from '../mocks/db'
import { saveTokens } from '../utils/tokenStorage'
import { ownerApi, ownerDemo } from '../services/owner'
import { loadOwnerScenario } from '../services/owner/scenarios'
export { ownerApi as api, ownerDemo as demo }
export { renderApp } from './renderApp'
export { OwnerError } from '../services/owner/contract'
afterEach(() => vi.restoreAllMocks())
export async function prepareOwner(scenario = 'active') {
  saveTokens((await login('multi@example.com', DEMO_PASSWORD)).tokens)
  ownerDemo.reset()
  await loadOwnerScenario(ownerApi, ownerDemo, scenario)
  const v = (await ownerApi.vaults()).items[0]
  return { v, a: v ? (await ownerApi.assets(v.id)).items[0] : null, c: (await ownerApi.caseOptions()).items[0] }
}
