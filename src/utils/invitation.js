// Trạng thái lời mời và việc "nhớ" token khi người được mời phải đăng nhập / đăng ký trước.
const TOKEN_KEY = 'aeterna.invitation.token'

export const INVITATION_STATUS = Object.freeze({
  Pending: { label: 'Đang chờ trả lời', tone: 'warning' },
  Accepted: { label: 'Đã đồng ý', tone: 'success' },
  Declined: { label: 'Đã từ chối', tone: 'danger' },
  Revoked: { label: 'Đã thu hồi', tone: 'neutral' },
  Expired: { label: 'Đã hết hạn', tone: 'neutral' },
})
export const invitationStatusMeta = (status) => INVITATION_STATUS[status] ?? { label: status ?? 'Không xác định', tone: 'neutral' }

const storage = () => {
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}
export const savePendingInvitation = (token) => storage()?.setItem(TOKEN_KEY, token)
export const readPendingInvitation = () => storage()?.getItem(TOKEN_KEY) ?? ''
export const clearPendingInvitation = () => storage()?.removeItem(TOKEN_KEY)
