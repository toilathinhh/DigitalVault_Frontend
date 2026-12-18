// BE không cho Người thụ hưởng gọi API dòng thời gian → FE tự dựng các mốc từ quyền thừa hưởng (status, grantedAt, receivedAt).

/**
 * Trạng thái hồ sơ nhìn từ phía người thụ hưởng. Có quyền thừa hưởng nghĩa là hồ sơ đã mở bàn giao.
 * Không suy ra "Completed": người thụ hưởng nhận đủ phần mình không có nghĩa người thi hành đã hoàn tất hồ sơ.
 */
export const beneficiaryCaseStatus = (grants = []) => (grants.length ? 'In_Progress' : null)

/** Các mốc mới nhất trước: mở khóa quyền tiếp nhận, rồi từng lần xác nhận đã nhận. */
export function beneficiaryTimeline(grants = []) {
  const events = []
  const opened = grants.map((g) => g.grantedAt).filter(Boolean).sort()[0]
  if (opened) events.push({ action: 'ReleaseGrants', title: 'Mở khóa quyền tiếp nhận', occurredAt: opened })
  for (const g of grants) {
    if (!g.receivedAt) continue
    events.push({
      action: `ReceiptConfirmed-${g.grantId}`,
      title: g.assetName ? `Bạn đã xác nhận nhận "${g.assetName}"` : 'Bạn đã xác nhận nhận tài sản',
      occurredAt: g.receivedAt,
    })
  }
  return events.sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
}
