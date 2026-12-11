import { formatDateTime } from '../../utils/formatters'

const STAGES = [
  { key: 'Activated', label: '1. Kích hoạt hồ sơ' },
  { key: 'PendingVerification', label: '2. Thẩm định pháp lý' },
  { key: 'Approved', label: '3. Phê duyệt mở khóa' },
  { key: 'InProgress', label: '4. Bàn giao & hoàn tất' },
]

const ACTION_LABELS = Object.freeze({
  Created: 'Kích hoạt quy trình bàn giao',
  OpenPendingExecutor: 'Mở hồ sơ bàn giao cho Người thi hành',
  Accepted: 'Người thi hành tiếp nhận hồ sơ',
  DocumentUploaded: 'Tải lên tài liệu chứng minh pháp lý',
  Submitted: 'Nộp hồ sơ thẩm định pháp lý',
  RequestInfo: 'Yêu cầu bổ sung hồ sơ pháp lý',
  LegalApproved: 'Phê duyệt mở khóa kho di sản',
  Approved: 'Phê duyệt mở khóa kho di sản',
  ReleaseGrants: 'Mở khóa quyền tiếp nhận cho người thụ hưởng',
  ReceiptConfirmed: 'Người thụ hưởng xác nhận biên nhận',
  Completed: 'Hoàn tất bàn giao toàn bộ hồ sơ',
  CompleteHandover: 'Hoàn tất bàn giao toàn bộ hồ sơ',
  Rejected: 'Từ chối hồ sơ bàn giao',
})

function resolveStageIndex(handoverStatus) {
  if (handoverStatus === 'Completed') return 4
  if (handoverStatus === 'InProgress' || handoverStatus === 'In_Progress' || handoverStatus === 'Released') return 3
  if (handoverStatus === 'Approved') return 2
  if (handoverStatus === 'PendingVerification' || handoverStatus === 'Pending_Legal' || handoverStatus === 'UnderHandover') return 1
  return handoverStatus === 'Draft' || handoverStatus === 'Pending_Executor' ? 0 : -1
}

function normalizeEvent(item, idx) {
  const title = item.title || ACTION_LABELS[item.action] || item.action || `Cập nhật #${idx + 1}`
  const at = item.at || item.occurredAt || null
  const actor = item.actor || item.actorName || (item.actorRole === 'System' ? 'Hệ thống' : item.actorRole || '')
  const note = item.note ?? item.reason ?? ''
  return {
    key: item.historyId ?? `${item.stage || item.action || 'evt'}-${idx}`,
    title,
    at,
    actor,
    note,
  }
}

/** Thanh 4 chặng tiến trình bàn giao và dòng thời gian sự kiện kiểm toán (hỗ trợ DTO timeline của BE thật). */
export default function InheritanceProgressTimeline({ handoverStatus, timeline = [] }) {
  const activeIdx = resolveStageIndex(handoverStatus)
  const isCompleted = handoverStatus === 'Completed'
  const events = timeline.map(normalizeEvent)

  return (
    <div>
      <div className="av-stage-bar" aria-label="Các chặng tiến trình bàn giao">
        {STAGES.map((stage, idx) => {
          const isDone = isCompleted || idx < activeIdx
          const isCurrent = !isCompleted && idx === activeIdx
          return (
            <div
              key={stage.key}
              className={`av-stage-step ${isDone ? 'is-done' : ''} ${isCurrent ? 'is-current' : ''}`.trim()}
            >
              {stage.label}
            </div>
          )
        })}
      </div>

      {events.length > 0 && (
        <ul className="av-timeline mt-4">
          {events.map((item, idx) => {
            const isLast = idx === events.length - 1
            const stateClass = isCompleted || !isLast ? 'is-done' : 'is-current'
            return (
              <li key={item.key} className={`av-timeline-item ${stateClass}`}>
                <div className="av-timeline-rail" aria-hidden="true">
                  <span className="av-timeline-dot" />
                  <span className="av-timeline-line" />
                </div>
                <div className="av-timeline-body">
                  <div className="av-timeline-title">{item.title}</div>
                  <div className="av-timeline-time">
                    {item.at ? formatDateTime(item.at) : '—'} {item.actor ? `• ${item.actor}` : ''}
                  </div>
                  {item.note && <div className="av-timeline-note">{item.note}</div>}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
