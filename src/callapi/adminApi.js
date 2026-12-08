import axiosClient from './axiosClient'

// Cổng Quản trị — tag Admin trong swagger BE /api/v1 (đợt 1: tổng quan, người dùng, vai trò).

/** GET /admin/stats → AdminStatsDto */
export async function getStats() {
  const res = await axiosClient.get('/admin/stats')
  return res.data
}

/** GET /admin/users?Role&Status&Search&Page&PageSize → AdminUserSummaryDtoPagedResult */
export async function listUsers({ role, status, search, page, pageSize } = {}) {
  const res = await axiosClient.get('/admin/users', {
    params: {
      ...(role ? { Role: role } : {}),
      ...(status ? { Status: status } : {}),
      ...(search ? { Search: search } : {}),
      ...(page ? { Page: page } : {}),
      ...(pageSize ? { PageSize: pageSize } : {}),
    },
  })
  return res.data
}

/** POST /admin/users { fullName, email, role, profile? } → 201 AdminUserDetailDto */
export async function createUser({ fullName, email, role, profile }) {
  const res = await axiosClient.post('/admin/users', { fullName, email, role, ...(profile ? { profile } : {}) })
  return res.data
}

/** GET /admin/users/{id} → AdminUserDetailDto */
export async function getUser(userId) {
  const res = await axiosClient.get(`/admin/users/${userId}`)
  return res.data
}

/** PUT /admin/users/{id}/roles { roles } (422 CANNOT_REMOVE_OWN_ADMIN_ROLE) */
export async function updateRoles(userId, roles) {
  const res = await axiosClient.put(`/admin/users/${userId}/roles`, { roles })
  return res.data
}

/** POST /admin/users/{id}/lock { reason } (422 CANNOT_LOCK_SELF) */
export async function lockUser(userId, reason) {
  const res = await axiosClient.post(`/admin/users/${userId}/lock`, { reason })
  return res.data
}

/** POST /admin/users/{id}/unlock */
export async function unlockUser(userId) {
  const res = await axiosClient.post(`/admin/users/${userId}/unlock`)
  return res.data
}

/** PUT /admin/users/{id}/professional-profile (422 INVALID_PROFESSIONAL_ROLE) */
export async function updateProfessionalProfile(userId, profile) {
  const res = await axiosClient.put(`/admin/users/${userId}/professional-profile`, profile)
  return res.data
}

/** GET /admin/rbac-matrix → RbacRolePermissionDto[] */
export async function getRbacMatrix() {
  const res = await axiosClient.get('/admin/rbac-matrix')
  return res.data
}
