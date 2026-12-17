import PageIcon from '../../components/common/PageIcon'
import { useState } from 'react'
import { USE_MOCK } from '../../utils/env'
import { ownerStatusLabel } from './labels'
import { Link, useParams } from 'react-router-dom'
import { Table } from 'react-bootstrap'
import { Info, ShieldAlert } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { useOwner } from '../../contexts/ownerContext'
import { useOwnerResource } from '../../hooks/owner/useOwnerResource'
import { dateLabel } from '../../utils/owner/rules'
import OwnerAsyncState from '../../components/owner/OwnerAsyncState'
import OwnerAccessDateFilter from '../../components/owner/OwnerAccessDateFilter'
import OwnerEmergencyHalt from '../../components/owner/OwnerEmergencyHalt'
import OwnerAuditTable from '../../components/owner/OwnerAuditTable'
import OwnerWorkflowTimeline from '../../components/owner/OwnerWorkflowTimeline'
import styles from '../../styles/owner/CommandCenter.module.css'

function HistoryPagination({ resource, page, setPage, noun }) {
  if (!resource.data || resource.data.totalCount <= 20 && page === 1) return null
  return <div className="own-pagination"><span>Trang {page} · {resource.data.totalCount} bản ghi</span><div><button className="own-btn secondary" disabled={page <= 1} onClick={() => setPage(n => n - 1)}>{noun} trước</button><button className="own-btn secondary" disabled={page * 20 >= resource.data.totalCount} onClick={() => setPage(n => n + 1)}>{noun} tiếp theo</button></div></div>
}

