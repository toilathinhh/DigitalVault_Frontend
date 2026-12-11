import { translateApiError } from '../../utils/apiErrors'
import { useEffect, useRef, useState } from 'react'
import { ownerStatusLabel } from './labels'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Table } from 'react-bootstrap'
import { Plus, ArrowLeft, Wallet, LockKeyhole, Search, FileText, Check } from 'lucide-react'
import { useOwner } from '../../contexts/ownerContext'
import { useOwnerResource } from '../../hooks/owner/useOwnerResource'
import { ownerApi } from '../../callapi/ownerApi'
import { canEditAsset, canEditVault, CATEGORY_LABELS, dateLabel } from '../../utils/owner/rules'
import TextField from '../../components/common/TextField'
import OwnerAsyncState from '../../components/owner/OwnerAsyncState'
import OwnerDialog from '../../components/owner/OwnerDialog'
import DocumentsPage from './DocumentsPage'
import OwnerInstructions from '../../components/owner/OwnerInstructions'
import OwnerAssetSecret from '../../components/owner/OwnerAssetSecret'
import OwnerTypedSecretFields from '../../components/owner/OwnerTypedSecretFields'
import AssetTypeIcon from '../../components/common/AssetTypeIcon'
import { AssetTypeDescription } from '../../components/common/RoyalOrnaments'
import { assetFieldLabel, validateAssetFields } from '../../utils/owner/assetFields'
import { secretFromFields } from '../../utils/owner/secret'
import { getSessionRevision } from '../../utils/tokenStorage'

const detailPath = (vaultId, assetId) => `/owner/assets/vaults/${vaultId}/assets/${assetId}`

