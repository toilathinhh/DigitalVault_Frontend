// Limits match Backend AssetRules; validation messages never repeat sensitive input.
export function secretError(value) {
  if (value == null) return ''
  if (typeof value !== 'object' || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) return 'Thông tin bí mật phải là các trường tên và giá trị.'
  const entries = Object.entries(value)
  if (entries.length > 20) return 'Thông tin bí mật có tối đa 20 trường.'
  if (entries.some(([key]) => !key.trim() || key.length > 50)) return 'Tên mỗi trường phải có từ 1 đến 50 ký tự.'
  if (entries.some(([, text]) => typeof text !== 'string' || text.length > 4000)) return 'Giá trị mỗi trường phải là chuỗi tối đa 4000 ký tự.'
  return ''
}

export function secretFromFields(fields) {
  if (new Set(fields.map(row => row.key)).size !== fields.length) throw new Error('Tên các trường bí mật không được trùng nhau.')
  const value = Object.fromEntries(fields.map(row => [row.key, row.value]))
  const error = secretError(value)
  if (error) throw new Error(error)
  return value
}
