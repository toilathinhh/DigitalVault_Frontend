import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Plus, Search, Users, UserCheck } from 'lucide-react'
import PageHeader from '../../components/common/PageHeader'
import StatusBadge from '../../components/common/StatusBadge'
import DataTable from '../../components/common/DataTable'
import TextField from '../../components/common/TextField'
import OwnerDialog from '../../components/owner/OwnerDialog'
import OwnerAsyncState from '../../components/owner/OwnerAsyncState'
import OwnerInvitationFields from '../../components/owner/OwnerInvitationFields'
import { useOwner } from '../../contexts/ownerContext'
import { useOwnerResource } from '../../hooks/owner/useOwnerResource'
import { ownerApi } from '../../services/owner'
import { canEditVault, dateLabel, CATEGORY_LABELS } from '../../utils/owner/rules'
import { ownerStatusLabel } from './labels'

export default function OwnerBeneficiariesPage() {
  const { vaultId, vault } = useOwner()
  const [params] = useSearchParams()
  const linkedAssetId = params.get('assetId')
  const assets = useOwnerResource('assetOptions', vaultId), invitations = useOwnerResource('invitations', vaultId)
  const [tab, setTab] = useState('assets'), [search, setSearch] = useState(''), [filter, setFilter] = useState('all')
  const [form, setForm] = useState(null), [revoke, setRevoke] = useState(null), [notice, setNotice] = useState('')
  const rows = invitations.data?.items.filter(i => i.kind === 'BENEFICIARY') || []
  const active = rows.filter(i => ['PENDING', 'ACCEPTED'].includes(i.status)), accepted = rows.filter(i => i.status === 'ACCEPTED')
  const loaded = Boolean(assets.data && invitations.data && !assets.error && !invitations.error)
  const editable = loaded && canEditVault(vault?.status) && !vault?.hasOpenCase
  function openInvite(assetId = linkedAssetId, email = '') {
    const selected = assetId
      ? assets.data?.items.find(asset => asset.id === assetId)
      : assets.data?.items[0]
    if (selected) setForm({ assetId: selected.id, email, version: vault.version })
  }
  const matches = text => text.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi'))
  return <>
    <PageHeader title="Người thụ hưởng" subtitle="Mời qua email cho từng tài sản. Một người thụ hưởng hiện hành cho mỗi tài sản; chỉ có hiệu lực sau khi chấp nhận." actions={<button className="av-btn is-sm" disabled={!editable || !assets.data?.items.length || Boolean(linkedAssetId && !assets.data.items.some(asset => asset.id === linkedAssetId))} onClick={() => openInvite()}><Plus size={16} />Mời người thụ hưởng</button>} />
    <div className="av-vault-bar"><div className="av-vault-bar-left"><span className="av-vault-bar-label">Kho đang áp dụng:</span><strong>{vault?.name || 'Chưa có kho'}</strong>{vault && <StatusBadge status={canEditVault(vault.status) ? 'Active' : 'Locked'} label={ownerStatusLabel(vault.status)} />}</div><div className="av-vault-bar-right d-flex align-items-center gap-3 flex-wrap"><span>Đã chấp nhận: <strong>{loaded ? `${accepted.length}/${assets.data.items.length} tài sản` : "—"}</strong></span>{vaultId && <Link className="own-text-link" to={`/owner/assets/vaults/${vaultId}`}>Xem mức độ sẵn sàng của kho →</Link>}</div></div>
    <div className="av-stat-grid">{[['Người thụ hưởng hiệu lực', new Set(accepted.map(i => i.email)).size, 'Đã chấp nhận lời mời'], ['Tài sản đã có người nhận', accepted.length, 'Một người nhận mỗi tài sản'], ['Tài sản cần bổ sung', (assets.data?.items.length || 0) - accepted.length, 'Chưa được chấp nhận'], ['Lời mời hiện hành', active.length, 'Đang chờ hoặc đã chấp nhận']].map(([title, value, sub]) => <div className="av-stat-card" key={title}><span className="av-stat-label">{title}</span><strong className="av-stat-value">{loaded ? value : "—"}</strong><span className="av-stat-sub">{sub}</span></div>)}</div>
    {notice && <p role="status" className="own-success">{notice}</p>}
    <div className="av-toolbar"><div className="av-filter-tabs" role="tablist" aria-label="Chế độ xem người thụ hưởng">{[['assets', 'Theo tài sản'], ['people', 'Danh sách người thụ hưởng'], ['history', 'Lịch sử lời mời']].map(([key, label]) => <button key={key} role="tab" aria-selected={tab === key} className={`av-filter-tab ${tab === key ? 'is-active' : ''}`} onClick={() => setTab(key)}>{label}</button>)}</div><div className="av-toolbar-controls"><select className="av-input av-toolbar-select" aria-label="Lọc trạng thái lời mời" value={filter} onChange={e => setFilter(e.target.value)}><option value="all">Tất cả trạng thái</option>{['PENDING', 'ACCEPTED', 'DECLINED', 'REVOKED', 'EXPIRED'].map(s => <option key={s} value={s}>{ownerStatusLabel(s)}</option>)}</select><div className="av-search-wrap"><Search size={16} /><input className="av-input" aria-label="Tìm kiếm người thụ hưởng" placeholder="Tìm tài sản hoặc email…" value={search} onChange={e => setSearch(e.target.value)} /></div></div></div>
    {!vaultId ? <div className="own-note">Tạo kho và thêm tài sản trước khi gửi lời mời.</div> : <OwnerAsyncState resource={assets}><OwnerAsyncState resource={invitations}>
      {!editable && <div className="own-note">Kho đang khóa chỉnh sửa và thu hồi khi có hồ sơ mở.</div>}
      {tab === 'assets' ? <div className="av-alloc-grid">{assets.data?.items.filter(a => { const i = active.find(i => i.assetId === a.id); return matches(`${a.name} ${i?.email || ''}`) && (filter === 'all' || i?.status === filter) }).map(a => { const i = active.find(i => i.assetId === a.id); return <article className="av-alloc-card" key={a.id}><div className="av-alloc-card-head"><div><h2 className="av-alloc-title">{a.name}</h2><p className="av-alloc-sub">{CATEGORY_LABELS[a.category] || a.category}</p></div><StatusBadge status={i?.status === 'ACCEPTED' ? 'Completed' : 'PendingVerification'} label={i ? ownerStatusLabel(i.status) : 'Chưa mời người nhận'} /></div>{i ? <><OwnerInvitationFields invitation={i} /><button className="av-ghost-btn is-sm" disabled={!editable} onClick={() => setRevoke({ ...i, version: vault.version })}>Thu hồi lời mời</button></> : <><p className="av-muted fs-14">Chỉ người nhận đúng email được chấp nhận. Lời mời hết hạn sau 7 ngày.</p><button className="av-ghost-btn is-sm" disabled={!editable} onClick={() => openInvite(a.id, rows.find(i => i.assetId === a.id)?.email || '')}><Plus size={15} />{rows.some(i => i.assetId === a.id) ? 'Mời lại' : 'Mời người nhận'}</button></>}</article> })}</div> : <DataTable emptyIcon={Users} emptyTitle="Chưa có lời mời phù hợp" caption="Danh sách lời mời theo tài sản" rows={(tab === 'history' ? rows.filter(i => !['PENDING', 'ACCEPTED'].includes(i.status)) : active).filter(i => matches(`${i.email} ${assets.data?.items.find(a => a.id === i.assetId)?.name || ''}`) && (filter === 'all' || filter === i.status))} columns={[
        { key: 'email', label: 'Email' }, { key: 'assetId', label: 'Tài sản', render: i => assets.data?.items.find(a => a.id === i.assetId)?.name || 'Tài sản đã gỡ' },
        { key: 'status', label: 'Trạng thái', render: i => ownerStatusLabel(i.status) }, { key: 'expiresAt', label: 'Hết hạn', render: i => dateLabel(i.expiresAt) },
        { key: 'action', label: 'Thao tác', render: i => <button className="av-ghost-btn is-sm" disabled={!editable || !assets.data?.items.some(asset => asset.id === i.assetId)} onClick={() => ['PENDING', 'ACCEPTED'].includes(i.status) ? setRevoke({ ...i, version: vault.version }) : openInvite(i.assetId, i.email)}>{['PENDING', 'ACCEPTED'].includes(i.status) ? 'Thu hồi' : 'Mời lại'}</button> },
      ]} />}
      {!assets.data?.items.length && <section className="av-panel av-empty"><UserCheck /><h2>Chưa có tài sản</h2><Link className="own-btn" to="/owner/assets">Thêm tài sản</Link></section>}
    </OwnerAsyncState></OwnerAsyncState>}
    <p className="own-footnote">Lời mời không cấp quyền đọc nội dung bí mật. Cần được bàn giao và xác thực theo quy trình.</p>
    {form && <OwnerDialog title="Mời người thụ hưởng" confirmLabel="Gửi lời mời" onClose={() => setForm(null)} onConfirm={async () => { await ownerApi.invite(vaultId, { ...form, kind: 'BENEFICIARY' }); setNotice('Đã tạo lời mời; chờ người nhận chấp nhận.') }}><label className="own-field">Tài sản<select value={form.assetId} onChange={e => setForm({ ...form, assetId: e.target.value })}>{assets.data?.items.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label><TextField label="Email người thụ hưởng" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /><div className="own-note">Lời mời một lần, có hạn 7 ngày. Không được tự mời; cần thu hồi người hiện hành trước khi thay thế.</div></OwnerDialog>}
    {revoke && <OwnerDialog title="Thu hồi lời mời?" confirmLabel="Xác nhận thu hồi" onClose={() => setRevoke(null)} onConfirm={async () => { await ownerApi.revokeInvitation(vaultId, revoke.id, revoke.version); setNotice('Đã thu hồi. Kho về DRAFT nếu mất điều kiện kích hoạt.') }}><p>{revoke.email} sẽ không còn được chỉ định cho tài sản. Lịch dừng nếu kho không còn đủ điều kiện.</p></OwnerDialog>}
  </>
}