export default function AssetsPage() {
  const { vaultId, vault } = useOwner(), navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const search = params.get('search') || '', category = params.get('category') || '', page = Number(params.get('page')) || 1
  const assets = useOwnerResource('assets', vaultId, { search, category, page, pageSize: 20 })
  const query = (name, value) => { const next = new URLSearchParams(params); next.set(name, value); if (name !== 'page') next.set('page', '1'); setParams(next, { replace: name === 'search' }) }
  const tab = params.get('tab') === 'documents'
  return <>
    <div className="own-tabs"><button aria-pressed={!tab} onClick={() => query('tab', '')}>Tài sản</button><button aria-pressed={tab} onClick={() => query('tab', 'documents')}>Tài liệu pháp lý</button></div>
    {tab ? <DocumentsPage /> : <>
      <header className="own-heading"><div><span className="own-eyebrow">HỒ SƠ CỦA BẠN</span><h1>Kho tài sản số</h1><p>Tổ chức hồ sơ, rà soát phân bổ và chuẩn bị kế hoạch bàn giao.</p></div><button className="own-btn" disabled={!vaultId || !canEditVault(vault?.status)} onClick={() => navigate(`/owner/assets/vaults/${vaultId}/assets/new`)}><Plus size={17} />Thêm tài sản</button></header>
      {!vaultId ? <section className="own-panel own-state"><Wallet /><h2>Bắt đầu từ một kho lưu trữ</h2><p>Tạo kho trước khi thêm tài sản và thiết lập phân bổ.</p><Link className="own-btn" to="/owner/assets/vaults">Quản lý kho</Link></section> : <>
        <div className="own-summary"><div><span>Hồ sơ trong bộ lọc</span><strong>{assets.data?.totalCount ?? '—'}</strong></div><div><span>Trạng thái kho</span><strong>{vault ? ownerStatusLabel(vault.status) : 'Chưa có dữ liệu'}</strong></div></div>
        <section className="own-panel"><div className="own-toolbar"><label className="own-search"><Search size={17} /><span className="visually-hidden">Tìm tài sản</span><input value={search} onChange={e => query('search', e.target.value)} placeholder="Tìm tên tài sản hoặc mô tả…" /></label><label><span className="visually-hidden">Loại tài sản</span><select value={category} onChange={e => query('category', e.target.value)}><option value="">Tất cả loại tài sản</option>{Object.entries(CATEGORY_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label></div>
          <OwnerAsyncState resource={assets} empty={assets.data?.items.length === 0 ? search || category ? 'Không có tài sản khớp bộ lọc' : 'Kho chưa có hồ sơ tài sản' : null}>
            <p className="own-scroll-cue" id="owner-assets-scroll">Vuốt ngang để xem thông tin và nút mở chi tiết →</p><div className="own-table-wrap own-assets-table" tabIndex={0} role="region" aria-label="Danh sách tài sản" aria-describedby="owner-assets-scroll"><Table><caption className="visually-hidden">Tài sản trong kho đang chọn</caption><thead><tr><th>Tài sản</th><th>Nhóm</th><th>Phân bổ</th><th>Bảo mật</th><th>Cập nhật · UTC+7</th><th>Mở</th></tr></thead><tbody>{assets.data?.items.map(asset => <tr key={asset.id}><td><Link className="own-asset-link" to={detailPath(vaultId, asset.id)}><span className="own-asset-icon"><AssetTypeIcon category={asset.category} size={19} /></span><strong>{asset.name}</strong></Link></td><td>{CATEGORY_LABELS[asset.category] || 'Chưa phân loại'}</td><td>{typeof asset.allocatedPercentage === 'number' ? `${asset.allocatedPercentage.toLocaleString('vi-VN')}%` : 'Chưa có dữ liệu'}</td><td>{asset.hasSecret === true ? 'Đã có thông tin bảo mật' : asset.hasSecret === false ? 'Chưa có thông tin bảo mật' : 'Chưa có dữ liệu'}</td><td>{dateLabel(asset.updatedAt)}</td><td><Link className="own-text-link" aria-label={`Chi tiết ${asset.name}`} to={detailPath(vaultId, asset.id)}>Xem →</Link></td></tr>)}</tbody></Table></div>
            <div className="own-pagination"><span>{assets.data?.totalCount ?? 0} hồ sơ · Trang {page}</span><div><button className="own-btn secondary" disabled={page <= 1} onClick={() => query('page', String(page - 1))}>Trước</button><button className="own-btn secondary" disabled={page * 20 >= (assets.data?.totalCount || 0)} onClick={() => query('page', String(page + 1))}>Sau</button></div></div>
          </OwnerAsyncState>
        </section><p className="own-footnote"><LockKeyhole size={14} /> Danh sách không tải mật khẩu hoặc khóa truy cập. Phân bổ không đồng nghĩa cấp quyền tiếp nhận.</p>
      </>}
    </>}
  </>
}

export function AssetWizardPage() {
  const { vaultId } = useParams(), navigate = useNavigate()
  const { vaultResource: vault } = useOwner()
  const [step, setStep] = useState(1), [form, setForm] = useState({ name: '', category: 'BankAccount', description: '' })
  const [secretFields, setSecretFields] = useState([])
  const submitting = useRef(false)
  const mounted = useRef(false)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [cancel, setCancel] = useState(false)
  const field = name => e => setForm(previous => ({ ...previous, [name]: e.target.value }))
  function next() { if (step === 2) { const invalid = validateAssetFields(form.category, secretFields); if (invalid) { setError(invalid); return } try { secretFromFields(secretFields) } catch (err) { setError(err.message); return } } if (step === 2 && !form.name.trim()) { setError('Vui lòng nhập tên tài sản.'); return } setError(''); setStep(value => value + 1) }
  async function save() {
    if (submitting.current) return; submitting.current = true; setBusy(true); setError('')
    const revision = getSessionRevision()
    try { const invalid = validateAssetFields(form.category, secretFields); if (invalid) throw new Error(invalid); const input = { ...form, ...(secretFields.length ? { secret: secretFromFields(secretFields) } : {}) }; const asset = await ownerApi.createAsset(vaultId, input); if (mounted.current && revision === getSessionRevision()) { setSecretFields([]); navigate(detailPath(vaultId, asset.id), { replace: true }) } }
    catch (err) { if (mounted.current && revision === getSessionRevision()) setError(translateApiError(err)) } finally { submitting.current = false; if (mounted.current) setBusy(false) }
  }
  return <><header className="own-heading"><div><span className="own-eyebrow">CHUẨN BỊ HỒ SƠ</span><h1>Thêm tài sản</h1><p>Thông tin cơ bản trước. Phân bổ theo email sau khi có hồ sơ.</p></div><button className="own-btn secondary" disabled={busy} onClick={() => setCancel(true)}>Hủy</button></header><OwnerAsyncState resource={vault}>
    <section className="own-panel own-wizard"><ol aria-label="Các bước tạo tài sản">{['Loại tài sản', 'Thông tin', 'Rà soát'].map((label, index) => <li key={label} aria-current={step === index + 1 ? 'step' : undefined}><b>{index + 1}</b><span>{label}</span></li>)}</ol><div className="own-wizard-body">
      {step === 1 && <><h2>Bạn muốn quản lý loại tài sản nào?</h2><p className="own-muted">Chọn nhóm để tổ chức hồ sơ và lưu thông tin bí mật theo nhu cầu.</p><div className="own-category-grid">{Object.entries(CATEGORY_LABELS).map(([key, label]) => <label key={key} className="own-choice"><input type="radio" name="category" aria-label={label} aria-describedby={`asset-type-${key}-description`} checked={form.category === key} onChange={() => setForm({ ...form, category: key })} /><span className="own-choice-icon"><AssetTypeIcon category={key} size={28} /></span><span className="own-choice-copy"><strong>{label}</strong><AssetTypeDescription category={key} /></span><Check className="own-choice-check" size={15} aria-hidden="true" /></label>)}</div></>}
      {step === 2 && <><h2>Thông tin hồ sơ</h2><TextField label="Tên tài sản" value={form.name} onChange={field('name')} maxLength={100} error={error} /><label className="own-field">Mô tả<textarea value={form.description} onChange={field('description')} maxLength={1000} /></label><h3>Thông tin bí mật (tùy chọn)</h3><OwnerTypedSecretFields category={form.category} fields={secretFields} onChange={setSecretFields} /></>}
      {step === 3 && <><h2>Rà soát trước khi lưu</h2><dl className="own-details"><div><dt>Tên tài sản</dt><dd>{form.name}</dd></div><div><dt>Nhóm</dt><dd>{CATEGORY_LABELS[form.category]}</dd></div><div><dt>Phân bổ</dt><dd>Thiết lập sau khi lưu</dd></div><div><dt>Mô tả</dt><dd>{form.description || 'Chưa nhập'}</dd></div><div><dt>Thông tin bí mật</dt><dd>{secretFields.length} trường được che</dd></div>{secretFields.map(row => <div key={row.id}><dt>{assetFieldLabel(form.category, row.key)}</dt><dd>••••••••</dd></div>)}</dl><div className="own-note">Kho hoạt động ngay; checklist sẵn sàng chỉ mang tính tham khảo. Bạn có thể tiếp tục thiết lập phân bổ sau khi lưu.</div>{error && <p role="alert" className="own-error">{error}</p>}</>}
      <footer className="own-form-actions"><button className="own-btn secondary" disabled={step === 1 || busy} onClick={() => { setError(''); setStep(value => value - 1) }}>Quay lại</button>{step < 3 ? <button className="own-btn" onClick={next}>Tiếp tục</button> : <button className="own-btn" disabled={busy || !canEditVault(vault.data?.status)} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu hồ sơ'}</button>}</footer>
    </div></section>
  </OwnerAsyncState>{cancel && <OwnerDialog title="Bỏ hồ sơ đang nhập?" confirmLabel="Bỏ và về kho" onConfirm={() => navigate(`/owner/assets?vaultId=${vaultId}`)} onClose={() => setCancel(false)}><p>Thông tin chưa lưu sẽ được bỏ. Không có dữ liệu nào được lưu ở trình duyệt.</p></OwnerDialog>}</>
}

export function AssetDetailsPage() {
  const { vaultId, assetId } = useParams(), navigate = useNavigate()
  const asset = useOwnerResource('asset', vaultId, assetId), { vaultResource: vault } = useOwner()
  const [edit, setEdit] = useState(null), [remove, setRemove] = useState(false)
  return <OwnerAsyncState resource={asset}><header className="own-heading"><div><Link className="own-text-link" to={`/owner/assets?vaultId=${vaultId}`}><ArrowLeft size={14} /> Về kho tài sản</Link><h1>{asset.data?.name}</h1><p>Hồ sơ tài sản và những bước chuẩn bị liên quan.</p></div><button className="own-btn secondary" disabled={!canEditAsset(vault.data?.status, asset.data?.status)} onClick={() => setEdit({ ...asset.data })}>Chỉnh sửa</button></header><div className="own-columns"><section className="own-panel own-pad"><h2>Thông tin tài sản</h2><dl className="own-details"><div><dt>Nhóm</dt><dd>{CATEGORY_LABELS[asset.data?.category] || 'Chưa phân loại'}</dd></div><div><dt>Trạng thái</dt><dd>{ownerStatusLabel(asset.data?.status)}</dd></div><div><dt>Cập nhật</dt><dd>{dateLabel(asset.data?.updatedAt)}</dd></div></dl><p>{asset.data?.description}</p><dl className="own-details"><div><dt>Phân bổ</dt><dd>{typeof asset.data?.allocatedPercentage === 'number' ? `${asset.data.allocatedPercentage.toLocaleString('vi-VN')}%` : 'Chưa có dữ liệu'}</dd></div><div><dt>Bảo mật</dt><dd>{asset.data?.hasSecret === true ? 'Đã có thông tin bảo mật' : asset.data?.hasSecret === false ? 'Chưa có thông tin bảo mật' : 'Chưa có dữ liệu'}</dd></div></dl></section><aside className="own-stack">{asset.data && <OwnerAssetSecret key={asset.data.id} vaultId={vaultId} asset={asset.data} editable={canEditAsset(vault.data?.status, asset.data?.status)} onRefresh={asset.reload} />}<section className="own-panel own-pad"><h2>Chuẩn bị chỉ định</h2><p>Phân bổ theo email tài khoản đang hoạt động. Chỉ định không cấp quyền đọc bí mật.</p><Link className="own-btn secondary" to={`/owner/beneficiaries?vaultId=${vaultId}&assetId=${assetId}`}>Quản lý phân bổ →</Link></section><section className="own-panel own-pad"><h2>Tài liệu liên quan</h2><p>Quản lý tài liệu theo đúng phạm vi tài sản.</p><Link className="own-text-link" to={`/owner/assets?vaultId=${vaultId}&tab=documents&assetId=${assetId}`}><FileText size={16} /> Mở tài liệu</Link></section><OwnerInstructions vaultId={vaultId} assetId={assetId} record={asset.data} disabled={!canEditAsset(vault.data?.status, asset.data?.status)} onRefresh={asset.reload} /><button className="own-btn danger" disabled={!canEditAsset(vault.data?.status, asset.data?.status)} onClick={() => setRemove(true)}>Gỡ hồ sơ tài sản</button></aside></div>
    {edit && <OwnerDialog title="Cập nhật tài sản" confirmLabel="Lưu thay đổi" onClose={() => setEdit(null)} onConfirm={async () => { await ownerApi.updateAsset(vaultId, assetId, edit); asset.reload() }}><TextField label="Tên tài sản" value={edit.name} maxLength={100} onChange={e => setEdit({ ...edit, name: e.target.value })} /><label className="own-field">Mô tả<textarea value={edit.description} onChange={e => setEdit({ ...edit, description: e.target.value })} /></label></OwnerDialog>}
    {remove && <OwnerDialog title="Gỡ hồ sơ tài sản?" confirmLabel="Xác nhận gỡ" onClose={() => setRemove(false)} onConfirm={async () => { await ownerApi.removeAsset(vaultId, assetId); navigate(`/owner/assets?vaultId=${vaultId}`) }}><p>Hồ sơ sẽ được ẩn và các phân bổ liên quan bị thu hồi. Dữ liệu không bị xóa vĩnh viễn.</p></OwnerDialog>}
  </OwnerAsyncState>
}
