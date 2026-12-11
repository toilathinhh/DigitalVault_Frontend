import { http, HttpResponse } from 'msw'
import { notificationInbox as inbox, markNotificationInboxRead } from '../notificationInbox'
import { jsonError, userFromRequest } from '../helpers'

const API = '*/api/v1/notifications'
function authenticated(request) {
  const user = userFromRequest(request)
  return user?.status === 'Active' ? user : null
}
export const notificationHandlers = [
  http.get(`${API}/unread-count`, ({ request }) => {
    const user = authenticated(request)
    if (!user) return jsonError(401, 'Phiên đăng nhập đã hết hạn.')
    return HttpResponse.json({ count: inbox(user).filter(item => !item.isRead).length })
  }),
  http.get(API, ({ request }) => {
    const user = authenticated(request)
    if (!user) return jsonError(401, 'Phiên đăng nhập đã hết hạn.')
    const query = new URL(request.url).searchParams
    const page = Number(query.get('Page') || 1), pageSize = Number(query.get('PageSize') || 20), isRead = query.get('IsRead')
    if (!Number.isInteger(page) || page < 1 || page > 100000 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100 || isRead != null && !['true', 'false'].includes(isRead)) return jsonError(400, 'Phân trang hoặc trạng thái đọc không hợp lệ.')
    const items = inbox(user).filter(item => isRead == null || item.isRead === (isRead === 'true')).slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    return HttpResponse.json({ items: items.slice((page - 1) * pageSize, page * pageSize), page, pageSize, totalCount: items.length })
  }),
  http.post(`${API}/read-all`, ({ request }) => {
    const user = authenticated(request)
    if (!user) return jsonError(401, 'Phiên đăng nhập đã hết hạn.')
    markNotificationInboxRead(user)
    return new HttpResponse(null, { status: 204 })
  }),
  http.post(`${API}/:id/read`, ({ request, params }) => {
    const user = authenticated(request)
    if (!user) return jsonError(401, 'Phiên đăng nhập đã hết hạn.')
    const item = inbox(user).find(row => String(row.id) === params.id)
    if (!item) return jsonError(404, 'Không tìm thấy thông báo.')
    markNotificationInboxRead(user, [item.id])
    return new HttpResponse(null, { status: 204 })
  }),
]
