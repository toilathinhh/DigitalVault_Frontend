import { db, persist } from './db'

// Persist caller read flags only; role templates remain unchanged and private fields never enter the wire DTO.
function hasNoticeRole(user, role) {
  return user.roles.includes(role) || (role === 'Owner' && user.roles.some(value => value.toUpperCase() === 'USER'))
}
function templates(user) {
  return db().notifications.flatMap((item, index) => hasNoticeRole(user, item.role) && (item.recipientUserId == null || item.recipientUserId === user.id) ? [{ item, id: user.id * 10000 + index + 1 }] : [])
}

/** Dynamic workflow notices belong to a recipient, unlike the shared demo role templates. */
export function addWorkflowNotification(recipientUserId, notification) {
  const recipient = db().users.find(user => user.id === recipientUserId)
  if (!recipient || !hasNoticeRole(recipient, notification.role)) return
  db().notifications.push({ ...notification, id: `workflow-${crypto.randomUUID()}`, recipientUserId, isRead: false, createdAt: notification.createdAt ?? new Date().toISOString() })
}

export function notificationInbox(user) {
  const reads = db().notificationReads?.[user.id] || {}
  return templates(user).map(({ item, id }) => ({
    id, type: item.type || item.category || 'System', title: item.title,
    message: item.message || item.content || item.summary || '', relatedEntityType: item.relatedEntityType ?? null,
    relatedEntityId: item.relatedEntityId ?? null, isRead: reads[item.id] ?? item.isRead, createdAt: item.createdAt,
  }))
}

function markTemplatesRead(user, items) {
  const store = db()
  store.notificationReads ||= {}
  store.notificationReads[user.id] ||= {}
  items.forEach(item => { store.notificationReads[user.id][item.id] = true })
  persist()
}

export function markNotificationInboxRead(user, ids) {
  markTemplatesRead(user, templates(user).filter(row => !ids || ids.includes(row.id)).map(row => row.item))
}

export function markReceiptNotificationRead(user, receiptCode) {
  markTemplatesRead(user, templates(user).map(row => row.item).filter(item => item.role === 'Beneficiary' && item.referenceCode === receiptCode))
}
