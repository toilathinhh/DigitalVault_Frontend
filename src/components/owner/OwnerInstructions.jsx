import { useState } from 'react'
import { ownerApi } from '../../services/owner'
import { USE_MOCK } from '../../utils/env'
import OwnerDialog from './OwnerDialog'

export default function OwnerInstructions({ vaultId, assetId, record, disabled, onRefresh }) {
  const [draft, setDraft] = useState(null), [notice, setNotice] = useState('')
  const known = record && Object.hasOwn(record, 'handoverInstructions')
  async function save() {
    try {
      const input = { instructions: draft.text, version: draft.version }
      if (assetId) await ownerApi.saveAssetInstructions(vaultId, assetId, input)
      else await ownerApi.saveVaultInstructions(vaultId, input)
      onRefresh(); setNotice('Hướng dẫn đã được hệ thống ghi nhận.')
    } catch (error) { if (error.status === 409) onRefresh(); throw error }
  }
  return <section className="own-panel own-pad"><h2>Hướng dẫn bàn giao</h2>
    <p className="own-instructions">{known ? record.handoverInstructions || 'Chưa có hướng dẫn.' : 'Chưa nhận nội dung hướng dẫn.'}</p>
    {notice && <p role="status" className="own-success">{notice}</p>}
    <button className="own-btn secondary" disabled={disabled || !known || !record.version} onClick={() => { setNotice(''); setDraft({ text: record.handoverInstructions || '', version: record.version }) }}>Cập nhật hướng dẫn</button>
    <p className="own-muted">Không nhập mật khẩu hoặc khóa truy cập. Nội dung chỉ được gửi khi bạn xác nhận lưu.</p>
    {draft && <OwnerDialog title="Cập nhật hướng dẫn bàn giao" confirmLabel="Lưu hướng dẫn" onClose={() => setDraft(null)} onConfirm={save}>
      <label className="own-field">Nội dung hướng dẫn<textarea aria-label="Nội dung hướng dẫn" autoComplete="off" maxLength={USE_MOCK ? 2000 : 4000} value={draft.text} onChange={e => setDraft({ ...draft, text: e.target.value })} /></label>
      <p className="own-muted">{USE_MOCK ? 'Tối đa 2.000 ký tự. Hướng dẫn tài sản là bắt buộc.' : 'Tối đa 4.000 ký tự. Có thể để trống để xóa hướng dẫn.'}</p>
    </OwnerDialog>}
  </section>
}
