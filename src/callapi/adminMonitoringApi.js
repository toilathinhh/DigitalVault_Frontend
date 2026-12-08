import axiosClient from './axiosClient'

/** GET /admin/security-alerts?Severity&Status&Page&PageSize → SecurityAlertDtoPagedResult */
export async function listSecurityAlerts({ severity, status, page, pageSize } = {}, signal) {
  const res = await axiosClient.get('/admin/security-alerts', {
    params: {
      ...(severity ? { Severity: severity } : {}),
      ...(status ? { Status: status } : {}),
      ...(page ? { Page: page } : {}),
      ...(pageSize ? { PageSize: pageSize } : {}),
    },
    signal,
  })
  return res.data
}

/** POST /admin/security-alerts/{alertId}/resolve { note } → SecurityAlertDto */
export async function resolveSecurityAlert(alertId, { note }) {
  const res = await axiosClient.post(`/admin/security-alerts/${encodeURIComponent(alertId)}/resolve`, {
    note: String(note || '').trim(),
  })
  return res.data
}

/** GET /admin/integrations → IntegrationSettingDto[] */
export async function listIntegrations(signal) {
  const res = await axiosClient.get('/admin/integrations', { signal })
  return res.data
}

/** POST /admin/integrations/{code}/check → IntegrationCheckResultDto */
export async function checkIntegration(code) {
  const res = await axiosClient.post(`/admin/integrations/${encodeURIComponent(code)}/check`)
  return res.data
}

/** GET /admin/audit-logs?ActorUserId&Action&EntityType&EntityId&Outcome&From&To&Page&PageSize → AdminAuditLogDtoPagedResult */
export async function listAuditLogs(
  { actorUserId, action, entityType, entityId, outcome, from, to, page, pageSize } = {},
  signal,
) {
  const cleanActorId = actorUserId !== '' && actorUserId != null ? Number(actorUserId) : null
  const cleanEntityId = entityId !== '' && entityId != null ? Number(entityId) : null
  const res = await axiosClient.get('/admin/audit-logs', {
    params: {
      ...(Number.isInteger(cleanActorId) && cleanActorId > 0 ? { ActorUserId: cleanActorId } : {}),
      ...(action?.trim() ? { Action: action.trim() } : {}),
      ...(entityType?.trim() ? { EntityType: entityType.trim() } : {}),
      ...(Number.isInteger(cleanEntityId) && cleanEntityId > 0 ? { EntityId: cleanEntityId } : {}),
      ...(outcome ? { Outcome: outcome } : {}),
      ...(from ? { From: from } : {}),
      ...(to ? { To: to } : {}),
      ...(page ? { Page: page } : {}),
      ...(pageSize ? { PageSize: pageSize } : {}),
    },
    signal,
  })
  return res.data
}

/** GET /admin/audit-logs/{id} → AdminAuditLogDto */
export async function getAuditLog(logId, signal) {
  const res = await axiosClient.get(`/admin/audit-logs/${encodeURIComponent(logId)}`, { signal })
  return res.data
}
