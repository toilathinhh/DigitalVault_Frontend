// Dữ liệu giả lời mời người thi hành (BE /invitations). Trong bộ nhớ, lưu kèm localStorage để mở link sau F5 ở chế độ mock.
const STORAGE_KEY = 'aeterna.mock.invitations'
const seed = () => ({ nextId: 1, items: [] })
let state = null

export function invitationDb() {
  if (state) return state
  try {
    state = JSON.parse(window.localStorage.getItem(STORAGE_KEY)) || seed()
  } catch {
    state = seed()
  }
  return state
}
export const persistInvitationDb = () => {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(invitationDb()))
  } catch {
    /* không có localStorage (Node) → chỉ giữ trong bộ nhớ */
  }
}
export function resetInvitationDb() {
  state = seed()
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* bỏ qua */
  }
}

export const statusOfInvitation = (i) => (i.status === 'Pending' && Date.parse(i.expiresAt) <= Date.now() ? 'Expired' : i.status)

export const invitationDto = (i) => ({
  id: i.id, email: i.email, status: statusOfInvitation(i), createdAt: i.createdAt, expiresAt: i.expiresAt, respondedAt: i.respondedAt ?? null,
})

/** Hai trường BE thêm vào GET /vaults/{id}/executor. */
export function invitationSummary(vaultId) {
  const mine = invitationDb().items.filter((i) => String(i.vaultId) === String(vaultId))
  const latest = mine.at(-1)
  const pending = mine.findLast((i) => statusOfInvitation(i) === 'Pending')
  return { pendingInvitation: pending ? invitationDto(pending) : null, latestInvitation: latest ? invitationDto(latest) : null }
}
