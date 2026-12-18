import { describe, expect, it } from 'vitest'
import { beneficiaryCaseStatus, beneficiaryTimeline } from './beneficiaryTimeline'

const grant = (grantId, extra = {}) => ({ grantId, assetName: `Tài sản ${grantId}`, grantedAt: '2026-12-10T08:00:00Z', receivedAt: null, ...extra })

describe('Tiến trình phía người thụ hưởng (BE không cho gọi timeline)', () => {
  it('beneficiaryTimeline_OpenedOnce_ThenEachReceiptNewestFirst', () => {
    const events = beneficiaryTimeline([
      grant(1, { receivedAt: '2026-12-11T09:00:00Z' }),
      grant(2, { grantedAt: '2026-12-10T07:00:00Z', receivedAt: '2026-12-12T10:00:00Z' }),
    ])
    expect(events.map((e) => e.title)).toEqual([
      'Bạn đã xác nhận nhận "Tài sản 2"',
      'Bạn đã xác nhận nhận "Tài sản 1"',
      'Mở khóa quyền tiếp nhận',
    ])
    expect(events.at(-1).occurredAt).toBe('2026-12-10T07:00:00Z')
  })

  it('beneficiaryCaseStatus_AllReceived_StillNotCompleted', () => {
    expect(beneficiaryCaseStatus([grant(1, { receivedAt: '2026-12-11T09:00:00Z' })])).toBe('In_Progress')
    expect(beneficiaryCaseStatus([])).toBeNull()
    expect(beneficiaryTimeline([])).toEqual([])
  })
})
