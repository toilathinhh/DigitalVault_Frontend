import PageIcon from '../../components/common/PageIcon'
import { Link } from 'react-router-dom'
import { useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { useOwnerResource } from '../../hooks/owner/useOwnerResource'
import OwnerAsyncState from '../../components/owner/OwnerAsyncState'
import { dateLabel } from '../../utils/owner/rules'
import { useOwner } from '../../contexts/ownerContext'
import { ownerApi } from '../../services/owner'
import { USE_MOCK } from '../../utils/env'
import OwnerDialog from '../../components/owner/OwnerDialog'

const LIFE_STATUS = { ACTIVE: "Đang theo dõi", GRACE_PERIOD: "Đang trong ân hạn", VERIFICATION_REQUIRED: "Cần xác minh", PAUSED: "Dừng lịch",
  Active: 'Đang theo dõi', Warning: 'Cảnh báo: cần xác nhận hoạt động',
  Triggered: 'Đã mở quy trình xem xét', Paused: 'Tạm dừng theo dõi',
}

function Figures({ title, rows, children }) {
  return <section className="own-panel own-pad"><h2>{title}</h2><dl className="own-dashboard-figures">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? '—'}</dd></div>)}</dl>{children}</section>
}

export default function OwnerDashboardPage() {
  const overview = useOwnerResource('dashboard')
  const { vaultId, vault } = useOwner() || {}
  const readiness = useOwnerResource('readiness', vaultId || null)
  const [action, setAction] = useState(null), [notice, setNotice] = useState('')
  const data = overview.data, life = data?.proofOfLife
  return <>
    <header className="own-heading"><div><span className="own-eyebrow">TOÀN BỘ KẾ HOẠCH CỦA BẠN</span><h1><PageIcon />Tổng quan di sản</h1><p>{USE_MOCK ? 'Tổng quan kho di sản của bạn và điều kiện kích hoạt.' : 'Tổng quan kho di sản, phân bổ tài sản và lịch duy trì kết nối.'}</p></div><div className="own-inline-actions">{USE_MOCK && <button className="own-btn gold" disabled={vault?.status !== 'DRAFT' || vault?.hasOpenCase || !readiness.data?.isReady} onClick={() => setAction({ kind: 'activate', version: vault.version })}>Kích hoạt kế hoạch</button>}<button className="own-btn secondary" aria-label="Làm mới tổng quan" onClick={() => { overview.reload(); readiness.reload() }}><RotateCcw size={16} />Làm mới</button></div></header>
    {notice && <p className="own-success" role="status">{notice}</p>}
    <OwnerAsyncState resource={overview}>
      {data?.vaultCount === 0 && <section className="own-panel own-pad own-dashboard-empty"><h2>Bạn chưa có kho lưu trữ.</h2><p>Tạo kho để bắt đầu tổ chức tài sản và kế hoạch bàn giao.</p><Link className="own-btn" to="/owner/assets/vaults">Tạo kho đầu tiên</Link></section>}
      <div className="own-dashboard-grid">
        <Figures title="Kho và tài sản" rows={[
          ['Kho lưu trữ', data?.vaultCount], ['Tài sản', data?.assetCount],
          ['Người thụ hưởng', data?.beneficiaryCount], ['Hồ sơ bàn giao đang mở', data?.openHandoverCases],
        ]} />
        <Figures title="Người nhận theo tài sản" rows={[
          [USE_MOCK ? 'Đã chấp nhận' : 'Phân bổ đủ 100%', data?.allocation.fully], [USE_MOCK ? 'Đang chờ lời mời' : 'Phân bổ một phần', data?.allocation.partially], ['Chưa có người nhận', data?.allocation.unallocated],
        ]} />
        <Figures title="Người thi hành" rows={[
          ['Kho có người thi hành', data?.executor.vaultsWithExecutor], ['Kho chưa có người thi hành', data?.executor.vaultsWithoutExecutor],
        ]}>{USE_MOCK && <p className="own-muted mt-3">Người đã chấp nhận: <strong>{data?.executor.acceptedEmail || 'Chưa có người thi hành đã chấp nhận'}</strong></p>}</Figures>
        <section className="own-panel own-pad"><h2>Duy trì kết nối</h2><p className="own-status">{LIFE_STATUS[life?.status] || 'Trạng thái chưa được xác nhận'}</p><dl className="own-details">
          <div><dt>Chu kỳ kiểm tra</dt><dd>{life?.intervalDays == null ? 'Chưa có dữ liệu' : `${life.intervalDays} ngày`}</dd></div>
          <div><dt>Thời gian chờ</dt><dd>{life?.graceDays == null ? 'Chưa có dữ liệu' : `${life.graceDays} ngày`}</dd></div>
          <div><dt>Xác nhận gần nhất · UTC+7</dt><dd>{dateLabel(life?.lastConfirmedAt)}</dd></div>
          <div><dt>Kiểm tra tiếp theo · UTC+7</dt><dd>{dateLabel(life?.nextDueAt)}</dd></div>
        </dl><button className="own-btn secondary" disabled={USE_MOCK ? !life?.canCheckIn : !life || data?.openHandoverCases !== 0} onClick={() => setAction({ kind: 'check-in', version: life.version })}>Xác nhận kết nối</button><br /><Link className="own-text-link" to="/owner/assets/vaults">{USE_MOCK ? 'Quản lý kho và kích hoạt →' : 'Quản lý kho →'}</Link><br /><Link className="own-text-link" to="/owner/proof-of-life">Quản lý điểm danh →</Link></section>
      </div>
    </OwnerAsyncState>
    {action && <OwnerDialog title={action.kind === 'activate' ? 'Kích hoạt kế hoạch?' : 'Xác nhận kết nối'} confirmLabel={action.kind === 'activate' ? 'Kích hoạt' : 'Gửi xác nhận'} onClose={() => setAction(null)} onConfirm={async () => { if (action.kind === 'activate') await ownerApi.activateVault(vaultId, action.version); else await ownerApi.confirmLife(action.version); setNotice(action.kind === 'activate' ? 'Đã kích hoạt kế hoạch.' : 'Đã ghi nhận xác nhận hoạt động.') }}><p>Dịch vụ kiểm tra lại trạng thái, điều kiện và phiên bản trước khi ghi nhận. Lịch mới do dịch vụ tính.</p></OwnerDialog>}
  </>
}
