import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Plus, Search, Users } from 'lucide-react'
import PageHeader from '../../components/common/PageHeader'
import StatusBadge from '../../components/common/StatusBadge'
import DataTable from '../../components/common/DataTable'
import TextField from '../../components/common/TextField'
import OwnerDialog from '../../components/owner/OwnerDialog'
import OwnerAsyncState from '../../components/owner/OwnerAsyncState'
import { useOwner } from '../../contexts/ownerContext'
import { useOwnerResource } from '../../hooks/owner/useOwnerResource'
import { ownerApi } from '../../services/owner'
import { canEditVault, CATEGORY_LABELS, parsePercentage, percentLabel } from '../../utils/owner/rules'
import { ownerStatusLabel } from './labels'

export default function OwnerAllocationsPage() {
  const { vaultId, vault } = useOwner()
  const [params] = useSearchParams()
  const assets = useOwnerResource('assetOptions', vaultId)
  const allocations = useOwnerResource('allocations', vaultId)
  const [tab, setTab] = useState('assets')
  const [query, setQuery] = useState('')
  const [modal, setModal] = useState(null)
  const [notice, setNotice] = useState('')
  const items = assets.data?.items || []
  const rows = allocations.data?.items || []
  const byAsset = Map.groupBy(rows, row => row.assetId)
  const loaded = Boolean(assets.data && allocations.data && !assets.error && !allocations.error)
  const editable = loaded && canEditVault(vault?.status)
  const byId = new Map(items.map(asset => [asset.id, asset]))
  const allocatedAssetCount = items.filter(asset => byAsset.has(asset.id)).length
  const matches = value => value.toLocaleLowerCase('vi-VN').includes(query.trim().toLocaleLowerCase('vi-VN'))
  const visibleAssets = items.filter(asset => matches(asset.name) || byAsset.get(asset.id)?.some(row => matches(row.email)))

  function openAdd(assetId = params.get('assetId') || items[0]?.id) {
    if (byId.has(assetId)) setModal({ action: 'create', assetId, email: '', percentage: '' })
  }
  function openEdit(row) {
    setModal({ ...row, action: 'edit', percentage: String(row.percentage) })
  }
  async function save() {
    if (modal.action === 'revoke') {
      await ownerApi.revokeAllocation(vaultId, modal.id)
      setNotice('Đã thu hồi phân bổ.')
      return
    }
    if (!parsePercentage(modal.percentage)) throw new Error('Nhập tỷ lệ lớn hơn 0 và tối đa 100%, với tối đa 2 chữ số thập phân.')
    if (modal.action === 'edit') {
      await ownerApi.updateAllocation(vaultId, modal.id, { percentage: modal.percentage, version: modal.version })
      setNotice('Đã cập nhật tỷ lệ phân bổ.')
      return
    }
    const email = modal.email.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Nhập email hợp lệ của người thụ hưởng.')
    if (modal.assetId === 'all') await ownerApi.allocateVault(vaultId, { email, percentage: modal.percentage })
    else await ownerApi.allocate(vaultId, modal.assetId, { email, percentage: modal.percentage })
    setNotice('Đã ghi nhận phân bổ người thụ hưởng.')
  }

  const actions = row => <div className="own-inline-actions">
    <button className="av-ghost-btn is-sm" disabled={!editable} onClick={() => openEdit(row)}>Sửa tỷ lệ</button>
    <button className="av-ghost-btn is-sm" disabled={!editable} onClick={() => setModal({ ...row, action: 'revoke' })}>Thu hồi</button>
  </div>
  const captions = {
    create: ['Thêm phân bổ', 'Lưu phân bổ'],
    edit: ['Cập nhật tỷ lệ', 'Lưu tỷ lệ'],
    revoke: ['Thu hồi phân bổ?', 'Xác nhận thu hồi'],
  }
  return <>
    <PageHeader title="Người thụ hưởng" subtitle="Phân bổ tài sản theo tỷ lệ cho người thụ hưởng đã có tài khoản." actions={<button className="av-btn is-sm" disabled={!editable || !items.length} onClick={() => openAdd(byId.has(params.get('assetId')) ? params.get('assetId') : items[0]?.id)}><Plus size={16} />Thêm phân bổ</button>} />
    <div className="av-vault-bar">
      <div className="av-vault-bar-left"><span className="av-vault-bar-label">Kho đang áp dụng</span><strong>{vault?.name || 'Chưa có kho'}</strong>
        {vault && <StatusBadge status={editable ? 'Active' : 'Locked'} label={ownerStatusLabel(vault.status)} />}
      </div>
      <div className="av-vault-bar-right d-flex align-items-center gap-3 flex-wrap">
        <Link className="own-text-link" to={`/owner/executor${vaultId ? `?vaultId=${encodeURIComponent(vaultId)}` : ""}`}>Trung tâm lời mời →</Link>
        {vaultId && <Link className="own-text-link" to={`/owner/assets/vaults/${vaultId}`}>Xem mức độ sẵn sàng của kho →</Link>}
      </div>
    </div>
    <div className="av-stat-grid">{[
      ['Người thụ hưởng', new Set(rows.map(row => row.userId)).size],
      ['Tài sản đã có phân bổ', allocatedAssetCount],
      ['Tài sản chưa phân bổ', items.length - allocatedAssetCount],
      ['Phân bổ hiện hành', rows.length],
    ].map(([title, value]) => <div className="av-stat-card" key={title}><span className="av-stat-label">{title}</span><strong className="av-stat-value">{loaded ? value : '—'}</strong></div>)}</div>
    {notice && <p role="status" className="own-success">{notice}</p>}
    <div className="av-toolbar">
      <div className="av-filter-tabs" role="tablist" aria-label="Chế độ xem người thụ hưởng">
        {[['assets', 'Theo tài sản'], ['people', 'Danh sách người thụ hưởng']].map(([key, label]) =>
          <button key={key} role="tab" aria-selected={tab === key} className={`av-filter-tab ${tab === key ? 'is-active' : ''}`} onClick={() => setTab(key)}>{label}</button>)}
      </div>
      <div className="av-search-wrap"><Search size={16} aria-hidden="true" /><input className="av-input" aria-label="Tìm kiếm người thụ hưởng" placeholder="Tìm tài sản hoặc email…" value={query} onChange={event => setQuery(event.target.value)} /></div>
    </div>
    {!vaultId ? <p className="own-note">Chọn kho để quản lý phân bổ.</p> : <OwnerAsyncState resource={assets}>
      <OwnerAsyncState resource={allocations} empty={!items.length ? 'Chưa có tài sản để phân bổ' : null}>
        {tab === 'assets' ? visibleAssets.length ? <div className="av-alloc-grid">{visibleAssets.map(asset => {
          const shares = byAsset.get(asset.id) || []
          const total = shares.reduce((sum, row) => sum + row.points, 0)
          return <article className="av-alloc-card" key={asset.id}>
            <div className="av-alloc-card-head"><div><h2 className="av-alloc-title">{asset.name}</h2><p className="av-alloc-sub">{CATEGORY_LABELS[asset.category] || 'Chưa phân loại'}</p></div>
              <StatusBadge status={total === 10000 ? 'Completed' : 'PendingVerification'} label={`Đã phân bổ ${percentLabel(total)}`} />
            </div>
            {shares.length > 0 ? <ul className="list-unstyled">{shares.map(row => <li className="own-history" key={row.id}>
              <div><strong>{row.fullName || row.email}</strong><div className="own-muted">{row.email} · {percentLabel(row.points)}</div></div>{actions(row)}
            </li>)}</ul> : <p className="av-muted fs-14">Tài sản chưa có phân bổ.</p>}
            {total < 10000 && <button className="av-ghost-btn is-sm" disabled={!editable} onClick={() => openAdd(asset.id)}><Plus size={15} />Thêm phân bổ</button>}
          </article>
        })}</div> : <p className="own-note">Không tìm thấy tài sản khớp bộ lọc.</p> : <DataTable emptyIcon={Users} emptyTitle="Chưa có phân bổ phù hợp" caption="Danh sách phân bổ người thụ hưởng"
          rows={rows.filter(row => matches(`${row.fullName || ''} ${row.email} ${byId.get(row.assetId)?.name || ''}`))}
          columns={[
            { key: 'email', label: 'Người thụ hưởng', render: row => row.fullName || row.email },
            { key: 'assetId', label: 'Tài sản', render: row => byId.get(row.assetId)?.name || 'Chưa có tên tài sản' },
            { key: 'percentage', label: 'Tỷ lệ', render: row => percentLabel(row.points) },
            { key: 'action', label: 'Thao tác', render: actions },
          ]} />}
      </OwnerAsyncState>
    </OwnerAsyncState>}
    <p className="own-footnote">Phân bổ được ghi nhận trên máy chủ. Quyền tiếp nhận được cấp theo quy trình bàn giao.</p>
    {modal && <OwnerDialog title={captions[modal.action][0]} confirmLabel={captions[modal.action][1]} onClose={() => setModal(null)} onConfirm={save}>
      {modal.action === 'revoke' ? <p>Thu hồi phân bổ của {modal.email} cho {byId.get(modal.assetId)?.name || 'tài sản này'}.</p> : <>
        {modal.action === 'create' && <label className="own-field">Tài sản<select value={modal.assetId} onChange={event => setModal({ ...modal, assetId: event.target.value })}>
          {items.map(asset => <option key={asset.id} value={asset.id}>{asset.name}</option>)}
          {items.length > 1 && <option value="all">Tất cả tài sản trong kho</option>}
        </select></label>}
        <TextField label="Email người thụ hưởng" type="email" value={modal.email} disabled={modal.action === 'edit'} onChange={event => setModal({ ...modal, email: event.target.value })} />
        <TextField label="Tỷ lệ (%)" inputMode="decimal" value={modal.percentage} onChange={event => setModal({ ...modal, percentage: event.target.value })} />
      </>}
    </OwnerDialog>}
  </>
}
