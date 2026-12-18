import { useContext, useEffect, useRef, useState } from 'react'
import { Inbox } from 'lucide-react'
import { listReceivedInvitations, respondToInvitation } from '../../callapi/invitationApi'
import { getSessionRevision } from '../../utils/tokenStorage'
import { AuthContext } from '../../contexts/authContextInstance'
import { useInvitationResource } from '../../hooks/owner/useInvitationResource'
import OwnerAsyncState from './OwnerAsyncState'
import OwnerDialog from './OwnerDialog'
import OwnerInvitationCard from './OwnerInvitationCard'
import styles from '../../styles/owner/CommandCenter.module.css'

export default function OwnerReceivedInvitations() {
  const auth = useContext(AuthContext)
  const resource = useInvitationResource(listReceivedInvitations)
  const revision = getSessionRevision()
  const [selected, setSelected] = useState(null)
  const [notice, setNotice] = useState('')
  const request = useRef(null)
  useEffect(() => () => request.current?.abort(), [revision])

  async function submit() {
    const controller = new AbortController()
    request.current = controller
    try {
      await respondToInvitation(selected.item.id, selected.accept, controller.signal)
      if (controller.signal.aborted || getSessionRevision() !== revision) return
      setNotice(selected.accept ? 'Đã chấp nhận lời mời.' : 'Đã từ chối lời mời.')
      resource.reload()
      // Đồng ý làm người thi hành: xin token mới và nạp vai trò để menu Người thi hành hiện ngay.
      if (selected.accept) await auth?.refreshUser?.().catch(() => {})
    } finally {
      if (request.current === controller) request.current = null
    }
  }

  return <>
    {notice && <p role="status" className="own-success">{notice}</p>}
    <OwnerAsyncState resource={resource}>
      <div className={styles.hubSectionHeading}><h2>Lời mời nhận được</h2>
        {resource.data && <span className="own-status">{resource.data.filter(item => item.status === 'Pending').length} cần phản hồi</span>}
      </div>
      {resource.data?.length ? <div className={styles.invitationGrid}>
        {resource.data.map(item => <OwnerInvitationCard key={item.id} invitation={item} incoming person={item.ownerName} vaultName={item.vaultName}>
          {item.status === 'Pending' && <>
            <button className="own-btn" onClick={() => setSelected({ item, accept: true })}>Chấp nhận</button>
            <button className="own-btn secondary" onClick={() => setSelected({ item, accept: false })}>Từ chối</button>
          </>}
        </OwnerInvitationCard>)}
      </div> : <div className={styles.hubEmpty}><Inbox size={25} aria-hidden="true" /><p>Chưa có lời mời cần phản hồi.</p></div>}
    </OwnerAsyncState>
    {selected && <OwnerDialog title={selected.accept ? 'Chấp nhận lời mời?' : 'Từ chối lời mời?'}
      confirmLabel={selected.accept ? 'Xác nhận chấp nhận' : 'Xác nhận từ chối'}
      onClose={() => setSelected(null)} onConfirm={submit}>
      <p>Lời mời từ {selected.item.ownerName} cho kho {selected.item.vaultName}.</p>
    </OwnerDialog>}
  </>
}
