import axiosClient from './axiosClient'

// Lời mời qua email (hiện chỉ có loại Executor) — swagger BE /api/v1: /invitations/* và /vaults/{id}/executor-invitations.

/** POST /invitations/lookup { token } (không cần đăng nhập) → { id, type, ownerName, vaultName, maskedEmail, status, expiresAt } */
export async function lookupInvitation(token) {
  const res = await axiosClient.post('/invitations/lookup', { token })
  return res.data
}

/** GET /invitations → lời mời đang chờ của người đang đăng nhập */
export async function listMyInvitations() {
  const res = await axiosClient.get('/invitations')
  return res.data
}

/** POST /invitations/{id}/accept → { invitationId, status, vaultId, vaultName, executorAssignmentId } */
export async function acceptInvitation(id) {
  const res = await axiosClient.post(`/invitations/${id}/accept`)
  return res.data
}

/** POST /invitations/{id}/decline → { invitationId, status, vaultId, vaultName } */
export async function declineInvitation(id) {
  const res = await axiosClient.post(`/invitations/${id}/decline`)
  return res.data
}

/** Chủ kho: mời / gửi lại / đổi email. POST /vaults/{vaultId}/executor-invitations { email } → 201 */
export async function inviteExecutor(vaultId, email) {
  const res = await axiosClient.post(`/vaults/${vaultId}/executor-invitations`, { email })
  return res.data
}

/** Chủ kho: thu hồi lời mời → 204 */
export async function revokeExecutorInvitation(vaultId, invitationId) {
  await axiosClient.delete(`/vaults/${vaultId}/executor-invitations/${invitationId}`)
}
