import PageIcon from '../../components/common/PageIcon'
import { translateApiError } from '../../utils/apiErrors'
import { useEffect, useId, useRef, useState } from 'react'
import { ownerStatusLabel } from './labels'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Table } from 'react-bootstrap'
import { Plus, ArrowLeft, Wallet, LockKeyhole, Search, FileText, Check } from 'lucide-react'
import { useOwner } from '../../contexts/ownerContext'
import { useOwnerResource } from '../../hooks/owner/useOwnerResource'
import { ownerApi } from '../../services/owner'
import { canEditAsset, canEditVault, CATEGORY_LABELS, dateLabel, validateDocument } from '../../utils/owner/rules'
import TextField from '../../components/common/TextField'
import OwnerAsyncState from '../../components/owner/OwnerAsyncState'
import OwnerDialog from '../../components/owner/OwnerDialog'
import DocumentsPage from './DocumentsPage'
import OwnerInstructions from '../../components/owner/OwnerInstructions'
import OwnerAssetSecret from '../../components/owner/OwnerAssetSecret'
import OwnerTypedSecretFields from '../../components/owner/OwnerTypedSecretFields'
import AssetTypeIcon from '../../components/common/AssetTypeIcon'
import { AssetTypeDescription } from '../../components/common/RoyalOrnaments'
import { assetFieldLabel, validateAssetFields, validateAssetMetadata } from '../../utils/owner/assetFields'
import { secretFromFields } from '../../utils/owner/secret'
import { USE_MOCK } from '../../utils/env'
import { getSessionRevision } from '../../utils/tokenStorage'

const validateMetadata = form => validateAssetMetadata(form, { requireInstructions: USE_MOCK })
const allocationLabel = asset => typeof asset?.allocatedPercentage === 'number' ? `Đã phân bổ ${asset.allocatedPercentage.toLocaleString('vi-VN')}%` : 'Chưa có dữ liệu phân bổ'
const detailPath = (vaultId, assetId) => `/owner/assets/vaults/${vaultId}/assets/${assetId}`

