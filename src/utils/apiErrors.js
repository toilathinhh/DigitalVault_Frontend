// Dịch lỗi API sang tiếng Việt ở một chỗ.
const DEFAULT_BY_STATUS = {
  0: 'Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.',
  400: 'Dữ liệu gửi lên chưa hợp lệ.',
  401: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  403: 'Bạn không có quyền thực hiện thao tác này.',
  404: 'Không tìm thấy dữ liệu yêu cầu.',
  409: 'Dữ liệu đã thay đổi hoặc bị trùng. Vui lòng tải lại và thử lại.',
  413: 'Tệp tải lên quá lớn.',
  422: 'Dữ liệu chưa đáp ứng điều kiện nghiệp vụ.',
  428: 'Cần xác thực bổ sung trước khi tiếp tục.',
  429: 'Bạn thao tác quá nhanh. Vui lòng chờ khoảng 1 phút rồi thử lại.',
  500: 'Máy chủ đang gặp sự cố. Vui lòng thử lại sau ít phút.',
  503: 'Dịch vụ tạm thời không khả dụng. Vui lòng thử lại sau.',
}

// Mã lỗi (`code`) BE trả trong ProblemResponse — theo bảng mã trong swagger /api/v1 (tag Auth, Me).
// VALIDATION_FAILED không có ở đây: dùng câu lỗi từng trường (errors) cho cụ thể hơn.
const BY_CODE = {
  INVALID_CREDENTIALS: 'Email hoặc mật khẩu không đúng.',
  ACCOUNT_LOCKED_OUT: 'Tài khoản tạm bị khóa do đăng nhập sai nhiều lần. Vui lòng thử lại sau hoặc đặt lại mật khẩu.',
  ACCOUNT_DISABLED: 'Tài khoản đã bị vô hiệu hóa. Vui lòng liên hệ quản trị viên.',
  EMAIL_NOT_VERIFIED: 'Email chưa được xác nhận. Vui lòng nhập mã xác nhận đã gửi tới email.',
  EMAIL_ALREADY_EXISTS: 'Email này đã được sử dụng.',
  DUPLICATE_DATA: 'Dữ liệu này đã tồn tại.',
  INVALID_TWO_FACTOR_CODE: 'Mã xác thực không đúng hoặc đã hết hạn.',
  INVALID_OTP: 'Mã xác nhận không đúng hoặc đã hết hạn.',
  INVALID_REFRESH_TOKEN: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  REFRESH_TOKEN_REUSED: 'Phiên đăng nhập không còn hợp lệ. Vui lòng đăng nhập lại.',
  UNAUTHENTICATED: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  // Mã chung cho các API nghiệp vụ (Executor, hồ sơ bàn giao, giấy tờ).
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
  NOT_FOUND: 'Không tìm thấy dữ liệu yêu cầu. Có thể đã bị xóa hoặc không còn thuộc quyền của bạn.',
  PAYLOAD_TOO_LARGE: 'Tệp tải lên quá lớn. Vui lòng chọn tệp nhỏ hơn.',
  EVIDENCE_REQUIRED: 'Hồ sơ cần ít nhất một tệp chứng cứ.',
  // Lời mời người thi hành.
  EXECUTOR_ALREADY_ASSIGNED: 'Kho đã có người thi hành, hoặc đang chờ người được chọn trả lời. Hãy gỡ trước khi mời người khác.',
  INVITATION_COOLDOWN: 'Bạn vừa gửi lời mời tới email này. Vui lòng chờ 60 giây rồi gửi lại.',
  INVITATION_EXPIRED: 'Lời mời đã hết hạn.',
  INVITATION_INVALID_STATE: 'Lời mời đã được trả lời hoặc đã bị thu hồi.',
  INVITATION_DAILY_LIMIT: 'Bạn đã gửi đủ 20 lời mời trong 24 giờ. Vui lòng thử lại sau.',
  CANNOT_INVITE_SELF: 'Bạn không thể mời chính mình.',
  EXECUTOR_NOT_ELIGIBLE: 'Người này không thể làm người thi hành của kho (đang là người thụ hưởng, quản trị hoặc thẩm định).',
  VAULT_INVALID_STATE: 'Kho đang ở trạng thái không cho phép thao tác này.',
  VAULT_CLOSED: 'Kho đã đóng.',
  // Gói dịch vụ & thanh toán VNPay.
  PLAN_NOT_PURCHASABLE: 'Gói này không thanh toán được (ví dụ gói miễn phí hoặc đã ngừng bán).',
  INVALID_PAYMENT_SIGNATURE: 'Không xác minh được kết quả thanh toán (chữ ký không hợp lệ). Nếu đã bị trừ tiền, vui lòng liên hệ hỗ trợ kèm mã giao dịch.',
  INVALID_PAYMENT_AMOUNT: 'Số tiền thanh toán không khớp với giao dịch. Vui lòng liên hệ hỗ trợ kèm mã giao dịch.',
  PAYMENT_NOT_CONFIGURED: 'Hệ thống thanh toán chưa được cấu hình. Vui lòng thử lại sau hoặc liên hệ quản trị viên.',
  // Quản trị người dùng.
  CANNOT_REMOVE_OWN_ADMIN_ROLE: 'Bạn không thể tự gỡ vai trò quản trị của chính mình.',
  USER_NOT_ACTIVE: 'Tài khoản chưa hoạt động nên không gửi được mã đặt mật khẩu.',
  CANNOT_DELETE_SELF: 'Bạn không thể tự xóa tài khoản của chính mình.',
  CANNOT_LOCK_SELF: 'Bạn không thể tự khóa tài khoản của mình.',
  INVALID_PROFESSIONAL_ROLE: 'Chỉ người thi hành hoặc người thẩm định mới có hồ sơ chuyên môn.',
  // Bắt đầu bàn giao & trao đổi trong hồ sơ.
  HANDOVER_INVALID_STATE: 'Hồ sơ không còn ở trạng thái cho phép thao tác này. Vui lòng tải lại trang.',
  COOLING_OFF_ACTIVE: 'Hồ sơ đang trong thời gian chờ sau khi duyệt. Vui lòng thử bắt đầu bàn giao sau.',
  CANNOT_RELEASE: 'Chưa thể bắt đầu bàn giao do hồ sơ chưa đủ điều kiện. Vui lòng kiểm tra tài sản và người thụ hưởng.',
  CONVERSATION_READ_ONLY: 'Hồ sơ đã đóng trao đổi nên không gửi thêm tin nhắn được.',
  UNSUPPORTED_FILE_TYPE: 'Định dạng tệp không được hỗ trợ. Vui lòng chọn tệp PDF hoặc ảnh.',
  INVALID_GOOGLE_TOKEN: 'Đăng nhập Google không thành công. Vui lòng thử lại.',
  GOOGLE_ACCOUNT_MISMATCH: 'Tài khoản Google này không khớp với tài khoản đã liên kết. Vui lòng chọn đúng tài khoản Google.',
  GOOGLE_UNAVAILABLE: 'Dịch vụ Google đang tạm lỗi. Vui lòng thử lại sau ít phút.',
  GOOGLE_LOGIN_NOT_CONFIGURED: 'Đăng nhập bằng Google hiện chưa được bật. Vui lòng dùng email và mật khẩu.',
  RATE_LIMITED: 'Bạn thao tác quá nhanh. Vui lòng chờ khoảng 1 phút rồi thử lại.',
  DATA_STORE_ERROR: 'Máy chủ đang gặp sự cố. Vui lòng thử lại sau ít phút.',
  // Mã lỗi phân bổ người thụ hưởng & bảo mật bước hai (theo swagger /api/v1).
  ALLOCATION_EXCEEDS_100: 'Tổng tỷ lệ phân bổ cho tài sản này không được vượt quá 100%.',
  CANNOT_ALLOCATE_TO_SELF: 'Bạn không thể tự chỉ định chính mình làm người thụ hưởng.',
  BENEFICIARY_NOT_ELIGIBLE: 'Email này chưa có tài khoản hoạt động hoặc không đủ điều kiện làm người thụ hưởng.',
  DUPLICATE_BENEFICIARY: 'Người thụ hưởng này đã được phân bổ cho tài sản này rồi.',
  VAULT_NOT_EDITABLE: 'Kho lưu trữ hiện không ở trạng thái cho phép chỉnh sửa phân bổ.',
  HANDOVER_IN_PROGRESS: 'Đang có hồ sơ bàn giao mở. Thao tác này chưa thể thực hiện.',
  VAULT_HAS_NO_ASSETS: 'Kho lưu trữ hiện chưa có tài sản hoạt động nào để phân bổ.',
  CONCURRENCY_CONFLICT: 'Dữ liệu vừa được cập nhật ở nơi khác. Vui lòng tải lại và thử lại.',
  STEP_UP_REQUIRED: 'Phiên xác thực bổ sung chưa kích hoạt hoặc đã hết hạn. Vui lòng xác thực OTP để tiếp tục.',
  RECEIPT_ALREADY_CONFIRMED: 'Tài sản này đã được xác nhận nhận bàn giao trước đó.',
  GRANT_NOT_ACCESSIBLE: 'Tài sản này chưa đến giai đoạn bàn giao hoặc bạn không có quyền tiếp cận.',
}

