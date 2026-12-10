import { Link } from 'react-router-dom'
import { RotateCcw } from 'lucide-react'
import { useOwnerResource } from '../../hooks/owner/useOwnerResource'
import OwnerAsyncState from '../../components/owner/OwnerAsyncState'
import { dateLabel } from '../../utils/owner/rules'

const LIFE_STATUS = {
  Active: 'Đang theo dõi', Warning: 'Cảnh báo: cần xác nhận hoạt động',
  Triggered: 'Đã mở quy trình xem xét', Paused: 'Tạm dừng theo dõi',
}

function Figures({ title, rows }) {
  return <section className="own-panel own-pad"><h2>{title}</h2><dl className="own-dashboard-figures">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? '—'}</dd></div>)}</dl></section>
}

export default function OwnerDashboardPage() {
  const overview = useOwnerResource('dashboard')
  const data = overview.data, life = data?.proofOfLife
  return <>
    <header className="own-heading"><div><span className="own-eyebrow">TOÀN BỘ KẾ HOẠCH CỦA BẠN</span><h1>Tổng quan di sản</h1><p>Số liệu tổng hợp từ các kho bạn sở hữu, không bao gồm kho đã đóng.</p></div><button className="own-btn secondary" aria-label="Làm mới tổng quan" onClick={overview.reload}><RotateCcw size={16} />Làm mới</button></header>
    <OwnerAsyncState resource={overview}>
      {data?.vaultCount === 0 && <section className="own-panel own-pad own-dashboard-empty"><h2>Bạn chưa có kho lưu trữ.</h2><p>Tạo kho để bắt đầu tổ chức tài sản và kế hoạch bàn giao.</p><Link className="own-btn" to="/owner/assets/vaults">Tạo kho đầu tiên</Link></section>}
      <div className="own-dashboard-grid">
        <Figures title="Kho và tài sản" rows={[
          ['Kho lưu trữ', data?.vaultCount], ['Tài sản', data?.assetCount],
          ['Người thụ hưởng', data?.beneficiaryCount], ['Hồ sơ bàn giao đang mở', data?.openHandoverCases],
        ]} />
        <Figures title="Phân bổ tài sản" rows={[
          ['Đã phân bổ đủ 100%', data?.allocation.fully], ['Đã phân bổ một phần', data?.allocation.partially], ['Chưa phân bổ', data?.allocation.unallocated],
        ]} />
        <Figures title="Người thi hành" rows={[
          ['Kho có người thi hành', data?.executor.vaultsWithExecutor], ['Kho chưa có người thi hành', data?.executor.vaultsWithoutExecutor],
        ]} />
        <section className="own-panel own-pad"><h2>Điểm danh sự sống</h2><p className="own-status">{LIFE_STATUS[life?.status] || 'Trạng thái chưa được xác nhận'}</p><dl className="own-details">
          <div><dt>Chu kỳ kiểm tra</dt><dd>{life?.intervalDays == null ? 'Chưa có dữ liệu' : `${life.intervalDays} ngày`}</dd></div>
          <div><dt>Thời gian chờ</dt><dd>{life?.graceDays == null ? 'Chưa có dữ liệu' : `${life.graceDays} ngày`}</dd></div>
          <div><dt>Xác nhận gần nhất · UTC+7</dt><dd>{dateLabel(life?.lastConfirmedAt)}</dd></div>
          <div><dt>Kiểm tra tiếp theo · UTC+7</dt><dd>{dateLabel(life?.nextDueAt)}</dd></div>
        </dl><Link className="own-text-link" to="/owner/proof-of-life">Quản lý điểm danh →</Link></section>
      </div>
    </OwnerAsyncState>
  </>
}