export default function AssetsPage() {
  const { vaultId, vault } = useOwner(), navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const search = params.get('search') || '', category = params.get('category') || '', page = Number(params.get('page')) || 1
  const assets = useOwnerResource('assets', vaultId, { search, category, page, pageSize: 20 }), types = useOwnerResource('assetTypes')
  const query = (name, value) => { const next = new URLSearchParams(params); next.set(name, value); if (name !== 'page') next.set('page', '1'); setParams(next, { replace: name === 'search' }) }
  const tab = params.get('tab') === 'documents'
  return <>
    <div className="own-tabs"><button aria-pressed={!tab} onClick={() => query('tab', '')}>Tài sản</button><button aria-pressed={tab} onClick={() => query('tab', 'documents')}>Tài liệu pháp lý</button></div>
    {tab ? <DocumentsPage /> : <>
      <header className="own-heading"><div><span className="own-eyebrow">HỒ SƠ CỦA BẠN</span><h1><PageIcon />Kho tài sản số</h1><p>Tổ chức hồ sơ, rà soát người nhận và chuẩn bị kế hoạch bàn giao.</p></div><button className="own-btn" disabled={!vaultId || !canEditVault(vault?.status)} onClick={() => navigate(`/owner/assets/vaults/${vaultId}/assets/new`)}><Plus size={17} />Thêm tài sản</button></header>
      {!vaultId ? <section className="own-panel own-state"><Wallet /><h2>Bắt đầu từ một kho lưu trữ</h2><p>Tạo kho trước khi thêm tài sản và mời người nhận.</p><Link className="own-btn" to="/owner/assets/vaults">Quản lý kho</Link></section> : <>
        <div className="own-summary"><div><span>Hồ sơ trong bộ lọc</span><strong>{assets.data?.totalCount ?? '—'}</strong></div><div><span>Trạng thái kho</span><strong>{vault ? ownerStatusLabel(vault.status) : 'Chưa có dữ liệu'}</strong></div></div>
        <section className="own-panel"><div className="own-toolbar"><label className="own-search"><Search size={17} /><span className="visually-hidden">Tìm tài sản</span><input value={search} onChange={e => query('search', e.target.value)} placeholder="Tìm tên tài sản…" /></label><label><span className="visually-hidden">Loại tài sản</span><select value={category} onChange={e => query('category', e.target.value)}><option value="">Tất cả loại tài sản</option>{types.data?.map(type => <option key={type.id} value={type.id}>{type.name}</option>)}</select></label></div>
          <OwnerAsyncState resource={assets} empty={assets.data?.items.length === 0 ? search || category ? 'Không có tài sản khớp bộ lọc' : 'Kho chưa có hồ sơ tài sản' : null}>
            <p className="own-scroll-cue" id="owner-assets-scroll">Vuốt ngang để xem thông tin và nút mở chi tiết →</p><div className="own-table-wrap own-assets-table" tabIndex={0} role="region" aria-label="Danh sách tài sản" aria-describedby="owner-assets-scroll"><Table><caption className="visually-hidden">Tài sản trong kho đang chọn</caption><thead><tr><th>Tài sản</th><th>Nhóm</th><th>Người thụ hưởng</th><th>Bảo mật</th><th>Cập nhật · UTC+7</th><th>Mở</th></tr></thead><tbody>{assets.data?.items.map(asset => <tr key={asset.id}><td><Link className="own-asset-link" to={detailPath(vaultId, asset.id)}><span className="own-asset-icon"><AssetTypeIcon category={asset.category} size={19} /></span><strong>{asset.name}</strong></Link></td><td>{types.data?.find(t => t.id === asset.category)?.name || CATEGORY_LABELS[asset.category] || 'Chưa phân loại'}</td><td>{USE_MOCK ? (asset.beneficiaryEmail ? `${asset.beneficiaryEmail} · ${ownerStatusLabel(asset.beneficiaryStatus)}` : 'Chưa có người nhận') : allocationLabel(asset)}</td><td>{asset.hasSecret === true ? 'Đã có thông tin bảo mật' : asset.hasSecret === false ? 'Chưa có thông tin bảo mật' : 'Chưa có dữ liệu'}</td><td>{dateLabel(asset.updatedAt)}</td><td><Link className="own-text-link" aria-label={`Chi tiết ${asset.name}`} to={detailPath(vaultId, asset.id)}>Xem →</Link></td></tr>)}</tbody></Table></div>
            <div className="own-pagination"><span>{assets.data?.totalCount ?? 0} hồ sơ · Trang {page}</span><div><button className="own-btn secondary" disabled={page <= 1} onClick={() => query('page', String(page - 1))}>Trước</button><button className="own-btn secondary" disabled={page * 20 >= (assets.data?.totalCount || 0)} onClick={() => query('page', String(page + 1))}>Sau</button></div></div>
          </OwnerAsyncState>
        </section><p className="own-footnote"><LockKeyhole size={14} /> Danh sách không tải mật khẩu hoặc khóa truy cập. Lời mời không đồng nghĩa cấp quyền tiếp nhận.</p>
      </>}
    </>}
  </>
}

function AssetInstructionsField({ value, onChange, error }) {
  const id = useId()
  return <div className="own-field">
    <label htmlFor={id}>Hướng dẫn bàn giao (bắt buộc)</label>
    <textarea id={id} required maxLength={2000} value={value} onChange={onChange}
      aria-invalid={error ? true : undefined} aria-describedby={error ? id + '-error' : undefined}
      className={error ? 'border-danger' : undefined} />
    {error && <span id={id + '-error'} className="av-error">{error}</span>}
  </div>
}

function validateSecretFields(category, fields) {
  const invalid = validateAssetFields(category, fields)
  if (invalid) return invalid
  try { secretFromFields(fields); return '' }
  catch (error) { return error.message }
}

