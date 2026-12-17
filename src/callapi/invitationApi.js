import axiosClient, { ApiError } from './axiosClient'

// The Owner's existing executor overview includes pending and latest invitations.
export async function getExecutorInvitationOverview(vaultId, signal) {
  const { data } = await axiosClient.get(`/vaults/${encodeURIComponent(vaultId)}/executor`, { signal })
  if (!Array.isArray(data?.history) || !Object.hasOwn(data, 'current')) {
    throw new ApiError(502, 'Dữ liệu phân công người thi hành chưa khớp định dạng hệ thống.')
  }
  return data
}

export function sendExecutorInvitation(vaultId, email, signal) {
  return axiosClient.post(`/vaults/${encodeURIComponent(vaultId)}/executor-invitations`, { email }, { signal })
}

export function revokeExecutorInvitation(vaultId, invitationId, signal) {
  return axiosClient.delete(`/vaults/${encodeURIComponent(vaultId)}/executor-invitations/${encodeURIComponent(invitationId)}`, { signal })
}

// Existing authenticated recipient endpoints from InvitationsController.
export async function listReceivedInvitations(signal) {
  const { data } = await axiosClient.get('/invitations', { signal })
  if (!Array.isArray(data)) throw new ApiError(502, 'Dữ liệu lời mời chưa khớp định dạng hệ thống.')
  return data
}

export function respondToInvitation(id, accept, signal) {
  return axiosClient.post(`/invitations/${encodeURIComponent(id)}/${accept ? 'accept' : 'decline'}`, undefined, { signal })
}
