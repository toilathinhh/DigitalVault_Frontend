// Only invoked from the explicitly labelled demo panel. Other portals are untouched.
export async function loadOwnerScenario(api, demo, scenario) {
  demo.reset()
  if (scenario === 'empty') return
  const v = await api.createVault({ name: 'Di sản gia đình', description: 'Kho mẫu theo yêu cầu giảng viên; chỉ dữ liệu giả lập.' })
  const a = await api.createAsset(v.id, { name: 'Hồ sơ tài khoản gia đình', category: 'BankAccount', provider: 'Ngân hàng mô phỏng', maskedIdentifier: '•••• 4829', handoverInstructions: 'Liên hệ đơn vị cung cấp để làm thủ tục. Đây là tài sản mô phỏng.', secret: { confidentialContent: 'Nội dung giả lập để kiểm thử; không phải thông tin tài khoản thật.' }, vaultVersion: v.version })
  const ver = async () => (await api.vault(v.id)).version
  for (const kind of ['EXECUTOR', 'BENEFICIARY']) {
    const invitation = await api.invite(v.id, { kind, assetId: kind === 'BENEFICIARY' ? a.id : undefined, email: kind === 'EXECUTOR' ? 'executor@example.com' : 'beneficiary@example.com', version: await ver() })
    if (scenario !== 'pending') demo.respond(invitation.id, invitation.email, true)
  }
  await api.saveLife({ intervalDays: 7, graceDays: 3, version: await ver() })
  if (['pending', 'draft'].includes(scenario)) return
  await api.activateVault(v.id, await ver())
  if (scenario === 'active') return
  demo.advance(7 * 86400000)
  if (scenario === 'grace') return
  demo.advance(3 * 86400000)
  if (scenario === 'case') return
  const c = (await api.caseOptions()).items[0]
  demo.caseTransition(c.id, 'UNDER_REVIEW')
  if (scenario === 'rejected') { demo.caseTransition(c.id, 'REJECTED'); return }
  demo.caseTransition(c.id, 'APPROVED')
  if (scenario === 'approved') return
  demo.caseTransition(c.id, 'IN_HANDOVER')
  if (scenario === 'released') return
  demo.caseTransition(c.id, 'COMPLETED')
}
