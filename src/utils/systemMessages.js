// Presentation only. Match complete Backend templates; captured user content stays verbatim.
const TITLES = {
  'You were invited as an executor': 'Bạn được mời làm người thi hành',
  'Executor invitation accepted': 'Người thi hành đã chấp nhận lời mời',
  'Executor invitation declined': 'Người thi hành đã từ chối lời mời',
  'Executor invitation expired': 'Lời mời người thi hành đã hết hạn',
  'Vault has no executor': 'Kho chưa có người thi hành',
  'Inheritance access granted': 'Đã cấp quyền tiếp nhận di sản',
  'All beneficiaries confirmed receipt': 'Tất cả người thụ hưởng đã xác nhận tiếp nhận',
  'Handover case released': 'Đã mở quyền bàn giao',
  'Proof-of-Life check overdue': 'Đã đến hạn duy trì kết nối',
  'Urgent: DigitalVault Proof-of-Life overdue': 'Cần xác nhận duy trì kết nối',
  'Proof-of-Life check reminder': 'Nhắc duy trì kết nối',
  'DigitalVault Proof-of-Life check reminder': 'Nhắc duy trì kết nối',
  'New executor assignment': 'Nhiệm vụ người thi hành mới',
  'Executor assignment invitation': 'Lời mời làm người thi hành',
  'Executor assignment revoked': 'Đã thu hồi nhiệm vụ người thi hành',
  'Executor accepted assignment': 'Người thi hành đã nhận nhiệm vụ',
  'Executor declined assignment': 'Người thi hành đã từ chối nhiệm vụ',
  'Executor assignment expired': 'Lời mời người thi hành đã hết hạn',
  'No eligible executor available': 'Chưa có người thi hành đủ điều kiện',
  'Random executor assignment failed': 'Chưa thể phân công người thi hành tự động',
  'Executor assigned to vault': 'Đã phân công người thi hành cho kho',
  'Handover case reassigned': 'Đã phân công lại hồ sơ bàn giao',
  'Handover executor reassigned': 'Đã phân công lại người thi hành',
  'Handover case assigned for legal verification': 'Hồ sơ đã được phân công xác minh pháp lý',
  'Legal verification reassigned': 'Đã phân công lại việc xác minh pháp lý',
  'Handover case cancelled by administrator': 'Quản trị viên đã hủy hồ sơ bàn giao',
  'Handover case cancelled': 'Hồ sơ bàn giao đã bị hủy',
  'Inheritance access revoked': 'Quyền tiếp nhận đã bị thu hồi',
  'Handover completed': 'Đã hoàn tất bàn giao',
  'Handover case initiated': 'Đã khởi tạo hồ sơ bàn giao',
  'Handover case opened': 'Đã mở hồ sơ bàn giao',
  'Executor accepted handover case': 'Người thi hành đã nhận hồ sơ bàn giao',
  'Handover case awaiting acceptance': 'Hồ sơ đang chờ người thi hành phản hồi',
  'Handover case declined': 'Người thi hành đã từ chối hồ sơ',
  'Handover case requires executor reassignment': 'Hồ sơ cần phân công lại người thi hành',
  'New legal verification assigned': 'Nhiệm vụ xác minh pháp lý mới',
  'Handover case submitted for legal review': 'Hồ sơ đã được nộp để xác minh pháp lý',
  'Handover executor acceptance expired': 'Đã hết hạn phản hồi nhận hồ sơ',
  'Handover case halted by owner': 'Chủ sở hữu đã dừng hồ sơ bàn giao',
  'Handover case rejected': 'Hồ sơ bàn giao đã bị từ chối',
  'Additional information requested': 'Yêu cầu bổ sung thông tin',
  'Handover case approved': 'Hồ sơ bàn giao đã được phê duyệt',
  'Legal verifier assignment failed': 'Chưa thể phân công người xác minh pháp lý',
}
const ASSIGNMENT_TRIGGERS = new Map([
  ['AdminReassigned', 'quản trị viên phân công lại'],
  ['ExecutorDeclinedCase', 'người thi hành đã từ chối hồ sơ'],
  ['HandoverAcceptSlaExpired', 'hết hạn tiếp nhận hồ sơ'],
  ['ProofOfLifeTriggered', 'quá hạn duy trì kết nối'],
])
const MESSAGES = [
  [/^(.*) invited you to be the executor of the vault '(.+)'\. Open Invitations to answer before (\d{4}-\d{2}-\d{2})\.$/s, (_, name, vault, date) => `${name} đã mời bạn làm người thi hành cho kho '${vault}'. Mở Trung tâm lời mời để phản hồi trước ngày ${date}.`],
  [/^(.+) accepted your invitation and is now the executor of the vault '(.+)'\.$/s, (_, name, vault) => `${name} đã chấp nhận lời mời và hiện là người thi hành của kho '${vault}'.`],
  [/^(.+) declined your invitation to be the executor of the vault '(.+)'\. You can invite or choose another executor\.$/s, (_, name, vault) => `${name} đã từ chối lời mời làm người thi hành cho kho '${vault}'. Bạn có thể mời hoặc chọn người thi hành khác.`],
  [/^Your invitation to (.+) to be the executor of the vault '(.+)' expired without an answer\. You can invite someone again\.$/s, (_, email, vault) => `Lời mời ${email} làm người thi hành cho kho '${vault}' đã hết hạn mà chưa có phản hồi. Bạn có thể gửi lời mời mới.`],
  [/^Inheritance access has been granted for vault '(.+)' \(case (.+)\)\. Please complete step-up verification to access your allocated assets\.$/s, (_, vault, code) => `Đã cấp quyền tiếp nhận di sản cho kho '${vault}' (hồ sơ ${code}). Vui lòng hoàn tất xác thực bổ sung để truy cập tài sản được phân bổ.`],
  [/^All beneficiaries have confirmed receipt for handover case (.+)\. You can complete the handover when you consider it done\.$/s, (_, code) => `Tất cả người thụ hưởng đã xác nhận tiếp nhận trong hồ sơ ${code}. Bạn có thể hoàn tất bàn giao khi đã sẵn sàng.`],
  [/^Handover case (.+) has been completed and the vault is now closed\.$/s, (_, code) => `Hồ sơ ${code} đã hoàn tất bàn giao. Kho đã được đóng.`],
  [/^Handover case (.+) for vault '(.+)' has been released to beneficiaries( by the executor)?\.$/s, (_, code, vault, executor) => `${executor ? 'Người thi hành đã mở' : 'Đã mở'} quyền tiếp nhận cho người thụ hưởng trong hồ sơ ${code} của kho '${vault}'.`],
  [/^Executor has initiated handover case (.+) for your vault '(.+)'\. If you are safe and this handover should not proceed, please log in immediately and halt the case\.$/s, (_, code, vault) => `Người thi hành đã khởi tạo hồ sơ ${code} cho kho '${vault}'. Nếu bạn vẫn an toàn và không muốn tiếp tục bàn giao, hãy đăng nhập và dừng hồ sơ ngay.`],
  [/^Handover case (.+) for vault '(.+)' has been legally approved and (may be released by the executor after the cooling-off period|is ready for executor release)\.$/s, (_, code, vault, release) => `Hồ sơ ${code} của kho '${vault}' đã được phê duyệt pháp lý. ${release.startsWith('may') ? 'Người thi hành có thể mở bàn giao sau thời gian chờ.' : 'Người thi hành có thể mở bàn giao.'}`],
  [/^The (previous )?executor declined handover case (.+) for vault '(.+)'(?:\. A replacement executor has been assigned|, and no eligible replacement executor is currently available)\.$/s, (_, previous, code, vault) => `Người thi hành đã từ chối hồ sơ ${code} của kho '${vault}'. ${previous ? 'Đã phân công người thay thế.' : 'Hiện chưa có người thay thế đủ điều kiện.'}`],
  [/^Automatic executor assignment for vault '(.+)' \(([^)]+)\) found no eligible candidates\. Please nominate an executor or contact support\.$/s, (_, vault, trigger) => `Chưa tìm thấy người thi hành đủ điều kiện để tự động phân công cho kho '${vault}' (${ASSIGNMENT_TRIGGERS.get(trigger) || trigger}). Vui lòng chỉ định người thi hành hoặc liên hệ hỗ trợ.`],
  [/^No eligible executor was found for vault #(\d+) \(([^)]+)\)\. Manual admin intervention is required\.$/, (_, id, trigger) => `Chưa tìm được người thi hành đủ điều kiện cho kho #${id} (${ASSIGNMENT_TRIGGERS.get(trigger) || trigger}). Cần quản trị viên xử lý.`],
  [/^Legal review requested additional information for handover case (.+) \(vault '(.+)'\): (.*)$/s, (_, code, name, comment) => `Cần bổ sung thông tin xác minh pháp lý cho hồ sơ ${code} (kho '${name}'): ${comment}`],
  [/^Handover case (.+) for vault '(.+)' was rejected by legal review\. Reason: (.*)$/s, (_, code, name, comment) => `Xác minh pháp lý đã từ chối hồ sơ ${code} của kho '${name}'. Lý do: ${comment}`],
  [/^Handover case (.+) for vault '(.+)' was rejected by legal review and your vault has been restored to Active status\.$/s, (_, code, name) => `Xác minh pháp lý đã từ chối hồ sơ ${code} của kho '${name}'; kho đã được khôi phục trạng thái hoạt động.`],
  [/^The assigned executor has accepted handover case (.+) for vault '(.+)'\.$/s, (_, code, name) => `Người thi hành được phân công đã nhận hồ sơ ${code} của kho '${name}'.`],
  [/^The (executor|legal verifier) sent a new message( with an attachment)? on handover case (.+)\.$/s, (_, role, attachment, code) => `${role === 'executor' ? 'Người thi hành' : 'Người xác minh pháp lý'} đã gửi tin nhắn mới${attachment ? ' có tệp đính kèm' : ''} trong hồ sơ ${code}.`],
  [/^Your proof-of-life check was due on (\d{4}-\d{2}-\d{2})\. Please confirm within (\d+) day\(s\) to avoid initiating vault handover\.$/, (_, date, days) => `Lịch duy trì kết nối đã đến hạn ngày ${date}. Vui lòng xác nhận trong ${days} ngày để tránh mở quy trình bàn giao kho.`],
  [/^Your DigitalVault proof-of-life check is due on (\d{4}-\d{2}-\d{2})\. Please log in and confirm\.$/, (_, date) => `Lịch duy trì kết nối của bạn đến hạn ngày ${date}. Vui lòng đăng nhập và xác nhận.`],
  [/^You have been nominated as executor for vault '(.+)'\. Please accept or decline by (\d{4}-\d{2}-\d{2})\.$/s, (_, name, date) => `Bạn được đề cử làm người thi hành cho kho '${name}'. Vui lòng nhận hoặc từ chối trước ngày ${date}.`],
  [/^Your executor assignment for vault '(.+)' has been revoked by the vault owner\.$/s, (_, name) => `Chủ kho đã thu hồi nhiệm vụ người thi hành của bạn cho kho '${name}'.`],
  [/^Your executor has accepted the assignment for vault '(.+)'\.$/s, (_, name) => `Người thi hành đã nhận nhiệm vụ cho kho '${name}'.`],
  [/^(You revoked the executor of|The executor declined the assignment for|The pending executor assignment for) vault '(.+)'( expired without a response)?\.( The vault has no executor now: invite a person by email or choose another executor\. If you do nothing, an executor is only picked automatically once a handover case is opened\.| The system will assign a replacement executor for this vault\.)?$/s, (_, action, vault, expired, next) => {
    const notice = expired ? `Lời mời người thi hành cho kho '${vault}' đã hết hạn mà chưa có phản hồi.` : action.startsWith('You') ? `Bạn đã thu hồi chỉ định người thi hành cho kho '${vault}'.` : `Người thi hành đã từ chối nhiệm vụ cho kho '${vault}'.`
    if (!next) return notice
    return `${notice} ${next.includes('replacement') ? 'Hệ thống sẽ phân công người thi hành thay thế cho kho này.' : 'Kho hiện chưa có người thi hành. Bạn có thể mời qua email hoặc chọn người khác. Nếu bạn không thao tác, hệ thống chỉ tự động chọn khi hồ sơ bàn giao được mở.'}`
  }],
  [/^You have been assigned as executor for vault '(.+)'\. Please respond by (\d{4}-\d{2}-\d{2})\.$/s, (_, name, date) => `Bạn được phân công làm người thi hành cho kho '${name}'. Vui lòng phản hồi trước ngày ${date}.`],
  [/^An executor has been assigned to your vault '(.+)' and is awaiting acceptance\.$/s, (_, name) => `Đã phân công người thi hành cho kho '${name}' của bạn và đang chờ phản hồi.`],
  [/^You have been assigned by an administrator as executor for vault '(.+)'\. Please review and respond by (\d{4}-\d{2}-\d{2})\.$/s, (_, name, date) => `Quản trị viên đã phân công bạn làm người thi hành cho kho '${name}'. Vui lòng xem xét và phản hồi trước ngày ${date}.`],
  [/^Your assignment for handover case (.+) \(vault '(.+)'\) was reassigned by an administrator\.$/s, (_, code, name) => `Quản trị viên đã phân công lại nhiệm vụ của bạn trong hồ sơ ${code} (kho '${name}').`],
  [/^An administrator reassigned the executor for handover case (.+) on vault '(.+)'\.$/s, (_, code, name) => `Quản trị viên đã phân công lại người thi hành cho hồ sơ ${code} của kho '${name}'.`],
  [/^Handover case (.+) for vault '(.+)' has been reassigned to you for legal verification\.$/s, (_, code, name) => `Hồ sơ ${code} của kho '${name}' đã được phân công lại cho bạn xác minh pháp lý.`],
  [/^Your legal verification assignment for handover case (.+) has been reassigned by an administrator\.$/s, (_, code) => `Quản trị viên đã phân công lại việc xác minh pháp lý hồ sơ ${code} của bạn.`],
  [/^Handover case (.+) for vault '(.+)' was cancelled by an administrator\.$/s, (_, code, name) => `Quản trị viên đã hủy hồ sơ ${code} của kho '${name}'.`],
  [/^Access grants under handover case (.+) for vault '(.+)' were cancelled by an administrator\.$/s, (_, code, name) => `Quản trị viên đã thu hồi quyền tiếp nhận trong hồ sơ ${code} của kho '${name}'.`],
  [/^Handover case (.+) for vault '(.+)' was halted by the vault owner( and no longer requires legal review)?\.$/s, (_, code, name, legal) => `Chủ kho đã dừng hồ sơ ${code} của kho '${name}'${legal ? '; không còn cần xác minh pháp lý' : ''}.`],
  [/^Handover case (.+) is open for vault '(.+)'\. Please upload the death certificate and supporting documents\.$/s, (_, code, name) => `Đã mở hồ sơ ${code} cho kho '${name}'. Vui lòng tải giấy chứng tử và tài liệu hỗ trợ.`],
  [/^Handover case (.+) for vault '(.+)' has been (assigned|reassigned) to you\. Please respond by (\d{4}-\d{2}-\d{2})\.$/s, (_, code, name, action, date) => `Bạn được ${action === 'reassigned' ? 'phân công lại' : 'phân công'} hồ sơ ${code} của kho '${name}'. Vui lòng phản hồi trước ngày ${date}.`],
  [/^Handover case (.+) for vault '(.+)' has been submitted for legal verification\.$/s, (_, code, name) => `Hồ sơ ${code} của kho '${name}' đã được nộp để xác minh pháp lý.`],
  [/^Handover case (.+) for vault '(.+)' has been assigned to you for legal verification \(Round (\d+)\)\.$/s, (_, code, name, round) => `Bạn được phân công xác minh pháp lý hồ sơ ${code} của kho '${name}' (vòng ${round}).`],
  [/^All beneficiaries have confirmed receipt for handover case (.+)\. The vault is now closed\.$/s, (_, code) => `Tất cả người thụ hưởng đã xác nhận tiếp nhận trong hồ sơ ${code}. Kho đã được đóng.`],
  [/^The previous executor did not respond to handover case (.+) within the acceptance window\. A replacement executor has been assigned\.$/s, (_, code) => `Người thi hành trước chưa phản hồi hồ sơ ${code} trong thời hạn nhận việc. Đã phân công người thay thế.`],
  [/^The executor did not respond to handover case (.+) within the acceptance window, and no eligible replacement executor is currently available\.$/s, (_, code) => `Người thi hành chưa phản hồi hồ sơ ${code} trong thời hạn nhận việc; hiện chưa có người thay thế đủ điều kiện.`],
  [/^Executor declined handover case (.+) \(#(\d+)\) and no eligible replacement was found\.$/s, (_, code, id) => `Người thi hành đã từ chối hồ sơ ${code} (#${id}); chưa tìm được người thay thế đủ điều kiện.`],
  [/^Handover case (.+) \(#(\d+)\) timed out waiting for executor acceptance and no eligible replacement was found\.$/s, (_, code, id) => `Hồ sơ ${code} (#${id}) đã hết hạn chờ nhận việc; chưa tìm được người thay thế đủ điều kiện.`],
  [/^No eligible legal verifier was found for handover case #(\d+)\. Manual admin intervention is required\.$/, (_, id) => `Chưa tìm được người xác minh pháp lý đủ điều kiện cho hồ sơ #${id}. Cần quản trị viên xử lý.`],
  [/^A handover case \((.+)\) was opened for your vault '(.+)' because your proof-of-life grace period expired\. If you are safe, please log in and halt the case immediately\.$/s, (_, code, name) => `Hồ sơ ${code} đã được mở cho kho '${name}' vì hết thời gian chờ xác nhận kết nối. Nếu bạn vẫn an toàn, vui lòng đăng nhập và dừng hồ sơ ngay.`],
  [/^Handover case (.+) has been opened for vault '(.+)' due to proof-of-life expiration\. Please accept or decline before (\d{4}-\d{2}-\d{2})\.$/s, (_, code, name, date) => `Hồ sơ ${code} đã mở cho kho '${name}' vì hết thời gian chờ xác nhận kết nối. Vui lòng nhận hoặc từ chối trước ngày ${date}.`],
]
const vietnamese = text => /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(text)
export function notificationPresentation(item) {
  const title = item.title || '', message = item.message || ''
  let translatedTitle = Object.hasOwn(TITLES, title) ? TITLES[title] : undefined
  const newMessage = title.match(/^New message on case (.+)$/s)
  if (newMessage) translatedTitle = `Tin nhắn mới trong hồ sơ ${newMessage[1]}`
  let translatedMessage
  for (const [pattern, translate] of MESSAGES) { const match = message.match(pattern); if (match) { translatedMessage = translate(...match); break } }
  return { title: translatedTitle || title, message: translatedMessage || message, untranslated: (!translatedTitle && !vietnamese(title)) || (Boolean(message) && !translatedMessage && (Boolean(translatedTitle) || !vietnamese(message))) }
}

// Ghi chú do Backend tự ghi trong lịch sử hồ sơ. Câu do người dùng tự gõ giữ nguyên.
const CASE_REASONS = {
  'Handover case opened by assigned executor.': 'Người thi hành được phân công đã mở hồ sơ bàn giao.',
}
export const caseReasonText = (reason) => (Object.hasOwn(CASE_REASONS, reason) ? CASE_REASONS[reason] : reason)
