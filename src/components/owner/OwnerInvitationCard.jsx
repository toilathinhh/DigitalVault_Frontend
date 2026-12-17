import { Archive, CalendarDays, Clock3, UserCheck, Users } from 'lucide-react'
import StatusBadge from '../common/StatusBadge'
import { dateLabel } from '../../utils/owner/rules'
import { ownerStatusLabel } from '../../pages/owner/labels'
import styles from '../../styles/owner/CommandCenter.module.css'

const ROLES = {
  EXECUTOR: { label: 'Người thi hành', Icon: UserCheck },
  BENEFICIARY: { label: 'Người thụ hưởng', Icon: Users },
}
export default function OwnerInvitationCard({ invitation, person, vaultName, assetName, incoming, children }) {
  const role = String(invitation.kind || invitation.type || '').toUpperCase()
  const { label, Icon } = ROLES[role] || { label: 'Vai trò chưa xác định', Icon: Users }
  const status = String(invitation.status || '').toUpperCase()
  const pending = status === 'PENDING'
  const tone = pending ? 'warning' : status === 'ACCEPTED' ? 'success' : 'neutral'
  const initials = person?.split('@')[0].trim().split(/[ ._-]+/u).filter(Boolean).slice(0, 2).map(part => [...part][0]).join('').toLocaleUpperCase('vi')
  return <article className={styles.invitationCard} data-role={role} data-invitation-status={status} data-response={incoming && pending ? 'required' : undefined}>
    <div className={styles.invitationTop}>
      <span className={styles.avatar} aria-hidden="true">{initials || <Icon size={20} />}<span className={styles.avatarRole}><Icon size={11} /></span></span>
      <div className={styles.invitationPerson}>
        <p>{incoming ? 'Người gửi' : 'Người nhận'}</p>
        <h3>{person || 'Chưa có thông tin'}</h3>
        <span className={styles.roleLine}><Icon size={15} aria-hidden="true" /> {label}</span>
      </div>
      <StatusBadge tone={tone} label={ownerStatusLabel(status)} />
    </div>
    <dl className={styles.invitationDetails}>
      <div><dt><Archive size={15} aria-hidden="true" /> Kho</dt><dd>{vaultName || 'Chưa có thông tin'}</dd></div>
      {assetName && <div><dt>Tài sản</dt><dd>{assetName}</dd></div>}
      {invitation.createdAt && <div><dt><CalendarDays size={15} aria-hidden="true" /> Ngày mời</dt><dd><time dateTime={invitation.createdAt}>{dateLabel(invitation.createdAt)}</time></dd></div>}
      {invitation.expiresAt && <div><dt><Clock3 size={15} aria-hidden="true" /> Hạn phản hồi</dt><dd><time dateTime={invitation.expiresAt}>{dateLabel(invitation.expiresAt)}</time></dd></div>}
      {invitation.respondedAt && <div><dt>Đã phản hồi</dt><dd><time dateTime={invitation.respondedAt}>{dateLabel(invitation.respondedAt)}</time></dd></div>}
    </dl>
    {children && <div className={styles.invitationActions}>{children}</div>}
  </article>
}
