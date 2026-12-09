import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { formatVnd } from '../../utils/payment'
import '../../styles/payment.css'

/**
 * Cổng VNPay GIẢ — chỉ có khi chạy chế độ mock (VITE_USE_MOCK=true), KHÔNG có ở bản dùng BE thật.
 * Thay cho trang thanh toán của VNPay để thử luồng: bấm kết quả → quay về Return URL kèm chuỗi `vnp_*`.
 */
export default function MockVnPayPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const txn = params.get('vnp_TxnRef')
  const amount = Number(params.get('vnp_Amount') ?? 0) / 100

  const back = (code) => {
    const q = new URLSearchParams({ vnp_TxnRef: txn ?? '', vnp_Amount: String(amount * 100), vnp_ResponseCode: code, vnp_SecureHash: 'mock' })
    navigate(`/payment/vnpay-return?${q.toString()}`)
  }

  return (
    <div className="av-center-screen px-3">
      <div className="av-panel pay-result">
        <p className="av-muted fs-14 mb-1">Chế độ thử — không phải VNPay thật</p>
        <h1 className="fs-4 fw-bold">Cổng thanh toán VNPay (giả)</h1>
        <dl>
          <dt>Mã giao dịch</dt><dd className="av-mono">#{txn}</dd>
          <dt>Số tiền</dt><dd>{formatVnd(amount)}</dd>
        </dl>
        <div className="d-flex gap-2 justify-content-center flex-wrap">
          <button type="button" className="av-btn is-sm" onClick={() => back('00')}>Thanh toán thành công</button>
          <button type="button" className="av-ghost-btn is-sm" onClick={() => back('24')}>Hủy giao dịch</button>
          <button type="button" className="av-ghost-btn is-sm" onClick={() => back('pending')}>Xử lý chậm</button>
        </div>
        <p className="mt-3 mb-0"><Link to="/owner/plans">Quay lại trang Gói dịch vụ</Link></p>
      </div>
    </div>
  )
}
