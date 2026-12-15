import { accountApi } from '../../callapi/accountApi'
import { createRemoteOwnerService } from './contract'

const mock = import.meta.env.VITE_USE_MOCK !== 'false'
  ? (await import('./demoRuntime')).ownerMock
  : null
export const ownerApi = {
  ...(mock ? mock.service : createRemoteOwnerService()),
  profile: accountApi.getProfile,
  updateProfile: accountApi.updateProfile,
}
export const ownerDemo = mock?.demo || null
export const subscribeOwner = listener => ownerDemo?.subscribe(listener) || (() => {})
export const ownerCapabilities = Object.freeze({ readiness: true, executorManagement: true, instructions: true })
