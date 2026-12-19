import { caseReasonText, notificationPresentation } from './systemMessages'
it('translates old connection notifications using only the dates supplied in the message', () => {
  const result = notificationPresentation({ type: 'ProofOfLifeWarning', title: 'Proof-of-Life check overdue', message: 'Your proof-of-life check was due on 2026-12-09. Please confirm within 7 day(s) to avoid initiating vault handover.' })
  expect(result.title).toBe('Đã đến hạn duy trì kết nối')
  expect(result.message).toContain('2026-12-09')
  expect(result.message).toContain('7 ngày')
  expect(result.untranslated).toBe(false)
})
it('preserves user-entered vault names verbatim instead of translating English fragments', () => {
  const name = "My handover case 'Summer'"
  const result = notificationPresentation({ title: 'Executor accepted assignment', message: `Your executor has accepted the assignment for vault '${name}'.` })
  expect(result.message).toBe(`Người thi hành đã nhận nhiệm vụ cho kho '${name}'.`)
})
it('does not translate unknown messages or user content based on type alone', () => {
  const input = { type: 'ProofOfLifeReminder', title: 'My original title', message: 'This is my own note: hello world.' }
  expect(notificationPresentation(input)).toMatchObject({ title: input.title, message: input.message, untranslated: true })
})

it.each([
  ['Executor invitation declined', "Nguyễn An declined your invitation to be the executor of the vault 'Family's Vault'. You can invite or choose another executor.", 'Người thi hành đã từ chối lời mời', "Nguyễn An đã từ chối lời mời làm người thi hành cho kho 'Family's Vault'. Bạn có thể mời hoặc chọn người thi hành khác."],
  ['Vault has no executor', "You revoked the executor of vault 'Kho A'. The vault has no executor now: invite a person by email or choose another executor. If you do nothing, an executor is only picked automatically once a handover case is opened.", 'Kho chưa có người thi hành', "Bạn đã thu hồi chỉ định người thi hành cho kho 'Kho A'. Kho hiện chưa có người thi hành. Bạn có thể mời qua email hoặc chọn người khác. Nếu bạn không thao tác, hệ thống chỉ tự động chọn khi hồ sơ bàn giao được mở."],
  ['Inheritance access granted', "Inheritance access has been granted for vault 'Kho A' (case HS-019). Please complete step-up verification to access your allocated assets.", 'Đã cấp quyền tiếp nhận di sản', "Đã cấp quyền tiếp nhận di sản cho kho 'Kho A' (hồ sơ HS-019). Vui lòng hoàn tất xác thực bổ sung để truy cập tài sản được phân bổ."],
])('translates the Backend title and full template for %s', (title, message, translatedTitle, translatedMessage) => {
  expect(notificationPresentation({ title, message })).toEqual({
    title: translatedTitle, message: translatedMessage, untranslated: false,
  })
})

it('translates legal review wrappers while keeping the comment and vault name untouched', () => {
  const result = notificationPresentation({ type: 'LegalAdditionalInfoRequested', title: 'Additional information requested', message: "Legal review requested additional information for handover case DV-1 (vault 'Kho nhà'): Keep signed copy" })
  expect(result.message).toBe("Cần bổ sung thông tin xác minh pháp lý cho hồ sơ DV-1 (kho 'Kho nhà'): Keep signed copy")
  expect(result.untranslated).toBe(false)
})

it('flags an unknown English template even when its captured vault name contains Vietnamese', () => {
  expect(notificationPresentation({ title: 'Additional information requested', message: "A future system template refers to vault 'Kho nhà'." }).untranslated).toBe(true)
})

it.each(['executor', 'legal verifier'])('translates system conversation notices from %s without reading the actual message', role => {
  const result = notificationPresentation({ type: 'HandoverMessageReceived', title: 'New message on case DV-1', message: `The ${role} sent a new message with an attachment on handover case DV-1.` })
  expect(result.message).toContain('đính kèm')
  expect(result.untranslated).toBe(false)
})

describe('Ghi chú lịch sử hồ sơ', () => {
  it('caseReasonText_BackendSentence_Translated_UserTextKept', () => {
    expect(caseReasonText('Handover case opened by assigned executor.')).toBe('Người thi hành được phân công đã mở hồ sơ bàn giao.')
    expect(caseReasonText('Hủy hồ sơ nháp.')).toBe('Hủy hồ sơ nháp.')
    expect(caseReasonText(null)).toBeNull()
  })
})
