import { useEffect, useRef, useState } from 'react'
import { ownerApi } from '../../services/owner'
import { useAuth } from '../../hooks/useAuth'
import { USE_MOCK } from '../../utils/env'
import { getSessionRevision } from '../../utils/tokenStorage'
import { secretError, secretFromFields } from '../../utils/owner/secret'
import OwnerDialog from './OwnerDialog'
import OwnerTypedSecretFields from './OwnerTypedSecretFields'
import { assetFieldLabel, validateAssetFields } from '../../utils/owner/assetFields'
import AvModal from '../common/AvModal'

function SecretRequest({ vaultId, assetId, category, onRetry }) {
  const [state, setState] = useState({ loading: true, data: null, error: null })
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    let current = true
    const controller = new AbortController(), revision = getSessionRevision()
    Promise.resolve().then(() => {
      controller.signal.throwIfAborted()
      return ownerApi.secret(vaultId, assetId, controller.signal)
    }).then(dto => {
      if (dto?.secret == null || secretError(dto.secret)) throw new Error('SECRET_CONTRACT_MISMATCH')
      if (current && revision === getSessionRevision()) setState({ loading: false, data: dto.secret, error: null })
    }).catch(error => {
      if (current && revision === getSessionRevision()) setState({ loading: false, data: null, error })
    })
    return () => { current = false; controller.abort() }
  }, [vaultId, assetId])
  if (state.loading) return <p role="status" aria-label="Đang tải thông tin bí mật">Đang tải thông tin bí mật…</p>
  if (state.error) return <div role="alert"><p>{state.error.status === 404 ? 'Không tìm thấy tài sản thuộc tài khoản của bạn.' : state.error.status === 403 ? 'Bạn không có quyền đọc thông tin bí mật.' : 'Không thể tải thông tin bí mật. Kiểm tra phiên đăng nhập và kết nối.'}</p><button className="own-btn secondary" onClick={onRetry}>Thử tải lại bí mật</button></div>
  const entries = Object.entries(state.data)
  return <>
    {!entries.length ? <p>Tài sản chưa có thông tin bí mật.</p> : <>
      <button className="own-btn secondary" onClick={() => setVisible(value => !value)}>{visible ? 'Che giá trị' : 'Hiện giá trị'}</button>
      {entries.map(([key, value]) => <label className="own-field" key={key}>{assetFieldLabel(category, key)}<input aria-label={`Giá trị ${assetFieldLabel(category, key)}`} type={visible ? 'text' : 'password'} readOnly value={value} autoComplete="off" spellCheck={false} /></label>)}
    </>}
    <p className="own-muted">Đóng cửa sổ sẽ xóa thông tin đã tải khỏi màn hình. Không chia sẻ hoặc lưu trên thiết bị dùng chung.</p>
  </>
}

function SecretEditor({ vaultId, asset, clear, onClose, onSaved }) {
  const [fields, setFields] = useState([]), [original] = useState(asset)
  const [content, setContent] = useState('')
  const mounted = useRef(false)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  return <OwnerDialog title={clear ? 'Xóa thông tin bí mật?' : 'Thay thông tin bí mật'} confirmLabel={clear ? 'Xác nhận xóa bí mật' : 'Lưu thông tin bí mật'} onClose={onClose} onConfirm={async () => {
    if (!clear && !fields.length && !content) throw new Error('Nhập nội dung mật hoặc ít nhất một trường để thay thông tin bí mật.')
    const invalid = !clear && validateAssetFields(asset.category, fields)
    if (invalid) throw new Error(invalid)
    const secret = clear ? {} : { ...secretFromFields(fields), ...(content ? { confidentialContent: content } : {}) }
    const revision = getSessionRevision()
    try {
      await ownerApi.updateAsset(vaultId, asset.id, { name: asset.name, category: asset.category, description: asset.description, version: original.version, secret })
    } catch (error) {
      if (error.status === 409) throw new Error('Dữ liệu đã thay đổi. Đóng hộp thoại và tải lại tài sản trước khi thử lại; bản nhập hiện tại chưa được lưu.', { cause: error })
      throw new Error('Chưa lưu được thông tin bí mật. Kiểm tra quyền, phiên đăng nhập và kết nối rồi thử lại.', { cause: error })
    }
    if (!mounted.current || revision !== getSessionRevision()) return false
    setFields([])
    onSaved()
  }}>
    {clear ? <p>Toàn bộ trường bí mật của tài sản này sẽ được xóa. Thông tin hồ sơ và phân bổ người nhận được giữ lại.</p> : <><p>{USE_MOCK ? 'Nhập toàn bộ thông tin mới để thay thế. Chỉ sử dụng nội dung giả lập trong mock.' : 'Nhập toàn bộ thông tin mới để thay thế. Nội dung chỉ được gửi khi bạn xác nhận.'}</p><label className="own-field">{USE_MOCK ? 'Nội dung mật giả lập' : 'Nội dung mật'}<textarea autoComplete="off" maxLength={4000} value={content} onChange={e => setContent(e.target.value)} /></label><OwnerTypedSecretFields category={asset.category} fields={fields} onChange={setFields} /></>}
  </OwnerDialog>
}

export default function OwnerAssetSecret({ vaultId, asset, editable, onRefresh }) {
  const ownerId = useAuth().user?.userId
  const [mode, setMode] = useState(null), [attempt, setAttempt] = useState(0)
  const identity = `${ownerId}:${vaultId}:${asset.id}`
  return <section className="own-panel own-pad">
    <h2>Thông tin bí mật</h2>
    <p>{asset.hasSecret ? 'Bí mật chỉ hiện khi bấm Xem.' : 'Tài sản chưa có thông tin bí mật.'}</p>
    <div className="own-inline-actions">
      <button className="own-btn secondary" onClick={() => { setAttempt(0); setMode('read') }}>Xem thông tin bí mật</button>
      <button className="own-btn secondary" disabled={!editable} onClick={() => setMode('replace')}>Thay thông tin bí mật</button>
      <button className="own-btn danger" disabled={!editable || !asset.hasSecret} onClick={() => setMode('clear')}>Xóa thông tin bí mật</button>
    </div>
    {mode === 'read' && <AvModal key={identity} show title="Thông tin bí mật của tài sản" onHide={() => setMode(null)} className="own-modal" footer={<button className="own-btn secondary" onClick={() => setMode(null)}>Đóng thông tin bí mật</button>}><SecretRequest key={`${identity}:${attempt}`} vaultId={vaultId} assetId={asset.id} category={asset.category} onRetry={() => setAttempt(n => n + 1)} /></AvModal>}
    {(mode === 'replace' || mode === 'clear') && <SecretEditor key={`${identity}:${mode}`} vaultId={vaultId} asset={asset} clear={mode === 'clear'} onClose={() => setMode(null)} onSaved={() => { setMode(null); onRefresh() }} />}
  </section>
}