export function AssetWizardPage() {
  const { vaultId } = useParams(), navigate = useNavigate()
  const { vaultResource: vault } = useOwner()
  const [step, setStep] = useState(1), [form, setForm] = useState({ name: '', category: 'BankAccount', description: '', provider: '', maskedIdentifier: '', handoverInstructions: '' })
  const [secretFields, setSecretFields] = useState([]), [confidentialContent, setConfidentialContent] = useState(''), [files, setFiles] = useState([]), [expected, setExpected] = useState(null)
  const types = useOwnerResource('assetTypes'), saveRequest = useRef(null)
  if (vault.data && expected === null) setExpected(vault.data.version)
  const submitting = useRef(false)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; saveRequest.current?.abort() }
  }, [])
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [cancel, setCancel] = useState(false)
  const [validateFields, setValidateFields] = useState(false), [fileError, setFileError] = useState('')
  const filesId = useId()
  const fieldErrors = validateFields ? validateMetadata(form) : {}
  const secretValidationError = validateFields ? validateSecretFields(form.category, secretFields) : ''
  const field = name => e => setForm(previous => ({ ...previous, [name]: e.target.value }))
  function next() {
    if (step === 2) {
      setValidateFields(true)
      if (Object.keys(validateMetadata(form)).length || fileError || validateSecretFields(form.category, secretFields)) return
    }
    setError('')
    setStep(value => value + 1)
  }
  async function save() {
    if (submitting.current) return; submitting.current = true; setBusy(true); setError('')
    const revision = getSessionRevision()
    const request = new AbortController()
    saveRequest.current = request
    const current = () => mounted.current && !request.signal.aborted && revision === getSessionRevision()
    try {
      const invalid = validateAssetFields(form.category, secretFields)
      if (invalid) { setError(invalid); return }
      const input = {
        ...form,
        vaultVersion: expected,
        secret: { ...secretFromFields(secretFields), ...(confidentialContent ? { confidentialContent } : {}) },
      }
      const asset = await ownerApi.createAsset(vaultId, input, { files, signal: request.signal })
      if (current()) navigate(detailPath(vaultId, asset.id), { replace: true })
    } catch (err) {
      if (current()) setError(translateApiError(err))
    } finally {
      saveRequest.current = null
      submitting.current = false
      if (current()) setBusy(false)
    }
  }
  return <><header className="own-heading"><div><span className="own-eyebrow">CHUẨN BỊ HỒ SƠ</span><h1><PageIcon />Thêm tài sản</h1><p>{USE_MOCK ? 'Thông tin cơ bản trước. Mời người nhận qua email sau khi có hồ sơ.' : 'Tạo hồ sơ trước, sau đó bổ sung hướng dẫn, tài liệu và phân bổ tài sản.'}</p></div><button className="own-btn secondary" disabled={busy} onClick={() => setCancel(true)}>Hủy</button></header><OwnerAsyncState resource={vault}><OwnerAsyncState resource={types}>
    <section className="own-panel own-wizard"><ol aria-label="Các bước tạo tài sản">{['Loại tài sản', 'Thông tin', 'Rà soát'].map((label, index) => <li key={label} aria-current={step === index + 1 ? 'step' : undefined}><b>{index + 1}</b><span>{label}</span></li>)}</ol><div className="own-wizard-body">
      {step === 1 && <><h2>Bạn muốn quản lý loại tài sản nào?</h2><p className="own-muted">Chọn nhóm để tổ chức hồ sơ và lưu thông tin bí mật theo nhu cầu.</p><div className="own-category-grid">{types.data?.filter(t => t.active).map(({ id: key, name: label }) => <label key={key} className="own-choice"><input type="radio" name="category" aria-label={label} aria-describedby={`asset-type-${key}-description`} checked={form.category === key} onChange={() => setForm({ ...form, category: key })} /><span className="own-choice-icon"><AssetTypeIcon category={key} size={28} /></span><span className="own-choice-copy"><strong>{label}</strong><AssetTypeDescription category={key} /></span><Check className="own-choice-check" size={15} aria-hidden="true" /></label>)}</div></>}
      {step === 2 && <>
        <h2>Thông tin hồ sơ</h2>
        <TextField label="Tên tài sản" value={form.name} onChange={field('name')} maxLength={100} error={fieldErrors.name} />
        <label className="own-field">Mô tả<textarea value={form.description} onChange={field('description')} maxLength={1000} /></label>
        {USE_MOCK && <><TextField label="Nhà cung cấp" value={form.provider} onChange={field('provider')} maxLength={100} error={fieldErrors.provider} />
        <TextField label="Định danh đã che bớt" value={form.maskedIdentifier} onChange={field('maskedIdentifier')} maxLength={100} placeholder="Ví dụ: •••• 1234" error={fieldErrors.maskedIdentifier} /></>}
        <label className="own-field">{USE_MOCK ? 'Nội dung mật giả lập' : 'Nội dung mật'}<textarea maxLength={4000} value={confidentialContent} onChange={e => setConfidentialContent(e.target.value)} autoComplete="off" /></label>
        {USE_MOCK && <><AssetInstructionsField value={form.handoverInstructions} onChange={field('handoverInstructions')} error={fieldErrors.handoverInstructions} />
        <div className="own-field">
          <label htmlFor={filesId}>Tài liệu PDF/JPG/PNG · tối đa 5 MB/tệp</label>
          <input id={filesId} type="file" multiple accept=".pdf,.jpg,.jpeg,.png"
            aria-invalid={fileError ? true : undefined} aria-describedby={fileError ? filesId + '-error' : undefined}
            className={fileError ? 'border-danger' : undefined} onChange={e => {
              const selected = Array.from(e.target.files || [])
              const invalid = selected.map(validateDocument).find(Boolean)
              setFileError(invalid || '')
              setFiles(invalid ? [] : selected)
            }} />
          {fileError && <span id={filesId + '-error'} className="av-error">{fileError}</span>}
        </div>
        <p className="own-muted">Chỉ nhập nội dung giả lập. Chưa có mã hóa thật trong mock.</p></>}
        <h3>Thông tin bí mật (tùy chọn)</h3>
        {secretValidationError && <p role="alert" className="own-error">{secretValidationError}</p>}
        <OwnerTypedSecretFields category={form.category} fields={secretFields} onChange={setSecretFields} />
      </>}
      {step === 3 && <><h2>Rà soát trước khi lưu</h2><dl className="own-details"><div><dt>Tên tài sản</dt><dd>{form.name}</dd></div><div><dt>Nhóm</dt><dd>{types.data?.find(t => t.id === form.category)?.name || CATEGORY_LABELS[form.category]}</dd></div><div><dt>Phân bổ</dt><dd>Thiết lập sau khi lưu</dd></div><div><dt>Mô tả</dt><dd>{form.description || 'Chưa nhập'}</dd></div><div><dt>Thông tin bí mật</dt><dd>{secretFields.length} trường được che</dd></div>{secretFields.map(row => <div key={row.id}><dt>{assetFieldLabel(form.category, row.key)}</dt><dd>••••••••</dd></div>)}</dl><div className="own-note">{USE_MOCK ? 'Kho chỉ ACTIVE sau khi mọi điều kiện kích hoạt đã đạt. Mời một người nhận cho tài sản sau khi lưu.' : 'Hướng dẫn bàn giao, tài liệu và phân bổ được lưu riêng từ hồ sơ tài sản.'}</div>{error && <p role="alert" className="own-error">{error}</p>}</>}
      <footer className="own-form-actions"><button className="own-btn secondary" disabled={step === 1 || busy} onClick={() => { setError(''); setStep(value => value - 1) }}>Quay lại</button>{step < 3 ? <button className="own-btn" onClick={next}>Tiếp tục</button> : <button className="own-btn" disabled={busy || !canEditVault(vault.data?.status)} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu hồ sơ'}</button>}</footer>
    </div></section>
  </OwnerAsyncState></OwnerAsyncState>{cancel && <OwnerDialog title="Bỏ hồ sơ đang nhập?" confirmLabel="Bỏ và về kho" onConfirm={() => navigate(`/owner/assets?vaultId=${vaultId}`)} onClose={() => setCancel(false)}><p>Thông tin chưa lưu sẽ được bỏ. Không có dữ liệu nào được lưu ở trình duyệt.</p></OwnerDialog>}</>
}

