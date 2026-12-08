import { useEffect, useRef, useState } from 'react'
import TextField from '../common/TextField'
import Alert from '../common/Alert'
import ConfirmModal from '../common/ConfirmModal'

export default function AdminSettingEditor({ title, fields, initial, validate, payload, onSave, onDirty, onDiscard, busy, blocked, incompleteData = false, saveLabel = 'Lưu cấu hình' }) {
  const [draft, setDraft] = useState(initial), [errors, setErrors] = useState({}), [error, setError] = useState(''), [confirm, setConfirm] = useState(false)
  const alive = useRef(true), submitting = useRef(false)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const dirty = fields.some(f => String(draft[f.key] ?? '') !== String(initial[f.key] ?? ''))
  const incomplete = incompleteData || fields.some(f => initial[f.key] == null || (f.type === 'boolean' && typeof initial[f.key] !== 'boolean'))
  useEffect(() => { onDirty(dirty); return () => onDirty(false) }, [dirty, onDirty])
  const found = validate(draft), invalid = Object.values(found).some(Boolean)
  const change = (key, value) => { setDraft(d => ({ ...d, [key]: value })); setErrors(e => ({ ...e, [key]: '' })); setError('') }
  const submit = e => { e.preventDefault(); setErrors(found); if (!busy && !blocked && !invalid && dirty && !incomplete) setConfirm(true) }
  const save = async () => {
    if (submitting.current || busy || blocked) return
    submitting.current = true; setError('')
    const message = await onSave(payload(draft))
    if (alive.current) { setConfirm(false); setError(message || '') }
    submitting.current = false
  }
  const reset = () => { setDraft(initial); setErrors({}); setError('') }
  return <form noValidate onSubmit={submit} aria-label={title}>
    <Alert>{error}</Alert>
    {incomplete && <Alert>Dữ liệu cấu hình chưa đầy đủ. Vui lòng tải lại trước khi lưu.</Alert>}
    <div className="ad-form-grid">{fields.map(field => {
      const label = field.unit ? `${field.label} (${field.unit})` : field.label
      return field.type === 'boolean' ? <div key={field.key} className="av-field"><label className="ad-check"><input type="checkbox" checked={draft[field.key] === true} disabled={busy || incomplete} onChange={e => change(field.key, e.target.checked)} />{label}</label>{errors[field.key] && <div className="av-error">{errors[field.key]}</div>}</div>
        : <TextField key={field.key} label={label} type={field.type} min={field.min} max={field.max} step={field.type === 'number' ? 1 : undefined} value={draft[field.key] ?? ''} disabled={busy || incomplete} error={errors[field.key] || (dirty ? found[field.key] : '')} onChange={e => change(field.key, e.target.value)} />
    })}</div>
    <div className="av-actions"><button type="button" className="av-ghost-btn is-sm" disabled={busy || !dirty} onClick={() => onDiscard(reset)}>Hủy thay đổi</button>
      <button type="submit" className="av-btn is-sm" disabled={busy || blocked || !dirty || invalid || incomplete}>{busy ? 'Đang lưu…' : saveLabel}</button>
    </div>
    <ConfirmModal show={confirm} onHide={() => { if (!busy) setConfirm(false) }} onConfirm={save} title="Xác nhận lưu cấu hình" confirmLabel="Xác nhận lưu" loading={busy} confirmDisabled={blocked}
      message="Kiểm tra các giá trị thay đổi trước khi lưu. Việc lưu cấu hình không xác nhận hiệu lực vận hành ngay lập tức.">
      <ul className="ad-changes">{fields.filter(f => String(draft[f.key]) !== String(initial[f.key])).map(f => <li key={f.key}>{f.label}: <strong>{String(initial[f.key])}</strong> → <strong>{String(draft[f.key])}</strong></li>)}</ul>
    </ConfirmModal>
  </form>
}
