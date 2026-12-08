import TextField from '../common/TextField'

/** Các ô hồ sơ chuyên môn (người thi hành / người thẩm định). */
export default function ProfileFields({ form, onChange, error }) {
  const set = (key) => (e) => onChange({ ...form, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  return (
    <>
      <div className="ad-form-grid">
        <TextField label="Số hồ sơ nhận tối đa" type="number" min="0" max="1000" value={form.maxActiveCases} onChange={set('maxActiveCases')} error={error} />
        <TextField label="Số giấy phép" mark="optional" value={form.licenseNumber ?? ''} onChange={set('licenseNumber')} maxLength={100} />
      </div>
      <TextField label="Tổ chức" mark="optional" value={form.organization ?? ''} onChange={set('organization')} maxLength={200} />
      <label className="ad-check">
        <input type="checkbox" checked={Boolean(form.isAcceptingCases)} onChange={set('isAcceptingCases')} />
        Đang nhận hồ sơ mới
      </label>
    </>
  )
}