export function AssetDetailsPage() {
  const { vaultId, assetId } = useParams(), navigate = useNavigate()
  const asset = useOwnerResource('asset', vaultId, assetId), { vaultResource: vault } = useOwner(), types = useOwnerResource('assetTypes')
  const [edit, setEdit] = useState(null), [remove, setRemove] = useState(null)
  const [validateEdit, setValidateEdit] = useState(false)
  const editErrors = edit && validateEdit ? validateMetadata(edit) : {}
  const editField = name => event => setEdit({ ...edit, [name]: event.target.value })
  return <OwnerAsyncState resource={asset}><header className="own-heading"><div><Link className="own-text-link" to={`/owner/assets?vaultId=${vaultId}`}><ArrowLeft size={14} /> Về kho tài sản</Link><h1><PageIcon />{asset.data?.name}</h1><p>Hồ sơ tài sản và những bước chuẩn bị liên quan.</p></div><button className="own-btn secondary" disabled={!canEditAsset(vault.data?.status, asset.data?.status)} onClick={() => { setValidateEdit(false); setEdit({ ...asset.data }) }}>Chỉnh sửa</button></header><div className="own-columns"><section className="own-panel own-pad"><h2>Thông tin tài sản</h2><dl className="own-details"><div><dt>Nhóm</dt><dd>{types.data?.find(t => t.id === asset.data?.category)?.name || CATEGORY_LABELS[asset.data?.category] || 'Chưa phân loại'}</dd></div><div><dt>Trạng thái</dt><dd>{ownerStatusLabel(asset.data?.status)}</dd></div><div><dt>Cập nhật</dt><dd>{dateLabel(asset.data?.updatedAt)}</dd></div></dl><p>{asset.data?.description}</p>{USE_MOCK && <dl className="own-details"><div><dt>Nhà cung cấp</dt><dd>{asset.data?.provider || "Chưa nhập"}</dd></div><div><dt>Định danh đã che</dt><dd>{asset.data?.maskedIdentifier || "Chưa nhập"}</dd></div></dl>}<dl className="own-details"><div><dt>Người thụ hưởng</dt><dd>{USE_MOCK ? (asset.data?.beneficiaryEmail ? `${asset.data.beneficiaryEmail} · ${ownerStatusLabel(asset.data.beneficiaryStatus)}` : 'Chưa có người nhận') : allocationLabel(asset.data)}</dd></div><div><dt>Bảo mật</dt><dd>{asset.data?.hasSecret === true ? 'Đã có thông tin bảo mật' : asset.data?.hasSecret === false ? 'Chưa có thông tin bảo mật' : 'Chưa có dữ liệu'}</dd></div></dl></section><aside className="own-stack">{asset.data && <OwnerAssetSecret key={asset.data.id} vaultId={vaultId} asset={asset.data} editable={canEditAsset(vault.data?.status, asset.data?.status)} onRefresh={asset.reload} />}<section className="own-panel own-pad"><h2>Chuẩn bị chỉ định</h2><p>{USE_MOCK ? 'Mời người nhận qua email. Chỉ định có hiệu lực sau khi người nhận chấp nhận; không cấp quyền đọc bí mật.' : 'Phân bổ theo tỷ lệ cho người thụ hưởng. Quyền đọc nội dung bí mật chỉ mở theo quy trình bàn giao.'}</p><Link className="own-btn secondary" to={`/owner/beneficiaries?vaultId=${vaultId}&assetId=${assetId}`}>{USE_MOCK ? 'Quản lý lời mời →' : 'Quản lý phân bổ →'}</Link></section><section className="own-panel own-pad"><h2>Tài liệu liên quan</h2><p>Quản lý tài liệu theo đúng phạm vi tài sản.</p><Link className="own-text-link" to={`/owner/assets?vaultId=${vaultId}&tab=documents&assetId=${assetId}`}><FileText size={16} /> Mở tài liệu</Link></section><OwnerInstructions vaultId={vaultId} assetId={assetId} record={asset.data} disabled={!canEditAsset(vault.data?.status, asset.data?.status)} onRefresh={asset.reload} /><button className="own-btn danger" disabled={!canEditAsset(vault.data?.status, asset.data?.status)} onClick={() => setRemove({ version: asset.data.version })}>Gỡ hồ sơ tài sản</button></aside></div>
    {edit && <OwnerDialog title="Cập nhật tài sản" confirmLabel="Lưu thay đổi" onClose={() => setEdit(null)} onConfirm={async () => {
      setValidateEdit(true)
      if (Object.keys(validateMetadata(edit)).length) return false
      await ownerApi.updateAsset(vaultId, assetId, edit)
      asset.reload()
    }}>
      <TextField label="Tên tài sản" value={edit.name} maxLength={100} onChange={editField('name')} error={editErrors.name} />
      <label className="own-field">Loại tài sản<select value={edit.category} onChange={editField('category')}>{types.data?.filter(t => t.active).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
      {USE_MOCK && <><TextField label="Nhà cung cấp" maxLength={100} value={edit.provider || ''} onChange={editField('provider')} error={editErrors.provider} />
      <TextField label="Định danh đã che bớt" value={edit.maskedIdentifier || ''} onChange={editField('maskedIdentifier')} maxLength={100} placeholder="Ví dụ: •••• 1234" error={editErrors.maskedIdentifier} />
      <AssetInstructionsField value={edit.handoverInstructions || ''} onChange={editField('handoverInstructions')} error={editErrors.handoverInstructions} /></>}
      <label className="own-field">Mô tả<textarea value={edit.description} onChange={editField('description')} /></label>
    </OwnerDialog>}
    {remove && <OwnerDialog title="Gỡ hồ sơ tài sản?" confirmLabel="Xác nhận gỡ" onClose={() => setRemove(false)} onConfirm={async () => { await ownerApi.removeAsset(vaultId, assetId, remove.version); navigate(`/owner/assets?vaultId=${vaultId}`) }}><p>{USE_MOCK ? 'Hồ sơ và tài liệu liên quan sẽ được gỡ khỏi kho mô phỏng. Lời mời cho tài sản được thu hồi.' : 'Hồ sơ tài sản sẽ được gỡ khỏi kho. Máy chủ kiểm tra điều kiện trước khi thực hiện.'}</p></OwnerDialog>}
  </OwnerAsyncState>
}
