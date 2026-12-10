import axiosClient, { ApiError } from './axiosClient'
import { getSessionRevision } from '../utils/tokenStorage'

export const NOTIFICATION_UPDATED_EVENT = 'aeterna:notifications-updated'
export function emitNotificationsUpdated() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(NOTIFICATION_UPDATED_EVENT))
}

/** NotificationDtoPagedResult: only the Backend's IsRead/Page/PageSize query is supported. */
export async function getNotifications(params = {}, { signal } = {}) {
  const query = { Page: params.Page ?? params.page ?? 1, PageSize: params.PageSize ?? params.pageSize ?? 20 }
  if (typeof params.IsRead === 'boolean') query.IsRead = params.IsRead
  else if (params.status === 'unread') query.IsRead = false
  else if (params.status === 'read') query.IsRead = true
  const { data } = await axiosClient.get('/notifications', { params: query, signal })
  if (!Array.isArray(data?.items) || !Number.isInteger(data.totalCount) || data.totalCount < 0) throw new ApiError(502, 'Dữ liệu thông báo chưa khớp định dạng hệ thống.')
  return data
}

/** UnreadCountDto counts the caller's inbox, across all roles. */
export async function getUnreadCount({ signal } = {}) {
  const { data } = await axiosClient.get('/notifications/unread-count', { signal })
  if (!Number.isInteger(data?.count) || data.count < 0) throw new ApiError(502, 'Chưa nhận được số thông báo chưa đọc hợp lệ.')
  return data
}
async function markRead(path, { signal } = {}) {
  const revision = getSessionRevision()
  await axiosClient.post(path, undefined, { signal })
  if (revision !== getSessionRevision()) throw Object.assign(new ApiError(401, 'Phiên đăng nhập đã thay đổi.'), { code: 'SESSION_CHANGED' })
  emitNotificationsUpdated()
}
/** POST responses are 204. Refresh the list/count after a successful mutation. */
export const markNotificationRead = (id, options) => markRead(`/notifications/${encodeURIComponent(id)}/read`, options)
export const markAllNotificationsRead = options => markRead('/notifications/read-all', options)
