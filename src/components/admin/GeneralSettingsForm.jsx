import { useCallback } from 'react'
import AdminSettingEditor from './AdminSettingEditor'
import { POLICY_GROUPS, SCALAR_SETTINGS, validateSetting } from '../../utils/adminSettings'
import { formatDateTime } from '../../utils/formatters'

function ScalarSetting({ row, onDirty, onSave, ...props }) {
  const field = SCALAR_SETTINGS[row.key]
  const dirty = useCallback(value => onDirty(row.key, value), [onDirty, row.key])
  return <AdminSettingEditor {...props} title={row.key} fields={[{ ...field, key: 'value' }]} initial={{ value: row.value }} validate={draft => {
    const error = validateSetting(row.key, draft.value); return error ? { value: error } : {}
  }} payload={draft => ({ key: row.key, value: draft.value.trim() })} onSave={onSave} onDirty={dirty} saveLabel={`Lưu ${row.key}`} />
}

export default function GeneralSettingsForm({ rows, onTab, ...props }) {
  return <section className="av-panel" aria-label="Tham số chung"><h2 className="ex-panel-title">Tham số chung</h2>
    {!rows.length && <p className="av-muted">Chưa có tham số được lưu trên hệ thống.</p>}
    {rows.map(row => {
      const policy = Object.entries(POLICY_GROUPS).find(([, config]) => config.settingKey === row.key)
      return <article key={row.key} className="ad-scalar"><h3 className="ad-setting-key">{row.key}</h3><p className="av-hint">Cập nhật: {formatDateTime(row.updatedAt)} · Người cập nhật: {row.updatedBy ?? 'Chưa có'}</p>
        {SCALAR_SETTINGS[row.key] ? <ScalarSetting key={`${row.key}:${row.value}:${row.updatedAt}`} row={row} {...props} /> : <><pre className="ad-setting-value">{row.value ?? 'Chưa có giá trị'}</pre>{policy ? <button type="button" className="av-ghost-btn is-sm" disabled={props.busy} onClick={() => onTab(policy[0])}>Chỉnh sửa {row.key}</button> : <p className="av-hint">Chỉ đọc — chưa xác minh quyền sửa khóa này.</p>}</>}
      </article>
    })}
  </section>
}
