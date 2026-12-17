import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Inbox, Plus, Send, UserCheck, Users } from 'lucide-react'
import PageHeader from '../../components/common/PageHeader'
import TextField from '../../components/common/TextField'
import { useOwner } from '../../contexts/ownerContext'
import { useOwnerResource } from '../../hooks/owner/useOwnerResource'
import OwnerInstructions from '../../components/owner/OwnerInstructions'
import OwnerBeneficiaryInvitationDialog from '../../components/owner/OwnerBeneficiaryInvitationDialog'
import OwnerInvitationCard from '../../components/owner/OwnerInvitationCard'
import OwnerReceivedInvitations from '../../components/owner/OwnerReceivedInvitations'
import OwnerRemoteSentInvitations from '../../components/owner/OwnerRemoteSentInvitations'
import { ownerApi } from '../../services/owner'
import { USE_MOCK } from '../../utils/env'
import { canEditVault } from '../../utils/owner/rules'
import { ownerStatusLabel } from './labels'
import OwnerAsyncState from '../../components/owner/OwnerAsyncState'
import OwnerDialog from '../../components/owner/OwnerDialog'
import styles from '../../styles/owner/CommandCenter.module.css'

const FILTERS = ['PENDING', 'ACCEPTED', 'DECLINED', 'REVOKED', 'EXPIRED']

export default function ExecutorAssignmentPage() {
  const { vaultId } = useOwner()
  // ?tab=received: mở thẳng mục "Đã nhận" (vd từ nút "Xem lời mời" ở Thông báo).
  const [direction, setDirection] = useState(() => (new URLSearchParams(window.location.search).get('tab') === 'received' ? 'received' : 'sent'))
  return <section className={styles.hub}>
    <PageHeader title="Trung tâm lời mời" subtitle="Quản lý lời mời cho kho của bạn và phản hồi lời mời gửi đến tài khoản." />
    <div className={styles.hubNavigation} role="group" aria-label="Hướng lời mời">
      <button type="button" aria-pressed={direction === 'sent'} onClick={() => setDirection('sent')}><Send size={17} /> Đã gửi</button>
      <button type="button" aria-pressed={direction === 'received'} onClick={() => setDirection('received')}><Inbox size={17} /> Đã nhận</button>
    </div>
    <div className={styles.hubPane} hidden={direction !== 'sent'}>{USE_MOCK ? <SentInvitations key={vaultId} /> : <OwnerRemoteSentInvitations />}</div>
    {direction === 'received' && <div className={`${styles.hubContent} ${styles.hubPane}`}>
      {USE_MOCK ? <div className={styles.hubEmpty}><Inbox size={25} aria-hidden="true" /><div><h2>Lời mời nhận được</h2><p>Chế độ mô phỏng chưa có hộp thư người nhận. Các thao tác mô phỏng vẫn có trong bảng demo.</p></div></div> : <OwnerReceivedInvitations />}
    </div>}
  </section>
}

