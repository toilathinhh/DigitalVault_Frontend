import { beneficiaryCaseStatus, beneficiaryTimeline } from '../../utils/beneficiaryTimeline'
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CheckCircle2, Eye, FileText, Lock, ShieldAlert } from 'lucide-react'
import {
  downloadBeneficiaryDocument,
  formatCategoryLabel,
  getBeneficiaryDesignations,
  getBeneficiaryInheritanceDetail,
  getBeneficiaryInheritanceDocuments,  getStepUpStatus,
} from '../../callapi/beneficiaryApi'
import AssetSecretViewer from '../../components/beneficiary/AssetSecretViewer'
import InheritanceProgressTimeline from '../../components/beneficiary/InheritanceProgressTimeline'
import ReceiptDetailModal from '../../components/beneficiary/ReceiptDetailModal'
import StepUpOtpModal from '../../components/beneficiary/StepUpOtpModal'
import StepUpStatusBanner from '../../components/beneficiary/StepUpStatusBanner'
import Alert from '../../components/common/Alert'
import FilePreviewModal from '../../components/common/FilePreviewModal'
import PageHeader from '../../components/common/PageHeader'
import StatusBadge from '../../components/common/StatusBadge'
import { useAuth } from '../../hooks/useAuth'
import { translateApiError } from '../../utils/apiErrors'
import { formatDateTime, formatFileSize } from '../../utils/formatters'

