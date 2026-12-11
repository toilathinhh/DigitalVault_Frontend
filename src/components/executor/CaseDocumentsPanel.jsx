import { useId, useRef, useState } from 'react'
import { Download, FileText, Upload } from 'lucide-react'
import * as executorApi from '../../callapi/executorApi'
import { translateApiError, translateFieldErrors } from '../../utils/apiErrors'
import { formatDateTime, formatFileSize } from '../../utils/formatters'
import { DOCUMENT_TYPES, documentTypeLabel } from '../../utils/handoverStatus'
import { saveBlob } from '../../utils/saveBlob'
import Alert from '../common/Alert'

/** Một dòng chọn tệp + nút tải lên. */
function UploadRow({ label, buttonLabel, busy, onUpload, extra }) {
  const id = useId()
  const inputRef = useRef(null)
  const [file, setFile] = useState(null)
  const [error, setError] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    if (!file) {
      setError('Vui lòng chọn tệp.')
      return
    }
    setError('')
    const ok = await onUpload(file)
    if (ok) {
      setFile(null)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  return (
    <form onSubmit={submit} noValidate aria-label={`Nộp ${label.toLowerCase()}`}>
      {extra}
      <div className="ex-upload-row">
        <div className="av-field mb-0">
          <label className="av-label" htmlFor={id}>{label}</label>
          <input
            ref={inputRef}
            id={id}
            type="file"
            className={`av-input ex-file-input ${error ? 'is-invalid' : ''}`.trim()}
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null)
              setError('')
            }}
          />
          {error && <div className="av-error">{error}</div>}
        </div>
        <button type="submit" className="av-btn is-sm" disabled={busy}>
          <Upload size={16} aria-hidden="true" /> {busy ? 'Đang tải lên…' : buttonLabel}
        </button>
      </div>
    </form>
  )
}

/**
 * Giấy tờ của hồ sơ: danh sách + tải về; khi `editable` thì cho nộp giấy chứng tử (không bắt buộc) và giấy tờ khác.
 * onUploaded(doc) để trang cha tải lại hồ sơ.
 */
export default function CaseDocumentsPanel({ caseId, documents, editable, onUploaded }) {
  const typeId = useId()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [docType, setDocType] = useState(DOCUMENT_TYPES[0].value)
  const [downloadingId, setDownloadingId] = useState(null)

  const upload = async (kind, file) => {
    setBusy(kind)
    setError('')
    setInfo('')
    try {
      const doc = kind === 'death'
        ? await executorApi.uploadDeathCertificate(caseId, file)
        : await executorApi.uploadCaseDocument(caseId, file, docType)
      setInfo(`Đã nộp "${doc.fileName}".`)
      onUploaded?.(doc)
      return true
    } catch (err) {
      const fields = Object.values(translateFieldErrors(err))
      setError(fields[0] || translateApiError(err))
      return false
    } finally {
      setBusy('')
    }
  }

  const download = async (doc) => {
    setDownloadingId(doc.documentId)
    setError('')
    try {
      saveBlob(await executorApi.downloadCaseDocument(caseId, doc.documentId), doc.fileName)
    } catch (err) {
      setError(translateApiError(err))
    } finally {
      setDownloadingId(null)
    }
  }

  return (
    <section className="av-panel" aria-labelledby="ex-docs-title">
      <h2 id="ex-docs-title" className="ex-panel-title">Giấy tờ đã nộp</h2>
      <Alert>{error}</Alert>
      <Alert variant="success">{info}</Alert>

      {documents.length === 0 ? (
        <p className="av-muted mb-0">Chưa có giấy tờ nào.</p>
      ) : (
        <div className="av-table-wrap">
          <table className="av-table">
            <caption className="visually-hidden">Giấy tờ đã nộp</caption>
            <thead>
              <tr><th>Tệp</th><th>Loại</th><th>Vòng</th><th>Ngày nộp</th><th><span className="visually-hidden">Tải về</span></th></tr>
            </thead>
            <tbody>
              {documents.map((d) => (
                <tr key={d.documentId}>
                  <td>
                    <div className="d-flex align-items-center gap-2">
                      <FileText size={16} aria-hidden="true" />
                      <span>{d.fileName}</span>
                    </div>
                    <div className="av-muted fs-14">{formatFileSize(d.sizeBytes)}</div>
                  </td>
                  <td>{documentTypeLabel(d.documentType)}</td>
                  <td>{d.reviewRound}</td>
                  <td>{formatDateTime(d.createdAt)}</td>
                  <td>
                    <button
                      type="button"
                      className="av-ghost-btn is-sm"
                      onClick={() => download(d)}
                      disabled={downloadingId === d.documentId}
                      aria-label={`Tải về ${d.fileName}`}
                    >
                      <Download size={16} aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editable && (
        <div className="ex-upload">
          <UploadRow
            label="Giấy chứng tử (không bắt buộc)"
            buttonLabel="Nộp giấy chứng tử"
            busy={busy === 'death'}
            onUpload={(file) => upload('death', file)}
          />
          <UploadRow
            label="Giấy tờ khác"
            buttonLabel="Nộp giấy tờ"
            busy={busy === 'other'}
            onUpload={(file) => upload('other', file)}
            extra={(
              <div className="av-field">
                <label className="av-label" htmlFor={typeId}>Loại giấy tờ</label>
                <select id={typeId} className="av-input" value={docType} onChange={(e) => setDocType(e.target.value)}>
                  {DOCUMENT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>
            )}
          />
        </div>
      )}
    </section>
  )
}
