import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Archive, Plus, Check, CircleAlert } from 'lucide-react'
import { useOwner } from '../../contexts/ownerContext'
import { useOwnerResource } from '../../hooks/owner/useOwnerResource'
import { ownerApi } from '../../callapi/ownerApi'
import { canEditVault } from '../../utils/owner/rules'
import TextField from '../../components/common/TextField'
import OwnerDialog from '../../components/owner/OwnerDialog'
import OwnerAsyncState from '../../components/owner/OwnerAsyncState'
import { ownerStatusLabel } from './labels'

export default function VaultsPage() {
  const { vaults, reloadVaults } = useOwner(), navigate = useNavigate()
  const [form, setForm] = useState(null)
  return <><header className="own-heading"><div><span className="own-eyebrow">KHÔNG GIAN DI SẢN</span><h1>Các kho lưu trữ</h1><p>Mỗi kho là một nhóm tài sản và kế hoạch bàn giao riêng.</p></div><button className="own-btn" onClick={() => setForm({ name: '', description: '' })}><Plus size={17} />Tạo kho</button></header><div className="own-vault-grid">{vaults.data?.items.map(vault => <section className="own-panel own-pad" key={vault.id}><div className="own-card-top"><Archive size={24} /><span className="own-status">{ownerStatusLabel(vault.status)}</span></div><h2>{vault.name}</h2><p>{vault.description || 'Chưa có mô tả.'}</p><div className="own-form-actions"><Link className="own-text-link" to={`/owner/assets?vaultId=${vault.id}`}>Mở tài sản →</Link><Link className="own-text-link" to={`/owner/assets/vaults/${vault.id}`}>Chi tiết kho</Link></div></section>)}</div>{!vaults.data?.items.length && <div className="own-note">Bạn chưa có kho. Tạo kho đầu tiên để bắt đầu chuẩn bị tài sản.</div>}{form && <OwnerDialog title="Tạo kho lưu trữ" confirmLabel="Tạo kho" onClose={() => setForm(null)} onConfirm={async () => { const vault = await ownerApi.createVault(form); reloadVaults(); navigate(`/owner/assets/vaults/${vault.id}`) }}><TextField label="Tên kho" value={form.name} maxLength={100} onChange={e => setForm({ ...form, name: e.target.value })} /><label className="own-field">Mô tả<textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label></OwnerDialog>}</>
}

export function VaultDetailsPage() {
  const { vaultId } = useParams(), { reloadVaults, vaultResource: vault } = useOwner(), navigate = useNavigate()
  const readiness = useOwnerResource('readiness', vaultId)
  const [modal, setModal] = useState(null), [form, setForm] = useState(null)
  async function confirm() {
    if (modal === 'delete') { await ownerApi.removeVault(vaultId); reloadVaults(); navigate('/owner/assets/vaults'); return }
    if (modal === 'edit') await ownerApi.updateVault(vaultId, form)
    readiness.reload(); reloadVaults()
  }
  const checkLabels = {
    HAS_ASSETS: 'Có tài sản trong kho', ASSETS_FULLY_ALLOCATED: 'Mỗi tài sản được phân bổ đủ 100%',
    BENEFICIARIES_ACTIVE: 'Người thụ hưởng có tài khoản hoạt động', HAS_EXECUTOR: 'Có người thi hành',
  }
  return <OwnerAsyncState resource={vault}>
    <header className="own-heading"><div><span className="own-eyebrow">CHI TIẾT KHO</span><h1>{vault.data?.name}</h1><p>{vault.data?.description}</p></div><Link className="own-btn secondary" to={`/owner/assets?vaultId=${vaultId}`}>Mở tài sản</Link></header>
    <div className="own-columns">
      <section className="own-panel own-pad"><h2>Mức độ sẵn sàng của kho</h2><p className="own-note">Danh sách này chỉ để tham khảo, không chặn việc quản lý kho hoặc tài sản. Kho mới được tạo ở trạng thái hoạt động.</p>
        <OwnerAsyncState resource={readiness}>
          <p className="own-status">{readiness.data?.isReady ? 'Đã đạt các mục tham khảo' : 'Còn mục cần hoàn thiện'}</p>
          <ul className="own-checklist">{readiness.data?.items?.map(check => <li key={check.code}>{check.passed ? <Check className="own-green" aria-hidden="true" /> : <CircleAlert className="own-amber" aria-hidden="true" />}<span>{checkLabels[check.code] || check.message}</span><strong>{check.passed ? 'Đã đạt' : 'Cần hoàn thiện'}</strong></li>)}</ul>
        </OwnerAsyncState>
      </section>
      <aside className="own-stack"><section className="own-panel own-pad"><h2>Thông tin và quyền</h2><p>Trạng thái: <strong>{ownerStatusLabel(vault.data?.status)}</strong></p>
        <button className="own-btn secondary" disabled={!canEditVault(vault.data?.status)} onClick={() => { setForm({ ...vault.data }); setModal('edit') }}>Sửa thông tin kho</button>
        <button className="own-btn danger" disabled={!canEditVault(vault.data?.status)} onClick={() => setModal('delete')}>Gỡ kho</button><p className="own-muted">Chỉ thay đổi kho đang ở bản nháp hoặc hoạt động. Không thể gỡ kho có hồ sơ bàn giao đang mở.</p>
      </section></aside>
    </div>
    {modal && <OwnerDialog title={modal === 'delete' ? 'Gỡ kho lưu trữ?' : 'Cập nhật kho'} onClose={() => setModal(null)} onConfirm={confirm}>{modal === 'edit' ? <><TextField label="Tên kho" value={form.name} maxLength={100} onChange={e => setForm({ ...form, name: e.target.value })} /><label className="own-field">Mô tả<textarea value={form.description || ''} maxLength={500} onChange={e => setForm({ ...form, description: e.target.value })} /></label></> : <p>Kho sẽ được gỡ khỏi danh sách, không xóa vĩnh viễn. Kho có hồ sơ bàn giao đang mở sẽ được giữ lại.</p>}</OwnerDialog>}
  </OwnerAsyncState>
}
