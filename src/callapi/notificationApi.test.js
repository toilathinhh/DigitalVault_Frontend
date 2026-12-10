import { expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../mocks/server'
import { getNotifications, getUnreadCount, markAllNotificationsRead } from './notificationApi'
import { login } from './authApi'
import { saveTokens } from '../utils/tokenStorage'
import { DEMO_PASSWORD } from '../mocks/db'

it('sends only the supported notification query and keeps the canonical paged DTO', async () => {
  let query
  server.use(http.get('*/api/v1/notifications', ({ request }) => {
    query = Object.fromEntries(new URL(request.url).searchParams)
    return HttpResponse.json({ items: [{ id: 9, title: 'Server title', message: 'Server message', type: 'T', isRead: false }], page: 2, pageSize: 6, totalCount: 25 })
  }))
  const result = await getNotifications({ role: 'Owner', category: 'Asset', search: 'ignored', status: 'unread', page: 2, pageSize: 6 })
  expect(query).toEqual({ Page: '2', PageSize: '6', IsRead: 'false' })
  expect(result).toMatchObject({ totalCount: 25, page: 2, pageSize: 6 })
  expect(result).not.toHaveProperty('unreadCount')
  expect(result.items[0]).not.toHaveProperty('priority')
})

it('uses caller-scoped unread count and read-all with no role query', async () => {
  const queries = []
  server.use(
    http.get('*/api/v1/notifications/unread-count', ({ request }) => { queries.push(new URL(request.url).search); return HttpResponse.json({ count: 42 }) }),
    http.post('*/api/v1/notifications/read-all', ({ request }) => { queries.push(new URL(request.url).search); return new HttpResponse(null, { status: 204 }) }),
  )
  expect(await getUnreadCount('Owner')).toEqual({ count: 42 })
  await markAllNotificationsRead('Owner')
  expect(queries).toEqual(['', ''])
})

it('keeps synthetic inboxes private per account and marks all roles of the caller together', async () => {
  saveTokens((await login('multi@example.com', DEMO_PASSWORD)).tokens)
  const combined = await getNotifications({ pageSize: 100 })
  expect(combined.totalCount).toBe(6)
  expect(combined.items.every(item => Number.isInteger(item.id))).toBe(true)
  expect(Object.keys(combined.items[0]).sort()).toEqual(['createdAt', 'id', 'isRead', 'message', 'relatedEntityId', 'relatedEntityType', 'title', 'type'])
  await markAllNotificationsRead()
  expect(await getUnreadCount()).toEqual({ count: 0 })
  saveTokens((await login('executor@example.com', DEMO_PASSWORD)).tokens)
  expect(await getUnreadCount()).toEqual({ count: 2 })
})
