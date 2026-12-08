const number = (key, label, min, max, unit = 'ngày') => ({ key, label, min, max, unit, type: 'number' })
export const SCALAR_SETTINGS = {
  'handover.coolingOffHours': number('handover.coolingOffHours', 'Thời gian chờ sau phê duyệt', 0, 720, 'giờ'),
  'handover.executorAcceptSlaDays': number('handover.executorAcceptSlaDays', 'Hạn Executor tiếp nhận', 1, 90),
  'handover.executorMaxActiveCases': number('handover.executorMaxActiveCases', 'Giới hạn hồ sơ Executor', 1, 100, 'hồ sơ'),
  'handover.legalMaxActiveCases': number('handover.legalMaxActiveCases', 'Giới hạn hồ sơ người thẩm định', 1, 100, 'hồ sơ'),
}
export const POLICY_GROUPS = {
  encryption: { label: 'Mã hóa', settingKey: 'encryption.policy', get: 'getEncryptionPolicy', update: 'updateEncryptionPolicy', fields: [
    number('activeKekVersion', 'Phiên bản KEK đang dùng', 1, 2147483647, ''),
    number('keyRotationDays', 'Chu kỳ xoay khóa', 1, 3650),
    { key: 'enforceAtRestEncryption', label: 'Yêu cầu mã hóa dữ liệu lưu trữ', type: 'boolean' },
  ] },
  backup: { label: 'Sao lưu', settingKey: 'backup.policy', get: 'getBackupPolicy', update: 'updateBackupPolicy', fields: [
    { key: 'enabled', label: 'Bật sao lưu', type: 'boolean' },
    { key: 'schedule', label: 'Lịch sao lưu', type: 'text' },
    number('retentionDays', 'Thời gian lưu bản sao', 1, 3650),
    { key: 'destinationRegion', label: 'Khu vực lưu trữ', type: 'text' },
  ] },
  life: { label: 'Điểm danh sự sống', settingKey: 'deadManSwitch.defaults', get: 'getDeadManSwitchPolicy', update: 'updateDeadManSwitchPolicy', fields: [
    number('defaultFrequencyDays', 'Chu kỳ điểm danh', 1, 365),
    number('defaultGracePeriodDays', 'Thời gian gia hạn', 1, 180),
    number('reminderBeforeDays', 'Nhắc trước kỳ điểm danh', 1, 60),
    number('executorAcceptSlaDays', 'Hạn Executor tiếp nhận', 1, 90),
    number('coolingOffHours', 'Thời gian chờ sau phê duyệt pháp lý', 0, 720, 'giờ'),
  ] },
}

export function validateField(field, value) {
  if (field.type === 'boolean') return typeof value === 'boolean' ? '' : 'Chưa nhận được giá trị bật/tắt hợp lệ.'
  if (field.type === 'text') return typeof value === 'string' && value.trim() ? '' : 'Vui lòng nhập giá trị.'
  if ((typeof value !== 'number' && typeof value !== 'string') || !/^\d+$/.test(String(value))) return 'Vui lòng nhập số nguyên.'
  const n = Number(value)
  return Number.isInteger(n) && n >= field.min && n <= field.max ? '' : `Giá trị từ ${field.min} đến ${field.max} ${field.unit}.`.trim()
}
export function validateSetting(key, value) {
  return SCALAR_SETTINGS[key] ? validateField(SCALAR_SETTINGS[key], value) : 'Khóa này chưa được xác minh quyền chỉnh sửa.'
}
export function validatePolicy(group, draft) {
  return Object.fromEntries(POLICY_GROUPS[group].fields.map(field => [field.key, validateField(field, draft?.[field.key])]).filter(([, error]) => error))
}
export function policyPayload(group, draft, initial) {
  const result = Object.fromEntries(POLICY_GROUPS[group].fields.map(f => [f.key, f.type === 'number' ? Number(draft[f.key]) : f.type === 'text' ? draft[f.key].trim() : draft[f.key]]))
  if (group === 'backup') result.lastRecordedBackupAt = initial.lastRecordedBackupAt
  return result
}

export function validPolicyResponse(group, response) {
  if (!response || typeof response !== 'object' || Array.isArray(response)) return false
  if (Object.keys(validatePolicy(group, response)).length) return false
  if (group === 'backup' && (!Object.hasOwn(response, 'lastRecordedBackupAt') || (response.lastRecordedBackupAt !== null && typeof response.lastRecordedBackupAt !== 'string'))) return false
  return POLICY_GROUPS[group].fields.every(f => typeof response[f.key] === (f.type === 'text' ? 'string' : f.type))
}
