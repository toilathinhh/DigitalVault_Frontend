// Proposed lecturer contract. No URLs are implied by these operation names.
export const OWNER_OPERATIONS = Object.freeze([
  'dashboard', 'vaults', 'vault', 'createVault', 'updateVault', 'removeVault', 'readiness', 'activateVault',
  'assetTypes', 'assets', 'assetOptions', 'asset', 'createAsset', 'updateAsset', 'removeAsset', 'secret',
  'saveAssetInstructions', 'saveVaultInstructions', 'invitations', 'invite', 'revokeInvitation', 'executor',
  'life', 'saveLife', 'confirmLife', 'documents', 'upload', 'download', 'removeDocument',
  'cases', 'caseOptions', 'timeline', 'requestHaltOtp', 'haltCase', 'activity', 'accessLog',
])
export class OwnerError extends Error {
  constructor(code, message, status = 422) { super(message); this.name = 'OwnerError'; this.code = code; this.status = status; this.ownerMessage = message }
}
export const fail = (code, message, status) => { throw new OwnerError(code, message, status) }
export function createRemoteOwnerService(adapter = {}) {
  return Object.fromEntries(OWNER_OPERATIONS.map(operation => [operation, async (...args) => {
    if (typeof adapter[operation] !== 'function') fail('OWNER_UNAVAILABLE', 'Chức năng Owner chưa được kết nối máy chủ. Không có dữ liệu mô phỏng thay thế.', 503)
    return adapter[operation](...args)
  }]))
}
