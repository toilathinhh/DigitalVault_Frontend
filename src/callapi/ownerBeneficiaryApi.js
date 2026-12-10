import axiosClient, { ApiError } from './axiosClient'

const segment = encodeURIComponent
const mismatch = () => new ApiError(502, 'Dữ liệu người thụ hưởng chưa khớp hợp đồng API.', { code: 'OWNER_CONTRACT_MISMATCH' })

/** GET /vaults → VaultDtoPagedResult { items, page, pageSize, totalCount } */
export async function getOwnerVaults(params = { page: 1, pageSize: 50 }, { signal } = {}) {
  const res = await axiosClient.get('/vaults', { params, signal })
  return res.data
}

/** GET /vaults/{vaultId}/allocations → VaultAllocationsDto { vaultId, assets } */
export async function getVaultAllocations(vaultId, { signal } = {}) {
  const res = await axiosClient.get(`/vaults/${segment(vaultId)}/allocations`, { signal })
  if (!Array.isArray(res.data?.assets) || res.data.assets.some(asset => !asset || !Array.isArray(asset.allocations))) throw mismatch()
  return res.data
}

/** GET /vaults/{vaultId}/beneficiaries → VaultBeneficiaryDto[] (summary, not allocation rows). */
export async function getVaultBeneficiaries(vaultId, { signal } = {}) {
  const res = await axiosClient.get(`/vaults/${segment(vaultId)}/beneficiaries`, { signal })
  if (!Array.isArray(res.data) || res.data.some(row => !row || row.beneficiaryId == null || typeof row.fullName !== 'string' || typeof row.email !== 'string' || !Number.isInteger(row.assetCount) || row.assetCount < 0 || !Number.isFinite(row.totalPercentage) || row.totalPercentage < 0)) throw mismatch()
  return res.data
}

/** POST /vaults/{vaultId}/assets/{assetId}/allocations → AllocationDto */
export async function allocateAsset(vaultId, assetId, { email, percentage }) {
  const res = await axiosClient.post(`/vaults/${vaultId}/assets/${assetId}/allocations`, {
    email,
    percentage,
  })
  return res.data
}

/** POST /vaults/{vaultId}/beneficiary-allocations → VaultAllocationCreatedDto[] */
export async function allocateVault(vaultId, { email, percentage }) {
  const res = await axiosClient.post(`/vaults/${vaultId}/beneficiary-allocations`, {
    email,
    percentage,
  })
  return res.data
}

/** PUT /vaults/{vaultId}/allocations/{allocationId} → AllocationDto */
export async function updateAllocation(vaultId, allocationId, { percentage, version }) {
  const res = await axiosClient.put(`/vaults/${vaultId}/allocations/${allocationId}`, {
    percentage,
    version,
  })
  return res.data
}

/** DELETE /vaults/{vaultId}/allocations/{allocationId} → 204 */
export async function revokeAllocation(vaultId, allocationId) {
  await axiosClient.delete(`/vaults/${vaultId}/allocations/${allocationId}`)
}

/** DELETE /vaults/{vaultId}/beneficiaries/{beneficiaryId} → 204 */
export async function removeVaultBeneficiary(vaultId, beneficiaryId) {
  await axiosClient.delete(`/vaults/${vaultId}/beneficiaries/${beneficiaryId}`)
}
