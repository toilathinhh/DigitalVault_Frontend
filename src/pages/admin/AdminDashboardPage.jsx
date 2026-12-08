import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { RotateCcw } from 'lucide-react'
import * as adminApi from '../../callapi/adminApi'
import DataTable from '../../components/common/DataTable'
import PageHeader from '../../components/common/PageHeader'
import { translateApiError } from '../../utils/apiErrors'
import '../../styles/executor.css'
import '../../styles/admin.css'

/** Các nhóm số liệu của AdminStatsDto. */
const GROUPS = [
  {
    title: 'Người dùng',
    link: { to: '/admin/users', label: 'Quản lý người dùng' },
    items: [['totalUsers', 'Tổng tài khoản'], ['activeUsers', 'Đang hoạt động'], ['lockedUsers', 'Đã khóa']],
  },
  {
    title: 'Kho di sản',
    items: [
      ['totalVaults', 'Tổng số kho'], ['activeVaults', 'Đang hoạt động'], ['underHandoverVaults', 'Đang bàn giao'],
      ['releasedVaults', 'Đã bàn giao'], ['closedVaults', 'Đã đóng'],
    ],
  },
  {
    title: 'Hồ sơ bàn giao',
    items: [
      ['totalHandoverCases', 'Tổng số hồ sơ'], ['openHandoverCases', 'Đang mở'], ['pendingLegalCases', 'Chờ thẩm định'],
      ['completedHandoverCases', 'Đã hoàn tất'],
    ],
  },
  { title: 'Bảo mật', items: [['openSecurityAlerts', 'Cảnh báo chưa xử lý']] },
]

/** /admin/dashboard — số liệu tổng quan hệ thống (GET /admin/stats). */
export default function AdminDashboardPage() {
  const [stats, setStats] = useState(null)
  const [error, setError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)

  useEffect(() => {
    let cancelled = false
    adminApi.getStats()
      .then((res) => {
        if (cancelled) return
        setStats(res)
        setError('')
      })
      .catch((err) => {
        if (!cancelled) setError(translateApiError(err))
      })
    return () => {
      cancelled = true
    }
  }, [reloadTick])

  const reload = () => setReloadTick((t) => t + 1)

  return (
    <div className="ex-page">
      <PageHeader
        title="Tổng quan hệ thống"
        subtitle="Số liệu người dùng, kho di sản, hồ sơ bàn giao và cảnh báo bảo mật."
        actions={(
          <button type="button" className="av-ghost-btn is-sm" onClick={reload}>
            <RotateCcw size={16} aria-hidden="true" /> Làm mới
          </button>
        )}
      />
      {!stats ? (
        <DataTable columns={[]} loading={!error} error={error} onRetry={reload} />
      ) : GROUPS.map((g) => (
        <section key={g.title} className="ex-section" aria-label={g.title}>
          <div className="ex-section-head">
            <h2>{g.title}</h2>
            {g.link && <Link to={g.link.to} className="av-ghost-btn is-sm text-decoration-none">{g.link.label}</Link>}
          </div>
          <div className="ad-stat-grid">
            {g.items.map(([key, label]) => (
              <div key={key} className="av-stat-card" role="group" aria-label={label}>
                <span className="av-stat-label">{label}</span>
                <strong className="av-stat-value">{stats[key] ?? '—'}</strong>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
