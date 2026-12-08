import { CASE_STATUS } from './handoverStatus'

export const ADMIN_CASE_STATUS = { ...CASE_STATUS, Pending_Executor: { label: 'Chờ người thi hành tiếp nhận', tone: 'warning' } }
export const adminCaseStatusMeta = status => ADMIN_CASE_STATUS[status] ?? { label: status || 'Chưa có trạng thái', tone: 'neutral' }
export const ADMIN_ACTIONS = {
  executor: { label: 'Đổi Executor', confirm: 'Xác nhận đổi Executor' },
  verifier: { label: 'Đổi Legal Verifier', confirm: 'Xác nhận đổi Legal Verifier' },
  cancel: { label: 'Hủy hồ sơ', confirm: 'Xác nhận hủy hồ sơ' },
}

export function allowedAdminActions(record) {
  const status = record?.status, actions = []
  if (['Pending_Executor', 'Draft', 'Additional_Info'].includes(status)) actions.push('executor')
  if (status === 'Pending_Legal' && record.reviews?.some(r => r.status === 'Pending')) actions.push('verifier')
  if (['Pending_Executor', 'Draft', 'Pending_Legal', 'Additional_Info', 'Approved', 'In_Progress'].includes(status)) actions.push('cancel')
  return actions
}

export function validateAdminReason(value) {
  if (typeof value !== 'string' || !value.trim()) return 'Vui lòng nhập lý do.'
  return value.length > 1000 ? 'Lý do tối đa 1000 ký tự.' : ''
}

export const ADMIN_ERRORS = {
  HANDOVER_INVALID_STATE: 'Trạng thái hồ sơ đã thay đổi hoặc không cho phép thao tác. Vui lòng xem lại dữ liệu mới.',
  CONCURRENCY_CONFLICT: 'Hồ sơ vừa được người khác cập nhật. Vui lòng xem lại trước khi xác nhận.',
  EXECUTOR_NOT_ELIGIBLE: 'Executor đã chọn không đủ điều kiện nhận hồ sơ này.',
  NO_ELIGIBLE_EXECUTOR: 'Chưa có Executor thay thế đủ điều kiện.',
  NO_ELIGIBLE_LEGAL_VERIFIER: 'Chưa có người thẩm định thay thế đủ điều kiện.',
  LEGAL_VERIFIER_NOT_ELIGIBLE: 'Người thẩm định thay thế chưa đủ điều kiện.',
}
