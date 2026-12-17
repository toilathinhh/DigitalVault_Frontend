import { getSession, getSessionRevision } from '../../utils/tokenStorage'
import { db } from '../../mocks/db'
import { addWorkflowNotification } from '../../mocks/notificationInbox'
import { emitNotificationsUpdated } from '../../callapi/notificationApi'
import { createMockOwnerService } from './mock'

export const ownerMock = createMockOwnerService({
  getSessionRevision,
  getIdentity() {
    const session = getSession()
    if (!session?.accessToken?.startsWith('mock-')) return null
    if (String(db().accessTokens[session.accessToken]) !== String(session.userId)) return null
    return db().users.find(user => String(user.id) === String(session.userId))
  },
  onNotification(userId, { title, message, createdAt }) {
    addWorkflowNotification(userId, { role: 'Owner', title, message, createdAt })
    emitNotificationsUpdated()
  },
})
