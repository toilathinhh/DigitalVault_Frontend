import { accountApi } from '../../callapi/accountApi'
import { ownerApi as deployedOwnerApi } from '../../callapi/ownerApi'
import { getMySubscription } from '../../callapi/paymentApi'
import { createRemoteOwnerService } from './contract'
import { getSessionRevision } from '../../utils/tokenStorage'

const mock = import.meta.env.VITE_USE_MOCK !== 'false'
  ? (await import('./demoRuntime')).ownerMock
  : null
const listeners = new Set()
const writes = [
  'createVault', 'updateVault', 'removeVault', 'createAsset', 'updateAsset', 'removeAsset',
  'saveAssetInstructions', 'saveVaultInstructions', 'allocate', 'allocateVault', 'updateAllocation', 'revokeAllocation',
  'nominate', 'revokeExecutor', 'saveLife', 'confirmLife', 'upload', 'removeDocument', 'haltCase',
]
const remote = { ...createRemoteOwnerService(deployedOwnerApi), ...deployedOwnerApi, vaultCapacity: getMySubscription }
for (const operation of writes) {
  remote[operation] = async (...args) => {
    const revision = getSessionRevision()
    const result = await deployedOwnerApi[operation](...args)
    if (revision === getSessionRevision()) listeners.forEach(listener => listener())
    return result
  }
}
export const ownerApi = {
  ...(mock ? mock.service : remote),
  profile: accountApi.getProfile,
  updateProfile: accountApi.updateProfile,
}
export const ownerDemo = mock?.demo || null
export function subscribeOwner(listener) {
  if (ownerDemo) return ownerDemo.subscribe(listener)
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export const ownerCapabilities = Object.freeze({ readiness: true, executorManagement: true, instructions: true })
