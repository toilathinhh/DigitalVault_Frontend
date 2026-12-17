import { ASSET_FIELDS } from '../../utils/owner/assetFields'
import OwnerSecretFields from './OwnerSecretFields'

export default function OwnerTypedSecretFields({ category, fields, onChange }) {
  const presets = ASSET_FIELDS[category] || []
  const isPreset = row => row.source === 'preset' && presets.some(preset => preset.key === row.key)
  const typed = fields.filter(isPreset)
  const custom = fields.filter(row => !isPreset(row))
  function update(key, value) {
    const existing = typed.find(row => row.key === key)
    if (existing) onChange(value ? fields.map(row => row.id === existing.id ? { ...row, value } : row) : fields.filter(row => row.id !== existing.id))
    else if (value) onChange([...fields, { id: crypto.randomUUID(), source: 'preset', key, value }])
  }
  return <div className="own-stack"><p className="own-note">Các trường theo loại đều tùy chọn; mock chỉ giữ trong bộ nhớ, chưa mã hóa. Nội dung được che khi nhập và không xuất hiện trong danh sách tài sản.</p>
    <div className="own-typed-fields">{presets.map(preset => <label className="own-field" key={preset.key}>{preset.label}<input aria-label={preset.label} type="password" inputMode={preset.type === 'email' ? 'email' : preset.type === 'url' ? 'url' : 'text'} autoComplete="new-password" spellCheck={false} maxLength={4000} value={typed.find(row => row.key === preset.key)?.value || ''} disabled={fields.length >= 20 && !typed.some(row => row.key === preset.key)} onChange={e => update(preset.key, e.target.value)} /><small>{preset.hint}</small></label>)}</div>
    <section><h4>Trường bổ sung hoặc thông tin đã nhập ở loại khác ({custom.length})</h4><OwnerSecretFields fields={custom} onChange={next => onChange([...typed, ...next.map(row => ({ ...row, source: 'custom' }))])} maxFields={20 - typed.length} /></section>
  </div>
}
