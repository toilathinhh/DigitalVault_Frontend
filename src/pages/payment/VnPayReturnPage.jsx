import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { CheckCircle2, Clock, XCircle } from 'lucide-react'
import * as paymentApi from '../../callapi/paymentApi'
import Alert from '../../components/common/Alert'
import { translateApiError } from '../../utils/apiErrors'
import { formatDateTime } from '../../utils/formatters'
import { formatVnd } from '../../utils/payment'
import '../../styles/payment.css'

const VIEW = {
  Success: { Icon: CheckCircle2, tone: 'is-success', title: 'Thanh toán thành công' },
  Failed: { Icon: XCircle, tone: 'is-failed', title: 'Thanh toán không thành công' },
  Pending: { Icon: Clock, tone: 'is-pending', title: 'Giao dịch đang được xử lý' },
}

/**
 * /payment/vnpay-return — đây là Return URL đăng ký với BE/VNPay. VNPay đưa trình duyệt về đây kèm chuỗi `vnp_*`.
 * Trang chuyển NGUYÊN chuỗi đó cho BE (GET /payments/vnpay/return) để kiểm chữ ký và chốt giao dịch; kết quả hiển thị
 * lấy từ BE, KHÔNG tin tham số trên link. Gọi lại nhiều lần an toàn (BE idempotent), nên tải lại trang hay "Kiểm tra lại" đều được.
 */
export default function VnPayReturnPage() {
  const { search } = useLocation()
  const hasParams = new URLSearchParams(search).has('vnp_TxnRef') || new URLSearchParams(search).has('vnp_SecureHash')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(hasParams)
  const [tick, setTick] = useState(0)

  const check = useCallback(() => {
    setLoading(true)
    setError('')
    setTick((t) => t + 1)
  }, [])

  useEffect(() => {
    if (!hasParams) return undefined
    let cancelled = false
    paymentApi.finalizeVnPayReturn(search)
      .then((res) => {
        if (!cancelled) setResult(res)
      })
      .catch((err) => {
        if (!cancelled) setError(translateApiError(err))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [search, hasParams, tick])

  const view = result ? (VIEW[result.status] ?? VIEW.Pending) : null

  return (
    <div className="av-center-screen px-3">
      <div className="av-panel pay-result" role="region" aria-label="Kết quả thanh toán">
        {!hasParams ? (
          <>
            <h1 className="fs-4 fw-bold">Không có thông tin thanh toán</h1>
            <p className="av-muted">Trang này chỉ hiện kết quả sau khi bạn thanh toán xong trên VNPay.</p>
          </>
        ) : loading ? (
          <p className="av-muted mb-0" role="status">Đang xác nhận thanh toán…</p>
        ) : error ? (
          <>
            <span className="pay-result-icon is-failed"><XCircle size={28} aria-hidden="true" /></span>
            <h1 className="fs-4 fw-bold">Chưa xác nhận được thanh toán</h1>
            <Alert>{error}</Alert>
            <button type="button" className="av-ghost-btn is-sm" onClick={check}>Thử lại</button>
          </>
        ) : (
          <>
            <span className={`pay-result-icon ${view.tone}`}><view.Icon size={28} aria-hidden="true" /></span>
            <h1 className="fs-4 fw-bold">{view.title}</h1>
            {result.message && <p className="av-muted">{result.status === 'Success' ? 'Giao dịch đã được hệ thống xác nhận.' : result.status === 'Failed' ? 'Giao dịch không thành công. Vui lòng kiểm tra lịch sử thanh toán trước khi thử lại.' : 'Hệ thống đang chờ xác nhận kết quả giao dịch.'}</p>}
            <dl>
              {result.planName && (<><dt>Gói</dt><dd>{result.planName}</dd></>)}
              <dt>Số tiền</dt><dd>{formatVnd(result.amount)}</dd>
              {result.paidAt && (<><dt>Thời điểm</dt><dd>{formatDateTime(result.paidAt)}</dd></>)}
              <dt>Mã giao dịch</dt><dd className="av-mono">#{result.transactionId}</dd>
            </dl>
            {result.status === 'Pending' && (
              <button type="button" className="av-ghost-btn is-sm mb-3" onClick={check}>Kiểm tra lại</button>
            )}
          </>
        )}
        <div className="d-flex gap-2 justify-content-center flex-wrap">
          <Link className="av-btn is-sm text-decoration-none" to="/owner/plans">Về trang Gói dịch vụ</Link>
        </div>
      </div>
    </div>
  )
}
