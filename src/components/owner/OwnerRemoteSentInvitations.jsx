import { useCallback, useEffect, useRef, useState } from 'react'
import { Inbox, Plus, UserCheck } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { ownerApi } from '../../callapi/ownerApi'
import { getExecutorInvitationOverview, revokeExecutorInvitation, sendExecutorInvitation } from '../../callapi/invitationApi'
import { useInvitationResource } from '../../hooks/owner/useInvitationResource'
import { canEditVault } from '../../utils/owner/rules'
import { getSessionRevision } from '../../utils/tokenStorage'
import TextField from '../common/TextField'
import OwnerAsyncState from './OwnerAsyncState'
import OwnerDialog from './OwnerDialog'
import OwnerInvitationCard from './OwnerInvitationCard'
import StatusBadge from '../common/StatusBadge'
import { ownerStatusLabel } from '../../pages/owner/labels'
import { dateLabel } from '../../utils/owner/rules'
import styles from '../../styles/owner/CommandCenter.module.css'

const PAGE_SIZE = 20

export default function OwnerRemoteSentInvitations() {
  const [params, setParams] = useSearchParams()
  const [page, setPage] = useState(1)
  const [modal, setModal] = useState(null)
  const [email, setEmail] = useState('')
  const [notice, setNotice] = useState(null)
  const revision = getSessionRevision()
  const request = useRef(null)
  useEffect(() => () => request.current?.abort(), [revision])

  const loadVaults = useCallback(signal => ownerApi.vaults({ page, pageSize: PAGE_SIZE }, signal), [page])
  const vaults = useInvitationResource(loadVaults)
  const requestedId = params.get('vaultId')
  const listedVault = vaults.data?.items.find(item => item.id === requestedId)
  const loadRequested = useCallback(signal => ownerApi.vault(requestedId, signal), [requestedId])
  const requested = useInvitationResource(loadRequested, Boolean(requestedId && vaults.data && !listedVault))
  const vault = requestedId ? listedVault || requested.data : vaults.data?.items[0]
  const vaultId = vault?.id
  const loadOverview = useCallback(signal => getExecutorInvitationOverview(vaultId, signal), [vaultId])
  const overview = useInvitationResource(loadOverview, Boolean(vaultId))
  const latest = overview.data?.latestInvitation
  const pending = overview.data?.pendingInvitation
  const rows = [pending, latest?.id === pending?.id ? null : latest].filter(Boolean)
  const current = overview.data?.current
  const editable = Boolean(overview.data) && canEditVault(vault?.status)
  const mayInvite = editable && !current

  function open(invitation, assignment = false) {
    setEmail(latest?.email || '')
    setModal({ vaultId: vault.id, invitation, assignment })
  }
  async function submit() {
    const controller = new AbortController()
    request.current = controller
    try {
      if (modal.assignment) await ownerApi.revokeExecutor(modal.vaultId)
      else if (modal.invitation) await revokeExecutorInvitation(modal.vaultId, modal.invitation.id, controller.signal)
      else {
        const recipient = email.trim()
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) throw new Error('Nhập email hợp lệ của người thi hành.')
        await sendExecutorInvitation(modal.vaultId, recipient, controller.signal)
      }
      if (controller.signal.aborted || getSessionRevision() !== revision) return
      setNotice({ vaultId: modal.vaultId, message: modal.assignment ? 'Đã thu hồi chỉ định.' : modal.invitation ? 'Đã thu hồi lời mời.' : 'Đã gửi lời mời người thi hành.' })
      overview.reload()
    } finally {
      if (request.current === controller) request.current = null
    }
  }

  const changePage = offset => {
    const next = new URLSearchParams(params)
    next.delete('vaultId')
    setParams(next, { replace: true })
    setPage(number => number + offset)
  }

  return <div className={styles.hubContent}>
    <div className={styles.hubSectionHeading}>
      <h2>Lời mời người thi hành đã gửi</h2>
      <button className="own-btn" disabled={!mayInvite} onClick={() => open(null)}><Plus size={17} /> {pending ? 'Gửi lời mời thay thế' : 'Mời người thi hành'}</button>
    </div>
    <OwnerAsyncState resource={vaults}>
      <OwnerAsyncState resource={requested}>
      {vault ? <>
        <label className="own-field">Kho đang quản lý
          <select value={vault.id} onChange={event => setParams({ vaultId: event.target.value }, { replace: true })}>
            {!vaults.data.items.some(item => item.id === vault.id) && <option value={vault.id}>{vault.name}</option>}
            {vaults.data.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        {(page > 1 || page * PAGE_SIZE < vaults.data.totalCount) && <div className="own-pagination">
          <span>Danh sách kho · Trang {page}</span>
          <div>
            <button className="own-btn secondary" disabled={page === 1} onClick={() => changePage(-1)}>Kho trước</button>
            <button className="own-btn secondary" disabled={page * PAGE_SIZE >= vaults.data.totalCount} onClick={() => changePage(1)}>Kho tiếp theo</button>
          </div>
        </div>}
        {notice?.vaultId === vault.id && <p className="own-success" role="status">{notice.message}</p>}
        <OwnerAsyncState resource={overview}>
          {current && <div className={styles.hubSectionHeading}>
            <div><h3><UserCheck size={17} aria-hidden="true" /> {current.executorName || 'Người thi hành hiện tại'}</h3><p className={styles.sectionHint}>Phân công · {dateLabel(current.assignedAt)}</p></div>
            <StatusBadge label={ownerStatusLabel(current.status)} status={current.status} />
            <button className="own-btn danger" disabled={!editable} onClick={() => open(null, true)}>Thu hồi chỉ định</button>
          </div>}
          <p className={styles.hubRecordHint}>Lời mời đang chờ và lời mời gần nhất của kho.</p>
          {rows.length ? <div className={styles.invitationGrid}>
            {rows.map(item => <OwnerInvitationCard key={item.id} invitation={{ ...item, kind: 'EXECUTOR' }} vaultName={vault.name} person={item.email}>
              {item.id === pending?.id && <button className="own-btn danger" onClick={() => open(item)}>Thu hồi lời mời</button>}
            </OwnerInvitationCard>)}
          </div> : <div className={styles.hubEmpty}><Inbox size={25} aria-hidden="true" /><p>Kho này chưa có lời mời người thi hành.</p></div>}
        </OwnerAsyncState>
      </> : <div className={styles.hubEmpty}><Inbox size={25} aria-hidden="true" /><p>Chưa có kho để gửi lời mời.</p></div>}
      </OwnerAsyncState>
    </OwnerAsyncState>
    {modal && <OwnerDialog title={modal.assignment ? 'Thu hồi chỉ định?' : modal.invitation ? 'Thu hồi lời mời?' : 'Mời người thi hành qua email'}
      onClose={() => setModal(null)} onConfirm={submit}
      confirmLabel={modal.assignment || modal.invitation ? 'Xác nhận thu hồi' : 'Gửi lời mời'}>
      {modal.assignment ? <p>Thu hồi người thi hành đang được chỉ định cho kho. Máy chủ sẽ kiểm tra trạng thái hồ sơ.</p> : modal.invitation ? <p>Thu hồi lời mời gửi tới {modal.invitation.email}.</p> : <>
        <TextField label="Email người thi hành" type="email" value={email} onChange={event => setEmail(event.target.value)} />
        {pending && <p className="own-note">Lời mời mới sẽ thay thế lời mời đang chờ.</p>}
      </>}
    </OwnerDialog>}
  </div>
}
