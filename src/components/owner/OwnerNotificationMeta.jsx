import { Archive, Bell, FileText, Gift, HeartPulse, Mail, MessageSquare, Scale, ShieldAlert, UserRoundCheck, TriangleAlert } from 'lucide-react'
import styles from '../../styles/owner/CommandCenter.module.css'

const GROUPS = {
  invitation: { label: 'Lời mời', Icon: Mail },
  executor: { label: 'Người thi hành', Icon: UserRoundCheck },
  legal: { label: 'Pháp lý', Icon: Scale },
  case: { label: 'Hồ sơ bàn giao', Icon: FileText },
  inheritance: { label: 'Tiếp nhận di sản', Icon: Gift },
  connection: { label: 'Duy trì kết nối', Icon: HeartPulse },
  conversation: { label: 'Trao đổi hồ sơ', Icon: MessageSquare },
  security: { label: 'Bảo mật', Icon: ShieldAlert },
  vault: { label: 'Kho & tài sản', Icon: Archive },
  system: { label: 'Hệ thống', Icon: Bell },
}
const WARNINGS = new Set([
  'Security', 'ProofOfLifeWarning', 'VaultHasNoExecutor', 'ExecutorDeclined', 'ExecutorAcceptExpired',
  'ExecutorAssignmentFailed', 'ExecutorInvitationDeclined', 'ExecutorInvitationExpired',
  'LegalVerifierAssignmentFailed', 'HandoverAcceptExpired', 'HandoverReassignmentRequired',
  'HandoverDeclined', 'HandoverCancelled', 'HandoverHalted', 'InheritanceRevoked',
])
function groupFor(type) {
  if (/^Security/.test(type)) return 'security'
  if (/Invitation|ExecutorNominated/.test(type)) return 'invitation'
  if (type === 'HandoverMessageReceived') return 'conversation'
  if (/^ProofOfLife/.test(type)) return 'connection'
  if (/^Inheritance|ReceiptsConfirmed$/.test(type)) return 'inheritance'
  if (/^Legal|^Handover(?:Submitted|Approved)$/.test(type)) return 'legal'
  if (/^Handover/.test(type)) return 'case'
  if (/^(?:Asset|Vault)/.test(type) && type !== 'VaultHasNoExecutor') return 'vault'
  if (/Executor/.test(type)) return 'executor'
  return 'system'
}
export function OwnerNotificationIcon({ item }) {
  const group = groupFor(item.type || '')
  const { Icon } = GROUPS[group]
  return <span className={`av-icon-tile ${styles.notificationIcon}`} data-group={group}><Icon size={21} aria-hidden="true" /></span>
}
export function OwnerNotificationCategory({ item }) {
  const group = groupFor(item.type || '')
  return <span className={styles.notificationCategory} data-group={group}>
    {GROUPS[group].label}
    {WARNINGS.has(item.type) && <span className={styles.notificationWarning}><TriangleAlert size={13} aria-hidden="true" /> Cảnh báo</span>}
  </span>
}
