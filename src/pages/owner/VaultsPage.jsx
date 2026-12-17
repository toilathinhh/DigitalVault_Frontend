import PageIcon from '../../components/common/PageIcon'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Archive, Plus, Check, CircleAlert } from 'lucide-react'
import { useOwner } from '../../contexts/ownerContext'
import { useOwnerResource } from '../../hooks/owner/useOwnerResource'
import { ownerApi } from '../../services/owner'
import { canEditVault } from '../../utils/owner/rules'
import TextField from '../../components/common/TextField'
import OwnerDialog from '../../components/owner/OwnerDialog'
import OwnerAsyncState from '../../components/owner/OwnerAsyncState'
import OwnerInstructions from '../../components/owner/OwnerInstructions'
import { USE_MOCK } from '../../utils/env'
import { ownerStatusLabel } from './labels'

export default function VaultsPage() {
  const { vaults, reloadVaults } = useOwner(), navigate = useNavigate()
  const [form, setForm] = useState(null)
  const capacity = useOwnerResource('vaultCapacity', ...(USE_MOCK ? [null] : []))
  const used = capacity.data?.usage?.vaultCount, limit = capacity.data?.maxVaults
  const quotaReached = Number.isInteger(used) && Number.isInteger(limit) && limit >= 0 && used >= limit
  return <><header className="own-heading"><div><span className="own-eyebrow">KHÔNG GIAN DI SẢN</span><h1><PageIcon />Kho lưu trữ của tôi</h1><p>{USE_MOCK ? 'Mỗi người dùng có một kho; kho mới ở trạng thái bản nháp.' : 'Số kho có thể tạo phụ thuộc gói đang sử dụng. Kho mới được hệ thống mở ở trạng thái hoạt động.'}</p></div><button className="own-btn" disabled={!vaults.data || Boolean(vaults.error) || (USE_MOCK ? Boolean(vaults.data.items.length) : capacity.loading || quotaReached)} onClick={() => setForm({ name: '', description: '' })}><Plus size={17} />Tạo kho</button></header>{quotaReached && <p className="own-note">Đã dùng {used}/{limit} kho theo gói hiện tại. <Link className="own-text-link" to="/owner/plans">Xem gói dịch vụ</Link></p>}<OwnerAsyncState resource={vaults}><div className="own-vault-grid">{vaults.data?.items.map(vault => <section className="own-panel own-pad" key={vault.id}><div className="own-card-top"><Archive size={24} /><span className="own-status">{ownerStatusLabel(vault.status)}</span></div><h2>{vault.name}</h2><p>{vault.description || 'Chưa có mô tả.'}</p><div className="own-form-actions"><Link className="own-text-link" to={`/owner/assets?vaultId=${vault.id}`}>Mở tài sản →</Link><Link className="own-text-link" to={`/owner/assets/vaults/${vault.id}`}>Chi tiết kho</Link></div></section>)}</div>{!vaults.data?.items.length && <div className="own-note">Bạn chưa có kho. Tạo kho đầu tiên để bắt đầu chuẩn bị tài sản.</div>}</OwnerAsyncState>{form && <OwnerDialog title="Tạo kho lưu trữ" confirmLabel="Tạo kho" onClose={() => setForm(null)} onConfirm={async () => { const vault = await ownerApi.createVault(form); reloadVaults(); navigate(`/owner/assets/vaults/${vault.id}`) }}><TextField label="Tên kho" value={form.name} maxLength={100} onChange={e => setForm({ ...form, name: e.target.value })} /><label className="own-field">Mô tả<textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label></OwnerDialog>}</>
}

