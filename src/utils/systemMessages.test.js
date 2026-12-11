import { notificationPresentation } from './systemMessages'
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