// Một số câu BE trả bằng tiếng Anh → câu tiếng Việt dễ hiểu.
const KNOWN_MESSAGES = [
  [/role must be executor, legalverifier, or admin/i, 'Chỉ tạo được tài khoản Người thi hành, Người thẩm định hoặc Quản trị viên.'],
  [/invalid (email or password|credentials)/i, 'Email hoặc mật khẩu không đúng.'],
  [/email.*(already|exists|taken|in use|registered)/i, 'Email này đã được sử dụng.'],
  [/email.*not.*(verified|confirmed)|unverified/i, 'Email chưa được xác nhận. Vui lòng nhập mã xác nhận đã gửi tới email.'],
  [/password must be (\d+)-(\d+) characters/i, (m) => `Mật khẩu phải dài từ ${m[1]} đến ${m[2]} ký tự.`],
  [/password must contain at least one letter and one digit/i, 'Mật khẩu phải có ít nhất một chữ cái và một chữ số.'],
  [/'?full ?name'? must not be empty/i, 'Vui lòng nhập họ tên.'],
  [/must be a valid email/i, 'Email không hợp lệ.'],
  [/(invalid|incorrect|wrong).*(code|otp)|(code|otp).*(invalid|incorrect)/i, 'Mã xác thực không đúng hoặc đã hết hạn.'],
  [/(code|otp|challenge).*expired|expired.*(code|otp|challenge)/i, 'Mã xác thực đã hết hạn. Vui lòng gửi lại mã.'],
  [/locked/i, 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.'],
  [/disabled/i, 'Tài khoản đã bị vô hiệu hóa.'],
  [/CANNOT_ALLOCATE_TO_SELF/i, 'Bạn không thể tự chỉ định chính mình làm người thụ hưởng.'],
  [/ALLOCATION_EXCEEDS_100/i, 'Tổng tỷ lệ phân bổ cho tài sản này không được vượt quá 100%.'],
  [/BENEFICIARY_NOT_ELIGIBLE/i, 'Email này chưa có tài khoản hoạt động hoặc không đủ điều kiện làm người thụ hưởng.'],
  [/DUPLICATE_BENEFICIARY/i, 'Người thụ hưởng này đã được phân bổ cho tài sản này rồi.'],
  [/STEP_UP_REQUIRED/i, 'Vui lòng xác thực mã OTP để tiếp tục.'],
]

function hasVietnamese(text) {
  return /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(text)
}

/** Dịch một câu lỗi đơn (vd lỗi từng trường của BE); không nhận ra thì trả ''. */
export function translateMessage(raw) {
  const text = (raw ?? '').trim()
  if (!text) return ''
  for (const [re, out] of KNOWN_MESSAGES) {
    const m = text.match(re)
    if (m) return typeof out === 'function' ? out(m) : out
  }
  return hasVietnamese(text) ? text : ''
}

/**
 * Thứ tự: thông báo riêng theo `code` → bảng `code` của BE → thông báo riêng theo status → câu đã biết → mặc định theo status.
 * `code` đứng trước status vì cùng một status có nhiều nghĩa (vd 401 khi đăng nhập: sai mật khẩu / bị khóa / chưa xác nhận email).
 * @param {{status?: number, code?: string, message?: string}} error ApiError đã chuẩn hóa
 * @param {Record<number|string,string>} overrides thông báo riêng theo status hoặc theo code
 */
export function translateApiError(error, overrides = {}) {
  if (typeof error?.ownerMessage === 'string') return error.ownerMessage
  const status = typeof error?.status === 'number' ? error.status : 0
  const code = error?.code || ''
  if (code && overrides[code]) return overrides[code]
  if (code && BY_CODE[code]) return BY_CODE[code]
  if (overrides[status]) return overrides[status]
  const raw = (error?.message ?? '').trim()
  const known = translateMessage(raw)
  if (known) return known
  return DEFAULT_BY_STATUS[status] ?? 'Đã có lỗi xảy ra. Vui lòng thử lại.'
}

/** Lỗi theo trường của BE ({ newPassword: ['...'] }) → { newPassword: 'câu tiếng Việt' }. */
export function translateFieldErrors(error) {
  const out = {}
  for (const [field, messages] of Object.entries(error?.fieldErrors ?? {})) {
    const first = [messages].flat().find((m) => typeof m === 'string')
    const key = field.charAt(0).toLowerCase() + field.slice(1)
    if (first) out[key] = translateMessage(first) || DEFAULT_BY_STATUS[400]
  }
  return out
}
