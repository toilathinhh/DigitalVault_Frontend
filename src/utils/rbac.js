// BE (GET /admin/rbac-matrix) chỉ trả mã quyền (vd `admin:users:read`) và mô tả tiếng Anh, không có tên hiển thị
// → FE tự đặt tên tiếng Việt và gom nhóm. Mã BE thêm sau mà chưa có ở đây vẫn hiện nguyên mã trong nhóm "Khác".
// TODO(BE): nếu BE trả thêm `displayName` / mô tả tiếng Việt thì dùng của BE.

const ROLE_DESCRIPTIONS = {
  Admin: 'Quản trị người dùng, can thiệp quy trình bàn giao, xem nhật ký kiểm toán và cảnh báo bảo mật, cấu hình hệ thống. Không xem được bí mật của chủ sở hữu.',
  Owner: 'Chủ kho di sản: quản lý tài sản số, phân bổ cho người thụ hưởng, chỉ định người thi hành, điểm danh sự sống và dừng hồ sơ mở nhầm.',
  Executor: 'Người được tin cậy giao thi hành: nhận phụ trách kho, mở hồ sơ bàn giao, nộp giấy tờ, bằng chứng (như giấy chứng tử nếu có), trao đổi với người thẩm định, bắt đầu bàn giao sau khi được duyệt.',
  LegalVerifier: 'Người thẩm định độc lập: xem xét giấy tờ, trao đổi với người thi hành, kiểm tra chữ ký số, ký duyệt, yêu cầu bổ sung hoặc từ chối.',
  Beneficiary: 'Người nhận di sản: xác thực OTP sau khi hồ sơ được mở bàn giao để xem bí mật tài sản, tải tài liệu và xác nhận đã nhận.',
}

/** Thứ tự nhóm = thứ tự hiển thị. Mỗi mã quyền thuộc đúng một nhóm. */
const GROUPS = [
  ['Người dùng', {
    'admin:users:read': 'Xem người dùng',
    'admin:users:create': 'Tạo tài khoản',
    'admin:users:update': 'Sửa họ tên, email',
    'admin:users:delete': 'Xóa tài khoản',
    'admin:users:reset-password': 'Gửi lại mã đặt mật khẩu',
    'admin:users:roles': 'Gán vai trò',
    'admin:users:lock': 'Khóa / mở khóa tài khoản',
    'admin:users:professional-profile': 'Sửa hồ sơ chuyên môn',
    'admin:rbac:read': 'Xem bảng phân quyền',
  }],
  ['Quản lý hồ sơ bàn giao', {
    'admin:cases:read': 'Xem mọi hồ sơ',
    'admin:cases:reassign': 'Đổi người thi hành / người thẩm định',
    'admin:cases:cancel': 'Hủy hồ sơ',
  }],
  ['Bảo mật & kiểm toán', {
    'admin:audit-logs:read': 'Xem nhật ký kiểm toán',
    'admin:security-alerts:read': 'Xem cảnh báo bảo mật',
    'admin:security-alerts:resolve': 'Xử lý cảnh báo bảo mật',
  }],
  ['Hệ thống', {
    'admin:stats:read': 'Xem số liệu tổng quan',
    'admin:settings:read': 'Xem cấu hình',
    'admin:settings:write': 'Sửa cấu hình',
    'admin:integrations:read': 'Xem dịch vụ tích hợp',
    'admin:integrations:check': 'Kiểm tra kết nối dịch vụ',
  }],
  ['Kho & tài sản', {
    'vaults:crud': 'Tạo, sửa, đóng kho',
    'assets:crud': 'Thêm, sửa, gỡ tài sản',
    'assets:secret:read': 'Xem thông tin bí mật của tài sản',
    'documents:manage': 'Quản lý tài liệu đính kèm',
    'allocations:manage': 'Phân bổ người thụ hưởng',
    'vaults:access-log': 'Xem lịch sử truy cập kho',
  }],
  ['Người thi hành & điểm danh', {
    'executors:nominate': 'Chỉ định người thi hành',
    'proof-of-life:manage': 'Điểm danh sự sống và cài đặt chu kỳ',
  }],
  ['Phân công', {
    'assignments:accept': 'Nhận phụ trách kho',
    'assignments:decline': 'Từ chối phụ trách kho',
  }],
  ['Hồ sơ bàn giao', {
    'handover:open': 'Mở hồ sơ bàn giao',
    'handover:accept': 'Tiếp nhận hồ sơ',
    'handover:decline': 'Từ chối tiếp nhận hồ sơ',
    'handover:upload-documents': 'Nộp giấy tờ (giấy chứng tử nếu có)',
    'handover:submit-legal': 'Gửi thẩm định pháp lý',
    'handover:release': 'Bắt đầu bàn giao',
    'handover:conversation': 'Trao đổi trong hồ sơ',
    'handover:timeline': 'Xem lịch sử hồ sơ',
    'handover:read-own': 'Xem hồ sơ của kho mình',
    'handover:halt': 'Dừng hồ sơ',
  }],
  ['Thẩm định', {
    'legal:cases:read': 'Xem hồ sơ được giao thẩm định',
    'legal:documents:download': 'Tải giấy tờ hồ sơ',
    'legal:signature:verify': 'Kiểm tra chữ ký số',
    'legal:approve': 'Duyệt hồ sơ',
    'legal:request-info': 'Yêu cầu bổ sung',
    'legal:reject': 'Từ chối hồ sơ',
    'legal:history:read': 'Xem lịch sử thẩm định',
  }],
  ['Nhận di sản', {
    'beneficiary:step-up': 'Xác thực OTP bổ sung',
    'beneficiary:inheritances:read': 'Xem tài sản được hưởng',
    'beneficiary:secret:decrypt': 'Xem bí mật tài sản được giao',
    'beneficiary:documents:download': 'Tải tài liệu được giao',
    'beneficiary:receipt:confirm': 'Xác nhận đã nhận',
  }],
]

export const roleDescription = (role, fallback) => ROLE_DESCRIPTIONS[role] ?? fallback ?? ''

/** Mã quyền của một vai trò → [{ title, items: [{ code, label }] }] theo thứ tự nhóm; mã lạ vào "Khác". */
export function groupCapabilities(capabilities) {
  const codes = new Set(capabilities ?? [])
  const groups = []
  for (const [title, labels] of GROUPS) {
    const items = Object.entries(labels).filter(([code]) => codes.has(code)).map(([code, label]) => ({ code, label }))
    items.forEach((i) => codes.delete(i.code))
    if (items.length) groups.push({ title, items })
  }
  if (codes.size) groups.push({ title: 'Khác', items: [...codes].map((code) => ({ code, label: code })) })
  return groups
}
