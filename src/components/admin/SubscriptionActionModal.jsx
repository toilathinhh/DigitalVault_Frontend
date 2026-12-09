import { useState } from 'react'
import * as adminPaymentApi from '../../callapi/adminPaymentApi'
import Alert from '../common/Alert'
import AvModal from '../common/AvModal'
import TextField from '../common/TextField'
import { translateApiError, translateFieldErrors } from '../../utils/apiErrors'
import { validateDays, validateReason } from '../../utils/adminPayment'

const TITLES = { grant: 'Tặng gói dịch vụ', extend: 'Gia hạn gói', cancel: 'Hủy gói đang dùng' }

/**
 * Tặng / gia hạn / hủy đăng ký của một Chủ sở hữu (POST /admin/subscriptions/{userId}/grant | extend | cancel).
 * Lý do là bắt buộc vì được ghi vào nhật ký kiểm toán. Cha gắn lại mỗi lần mở.
 */
export default function SubscriptionActionModal({ kind, userId, userLabel, plans, defaultPlanId, onHide, onDone }) {
  const sellable = (plans ?? []).filter((p) => !p.isFree)
  const [planId, setPlanId] = useState(String(defaultPlanId ?? sellable[0]?.id ?? ''))
  const [days, setDays] = useState('')
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const close = () => {
    if (!busy) onHide()
  }

  const submit = async (e) => {
    e.preventDefault()
    const found = {}
    if (kind === 'grant' && !planId) found.planId = 'Vui lòng chọn gói.'
    if (kind === 'grant') found.days = validateDays(days, { optional: true })
    if (kind === 'extend') found.days = validateDays(days)
    found.reason = validateReason(reason)
    const flat = Object.fromEntries(Object.entries(found).filter(([, v]) => v))
    setErrors(flat)
    if (Object.keys(flat).length) return
    setBusy(true)
    setError('')
    try {
      const r = reason.trim()
      if (kind === 'grant') {
        await adminPaymentApi.grantSubscription(userId, { planId: Number(planId), ...(days.trim() ? { durationDays: Number(days) } : {}), reason: r })
      } else if (kind === 'extend') {
        await adminPaymentApi.extendSubscription(userId, { days: Number(days), reason: r })
      } else {
        await adminPaymentApi.cancelSubscription(userId, { reason: r })
      }
      onDone(kind)
    } catch (err) {
      setErrors(translateFieldErrors(err))
      setError(translateApiError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AvModal show onHide={close} title={TITLES[kind]} subtitle={userLabel}>
      <form onSubmit={submit} noValidate aria-label={TITLES[kind]}>
        <Alert>{error}</Alert>
        {kind === 'cancel' && <Alert variant="mock">Người dùng sẽ trở về gói miễn phí ngay. Thao tác được ghi vào nhật ký kiểm toán.</Alert>}
        {kind === 'grant' && (
          <div className="av-field">
            <label className="av-label" htmlFor="sub-plan">Gói<span className="av-required" aria-hidden="true">*</span></label>
            <select id="sub-plan" className={`av-input${errors.planId ? ' is-invalid' : ''}`} value={planId} onChange={(e) => setPlanId(e.target.value)}>
              {sellable.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            {errors.planId && <div className="av-error">{errors.planId}</div>}
          </div>
        )}
        {kind !== 'cancel' && (
          <TextField
            label={kind === 'grant' ? 'Số ngày' : 'Số ngày gia hạn'}
            mark={kind === 'grant' ? 'optional' : 'required'}
            inputMode="numeric"
            value={days}
            onChange={(e) => setDays(e.target.value)}
            error={errors.days}
            hint={kind === 'grant' ? 'Để trống để dùng thời hạn mặc định của gói (1–3650 ngày).' : '1–3650 ngày.'}
          />
        )}
        <div className="av-field">
          <label className="av-label" htmlFor="sub-reason">Lý do<span className="av-required" aria-hidden="true">*</span></label>
          <textarea id="sub-reason" rows={3} maxLength={500} className={`av-input${errors.reason ? ' is-invalid' : ''}`} value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={errors.reason ? 'true' : undefined} />
          {errors.reason && <div className="av-error">{errors.reason}</div>}
        </div>
        <div className="av-actions">
          <button type="button" className="av-ghost-btn is-sm" onClick={close} disabled={busy}>Hủy</button>
          <button type="submit" className={`av-btn is-sm${kind === 'cancel' ? ' is-danger' : ''}`} disabled={busy}>{busy ? 'Đang xử lý...' : TITLES[kind]}</button>
        </div>
      </form>
    </AvModal>
  )
}
