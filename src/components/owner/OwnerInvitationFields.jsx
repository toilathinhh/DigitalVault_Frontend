import { dateLabel } from '../../utils/owner/rules'
import { ownerStatusLabel } from '../../pages/owner/labels'
export default function OwnerInvitationFields({ invitation }) {
  return <dl className="own-details"><div><dt>Email</dt><dd>{invitation.email}</dd></div><div><dt>Trạng thái</dt><dd><span className="own-status">{ownerStatusLabel(invitation.status)} · {invitation.status}</span></dd></div><div><dt>Ngày mời</dt><dd>{dateLabel(invitation.createdAt)}</dd></div><div><dt>Hạn lời mời</dt><dd>{dateLabel(invitation.expiresAt)}</dd></div>{invitation.respondedAt && <div><dt>Phản hồi</dt><dd>{dateLabel(invitation.respondedAt)}</dd></div>}</dl>
}