export function OwnerHandoversPage() {
  const [page, setPage] = useState(1)
  const cases = useOwnerResource('cases', { page, pageSize: 20 })
  return <><header className="own-heading"><div><span className="own-eyebrow">QUY TRÌNH CỦA BẠN</span><h1><PageIcon />Hồ sơ bàn giao</h1><p>Theo dõi tiến trình bàn giao của các kho bạn sở hữu.</p></div></header><OwnerAsyncState resource={cases} empty={cases.data?.items.length === 0 ? 'Chưa có hồ sơ bàn giao' : null}><section className="own-panel own-table-wrap" tabIndex={0} role="region" aria-label="Danh sách hồ sơ bàn giao"><Table><caption className="visually-hidden">Hồ sơ bàn giao của bạn</caption><thead><tr><th>Kho lưu trữ</th><th>Trạng thái</th><th>Thời điểm · UTC+7</th><th>Chi tiết</th></tr></thead><tbody>{cases.data?.items.map(record => <tr key={record.id}><td>{record.vaultName}</td><td><span className="own-status">{ownerStatusLabel(record.status)}</span></td><td>{dateLabel(record.createdAt)}</td><td><Link className="own-text-link" to={`/owner/handovers/${record.id}`}>Xem tiến trình →</Link></td></tr>)}</tbody></Table></section><HistoryPagination resource={cases} page={page} setPage={setPage} noun="Hồ sơ" /></OwnerAsyncState><div className="own-note">Bạn có thể theo dõi hồ sơ. Việc phê duyệt pháp lý và nộp giấy chứng tử thuộc trách nhiệm của bên được phân công.</div></>
}
export function OwnerHandoverDetailsPage() {
  const { reloadVaults } = useOwner()
  const { caseId } = useParams(), timeline = useOwnerResource('timeline', caseId), cases = useOwnerResource('caseOptions')
  const record = cases.data?.items.find(c => c.id === caseId)
  return <>
    <header className="own-heading">
      <div><Link className="own-text-link" to="/owner/handovers">← Danh sách hồ sơ</Link><h1><PageIcon />Tiến trình bàn giao</h1><p>{record?.vaultName || 'Hồ sơ của bạn'}</p></div>
      <span className="own-status">{record ? ownerStatusLabel(record.status) : cases.loading ? 'Đang tải' : 'Chưa nhận trạng thái'}</span>
    </header>
    {cases.error && <OwnerAsyncState resource={cases} />}
    <OwnerAsyncState resource={timeline}>
      <div className={styles.workflowLayout}>
        <aside className={`own-panel own-pad ${styles.emergency}`}>
          <h2><ShieldAlert size={20} aria-hidden="true" /> Báo còn hoạt động</h2>
          <p>{USE_MOCK ? 'Xác thực OTP để đóng băng hồ sơ. Nếu tài sản đã bàn giao, hồ sơ tiếp tục được giữ để xử lý thủ công.' : 'Xác thực OTP và nêu lý do để dừng hồ sơ trước khi mở bàn giao.'}</p>
          <OwnerEmergencyHalt record={record} onRefresh={() => { timeline.reload(); cases.reload(); reloadVaults() }} />
        </aside>
        <OwnerWorkflowTimeline events={timeline.data?.events || []} record={record} />
      </div>
    </OwnerAsyncState>
  </>
}
export function OwnerPlansAuditPage() {
  return <><header className="own-heading"><div><span className="own-eyebrow">DỊCH VỤ CỦA BẠN</span><h1><PageIcon />Gói dịch vụ</h1><p>Chưa có thông tin gói dịch vụ được xác nhận.</p></div></header><section className="own-panel own-pad"><h2>Chưa thể chọn hoặc thanh toán gói</h2><p>Giá, quyền lợi và trạng thái đăng ký chưa được cung cấp. Không có giao dịch nào được thực hiện tại đây.</p><Link className="own-btn secondary" to="/owner/assets">Về kho tài sản</Link></section></>
}
export function OwnerActivityPage() {
  const { user } = useAuth()
  const { vaultId } = useOwner(), [tab, setTab] = useState('personal'), [page, setPage] = useState(1)
  const [pageVaultId, setPageVaultId] = useState(vaultId)
  if (pageVaultId !== vaultId) { setPageVaultId(vaultId); setPage(1) }
  const [accessDates, setAccessDates] = useState({})
  const activity = useOwnerResource('activity', tab === 'personal' ? { page, pageSize: 20 } : null), access = useOwnerResource('accessLog', tab === 'access' ? vaultId : null, { page, pageSize: 20, ...accessDates })
  const resource = tab === 'personal' ? activity : access
  return <><header className="own-heading"><div><span className="own-eyebrow">THEO DÕI MINH BẠCH</span><h1><PageIcon />Nhật ký hoạt động</h1><p>Phân biệt hoạt động cá nhân với việc truy cập kho của các bên có quyền.</p></div></header><div className={`own-tabs ${styles.auditTabs}`}><button aria-pressed={tab === 'personal'} onClick={() => { setTab('personal'); setPage(1) }}>Hoạt động của tôi</button><button aria-pressed={tab === 'access'} onClick={() => { setTab('access'); setPage(1) }}>Truy cập kho của tôi</button></div>{tab === 'access' && vaultId && <OwnerAccessDateFilter applied={accessDates} onApply={value => { setAccessDates(value); setPage(1) }} />}<>{tab === 'access' && !vaultId ? <section className="own-panel own-state"><h2>Chưa có kho lưu trữ</h2><p>Tạo kho để theo dõi lịch sử truy cập.</p><Link className="own-btn" to="/owner/assets/vaults">Quản lý kho</Link></section> : <OwnerAsyncState resource={resource} empty={resource.data?.items.length === 0 ? 'Chưa có hoạt động được ghi nhận' : null}><OwnerAuditTable events={resource.data?.items || []} personal={tab === 'personal'} actorName={user?.fullName || 'Bạn'} /><HistoryPagination resource={resource} page={page} setPage={setPage} noun="Hoạt động" /></OwnerAsyncState>}</><p className="own-audit-helper"><Info size={17} aria-hidden="true" /><span>Bộ lọc ngày áp dụng cho truy cập kho. Lọc theo loại hoạt động chưa được hỗ trợ. Nhật ký chỉ cho phép xem, không thể sửa hoặc xóa.</span></p></>
}
