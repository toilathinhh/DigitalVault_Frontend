import { useState } from 'react'
import * as adminPaymentApi from '../../callapi/adminPaymentApi'
import Alert from '../common/Alert'
import AvModal from '../common/AvModal'
import TextField from '../common/TextField'
import { translateApiError, translateFieldErrors } from '../../utils/apiErrors'
import { planFormToBody, planToForm, validatePlanForm } from '../../utils/adminPayment'

/** Thêm gói (plan = null) hoặc sửa gói (POST / PUT /admin/subscription-plans). Cha gắn lại mỗi lần mở để nạp dữ liệu mới. */
export default function PlanFormModal({ plan, onHide, onSaved }) {
  const editing = Boolean(plan)
  const isFree = Boolean(plan?.isFree)
  const [form, setForm] = useState(() => planToForm(plan))
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const close = () => {
    if (!busy) onHide()
  }

  const submit = async (e) => {
    e.preventDefault()
    const found = validatePlanForm(form, { isFree })
    setErrors(found)
    if (Object.keys(found).length) return
    setBusy(true)
    setError('')
    try {
      const body = planFormToBody(form, { isFree })
      const saved = editing ? await adminPaymentApi.updatePlan(plan.id, body) : await adminPaymentApi.createPlan({ ...body, isActive: form.isActive })
      onSaved(saved, editing)
    } catch (err) {
      setErrors(translateFieldErrors(err))
      setError(translateApiError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AvModal show onHide={close} title={editing ? 'Sửa gói dịch vụ' : 'Thêm gói dịch vụ'} subtitle={editing ? plan.name : undefined}>
      <form onSubmit={submit} noValidate aria-label={editing ? 'Sửa gói dịch vụ' : 'Thêm gói dịch vụ'}>
        <Alert>{error}</Alert>
        {isFree && <Alert variant="mock">Đây là gói miễn phí duy nhất: giá và thời hạn do hệ thống cố định, chỉ sửa được tên và hạn mức.</Alert>}
        <TextField label="Tên gói" mark="required" value={form.name} onChange={set('name')} error={errors.name} />
        <TextField label="Giá (VNĐ)" mark="required" inputMode="numeric" value={isFree ? '0' : form.price} onChange={set('price')} error={errors.price} disabled={isFree} hint="Nhập 0 nếu là gói miễn phí (hệ thống chỉ cho phép một gói miễn phí)." />
        <TextField label="Thời hạn mỗi lần mua (ngày)" mark="required" inputMode="numeric" value={isFree ? '0' : form.durationDays} onChange={set('durationDays')} error={errors.durationDays} disabled={isFree} />
        <TextField label="Số kho tối đa" mark="required" inputMode="numeric" value={form.maxVaults} onChange={set('maxVaults')} error={errors.maxVaults} />
        <TextField label="Dung lượng tối đa (GB)" mark="required" inputMode="decimal" value={form.maxStorageGb} onChange={set('maxStorageGb')} error={errors.maxStorageGb} />
        {!editing && (
          <label className="d-flex align-items-center gap-2 mb-3">
            <input type="checkbox" checked={form.isActive} onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))} />
            <span>Bật gói ngay (Chủ sở hữu thấy và mua được)</span>
          </label>
        )}
        <div className="av-actions">
          <button type="button" className="av-ghost-btn is-sm" onClick={close} disabled={busy}>Hủy</button>
          <button type="submit" className="av-btn is-sm" disabled={busy}>{busy ? 'Đang lưu...' : editing ? 'Lưu thay đổi' : 'Thêm gói'}</button>
        </div>
      </form>
    </AvModal>
  )
}
