import { Archive, Check, Clock3, FileCheck2, FileSearch, FolderOpen, GitBranch, LockKeyhole, Scale, ShieldAlert, UserRoundCheck } from 'lucide-react'
import StatusBadge from '../common/StatusBadge'
import { dateLabel } from '../../utils/owner/rules'
import { caseReasonText } from '../../utils/systemMessages'
import { ownerStatusLabel, ownerTimelineLabel } from '../../pages/owner/labels'
import styles from '../../styles/owner/CommandCenter.module.css'

const STAGES = [
  { title: 'Tiếp nhận hồ sơ', Icon: UserRoundCheck, statuses: ['Pending_Executor'] },
  { title: 'Thu thập chứng cứ', Icon: FolderOpen, statuses: ['Draft', 'WAITING_FOR_EVIDENCE'] },
  { title: 'Xác minh pháp lý', Icon: Scale, statuses: ['Pending_Legal', 'UNDER_REVIEW'] },
  { title: 'Phê duyệt pháp lý', Icon: FileCheck2, statuses: ['Approved', 'APPROVED'] },
  { title: 'Bàn giao di sản', Icon: Archive, statuses: ['In_Progress', 'IN_HANDOVER'] },
  { title: 'Hoàn tất bàn giao', Icon: Check, statuses: ['Completed', 'COMPLETED'] },
]
const EXCEPTIONS = new Map([
  [FileSearch, ['VerifierRequestInfo', 'Additional_Info', 'MORE_EVIDENCE_REQUIRED']],
  [ShieldAlert, ['VerifierReject', 'Rejected', 'REJECTED', 'ExecutorDecline', 'Declined']],
  [Clock3, ['ExecutorTimeout', 'Expired', 'EXPIRED']],
  [GitBranch, ['ExecutorTimeoutReassign', 'ExecutorDeclineReassign', 'AdminReassignExecutor', 'AdminReassignVerifier', 'Replaced']],
  [LockKeyhole, ['OwnerHalt', 'Halted', 'ON_HOLD', 'OWNER_REPORT_ACTIVE', 'MANUAL_REVIEW_REQUIRED',
    'AdminCancel', 'Cancelled', 'CANCELLED', 'OWNER_VERIFIED_CANCELLED']],
].flatMap(([Icon, actions]) => actions.map(action => [action, Icon])))
const DEMO_STATUSES = new Map([
  ['OWNER_REPORT_ACTIVE', 'ON_HOLD'], ['OWNER_VERIFIED_CANCELLED', 'CANCELLED'], ['MANUAL_REVIEW_REQUIRED', 'ON_HOLD'],
  ['MORE_EVIDENCE_REQUIRED', 'MORE_EVIDENCE_REQUIRED'], ['REJECTED', 'REJECTED'],
  ...STAGES.flatMap(stage => stage.statuses.filter(status => /^[A-Z_]+$/.test(status)).map(status => [status, status])),
])
const findStage = status => STAGES.findIndex(stage => stage.statuses.includes(status))
const isTerminal = status => ['Completed', 'COMPLETED', 'Cancelled', 'CANCELLED', 'Halted', 'Declined'].includes(status)
const eventStatus = event => event?.toStatus || DEMO_STATUSES.get(event?.label)

function TimelineGlyph({ icon: Icon }) {
  return <span className={styles.timelineIcon}><Icon size={19} aria-hidden="true" /></span>
}

export default function OwnerWorkflowTimeline({ events, record }) {
  const ordered = [...events].sort((a, b) =>
    (Date.parse(a.occurredAt) - Date.parse(b.occurredAt)) || (Number(a.id) - Number(b.id)) || 0)
  const currentStatus = record?.status
  const lastEvent = ordered.at(-1)
  const showCurrent = Boolean(currentStatus) && !isTerminal(currentStatus)
  const currentEvent = showCurrent && eventStatus(lastEvent) === currentStatus ? lastEvent : null
  const activeStage = findStage(currentStatus)
  const CurrentIcon = EXCEPTIONS.get(currentStatus) || STAGES[activeStage]?.Icon || Clock3
  const upcoming = activeStage >= 0 && showCurrent ? STAGES.slice(activeStage + 1) : []
  return <section className={styles.workflow} aria-labelledby="owner-workflow-title">
    <header className={styles.workflowHeader}>
      <span className={styles.workflowMark}><GitBranch size={22} aria-hidden="true" /></span>
      <div><h2 id="owner-workflow-title">Lịch sử trạng thái</h2>
        <p className={styles.sectionHint}>Các mốc được ghi nhận theo thứ tự thời gian.</p>
      </div>
    </header>
    {!ordered.length && <p className={styles.sectionHint}>Chưa có sự kiện do hệ thống ghi nhận.</p>}
    <ol className={styles.timeline}>
      {ordered.map(event => {
        const status = eventStatus(event)
        const ExceptionIcon = EXCEPTIONS.get(event.label) || EXCEPTIONS.get(status)
        const kind = event === currentEvent ? 'current' : ExceptionIcon ? 'exception' : 'recorded'
        const Icon = ExceptionIcon || (kind === 'current' ? CurrentIcon : Check)
        return <li className={styles.timelineStep} key={event.id} data-state={kind} aria-current={kind === 'current' ? 'step' : undefined}>
          <span className={styles.timelineIcon}><Icon size={19} aria-hidden="true" /></span>
          <div className={styles.timelineCard}>
            <div className={styles.timelineTitle}>
              <h3>{ownerTimelineLabel(event.label)}</h3>
              {kind === 'current' && <StatusBadge tone="warning" label="Trạng thái hiện tại" />}
            </div>
            <p className={styles.sectionHint}><time dateTime={event.occurredAt || undefined}>{dateLabel(event.occurredAt)}</time>{event.actorName && <> · {event.actorName}</>}</p>
            {event.toStatus && <p className={styles.timelineDetail}>{ownerStatusLabel(event.toStatus)}</p>}
            {event.reason && <p className={styles.timelineDetail}>{caseReasonText(event.reason)}</p>}
          </div>
        </li>
      })}
      {showCurrent && !currentEvent && <li className={styles.timelineStep} data-state="current" aria-current="step">
        <TimelineGlyph icon={CurrentIcon} />
        <div className={styles.timelineCard}><div className={styles.timelineTitle}>
          <h3>{ownerStatusLabel(currentStatus)}</h3><StatusBadge tone="warning" label="Trạng thái hiện tại" />
        </div><p className={styles.sectionHint}>Chưa có mốc thời gian tương ứng trong lịch sử.</p></div>
      </li>}
      {upcoming.map(({ title, Icon }) => <li className={styles.timelineStep} key={title} data-state="upcoming">
        <span className={styles.timelineIcon}><Icon size={19} aria-hidden="true" /></span>
        <div className={styles.timelineCard}><div className={styles.timelineTitle}>
          <h3>{title}</h3><StatusBadge tone="neutral" label="Chưa đến" />
        </div></div>
      </li>)}
    </ol>
  </section>
}
