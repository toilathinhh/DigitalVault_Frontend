import PageIcon from '../../components/common/PageIcon'
import { translateApiError } from '../../utils/apiErrors'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Table } from 'react-bootstrap'
import { Upload, FileText, Download } from 'lucide-react'
import { useOwner } from '../../contexts/ownerContext'
import { useOwnerResource } from '../../hooks/owner/useOwnerResource'
import { ownerApi } from '../../services/owner'
import { canEditAsset, dateLabel, validateDocument } from '../../utils/owner/rules'
import OwnerAsyncState from '../../components/owner/OwnerAsyncState'
import { USE_MOCK } from '../../utils/env'
import OwnerDialog from '../../components/owner/OwnerDialog'
import FilePreviewModal from '../../components/common/FilePreviewModal'

export default function DocumentsPage() {
  const { vaultId, vault } = useOwner(), [params, setParams] = useSearchParams()
  const assets = useOwnerResource('assetOptions', vaultId)
  const assetId = params.get('assetId') || assets.data?.items[0]?.id || null
  const documents = useOwnerResource('documents', vaultId, assetId)
  const [file, setFile] = useState(null), [uploadVersion, setUploadVersion] = useState(null), [documentType, setDocumentType] = useState('Other'), [error, setError] = useState(''), [notice, setNotice] = useState(''), [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false), [progress, setProgress] = useState(null)
  const uploadRef = useRef(null)
  const downloadRef = useRef(null)
  const previewRef = useRef(null), previewUrl = useRef(null)
  const [preview, setPreview] = useState(null), [removing, setRemoving] = useState(null)
  function closePreview() {
    previewRef.current?.abort()
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current)
    previewUrl.current = null; setPreview(null)
  }
  useEffect(() => () => {
    previewRef.current?.abort()
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current)
  }, [vaultId, assetId])
  async function showPreview(document) {
    if (busy) return
    const request = new AbortController(); previewRef.current = request
    setBusy(true); setError('')
    try {
      const blob = await ownerApi.download(vaultId, assetId, document.id, request.signal)
      if (request.signal.aborted) return
      const mime = String(blob.type || document.contentType).split(';')[0].toLowerCase()
      if (!['application/pdf', 'image/png', 'image/jpeg'].includes(mime)) throw new Error('Định dạng này chỉ hỗ trợ tải xuống.')
      const previewText = mime === 'text/plain' ? await blob.text() : null
      if (request.signal.aborted) return
      const url = mime === 'text/plain' ? null : URL.createObjectURL(blob)
      previewUrl.current = url
      setPreview({ fileName: document.name, mimeType: mime, fileSize: document.size, uploadedAt: document.createdAt, previewText, url })
    } catch (err) { if (!request.signal.aborted) setError(translateApiError(err)) }
    finally { if (!request.signal.aborted) setBusy(false) }
  }
  useEffect(() => () => { uploadRef.current?.abort(); downloadRef.current?.abort() }, [vaultId, assetId])
  async function upload() {
    const controller = new AbortController(); uploadRef.current = controller
    setUploading(true); setProgress(null); setNotice('')
    try {
      await ownerApi.upload(vaultId, assetId, file, documentType, {
        signal: controller.signal, version: uploadVersion,
        onUploadProgress: event => {
          if (!controller.signal.aborted && event.total > 0) setProgress(Math.min(100, Math.round(event.loaded * 100 / event.total)))
        },
      })
      if (controller.signal.aborted) return false
      documents.reload(); setNotice('Tài liệu đã được hệ thống ghi nhận.')
    } catch (err) {
      if (!controller.signal.aborted) throw err
      documents.reload(); setNotice('Đã dừng yêu cầu. Kiểm tra danh sách trước khi thử lại.')
      return false
    } finally { if (uploadRef.current === controller) { uploadRef.current = null; setUploading(false) } }
  }
  async function download(document) {
    if (busy) return; setBusy(true); setError('')
    const controller = new AbortController(); downloadRef.current = controller
    try {
      const blob = await ownerApi.download(vaultId, assetId, document.id, controller.signal)
      if (controller.signal.aborted) return
      const url = URL.createObjectURL(blob)
      try { const a = window.document.createElement('a'); a.href = url; a.download = document.name; a.click() }
      finally { setTimeout(() => URL.revokeObjectURL(url), 1000) }
    } catch (err) { if (!controller.signal.aborted) setError(translateApiError(err)) } finally { if (downloadRef.current === controller) downloadRef.current = null; setBusy(false) }
  }
  return <><header className="own-heading"><div><span className="own-eyebrow">TÀI LIỆU LIÊN QUAN</span><h1><PageIcon />Tài liệu pháp lý</h1><p>Di chúc, bằng chứng sở hữu và tài liệu khác trong phạm vi từng tài sản.</p></div></header>{notice && !file && <p className="own-success" role="status">{notice}</p>}{error && <p className="own-error" role="alert">{error}</p>}
    {!vaultId ? <div className="own-note">Tạo kho trước khi quản lý tài liệu. <Link className="own-text-link" to="/owner/assets/vaults">Quản lý kho</Link></div> : <OwnerAsyncState resource={assets}>{!assets.data?.items.length ? <div className="own-note">Thêm tài sản trước khi quản lý tài liệu.</div> : <><label className="own-field own-asset-select">Tài sản<select aria-label="Tài sản" value={assetId} onChange={e => { const next = new URLSearchParams(params); next.set('assetId', e.target.value); next.set('tab', 'documents'); setParams(next); setFile(null); setError('') }}>{assets.data?.items.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label><div className="own-columns"><section className="own-panel"><div className="own-section-title"><h2>Danh sách tài liệu</h2></div><OwnerAsyncState resource={documents} empty={documents.data?.items.length === 0 ? 'Chưa có tài liệu liên quan' : null}><div className="own-table-wrap" tabIndex={0} role="region" aria-label="Danh sách tài liệu"><Table><caption className="visually-hidden">Tài liệu của tài sản đang chọn</caption><thead><tr><th>Tài liệu</th><th>Loại</th><th>Dung lượng</th><th>Tải xuống</th></tr></thead><tbody>{documents.data?.items.map(d => <tr key={d.id}><td><div className="own-asset-link"><FileText size={20} /><div><strong>{d.name}</strong><small className="own-muted d-block">{dateLabel(d.createdAt)}</small></div></div></td><td>{{ Will: 'Di chúc', OwnershipProof: 'Bằng chứng sở hữu', Other: 'Khác' }[d.documentType] || 'Chưa xác định'}</td><td>{Math.ceil(d.size / 1024)} KB</td><td><div className="own-inline-actions"><button className="own-btn secondary" disabled={busy} onClick={() => showPreview(d)}>Xem trước</button><button className="own-btn danger" disabled={!canEditAsset(vault?.status, assets.data?.items.find(a => a.id === assetId)?.status)} onClick={() => setRemoving({ ...d, vaultVersion: vault.version })}>Xóa tài liệu</button><button className="own-btn secondary" disabled={busy} onClick={() => download(d)}><Download size={16} />Tải tài liệu</button></div></td></tr>)}</tbody></Table></div></OwnerAsyncState></section><aside className="own-panel own-pad"><h2>Thêm tài liệu</h2><label className="own-field">Loại tài liệu<select aria-label="Loại tài liệu" value={documentType} onChange={e => setDocumentType(e.target.value)}><option value="Will">Di chúc</option><option value="OwnershipProof">Bằng chứng sở hữu</option><option value="Other">Khác</option></select></label><div className="own-upload"><Upload size={26} /><label htmlFor="owner-file">Chọn tài liệu</label><input id="owner-file" type="file" disabled={!canEditAsset(vault?.status, assets.data?.items.find(a => a.id === assetId)?.status)} accept=".pdf,.png,.jpg,.jpeg" onChange={e => { const selected = e.target.files?.[0]; const validation = validateDocument(selected); setError(validation); setFile(validation ? null : selected); setUploadVersion(vault.version); setNotice(''); e.target.value = '' }} /><p>PDF, PNG hoặc JPG · tối đa 5 MB</p></div><div className="own-note">Tải tài liệu lên không đồng nghĩa tài liệu đã được kiểm tra nội dung hoặc phê duyệt pháp lý.</div><p className="own-muted">{USE_MOCK ? 'Dữ liệu mô phỏng: tài liệu chỉ được giữ tạm trong bộ nhớ, chưa được mã hóa. Chỉ dùng tài liệu giả.' : 'Tài liệu được gửi đến hệ thống khi bạn xác nhận. Không tải lên thông tin đăng nhập hoặc khóa truy cập.'}</p></aside></div></>}</OwnerAsyncState>}
    {preview && <FilePreviewModal show onHide={closePreview} file={preview} />}
    {removing && <OwnerDialog title="Xóa tài liệu?" confirmLabel="Xác nhận xóa" onClose={() => setRemoving(null)} onConfirm={async () => { await ownerApi.removeDocument(vaultId, assetId, removing.id, removing.vaultVersion); documents.reload(); setNotice('Đã xóa tài liệu.') }}><p>{removing.name} sẽ bị xóa khỏi tài sản đang chọn.</p></OwnerDialog>}
    {file && <OwnerDialog title="Tải tài liệu lên?" confirmLabel="Tải lên" onClose={() => setFile(null)} onConfirm={upload} onCancelPending={() => uploadRef.current?.abort()}><p>{file.name} · {Math.ceil(file.size / 1024)} KB</p><p>Chỉ dùng tài liệu giả khi đang chạy dữ liệu mô phỏng. File chỉ được gửi khi bạn xác nhận.</p>{uploading && <div role="status"><progress aria-label="Tiến độ gửi tài liệu" max="100" value={progress ?? undefined} /><p>{progress === null ? 'Đang gửi tài liệu…' : `Đã gửi ${progress}% · đang chờ hệ thống xác nhận.`}</p></div>}{notice && <p role="status">{notice}</p>}</OwnerDialog>}
  </>
}
