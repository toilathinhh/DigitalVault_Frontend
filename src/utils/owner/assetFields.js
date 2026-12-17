const f = (key, label, hint, type = 'text') => ({ key, label, hint, type })
// Keys are plain string entries in Backend's encrypted secret dictionary, never metadata.
export const ASSET_FIELDS = {
  BankAccount: [f('bankName', 'Ngân hàng', 'Tên ngân hàng quản lý tài khoản.'), f('accountNumber', 'Số tài khoản', 'Giữ nguyên định dạng ngân hàng cung cấp.'), f('accountHolder', 'Chủ tài khoản', 'Họ tên trên tài khoản.'), f('accessInstructions', 'Hướng dẫn truy cập', 'Chỉ dẫn liên hệ và khôi phục hợp pháp.')],
  Cryptocurrency: [f('network', 'Mạng lưới', 'Mạng blockchain tương ứng với ví.'), f('walletAddress', 'Địa chỉ ví', 'Kiểm tra kỹ địa chỉ và mạng lưới.'), f('recoveryPhrase', 'Cụm từ khôi phục', 'Thông tin đặc biệt nhạy cảm; không nhập vào mô tả.'), f('accessInstructions', 'Hướng dẫn truy cập', 'Hướng dẫn khôi phục ví an toàn.')],
  EmailAccount: [f('email', 'Địa chỉ email', 'Địa chỉ dùng để đăng nhập.', 'email'), f('password', 'Mật khẩu', 'Chỉ lưu trong phần mã hóa.'), f('recoveryInstructions', 'Hướng dẫn khôi phục', 'Cách sử dụng phương thức khôi phục đã thiết lập.')],
  SocialMedia: [f('platform', 'Nền tảng', 'Tên dịch vụ mạng xã hội.'), f('username', 'Tên đăng nhập', 'Định danh tài khoản trên nền tảng.'), f('profileUrl', 'Liên kết tài khoản', 'Đường dẫn bắt đầu bằng https:// hoặc http://.', 'url'), f('password', 'Mật khẩu', 'Không đưa mật khẩu vào mô tả.')],
  CloudStorage: [f('provider', 'Nhà cung cấp', 'Dịch vụ đang lưu trữ dữ liệu.'), f('email', 'Email đăng nhập', 'Email liên kết tài khoản.', 'email'), f('folderUrl', 'Liên kết thư mục', 'Đường dẫn bắt đầu bằng https:// hoặc http://.', 'url'), f('accessInstructions', 'Hướng dẫn truy cập', 'Chỉ dẫn tới thư mục và phương thức khôi phục.')],
  Credential: [f('service', 'Dịch vụ', 'Tên hệ thống hoặc dịch vụ.'), f('username', 'Tên đăng nhập', 'Định danh truy cập.'), f('password', 'Mật khẩu', 'Chỉ lưu trong phần mã hóa.'), f('recoveryInstructions', 'Hướng dẫn khôi phục', 'Cách khôi phục tài khoản hợp pháp.')],
  Document: [f('documentReference', 'Mã tham chiếu', 'Số hoặc mã để nhận diện hồ sơ.'), f('issuer', 'Đơn vị cấp', 'Tổ chức phát hành tài liệu.'), f('accessInstructions', 'Hướng dẫn truy cập', 'Đính kèm tệp tại mục Tài liệu sau khi lưu hồ sơ.')],
  Other: [f('identifier', 'Định danh', 'Thông tin nhận diện tài sản.'), f('accessInstructions', 'Hướng dẫn truy cập', 'Chỉ dẫn phù hợp với loại tài sản này.')],
}
export const assetFieldLabel = (category, key) => key === 'confidentialContent' ? 'Nội dung mật giả lập' : ASSET_FIELDS[category]?.find(field => field.key === key)?.label || key

export function validateAssetMetadata({ name, provider, maskedIdentifier, handoverInstructions }, { requireInstructions = true } = {}) {
  const errors = {}
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 100) {
    errors.name = 'Tên tài sản bắt buộc, từ 1 đến 100 ký tự.'
  }
  if (provider != null && (typeof provider !== 'string' || provider.length > 100)) {
    errors.provider = 'Nhà cung cấp tối đa 100 ký tự.'
  }
  if (maskedIdentifier && (typeof maskedIdentifier !== 'string' || !/[•*…]/.test(maskedIdentifier))) {
    errors.maskedIdentifier = 'Chỉ nhập định danh đã che bớt, ví dụ •••• 1234.'
  }
  if (requireInstructions && (typeof handoverInstructions !== 'string' || !handoverInstructions.trim() || handoverInstructions.length > 2000)) {
    errors.handoverInstructions = 'Hướng dẫn bàn giao bắt buộc, tối đa 2.000 ký tự.'
  }
  return errors
}

export function validateAssetFields(category, fields) {
  for (const row of fields) {
    if (!row.value) continue
    const field = ASSET_FIELDS[category]?.find(field => field.key === row.key)
    if (field?.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.value)) return `${field.label}: vui lòng nhập email hợp lệ.`
    if (field?.type === 'url') {
      try { if (!['https:', 'http:'].includes(new URL(row.value).protocol)) throw new Error() }
      catch { return `${field.label}: vui lòng nhập liên kết http:// hoặc https:// hợp lệ.` }
    }
  }
  return ''
}
