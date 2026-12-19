import { useId, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

/** Ô nhập bí mật: mặc định che, bấm biểu tượng mắt để xem lại nội dung vừa nhập. */
export default function OwnerSecretInput({ label, hint, ...inputProps }) {
  const id = useId()
  const [reveal, setReveal] = useState(false)
  return (
    <div className="own-field">
      <label htmlFor={id}>{label}</label>
      <span className="own-secret-input">
        <input {...inputProps} id={id} aria-label={label} type={reveal ? 'text' : 'password'} autoComplete="new-password" spellCheck={false} maxLength={4000} />
        <button type="button" aria-label={`${reveal ? 'Ẩn' : 'Hiện'} ${label}`} aria-pressed={reveal} disabled={inputProps.disabled} onClick={() => setReveal(v => !v)}>
          {reveal ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </span>
      {hint && <small>{hint}</small>}
    </div>
  )
}
