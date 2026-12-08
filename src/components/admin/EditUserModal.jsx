import { useState } from 'react'
import * as adminApi from '../../callapi/adminApi'
import Alert from '../common/Alert'
import AvModal from '../common/AvModal'
import TextField from '../common/TextField'
import { translateApiError, translateFieldErrors } from '../../utils/apiErrors'
import { validateEmail, validateFullName } from '../../utils/validators'

/** Sửa họ tên / email (PUT /admin/users/{id}). Cha gắn lại component mỗi lần mở để nạp dữ liệu mới. */
export default function EditUserModal({ user, isSelf, onHide, onSaved }) {
  const [form, setForm] = useState({ fullName: user.fullName ?? '', email: user.email ?? '' })
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const emailChanged = form.email.trim().toLowerCase() !== (user.email ?? '').toLowerCase()
  const close = () => {
    if (!busy) onHide()
  }

  const submit = async (e) => {
    e.preventDefault()
    const found = { fullName: validateFullName(form.fullName), email: validateEmail(form.email) }
    setErrors(found)
    if (Object.values(found).some(Boolean)) return
    setBusy(true)
    setError('')
    try {
      await adminApi.updateUser(user.userId, { fullName: form.fullName.trim(), email: form.email.trim() })
      onSaved()
    } catch (err) {
      setErrors(translateFieldErrors(err))
      setError(translateApiError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AvModal show onHide={close} title="Sửa thông tin" subtitle={user.email}>
      <form onSubmit={submit} noValidate aria-label="Sửa thông tin">
        <Alert>{error}</Alert>
        <TextField label="Họ và tên" mark="required" value={form.fullName} onChange={set('fullName')} error={errors.fullName} />
        <TextField label="Email" mark="required" type="email" value={form.email} onChange={set('email')} error={errors.email} />
        {emailChanged && (
          <Alert variant="mock">
            Đổi email sẽ đăng xuất người dùng khỏi các thiết bị đang đăng nhập.
            {isSelf && ' Đây là tài khoản của chính bạn — bạn sẽ phải đăng nhập lại bằng email mới.'}
          </Alert>
        )}
        <div className="av-actions">
          <button type="button" className="av-ghost-btn is-sm" onClick={close} disabled={busy}>Hủy</button>
          <button type="submit" className="av-btn is-sm" disabled={busy}>{busy ? 'Đang lưu...' : 'Lưu thay đổi'}</button>
        </div>
      </form>
    </AvModal>
  )
}
