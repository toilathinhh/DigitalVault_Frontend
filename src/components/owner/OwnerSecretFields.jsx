export default function OwnerSecretFields({ fields, onChange, maxFields = 20 }) {
  const update = (index, key, value) => onChange(fields.map((field, i) => i === index ? { ...field, [key]: value } : field))
  return <section aria-label="Nhập thông tin bí mật" className="own-stack">
    <p className="own-note">Tối đa 20 trường; tên 1–50 ký tự, giá trị tối đa 4000 ký tự. Không nhập bí mật vào mô tả tài sản.</p>
    {fields.map((field, index) => <div className="own-panel own-pad" key={field.id}>
      <label className="own-field">Tên trường bí mật {index + 1}<input aria-label={`Tên trường bí mật ${index + 1}`} value={field.key} onChange={e => update(index, 'key', e.target.value)} maxLength={50} autoComplete="off" /></label>
      <label className="own-field">Giá trị bí mật {index + 1}<input aria-label={`Giá trị bí mật ${index + 1}`} type="password" value={field.value} onChange={e => update(index, 'value', e.target.value)} maxLength={4000} autoComplete="new-password" spellCheck={false} /></label>
      <button type="button" className="own-btn secondary" aria-label={`Bỏ trường bí mật ${index + 1}`} onClick={() => onChange(fields.filter((_, i) => i !== index))}>Bỏ trường</button>
    </div>)}
    <button type="button" className="own-btn secondary" disabled={fields.length >= maxFields} onClick={() => onChange([...fields, { id: crypto.randomUUID(), key: '', value: '' }])}>Thêm trường bí mật</button>
  </section>
}
