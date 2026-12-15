import { useState } from 'react'
import { UserCheck, RefreshCw } from 'lucide-react'
import { useOwner } from '../../contexts/ownerContext'
import { useOwnerResource } from '../../hooks/owner/useOwnerResource'
import OwnerInstructions from '../../components/owner/OwnerInstructions'
import OwnerInvitationFields from '../../components/owner/OwnerInvitationFields'
import { ownerApi } from '../../services/owner'
import { canEditVault } from '../../utils/owner/rules'
import { ownerStatusLabel } from './labels'
import OwnerAsyncState from '../../components/owner/OwnerAsyncState'
import OwnerDialog from '../../components/owner/OwnerDialog'
import TextField from '../../components/common/TextField'

export default function ExecutorAssignmentPage() {
  const { vaultId, vault, reloadVaults } = useOwner(), assignment = useOwnerResource('executor', vaultId)
  const [modal, setModal] = useState(null), [targetId, setTargetId] = useState(null), [email, setEmail] = useState(''), [expected, setExpected] = useState(null), [notice, setNotice] = useState('')
  const current = assignment.data?.current, editable = Boolean(assignment.data && !assignment.error) && canEditVault(vault?.status) && !vault?.hasOpenCase
  function open(action) { setTargetId(current?.id); setExpected(vault.version); setEmail(assignment.data?.history[0]?.email || ''); setModal(action) }
  return <><header className="own-heading"><div><span className="own-eyebrow">ỦY THÁC CÓ GIỚI HẠN</span><h1>Người thi hành</h1><p>Mời qua email và theo dõi trạng thái chấp nhận của kho.</p></div><button className="own-btn" disabled={!editable || Boolean(current)} onClick={() => open('invite')}><UserCheck size={17} />Mời người thi hành</button></header>{notice && <p role="status" className="own-success">{notice}</p>}{!vaultId ? <div className="own-note">Tạo kho trước khi chỉ định người thi hành.</div> : <OwnerAsyncState resource={assignment}><div className="own-columns"><section className="own-panel own-pad"><div className="own-card-top"><h2>Chỉ định hiện tại</h2><span className="own-status">{current ? ownerStatusLabel(current.status) : 'Chưa được chỉ định'}</span></div>{current ? <><div className="own-person"><UserCheck /><div><h3>{current.email}</h3><p>Owner mời qua email</p></div></div><OwnerInvitationFields invitation={current} /><button className="own-btn danger" disabled={!editable} onClick={() => open('revoke')}>Thu hồi chỉ định</button></> : <div className="own-state"><UserCheck /><h2>Chưa có người thi hành</h2><p>Mời bằng email. Người nhận cần đăng nhập đúng email và chấp nhận trong 7 ngày.</p><button className="own-btn secondary" disabled={!editable} onClick={() => open('invite')}>{assignment.data?.history.length ? 'Mời lại' : 'Gửi lời mời'}</button></div>}<h3 className="mt-4">Lịch sử chỉ định</h3>{assignment.data?.history.length ? assignment.data.history.map(item => <div className="own-history" key={item.id}><span>{item.email}</span><strong>{ownerStatusLabel(item.status)}</strong></div>) : <p className="own-muted">Chưa có thay đổi trước đó.</p>}</section><aside className="own-stack"><section className="own-panel own-pad"><h2>Phạm vi trách nhiệm</h2><p>Việc chỉ định cho phép tham gia quy trình thi hành, không cấp quyền đọc bí mật tài sản.</p><div className="own-note">Một người thi hành hiện hành mỗi kho. Không tự chỉ định. Thu hồi làm mất điều kiện kích hoạt sẽ đưa kho về DRAFT và dừng lịch; không tự chọn người thay thế.</div></section><OwnerInstructions vaultId={vaultId} record={vault} disabled={!editable} onRefresh={reloadVaults} /></aside></div></OwnerAsyncState>}
    {modal && <OwnerDialog title={modal === 'invite' ? 'Mời người thi hành qua email' : 'Thu hồi chỉ định hiện tại?'} confirmLabel={modal === 'invite' ? 'Gửi lời mời' : 'Xác nhận thu hồi'} onClose={() => setModal(null)} onConfirm={async () => { if (modal === 'invite') await ownerApi.invite(vaultId, { email, kind: 'EXECUTOR', version: expected }); else await ownerApi.revokeInvitation(vaultId, targetId, expected); setNotice('Đã cập nhật lời mời theo phản hồi dịch vụ.') }}>{modal === 'invite' ? <TextField label="Email người thi hành" type="email" value={email} onChange={e => setEmail(e.target.value)} /> : <p>Chỉ định hiện tại sẽ được thu hồi. Lịch dừng khi mất điều kiện kích hoạt.</p>}<div className="own-note"><RefreshCw size={16} /> Lời mời dùng một lần; hết hạn sau 7 ngày.</div></OwnerDialog>}
  </>
}
