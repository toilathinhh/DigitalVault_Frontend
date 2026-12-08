import { useId, useState } from 'react'
import * as adminApi from '../../callapi/adminApi'
import Alert from '../common/Alert'
import AvModal from '../common/AvModal'
import TextField from '../common/TextField'
import { translateApiError, translateFieldErrors } from '../../utils/apiErrors'
import { validateEmail, validateFullName } from '../../utils/validators'
import { CREATABLE_ROLES, EMPTY_PROFILE, PROFESSIONAL_ROLES, roleLabel, toProfileInput, validateMaxCases } from '../../utils/adminUsers'
import ProfileFields from './ProfileFields'

/** Tạo tài khoản mới (POST /admin/users). Cha gắn lại component mỗi lần mở để form sạch. */
export default function CreateUserModal({ onHide, onCreated }) {
  const roleId = useId()
  const [form, setForm] = useState({ fullName: '', email: '', role: 'Executor' })
  const [profile, setProfile] = useState(EMPTY_PROFILE)
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const professional = PROFESSIONAL_ROLES.includes(form.role)
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const close = () => {
    if (!busy) onHide()
  }

  const submit = async (e) => {
    e.preventDefault()
    const found = {
      fullName: validateFullName(form.fullName),
      email: validateEmail(form.email),
      maxActiveCases: professional ? validateMaxCases(profile.maxActiveCases) : '',
    }
    setErrors(found)
    if (Object.values(found).some(Boolean)) return
    setBusy(true)
    setError('')
    try {
      const created = await adminApi.createUser({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        role: form.role,
        profile: professional ? toProfileInput(profile) : undefined,
      })
      onCreated(created)
    } catch (err) {
      setErrors(translateFieldErrors(err))
      setError(translateApiError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AvModal show onHide={close} title="Tạo tài khoản" subtitle="Cấp tài khoản cho người thi hành, người thẩm định hoặc quản trị viên.">
      <form onSubmit={submit} noValidate aria-label="Tạo tài khoản">
        <Alert>{error}</Alert>
        <TextField label="Họ và tên" mark="required" value={form.fullName} onChange={set('fullName')} error={errors.fullName} />
        <TextField label="Email" mark="required" type="email" value={form.email} onChange={set('email')} error={errors.email} />
        <div className="av-field">
          <label className="av-label" htmlFor={roleId}>Vai trò</label>
          <select id={roleId} className="av-input" value={form.role} onChange={set('role')}>
            {CREATABLE_ROLES.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
          </select>
          {errors.role && <div className="av-error">{errors.role}</div>}
          <div className="av-muted fs-14 mt-1">Chủ sở hữu và người thụ hưởng tự đăng ký tài khoản.</div>
        </div>
        {professional && <ProfileFields form={profile} onChange={setProfile} error={errors.maxActiveCases} />}
        <div className="av-actions">
          <button type="button" className="av-ghost-btn is-sm" onClick={close} disabled={busy}>Hủy</button>
          <button type="submit" className="av-btn is-sm" disabled={busy}>{busy ? 'Đang tạo...' : 'Tạo tài khoản'}</button>
        </div>
      </form>
    </AvModal>
  )
}