/** Trang chi tiết tài sản bàn giao: gọi đúng GET /beneficiary/inheritances/{grantId} + /documents + /content theo Swagger BE. */
export default function BeneficiaryAssetDetailPage() {
  const { grantId } = useParams()
  const { user } = useAuth()
  const userEmail = user?.email || ''
  const [grant, setGrant] = useState(null)
  const [documents, setDocuments] = useState([])
  const [ownerName, setOwnerName] = useState('')
  const [stepUp, setStepUp] = useState(() => getStepUpStatus(userEmail))
  const [loading, setLoading] = useState(true)
  const [errorCode, setErrorCode] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [otpModalOpen, setOtpModalOpen] = useState(false)
  const [previewFile, setPreviewFile] = useState(null)
  const [docLoadingId, setDocLoadingId] = useState('')
  const [docError, setDocError] = useState('')
  const [receiptModalOpen, setReceiptModalOpen] = useState(false)
  const [confirmedMeta, setConfirmedMeta] = useState(null)
  const [confirmBanner, setConfirmBanner] = useState('')

  const closePreview = () => {
    if (previewFile?.url && previewFile.url.startsWith('blob:') && typeof URL?.revokeObjectURL === 'function') {
      URL.revokeObjectURL(previewFile.url)
    }
    setPreviewFile(null)
  }

  const fetchAll = useCallback(async (id) => {
    const detail = await getBeneficiaryInheritanceDetail(id)
    const [docs, designations] = await Promise.all([
      getBeneficiaryInheritanceDocuments(id).catch(() => []),
      getBeneficiaryDesignations().catch(() => []),
    ])
    const matchedVault = designations.find((d) => d.vaultId === detail.vaultId)
    return {
      detail,
      docs,
      owner: matchedVault?.ownerName || '',
    }
  }, [])

  const loadDetail = useCallback(async () => {
    setLoading(true)
    setErrorCode('')
    setErrorMessage('')
    try {
      const { detail, docs, owner } = await fetchAll(grantId)
      setGrant(detail)
      setDocuments(docs)
      setOwnerName(owner)
      setStepUp(getStepUpStatus(userEmail))
    } catch (err) {
      setGrant(null)
      setDocuments([])
      const resolvedCode =
        err?.code ||
        (err?.status === 403 ? 'STEP_UP_REQUIRED' : err?.status === 404 ? 'GRANT_NOT_ACCESSIBLE' : '')
      setErrorCode(resolvedCode)
      setErrorMessage(translateApiError(err))
      setStepUp(getStepUpStatus(userEmail))
    } finally {
      setLoading(false)
    }
  }, [fetchAll, grantId, userEmail])

  useEffect(() => {
    let active = true
    fetchAll(grantId)
      .then(({ detail, docs, owner }) => {
        if (!active) return
        setGrant(detail)
        setDocuments(docs)
        setOwnerName(owner)
        setStepUp(getStepUpStatus(userEmail))
        setErrorCode('')
        setErrorMessage('')
      })
      .catch((err) => {
        if (!active) return
        setGrant(null)
        setDocuments([])
        const resolvedCode =
          err?.code ||
          (err?.status === 403 ? 'STEP_UP_REQUIRED' : err?.status === 404 ? 'GRANT_NOT_ACCESSIBLE' : '')
        setErrorCode(resolvedCode)
        setErrorMessage(translateApiError(err))
        setStepUp(getStepUpStatus(userEmail))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [fetchAll, grantId, userEmail])

  const handleOpenDocument = async (doc) => {
    setDocError('')
    setDocLoadingId(String(doc.id))
    try {
      const res = await downloadBeneficiaryDocument(grant.grantId, doc.id, doc)
      setPreviewFile({
        fileName: res.fileName,
        documentType: doc.documentType || 'Tài liệu bàn giao bảo mật',
        mimeType: res.contentType,
        fileSize: res.sizeBytes,
        uploadedAt: doc.uploadedAt,
        url: res.url,
        previewText: res.previewText,
      })
    } catch (err) {
      setDocError(translateApiError(err))
      if (err?.status === 403 || err?.code === 'STEP_UP_REQUIRED') {
        loadDetail()
      }
    } finally {
      setDocLoadingId('')
    }
  }

  const handleReceiptConfirmed = (res) => {
    setConfirmedMeta(res)
    setConfirmBanner(`Đã xác nhận biên nhận #${res.receiptId} thành công.`)
    loadDetail()
  }

  if (loading) {
    return (
      <div className="av-page">
        <PageHeader title="Chi tiết tài sản bàn giao" backTo="/beneficiary/assets" backLabel="Danh sách tài sản" />
        <div className="av-panel" aria-busy="true">
          <div className="av-skeleton">
            <div className="av-skeleton-line" style={{ width: '48%' }} />
            <div className="av-skeleton-line" />
            <div className="av-skeleton-line" />
          </div>
        </div>
      </div>
    )
  }

  if (errorCode === 'STEP_UP_REQUIRED') {
    return (
      <div className="av-page">
        <PageHeader
          title="Xác thực danh tính để mở khóa chi tiết"
          subtitle="Thông tin giải mã và tài liệu đính kèm được bảo vệ bởi bước xác thực OTP bổ sung."
          backTo="/beneficiary/assets"
          backLabel="Danh sách tài sản"
        />
        <div className="av-gate-card">
          <span className="av-icon-tile mx-auto mb-3">
            <Lock size={24} aria-hidden="true" />
          </span>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: 'var(--av-text)' }}>
            Cần xác thực OTP trước khi xem tài sản
          </h2>
          <p className="mt-2 mb-4" style={{ fontSize: 15, color: 'var(--av-text-soft)', lineHeight: 1.65 }}>
            {errorMessage ||
              'Phiên xác thực bổ sung chưa được kích hoạt hoặc đã hết hạn 15 phút. Vui lòng hoàn tất xác thực OTP để xem khóa khôi phục và tải tài liệu bàn giao.'}
          </p>
          <div className="d-flex justify-content-center gap-2 flex-wrap">
            <Link to="/beneficiary/assets" className="av-ghost-btn is-sm">
              Quay lại danh sách
            </Link>
            <button type="button" className="av-btn is-sm" onClick={() => setOtpModalOpen(true)}>
              <Lock size={16} aria-hidden="true" />
              <span>Xác thực OTP để mở khóa</span>
            </button>
          </div>
        </div>

        <StepUpOtpModal
          show={otpModalOpen}
          onHide={() => setOtpModalOpen(false)}
          channelHint={user?.email || stepUp?.channelHint}
          onVerified={() => loadDetail()}
        />
      </div>
    )
  }

  if (errorCode === 'GRANT_NOT_ACCESSIBLE' || errorCode === 'NOT_FOUND' || (!grant && errorMessage)) {
    return (
      <div className="av-page">
        <PageHeader title="Không thể truy cập tài sản" backTo="/beneficiary/assets" backLabel="Danh sách tài sản" />
        <div className="av-panel av-empty">
          <span className="av-icon-tile">
            <ShieldAlert size={22} aria-hidden="true" />
          </span>
          <h2>Không tìm thấy tài sản bàn giao</h2>
          <p>{errorMessage || 'Tài sản này không tồn tại, chưa được mở khóa bàn giao hoặc không thuộc quyền tiếp nhận của bạn.'}</p>
          <div className="d-flex gap-2 justify-content-center mt-3">
            <Link to="/beneficiary/assets" className="av-btn is-sm">
              Về danh sách tài sản
            </Link>
            {errorCode !== 'GRANT_NOT_ACCESSIBLE' && errorCode !== 'NOT_FOUND' && (
              <button type="button" className="av-ghost-btn is-sm" onClick={loadDetail}>
                Thử lại
              </button>
            )}
          </div>
        </div>
      </div>
    )
  }

  const receiptModel = {
    grantId: grant.grantId,
    assetName: grant.assetName,
    category: grant.category,
    percentage: grant.percentage,
    vaultName: grant.vaultName,
    ownerName: ownerName || 'Chủ sở hữu kho di sản',
    caseNumber: grant.caseNumber,
    status: grant.status,
    grantedAt: grant.grantedAt,
    receivedAt: confirmedMeta?.confirmedAt || grant.receivedAt,
    receiptId: confirmedMeta?.receiptId || null,
    receiptNote: confirmedMeta?.note || null,
  }

  const isPendingReceipt = grant.status === 'In_Progress'

  return (
    <div className="av-page">
      <PageHeader
        title={grant.assetName}
        subtitle={`Thuộc ${grant.vaultName} • Hồ sơ bàn giao ${grant.caseNumber}`}
        backTo="/beneficiary/assets"
        backLabel="Danh sách tài sản"
        badge={<StatusBadge status={grant.status} />}
        actions={
          <button
            type="button"
            className={isPendingReceipt ? 'av-btn is-sm' : 'av-ghost-btn is-sm'}
            onClick={() => setReceiptModalOpen(true)}
          >
            <CheckCircle2 size={16} aria-hidden="true" />
            <span>{isPendingReceipt ? 'Xác nhận đã nhận bàn giao' : 'Xem biên nhận'}</span>
          </button>
        }
      />

      {confirmBanner && <Alert variant="success">{confirmBanner}</Alert>}

      <StepUpStatusBanner stepUp={stepUp} onOpenStepUp={() => setOtpModalOpen(true)} />

      <div className="av-detail-grid">
        <div className="av-detail-stack">
          <section className="av-panel">
            <h2 className="av-card-title">Hướng dẫn tiếp nhận từ chủ sở hữu</h2>
            <p className="av-card-sub">Thực hiện lần lượt các bước bên dưới để tiếp nhận an toàn tài sản số được bàn giao.</p>
            <div className="av-instruction-box">
              {grant.assetHandoverInstructions || 'Chủ sở hữu chưa để lại hướng dẫn riêng cho phần tài sản này.'}
            </div>
            {grant.vaultHandoverInstructions && (
              <div className="mt-3">
                <div className="av-kv-label mb-1">Hướng dẫn chung của kho di sản</div>
                <div className="av-instruction-box">{grant.vaultHandoverInstructions}</div>
              </div>
            )}
          </section>

          <section className="av-panel">
            <h2 className="av-card-title">Thông tin giải mã &amp; khóa khôi phục</h2>
            <p className="av-card-sub">Dữ liệu được che mặc định để tránh lộ thông tin xung quanh. Chỉ hiển thị khi cần thao tác.</p>
            <AssetSecretViewer secret={grant.secret} />
          </section>

          <section className="av-panel">
            <h2 className="av-card-title">Tài liệu bàn giao đính kèm</h2>
            <p className="av-card-sub">Xem trước trực tiếp hoặc tải về lưu trữ cá nhân các chứng từ liên quan.</p>
            {docError && <Alert variant="error">{docError}</Alert>}
            {!documents.length ? (
              <div className="av-empty py-4">
                <p className="mb-0" style={{ fontSize: 14, color: 'var(--av-text-faint)' }}>
                  Không có tệp tài liệu đính kèm trong phần phân bổ này.
                </p>
              </div>
            ) : (
              <div className="av-file-list">
                {documents.map((doc) => (
                  <div key={doc.id} className="av-file-row">
                    <div className="av-file-info">
                      <span className="av-file-icon" aria-hidden="true">
                        <FileText size={18} />
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div className="av-file-name">{doc.fileName}</div>
                        <div className="av-file-meta">
                          {formatFileSize(doc.sizeBytes)} • Tải lên {formatDateTime(doc.uploadedAt)}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="av-ghost-btn is-sm"
                      disabled={docLoadingId === String(doc.id)}
                      onClick={() => handleOpenDocument(doc)}
                    >
                      <Eye size={15} aria-hidden="true" />
                      <span>{docLoadingId === String(doc.id) ? 'Đang mở...' : 'Xem & tải tài liệu'}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="av-detail-stack">
          <section className="av-panel">
            <h2 className="av-card-title">Thông tin hồ sơ bàn giao</h2>
            <div className="av-kv-list mt-3">
              <div>
                <div className="av-kv-label">Kho di sản</div>
                <div className="av-kv-val">{grant.vaultName}</div>
              </div>
              <div>
                <div className="av-kv-label">Chủ sở hữu</div>
                <div className="av-kv-val">{ownerName || 'Chủ sở hữu kho di sản'}</div>
              </div>
              <div>
                <div className="av-kv-label">Phân loại</div>
                <div className="av-kv-val">{formatCategoryLabel(grant.category)}</div>
              </div>
              <div>
                <div className="av-kv-label">Tỷ lệ thụ hưởng</div>
                <div className="av-kv-val">{grant.percentage}%</div>
              </div>
              <div>
                <div className="av-kv-label">Mã hồ sơ</div>
                <div className="av-kv-val">{grant.caseNumber}</div>
              </div>
              <div>
                <div className="av-kv-label">Mã quyền tiếp nhận</div>
                <div className="av-kv-val">GRT-#{grant.grantId}</div>
              </div>
              <div>
                <div className="av-kv-label">Mở khóa lúc</div>
                <div className="av-kv-val">{grant.grantedAt ? formatDateTime(grant.grantedAt) : '—'}</div>
              </div>
              <div>
                <div className="av-kv-label">Trạng thái</div>
                <div className="mt-1">
                  <StatusBadge status={grant.status} />
                </div>
              </div>
            </div>
            {grant.description && (
              <div className="mt-3 pt-3" style={{ borderTop: '1px solid var(--av-border)' }}>
                <div className="av-kv-label mb-1">Mô tả tài sản</div>
                <div style={{ fontSize: 14, color: 'var(--av-text-soft)', lineHeight: 1.6 }}>{grant.description}</div>
              </div>
            )}
          </section>

          <section className="av-panel">
            <h2 className="av-card-title">Tiến trình bàn giao</h2>
            <p className="av-card-sub mb-0">Lịch sử mở khóa từ lúc kích hoạt đến khi xác nhận biên nhận.</p>
            <InheritanceProgressTimeline
              handoverStatus={beneficiaryCaseStatus(grant ? [grant] : [])}
              timeline={beneficiaryTimeline(grant ? [{ ...grant, receivedAt: confirmedMeta?.confirmedAt || grant.receivedAt }] : [])}
            />
          </section>
        </aside>
      </div>

      <StepUpOtpModal
        show={otpModalOpen}
        onHide={() => setOtpModalOpen(false)}
        channelHint={user?.email || stepUp?.channelHint}
        onVerified={(status) => {
          setStepUp(status)
          loadDetail()
        }}
      />

      <FilePreviewModal
        show={!!previewFile}
        onHide={closePreview}
        file={previewFile}
      />

      <ReceiptDetailModal
        show={receiptModalOpen}
        onHide={() => setReceiptModalOpen(false)}
        receipt={receiptModel}
        onConfirmed={handleReceiptConfirmed}
      />
    </div>
  )
}
