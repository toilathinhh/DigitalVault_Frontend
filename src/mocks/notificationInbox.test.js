import { expect, it, vi } from 'vitest'
import { db } from './db'
import { issueMockTokens } from './sessions'
import { server } from './server'
import { saveTokens } from '../utils/tokenStorage'
import { getNotifications, getUnreadCount, markAllNotificationsRead, markNotificationRead } from '../callapi/notificationApi'
import { confirmBeneficiaryReceipt } from '../callapi/beneficiaryApi'

function signIn(userId) {
  saveTokens(issueMockTokens(db().users.find(user => user.id === userId)))
}

it('receipt confirmation updates a warm caller inbox without changing another beneficiary inbox or its templates', async () => {
  const store = db()
  store.users.push({ ...store.users.find(user => user.id === 4), id: 80, email: 'other-beneficiary@example.com' })
  const templates = structuredClone(store.notifications)
  signIn(4)
  const before = await getNotifications()
  expect(await getUnreadCount()).toEqual({ count: 2 })
  await confirmBeneficiaryReceipt(101)
  expect(await getUnreadCount()).toEqual({ count: 1 })
  const after = await getNotifications()
  expect(after.items.map(item => item.id)).toEqual(before.items.map(item => item.id))
  expect(after.items.find(item => item.title.includes('BN-2026-014')).isRead).toBe(true)
  expect(after.items.every(item => !Object.hasOwn(item, 'referenceCode'))).toBe(true)
  expect(store.notifications).toEqual(templates)
  signIn(80)
  expect(await getUnreadCount()).toEqual({ count: 2 })
})

it.each(['single', 'all'])('keeps %s notification reads after the mock database and handlers reload', async mode => {
  signIn(6)
  const before = await getNotifications({ pageSize: 100 })
  expect(await getUnreadCount()).toEqual({ count: 4 })
  const firstUnread = before.items.find(item => !item.isRead)
  if (mode === 'single') await markNotificationRead(firstUnread.id)
  else await markAllNotificationsRead()

  vi.resetModules()
  const { notificationHandlers } = await import('./handlers/notificationHandlers')
  server.use(...notificationHandlers)
  expect(await getUnreadCount()).toEqual({ count: mode === 'single' ? 3 : 0 })
  const reloaded = await getNotifications({ pageSize: 100 })
  expect(reloaded.items.find(item => item.id === firstUnread.id).isRead).toBe(true)
  expect(reloaded.items.map(item => item.id)).toEqual(before.items.map(item => item.id))
})
