import { useId } from 'react'
import { Table } from 'react-bootstrap'
import { Activity, CalendarDays, CheckCircle2, CircleHelp, Clock, Layers3, ListChecks, UserRound, XCircle } from 'lucide-react'
import StatusBadge from '../common/StatusBadge'
import { ownerAuditActionLabel } from '../../utils/auditLabels'
import { dateLabel } from '../../utils/owner/rules'
import styles from '../../styles/owner/CommandCenter.module.css'
import '../../styles/owner/audit.css'

const RESULTS = {
  Success: { label: 'Thành công', tone: 'success', Icon: CheckCircle2 },
  Failure: { label: 'Thất bại', tone: 'danger', Icon: XCircle },
  Failed: { label: 'Thất bại', tone: 'danger', Icon: XCircle },
  Pending: { label: 'Chờ xác nhận', tone: 'warning', Icon: Clock },
}
const UNKNOWN_RESULT = { label: 'Chưa xác định', tone: 'neutral', Icon: CircleHelp }
const hasText = value => typeof value === 'string' && Boolean(value.trim())

function AuditPersonOrResource({ value, resource = false }) {
  const present = hasText(value), Icon = resource ? Layers3 : UserRound
  return <span className={`own-audit-identity${present ? '' : ' is-missing'}`}><span className="own-audit-identity-icon" aria-hidden="true"><Icon size={17} /></span><span className={present ? 'own-audit-name' : 'own-audit-missing'}>{present ? value : 'Chưa có thông tin'}</span></span>
}

function AuditAction({ event }) {
  const code = hasText(event.actionCode) ? event.actionCode : event.action
  return <span className="own-audit-action">{ownerAuditActionLabel(code)}</span>
}

export default function OwnerAuditTable({ events, personal, actorName }) {
  const scrollHintId = useId()
  return <section className={`own-panel own-audit-shell ${styles.audit}`}>
    <header className={`own-audit-header ${styles.auditCircuit}`}><span className="own-audit-monitor-icon"><Activity size={22} aria-hidden="true" /></span><div><h2>{personal ? 'Hoạt động cá nhân' : 'Truy cập kho'}</h2><p>{personal ? 'Sự kiện ghi nhận trên tài khoản' : 'Lượt truy cập kho đang chọn'}</p></div></header>
    <p id={scrollHintId} className="own-audit-scroll-hint">Nhật ký gồm thời gian, người thực hiện, tài nguyên, hành động và kết quả.</p>
    <div className="own-table-wrap own-audit-scroll" tabIndex={0} role="region" aria-label="Nhật ký hoạt động" aria-describedby={scrollHintId}>
      <Table className="own-audit-table" role="table"><caption className="visually-hidden">{personal ? 'Hoạt động cá nhân' : 'Truy cập kho'}</caption>
        <colgroup><col className="own-audit-time-col" /><col className="own-audit-actor-col" /><col className="own-audit-resource-col" /><col className="own-audit-action-col" /><col className="own-audit-result-col" /></colgroup>
        <thead role="rowgroup"><tr role="row"><th scope="col"><span><CalendarDays size={17} aria-hidden="true" />Thời gian · UTC+7</span></th><th scope="col"><span><UserRound size={17} aria-hidden="true" />Người thực hiện</span></th><th scope="col"><span><Layers3 size={17} aria-hidden="true" />Tài nguyên</span></th><th scope="col"><span><Activity size={17} aria-hidden="true" />Hành động</span></th><th scope="col"><span><ListChecks size={17} aria-hidden="true" />Kết quả</span></th></tr></thead>
        <tbody role="rowgroup">{events.map(event => {
          const result = Object.hasOwn(RESULTS, event.outcome) ? RESULTS[event.outcome] : UNKNOWN_RESULT
          const ResultIcon = result.Icon
          return <tr role="row" key={event.id} className={`own-audit-row is-${result.tone}`}>
            <td role="cell"><span className="own-audit-time"><span className="own-audit-result-dot" aria-hidden="true" /><time dateTime={event.occurredAt || undefined}>{dateLabel(event.occurredAt)}</time></span></td>
            <td role="cell"><span className="own-audit-mobile-label" aria-hidden="true">Người thực hiện</span><AuditPersonOrResource value={personal ? actorName : event.actorName} /></td>
            <td role="cell"><span className="own-audit-mobile-label" aria-hidden="true">Tài nguyên</span><AuditPersonOrResource value={event.resourceName} resource /></td>
            <td role="cell"><AuditAction event={event} /></td>
            <td role="cell"><StatusBadge label={<><ResultIcon size={16} aria-hidden="true" /><span>{result.label}</span></>} tone={result.tone} dot={false} className="own-audit-result" /></td>
          </tr>
        })}</tbody>
      </Table>
    </div>
  </section>
}
