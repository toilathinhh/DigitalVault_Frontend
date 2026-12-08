import { db, persist } from './db'

// Synthetic token pairs only; real sessions are always handled by Backend.
export function issueMockTokens(user, { previousRefreshToken, invalidateAll = false } = {}) {
  const store = db(); store.sessions ||= []
  const previous = store.sessions.find(s => s.refreshToken === previousRefreshToken)
  if (invalidateAll) {
    for (const [token, userId] of Object.entries(store.accessTokens)) if (userId === user.id) delete store.accessTokens[token]
    for (const [token, userId] of Object.entries(store.refreshTokens)) if (userId === user.id) delete store.refreshTokens[token]
    store.sessions = store.sessions.filter(s => s.userId !== user.id)
  }
  const accessToken = 'mock-access-' + crypto.randomUUID(), refreshToken = 'mock-refresh-' + crypto.randomUUID()
  store.accessTokens[accessToken] = user.id; store.refreshTokens[refreshToken] = user.id
  const record = previous || {
    id: crypto.randomUUID(),
    userId: user.id,
    ip: '14.232.180.42',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
    createdAt: new Date().toISOString(),
  }
  if (previous) { delete store.accessTokens[previous.accessToken]; delete store.refreshTokens[previous.refreshToken] }
  Object.assign(record, { accessToken, refreshToken, lastUsedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 7 * 86400000).toISOString() })
  if (!previous || invalidateAll) store.sessions.push(record)
  persist()
  return { accessToken, accessTokenExpiresAt: new Date(Date.now() + 15 * 60000).toISOString(), refreshToken, refreshTokenExpiresAt: record.expiresAt, user: { id: user.id, fullName: user.fullName, email: user.email, roles: user.roles } }
}

export function revokeMockSession(record) {
  const store = db()
  delete store.accessTokens[record.accessToken]; delete store.refreshTokens[record.refreshToken]
  store.sessions = store.sessions.filter(s => s.id !== record.id)
  persist()
}
