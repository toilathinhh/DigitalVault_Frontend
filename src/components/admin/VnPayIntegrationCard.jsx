import { useEffect, useState } from 'react'
import { Activity, CheckCircle2, XCircle } from 'lucide-react'
import * as adminPaymentApi from '../../callapi/adminPaymentApi'
import Alert from '../common/Alert'
import StatusBadge from '../common/StatusBadge'
import { translateApiError } from '../../utils/apiErrors'
import { formatDateTime } from '../../utils/formatters'

/**
 * Thẻ cấu hình VNPay trong trang Tích hợp dịch vụ: GET /admin/integrations/vnpay + POST .../check
 * (tự kiểm tra ký thử, không gọi sang VNPay). Mặc định gọn: trạng thái + nút kiểm tra; chi tiết bấm mới mở.
 */
export default function VnPayIntegrationCard() {
  const [status, setStatus] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [result, setResult] = useState(null)
  const [checkError, setCheckError] = useState('')
  const [checking, setChecking] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    adminPaymentApi
      .getVnPayStatus(controller.signal)
      .then((res) => {
        setStatus(res)
        setLoadError('')
      })
      .catch((err) => {
        // Request bị hủy (đổi trang, StrictMode gọi hai lần) không phải lỗi: hệ thống gói nó thành lỗi mất kết nối nên phải xét signal.
        if (!controller.signal.aborted) setLoadError(translateApiError(err))
      })
    return () => controller.abort()
  }, [])

  const runCheck = async () => {
    setChecking(true)
    setCheckError('')
    try {
      setResult(await adminPaymentApi.checkVnPay())
    } catch (err) {
      setCheckError(translateApiError(err))
    } finally {
      setChecking(false)
    }
  }

  const checks = result?.checks ?? []
  const passed = checks.filter((c) => c.ok).length

  return (
    <section className="adm-integration-card mb-3" aria-label="Cấu hình thanh toán VNPay">
      <div className="adm-integration-head">
        <div>
          <h2 className="adm-integration-title">Thanh toán VNPay</h2>
          <span className="adm-code-chip">VNPAY</span>
        </div>
        {status && <StatusBadge tone={status.configured ? 'success' : 'danger'} label={status.configured ? 'Đã cấu hình đủ' : 'Cấu hình chưa đủ'} />}
      </div>

      {loadError && <Alert variant="error">{loadError}</Alert>}
      {!status && !loadError && <p className="av-muted mb-0">Đang tải cấu hình...</p>}
      {status && !status.configured && status.missingItems?.length > 0 && (
        <Alert variant="error">Còn thiếu: {status.missingItems.join(', ')}</Alert>
      )}

      {status && (
        <details className="mb-2">
          <summary className="fw-semibold">Xem chi tiết cấu hình</summary>
          <div className="adm-integration-meta mt-2">
            <div className="adm-integration-row">
              <span className="av-muted">Mã đối tác (TmnCode)</span>
              <span className="av-mono fs-13">{status.tmnCodeMasked || '—'}</span>
            </div>
            <div className="adm-integration-row">
              <span className="av-muted">Cổng thanh toán</span>
              <span className="av-mono fs-13">{status.baseUrl}</span>
            </div>
            <div className="adm-integration-row">
              <span className="av-muted">Trang trả về mặc định</span>
              <span className="av-mono fs-13">{status.returnUrl}</span>
            </div>
            <div className="adm-integration-row">
              <span className="av-muted">Trang trả về được phép</span>
              <span className="av-mono fs-13">{status.allowedReturnUrls?.length ? status.allowedReturnUrls.join(', ') : '—'}</span>
            </div>
          </div>
        </details>
      )}

      {checkError && <Alert variant="error">{checkError}</Alert>}
      {result && (
        <div role="status" className={`adm-check-result ${result.ok ? 'is-healthy' : 'is-unhealthy'}`}>
          <div className="d-flex align-items-center gap-2 fw-semibold">
            {result.ok ? <CheckCircle2 size={16} aria-hidden="true" /> : <XCircle size={16} aria-hidden="true" />}
            <span>{result.ok ? `Tự kiểm tra đạt (${passed}/${checks.length} bước)` : `Tự kiểm tra chưa đạt (${passed}/${checks.length} bước)`}</span>
          </div>
          {/* Có bước lỗi thì mở sẵn để thấy ngay bước nào hỏng. */}
          <details open={!result.ok} className="mt-1">
            <summary className="fs-13">Xem từng bước</summary>
            <ul className="mb-1 ps-3 mt-1">
              {checks.map((c) => (
                <li key={c.name} className={c.ok ? '' : 'text-danger fw-semibold'}>
                  {c.ok ? '✓' : '✗'} <strong>{c.name}</strong>{c.message ? `: ${c.message}` : ''}
                </li>
              ))}
            </ul>
          </details>
          <div className="fs-13 opacity-75">
            Chỉ kiểm tra cấu hình tại chỗ; sai TmnCode hoặc HashSecret chỉ phát hiện được khi thanh toán thử với VNPay. Cập nhật: {formatDateTime(result.checkedAt)}
          </div>
        </div>
      )}

      <div className="adm-integration-actions">
        <span className="av-muted fs-13">Không gọi sang VNPay.</span>
        <button type="button" className="av-btn is-sm" disabled={checking || !status} onClick={runCheck}>
          <Activity size={15} aria-hidden="true" />
          <span>{checking ? 'Đang kiểm tra...' : 'Kiểm tra cấu hình'}</span>
        </button>
      </div>
    </section>
  )
}
