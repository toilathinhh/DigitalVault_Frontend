import StatusBadge from '../common/StatusBadge'
import { formatDateTime } from '../../utils/formatters'
import { proofOfLifeStatusMeta } from '../../utils/handoverStatus'

/**
 * Tình trạng điểm danh của chủ sở hữu (4 field của HandoverCaseDetailDto, BE trả giờ UTC).
 * Chỉ để tham khảo, không khóa/mở thao tác nào. Cả 4 null = chủ sở hữu chưa có lịch điểm danh.
 */
export default function OwnerProofOfLifePanel({ data }) {
  const { ownerLastProofOfLifeAt: last, ownerProofOfLifeDueAt: due, ownerProofOfLifeStatus: status, ownerProofOfLifeOverdueDays: overdue } = data
  const empty = [last, due, status, overdue].every((v) => v === null || v === undefined)
  return (
    <section className="av-panel" aria-labelledby="ex-pol-title">
      <h2 id="ex-pol-title" className="ex-panel-title">Điểm danh của chủ sở hữu</h2>
      {empty ? (
        <p className="av-muted mb-0">Chủ sở hữu chưa thiết lập lịch điểm danh.</p>
      ) : (
        <dl className="ex-kv">
          <div><dt>Trạng thái</dt><dd>{status ? <StatusBadge {...proofOfLifeStatusMeta(status)} /> : '—'}</dd></div>
          <div><dt>Lần điểm danh cuối</dt><dd>{formatDateTime(last)}</dd></div>
          <div><dt>Hạn điểm danh</dt><dd>{formatDateTime(due)}</dd></div>
          <div>
            <dt>Quá hạn</dt>
            <dd className={overdue > 0 ? 'text-danger fw-semibold' : undefined}>
              {overdue === null || overdue === undefined ? '—' : overdue > 0 ? `${overdue} ngày` : 'Chưa quá hạn'}
            </dd>
          </div>
        </dl>
      )}
    </section>
  )
}
