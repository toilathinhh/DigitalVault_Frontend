import { formatDateTime } from '../../utils/formatters'
import { actorRoleLabel, caseStatusMeta, timelineActionLabel } from '../../utils/handoverStatus'
import { caseReasonText } from '../../utils/systemMessages'

/**
 * Dòng thời gian hồ sơ (CaseTimelineEntryDto[]), mới nhất ở trên.
 * Nhiều mốc có thể trùng giờ (vd duyệt pháp lý → hệ thống mở bàn giao ngay) → xếp phụ theo historyId.
 */
export default function CaseTimeline({ entries, statusMeta = caseStatusMeta }) {
  const list = [...entries].sort((a, b) => (new Date(b.occurredAt) - new Date(a.occurredAt)) || ((b.historyId ?? 0) - (a.historyId ?? 0)))
  return (
    <section className="av-panel" aria-labelledby="ex-timeline-title">
      <h2 id="ex-timeline-title" className="ex-panel-title">Lịch sử hồ sơ</h2>
      {list.length === 0 ? (
        <p className="av-muted mb-0">Chưa có hoạt động nào.</p>
      ) : (
        <ol className="ex-timeline">
          {list.map((e) => (
            <li key={e.historyId}>
              <div className="ex-timeline-title">
                {timelineActionLabel(e.action)}
                {e.fromStatus && e.fromStatus !== e.toStatus && (
                  <span className="av-muted fw-normal"> → {statusMeta(e.toStatus).label}</span>
                )}
              </div>
              <div className="ex-timeline-meta">
                {formatDateTime(e.occurredAt)}
                {e.actorName && ` · ${e.actorName}`}
                {e.actorRole && ` (${actorRoleLabel(e.actorRole)})`}
              </div>
              {e.reason && <div className="ex-timeline-reason">{caseReasonText(e.reason)}</div>}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