export function VaultDetailsPage() {
  const { vaultId } = useParams(), { reloadVaults, vaultResource: vault } = useOwner(), navigate = useNavigate()
  const readiness = useOwnerResource('readiness', vaultId)
  const [modal, setModal] = useState(null), [form, setForm] = useState(null), [expected, setExpected] = useState(null)
  async function confirm() {
    if (modal === 'delete') { await ownerApi.removeVault(vaultId, expected); reloadVaults(); navigate('/owner/assets/vaults'); return }
    if (modal === 'edit') await ownerApi.updateVault(vaultId, form)
    if (modal === 'activate') await ownerApi.activateVault(vaultId, expected)
    readiness.reload(); reloadVaults()
  }
  const checkLabels = {
    ASSETS_FULLY_ALLOCATED: 'Tất cả tài sản được phân bổ đủ 100%',
    HAS_ASSETS: 'Có tài sản trong kho', BENEFICIARIES_ACCEPTED: 'Mỗi tài sản có người thụ hưởng đã chấp nhận',
    BENEFICIARIES_ACTIVE: 'Người thụ hưởng có tài khoản hoạt động', HAS_EXECUTOR: 'Người thi hành đã chấp nhận', VALID_POLICY: 'Chính sách check-in hợp lệ',
  }
  return <OwnerAsyncState resource={vault}>
    <header className="own-heading"><div><span className="own-eyebrow">CHI TIẾT KHO</span><h1><PageIcon />{vault.data?.name}</h1><p>{vault.data?.description}</p></div><Link className="own-btn secondary" to={`/owner/assets?vaultId=${vaultId}`}>Mở tài sản</Link></header>
    <div className="own-columns">
      <section className="own-panel own-pad"><h2>Mức độ sẵn sàng của kho</h2><p className="own-note">{USE_MOCK ? 'Chỉ kích hoạt khi đạt đủ các điều kiện dưới đây. Mất điều kiện sẽ đưa kho về DRAFT và dừng lịch.' : 'Danh sách kiểm tra tham khảo từ máy chủ.'}</p>
        <OwnerAsyncState resource={readiness}>
          <p className="own-status">{readiness.data?.isReady ? (USE_MOCK ? 'Đủ điều kiện kích hoạt' : 'Đã hoàn thành kiểm tra') : 'Còn mục cần hoàn thiện'}</p>
          <ul className="own-checklist">{readiness.data?.items?.map(check => <li key={check.code}>{check.passed ? <Check className="own-green" aria-hidden="true" /> : <CircleAlert className="own-amber" aria-hidden="true" />}<span>{checkLabels[check.code] || check.message}</span><strong>{check.passed ? 'Đã đạt' : 'Cần hoàn thiện'}</strong></li>)}</ul>
        </OwnerAsyncState>
      </section>
      <aside className="own-stack"><section className="own-panel own-pad"><h2>Thông tin và quyền</h2>{USE_MOCK && <button className="own-btn gold" disabled={vault.data?.status !== "DRAFT" || !readiness.data?.isReady} onClick={() => { setExpected(vault.data.version); setModal("activate") }}>Kích hoạt kế hoạch</button>}<Link className="own-text-link" to="/owner/proof-of-life">Cấu hình check-in →</Link><p>Trạng thái: <strong>{ownerStatusLabel(vault.data?.status)}</strong></p>
        <button className="own-btn secondary" disabled={!canEditVault(vault.data?.status)} onClick={() => { setForm({ ...vault.data }); setModal('edit') }}>Sửa thông tin kho</button>
        <button className="own-btn danger" disabled={!canEditVault(vault.data?.status)} onClick={() => { setExpected(vault.data.version); setModal('delete') }}>Gỡ kho</button><p className="own-muted">Chỉ thay đổi kho đang ở bản nháp hoặc hoạt động. Không thể gỡ kho có hồ sơ bàn giao đang mở.</p>
      </section></aside>
    </div>
    {!USE_MOCK && <OwnerInstructions vaultId={vaultId} record={vault.data} disabled={!canEditVault(vault.data?.status)} onRefresh={reloadVaults} />}
    {modal && <OwnerDialog title={modal === 'delete' ? 'Gỡ kho lưu trữ?' : modal === 'activate' ? 'Kích hoạt kế hoạch?' : 'Cập nhật kho'} onClose={() => setModal(null)} onConfirm={confirm}>{modal === 'edit' ? <><TextField label="Tên kho" value={form.name} maxLength={100} onChange={e => setForm({ ...form, name: e.target.value })} /><label className="own-field">Mô tả<textarea value={form.description || ''} maxLength={500} onChange={e => setForm({ ...form, description: e.target.value })} /></label></> : modal === "activate" ? <p>Lịch bắt đầu từ thời điểm kích hoạt do dịch vụ tính. Chỉ có thể bàn giao sau quy trình xác minh.</p> : <p>Kho và dữ liệu liên quan sẽ được gỡ. Không thể gỡ khi đang có hồ sơ bàn giao mở.</p>}</OwnerDialog>}
  </OwnerAsyncState>
}