function SentInvitations() {
  const { vaultId, vault, vaults, reloadVaults } = useOwner()
  const assignment = useOwnerResource('executor', vaultId)
  const invitations = useOwnerResource('invitations', vaultId)
  const assets = useOwnerResource('assetOptions', vaultId)
  const [modal, setModal] = useState(null)
  const [email, setEmail] = useState('')
  const [beneficiaryForm, setBeneficiaryForm] = useState(null)
  const [filter, setFilter] = useState('all')
  const [notice, setNotice] = useState('')
  const current = assignment.data?.current
  const editable = Boolean(assignment.data && !assignment.error) && canEditVault(vault?.status) && !vault?.hasOpenCase
  const executorRows = [current, ...(assignment.data?.history || [])].filter(Boolean)
  const canManageBeneficiaries = Boolean(assets.data && !assets.error && invitations.data && !invitations.error) && canEditVault(vault?.status) && !vault?.hasOpenCase
  const beneficiaryRows = invitations.data?.items.filter(item => item.kind === 'BENEFICIARY') || []
  const rows = [...executorRows, ...beneficiaryRows].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  const shown = rows.filter(item => filter === 'all' || item.status === filter)
  const countsAvailable = Boolean(assignment.data && invitations.data && !assignment.error && !invitations.error)
  const beneficiaryHref = `/owner/beneficiaries${vaultId ? `?vaultId=${encodeURIComponent(vaultId)}` : ''}`

  function open(action) {
    setEmail(assignment.data?.history[0]?.email || '')
    setModal({ action, version: vault.version, id: current?.id })
  }
  function openBeneficiary(asset, email = '') {
    setBeneficiaryForm({ assetId: asset.id, email, version: vault.version })
  }
  async function save() {
    if (modal.action === 'invite') await ownerApi.invite(vaultId, { email, kind: 'EXECUTOR', version: modal.version })
    else await ownerApi.revokeInvitation(vaultId, modal.id, modal.version)
    setNotice(modal.action === 'invite' ? 'Đã gửi lời mời người thi hành.' : 'Đã thu hồi chỉ định.')
  }

  return <div className={styles.hubContent}>
    <div className={styles.hubSectionHeading}>
      <div><h2>Lời mời đã gửi</h2><p className={styles.sectionHint}>{vault?.name || 'Quản lý lời mời theo kho'}</p></div>
      <div className={styles.hubActions}>
        <button className="own-btn secondary" disabled={!canManageBeneficiaries || !assets.data?.items.length} onClick={() => openBeneficiary(assets.data.items[0])}><Users size={16} /> Mời người thụ hưởng</button>
        <button className="own-btn" disabled={!editable || Boolean(current)} onClick={() => open('invite')}><Plus size={17} /> Mời người thi hành</button>
      </div>
    </div>
    {notice && <p role="status" className="own-success">{notice}</p>}
    {!vaultId ? <OwnerAsyncState resource={vaults}><div className={styles.hubEmpty}><Inbox size={25} aria-hidden="true" /><p>Tạo kho trước khi gửi lời mời.</p></div></OwnerAsyncState> : <>
      {countsAvailable && <div className={styles.invitationSummary} role="group" aria-label="Lọc theo trạng thái">
        {['all', ...FILTERS].map(status => <button key={status} type="button" aria-pressed={filter === status} onClick={() => setFilter(status)}>
          <strong>{status === 'all' ? rows.length : rows.filter(item => item.status === status).length}</strong>
          <span>{status === 'all' ? 'Tất cả' : ownerStatusLabel(status)}</span>
        </button>)}
      </div>}
      <OwnerAsyncState resource={assignment}>
        {invitations.error && <OwnerAsyncState resource={invitations} />}
        {shown.length ? <div className={styles.invitationGrid}>
          {shown.map(item => {
            const beneficiary = item.kind === 'BENEFICIARY'
            const asset = assets.data?.items.find(asset => asset.id === item.assetId)
            const active = ['PENDING', 'ACCEPTED'].includes(item.status)
            return <OwnerInvitationCard key={item.id} invitation={item} person={item.email} vaultName={vault?.name} assetName={asset?.name}>
              {beneficiary ? (
                asset && <button className="own-btn secondary" disabled={!canManageBeneficiaries} onClick={() => active
                  ? setModal({ action: 'revokeBeneficiary', id: item.id, version: vault.version, email: item.email })
                  : openBeneficiary(asset, item.email)}>{active ? 'Thu hồi lời mời' : 'Mời lại'}</button>
              ) : item.id === current?.id ? (
                <button className="own-btn danger" disabled={!editable} onClick={() => open('revoke')}>Thu hồi chỉ định</button>
              ) : null}
            </OwnerInvitationCard>
          })}
        </div> : !invitations.loading && !invitations.error && <div className={styles.hubEmpty}><UserCheck size={25} aria-hidden="true" /><p>{filter === 'all' ? 'Kho này chưa có lời mời.' : 'Không có lời mời ở trạng thái này.'}</p></div>}
        <details className={styles.hubInstructions}>
          <summary>Phạm vi trách nhiệm và hướng dẫn bàn giao</summary>
          <p><Link className="own-text-link" to={beneficiaryHref}>Quản lý phân bổ theo tài sản →</Link></p>
          <p>Mỗi kho có một người thi hành hiện hành. Việc chỉ định cho phép tham gia quy trình thi hành. Quyền đọc nội dung mật do quy trình bàn giao quyết định.</p>
          <OwnerInstructions vaultId={vaultId} record={vault} disabled={!editable} onRefresh={reloadVaults} />
        </details>
      </OwnerAsyncState>
    </>}
    {beneficiaryForm && <OwnerBeneficiaryInvitationDialog vaultId={vaultId} assets={assets.data?.items || []}
      initial={beneficiaryForm} onClose={() => setBeneficiaryForm(null)} onComplete={setNotice} />}
    {modal?.action === 'revokeBeneficiary' && <OwnerDialog title="Thu hồi lời mời?" confirmLabel="Xác nhận thu hồi"
      onClose={() => setModal(null)} onConfirm={save}>
      <p>{modal.email} sẽ không còn được chỉ định cho tài sản. Lịch dừng nếu kho không còn đủ điều kiện.</p>
    </OwnerDialog>}
    {modal && modal.action !== 'revokeBeneficiary' && <OwnerDialog title={modal.action === 'invite' ? 'Mời người thi hành qua email' : 'Thu hồi chỉ định hiện tại?'}
      confirmLabel={modal.action === 'invite' ? 'Gửi lời mời' : 'Xác nhận thu hồi'} onClose={() => setModal(null)} onConfirm={save}>
      {modal.action === 'invite' ? <><TextField label="Email người thi hành" type="email" value={email} onChange={event => setEmail(event.target.value)} /><p className="own-note">Lời mời dùng một lần và hết hạn sau 7 ngày.</p></> : <p>Chỉ định hiện tại sẽ được thu hồi. Lịch dừng khi mất điều kiện kích hoạt.</p>}
    </OwnerDialog>}
  </div>
}
