import { useCallback } from 'react'
import AdminSettingEditor from './AdminSettingEditor'
import { POLICY_GROUPS, policyPayload, validatePolicy } from '../../utils/adminSettings'
import { formatDateTime } from '../../utils/formatters'

export default function AdminPolicyForm({ group, initial, onSave, onDirty, onDiscard, busy, blocked }) {
  const config = POLICY_GROUPS[group]
  const dirty = useCallback(value => onDirty(group, value), [group, onDirty])
  return <section className="av-panel" aria-label={config.label}>
    <h2 className="ex-panel-title">{config.label}</h2>
    {group === 'life' && <p className="ad-policy-note">Trong thời gian chờ sau phê duyệt pháp lý, người thi hành chưa thể bắt đầu bàn giao. Thời gian chờ tính bằng giờ; các khoảng thời gian còn lại tính bằng ngày.</p>}
    {group === 'backup' && <><p className="ad-policy-note">Giữ định dạng lịch và khu vực được hệ thống cung cấp. Múi giờ lịch sao lưu chưa được xác nhận.</p><p className="av-muted">Lần sao lưu ghi nhận gần nhất: {formatDateTime(initial.lastRecordedBackupAt)}</p></>}
    <AdminSettingEditor title={`Cấu hình ${config.label}`} fields={config.fields} initial={initial} incompleteData={group === 'backup' && (!Object.hasOwn(initial, 'lastRecordedBackupAt') || (initial.lastRecordedBackupAt !== null && typeof initial.lastRecordedBackupAt !== 'string'))} validate={draft => validatePolicy(group, draft)} payload={draft => policyPayload(group, draft, initial)}
      onSave={onSave} onDirty={dirty} onDiscard={onDiscard} busy={busy} blocked={blocked} />
  </section>
}
