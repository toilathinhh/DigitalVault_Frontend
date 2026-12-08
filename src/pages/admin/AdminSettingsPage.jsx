import { useCallback, useEffect, useRef, useState } from 'react'
import * as adminApi from '../../callapi/adminApi'
import { useAdminResource } from '../../hooks/useAdminResource'
import { useAuth } from '../../hooks/useAuth'
import { getSessionRevision } from '../../utils/tokenStorage'
import { POLICY_GROUPS, validPolicyResponse } from '../../utils/adminSettings'
import { translateApiError } from '../../utils/apiErrors'
import PageHeader from '../../components/common/PageHeader'
import DataTable from '../../components/common/DataTable'
import Alert from '../../components/common/Alert'
import ConfirmModal from '../../components/common/ConfirmModal'
import GeneralSettingsForm from '../../components/admin/GeneralSettingsForm'
import AdminPolicyForm from '../../components/admin/AdminPolicyForm'
import '../../styles/executor.css'
import '../../styles/admin.css'
import '../../styles/adminWorkflow.css'

const TABS = { general: 'Tham số chung', ...Object.fromEntries(Object.entries(POLICY_GROUPS).map(([id, c]) => [id, c.label])) }
export default function AdminSettingsPage() {
  const { user } = useAuth()
  return <SettingsWorkspace key={`${user?.userId}:${getSessionRevision()}`} />
}
function SettingsWorkspace() {
  const [group, setGroup] = useState('general'), [dirtyKeys, setDirtyKeys] = useState({}), [discard, setDiscard] = useState(null)
  const [busy, setBusy] = useState(false), [blocked, setBlocked] = useState(false), [notice, setNotice] = useState('')
  const resource = useAdminResource(group === 'general' ? 'listSettings' : POLICY_GROUPS[group].get)
  const alive = useRef(true), lock = useRef(false)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const dirty = Object.values(dirtyKeys).some(Boolean)
  const markDirty = useCallback((key, value) => setDirtyKeys(previous => previous[key] === value ? previous : { ...previous, [key]: value }), [])
  useEffect(() => {
    if (!dirty) return undefined
    const warn = e => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  const requestDiscard = fn => { if (!busy) setDiscard(() => fn) }
  const tab = next => {
    if (busy || next === group) return
    const change = () => { setGroup(next); setDirtyKeys({}); setBlocked(false); setNotice('') }
    if (dirty) requestDiscard(change); else change()
  }
  const reload = () => {
    setDirtyKeys({}); setBlocked(false)
    resource.reload().catch(() => {})
  }
  const save = async payload => {
    if (lock.current || blocked) return 'Vui lòng kiểm tra dữ liệu hiện tại trước khi lưu lại.'
    lock.current = true; setBusy(true); setNotice('')
    const revision = getSessionRevision(), current = () => alive.current && revision === getSessionRevision()
    let succeeded = false
    try {
      const response = group === 'general' ? await adminApi.updateSetting(payload.key, payload.value) : await adminApi[POLICY_GROUPS[group].update](payload)
      if (!current()) return ''
      const valid = group === 'general' ? response?.key === payload.key && typeof response.value === 'string' : validPolicyResponse(group, response)
      if (!valid) { setBlocked(true); return 'Chưa xác định kết quả: máy chủ phản hồi thiếu dữ liệu. Hãy kiểm tra giá trị hiện tại trước khi lưu lại.' }
      succeeded = true
      setNotice('Đã lưu cấu hình.')
      if (group === 'general') {
        // Reconcile only the saved key; other scalar editors keep their unsaved drafts.
        resource.replaceData(rows => rows.map(row => row.key === payload.key ? response : row))
        setDirtyKeys(previous => ({ ...previous, [payload.key]: false }))
        return ''
      }
      await resource.reload()
      if (current()) setDirtyKeys({})
      return ''
    } catch (error) {
      if (!current()) return ''
      if (succeeded) { setNotice('Đã lưu cấu hình nhưng chưa tải lại được giá trị hiện tại. Hãy tải lại trước khi tiếp tục.'); setBlocked(true); return '' }
      if (error.status === 0 || error.status === 408 || error.status === 409 || error.status >= 500) {
        setBlocked(true)
        return error.status === 409 ? 'Cấu hình vừa thay đổi. Hãy kiểm tra giá trị hiện tại trước khi lưu lại.' : 'Chưa xác định kết quả yêu cầu. Hãy kiểm tra giá trị hiện tại trước khi lưu lại.'
      }
      return translateApiError(error)
    } finally { if (current()) { lock.current = false; setBusy(false) } }
  }
  const invalid = !resource.loading && !resource.error && (group === 'general' ? !Array.isArray(resource.data) : !resource.data || typeof resource.data !== 'object' || Array.isArray(resource.data))
  return <div className="ex-page">
    <PageHeader title="Cấu hình hệ thống" subtitle="Quản lý tham số vận hành, mã hóa, sao lưu và điểm danh sự sống." actions={<button type="button" className="av-ghost-btn is-sm" disabled={busy || resource.loading} onClick={() => dirty ? requestDiscard(reload) : reload()}>Tải lại cấu hình</button>} />
    <div className="av-filter-tabs ad-settings-tabs" role="tablist" aria-label="Nhóm cấu hình">{Object.entries(TABS).map(([key, label]) => <button key={key} type="button" role="tab" className={`av-filter-tab${group === key ? ' is-active' : ''}`} aria-selected={group === key} disabled={busy} onClick={() => tab(key)}>{label}</button>)}</div>
    <Alert variant="success">{notice}</Alert>
    <p className="ad-policy-note">Các thay đổi được lưu theo phản hồi của hệ thống. Thời điểm áp dụng vào vận hành chưa được xác nhận; lưu cấu hình không đồng nghĩa đã xoay khóa hoặc thực hiện sao lưu.</p>
    {dirty && <p role="status" className="av-muted">Có thay đổi chưa lưu.</p>}
    {dirty && <p className="av-hint">Rời trang bằng menu hoặc nút Quay lại của trình duyệt sẽ bỏ bản nháp chưa lưu.</p>}
    {blocked && <button type="button" className="av-ghost-btn is-sm mb-3" disabled={busy} onClick={() => requestDiscard(reload)}>Kiểm tra giá trị hiện tại</button>}
    {resource.loading ? <DataTable columns={[]} loading /> : resource.error || invalid ? <DataTable columns={[]} error={resource.error ? translateApiError(resource.error) : 'Dữ liệu cấu hình chưa đầy đủ.'} onRetry={reload} />
      : <div role="tabpanel" aria-label={TABS[group]} key={group + ':' + resource.identity}>
        {group === 'general' ? <GeneralSettingsForm rows={resource.data} onTab={tab} onSave={save} onDirty={markDirty} onDiscard={requestDiscard} busy={busy} blocked={blocked} />
          : <AdminPolicyForm group={group} initial={resource.data} onSave={save} onDirty={markDirty} onDiscard={requestDiscard} busy={busy} blocked={blocked} />}
      </div>}
    <ConfirmModal show={Boolean(discard)} onHide={() => setDiscard(null)} onConfirm={() => { const fn = discard; setDiscard(null); fn?.() }} title="Bỏ thay đổi chưa lưu?" message="Bản nháp chưa lưu sẽ bị bỏ. Giá trị đã lưu trên máy chủ không thay đổi." confirmLabel="Bỏ thay đổi" cancelLabel="Tiếp tục chỉnh sửa" />
  </div>
}
