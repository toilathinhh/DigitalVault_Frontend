import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, UserPlus, Users } from 'lucide-react'
import * as adminApi from '../../callapi/adminApi'
import CreateUserModal from '../../components/admin/CreateUserModal'
import Alert from '../../components/common/Alert'
import DataTable from '../../components/common/DataTable'
import PageHeader from '../../components/common/PageHeader'
import StatusBadge from '../../components/common/StatusBadge'
import { ADMIN_ROLES, USER_STATUS, roleLabel, userStatusMeta } from '../../utils/adminUsers'
import { translateApiError } from '../../utils/apiErrors'
import { formatDateTime } from '../../utils/formatters'
import '../../styles/executor.css'
import '../../styles/admin.css'

const PAGE_SIZE = 10

/** /admin/users — danh sách người dùng (lọc, tìm, phân trang phía BE) và tạo tài khoản. */
export default function AdminUsersPage() {
  const navigate = useNavigate()
  const [filters, setFilters] = useState({ role: '', status: '', search: '', page: 1 })
  const [text, setText] = useState('')
  const [data, setData] = useState({ items: [], totalCount: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)
  const [creating, setCreating] = useState(false)
  const [notice, setNotice] = useState('')

  const update = (changes) => {
    setLoading(true)
    setFilters((f) => ({ ...f, page: 1, ...changes }))
  }

  // Gõ xong ~0,3 giây mới tìm để không gọi BE theo từng phím.
  useEffect(() => {
    if (text.trim() === filters.search) return undefined
    const timer = setTimeout(() => update({ search: text.trim() }), 300)
    return () => clearTimeout(timer)
  }, [text, filters.search])

  useEffect(() => {
    let cancelled = false
    adminApi.listUsers({ ...filters, pageSize: PAGE_SIZE })
      .then((res) => {
        if (cancelled) return
        setData({ items: res?.items ?? [], totalCount: res?.totalCount ?? 0 })
        setError('')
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
  }, [filters, reloadTick])

  const reload = () => {
    setLoading(true)
    setReloadTick((t) => t + 1)
  }

  const columns = [
    { key: 'fullName', label: 'Người dùng', render: (u) => (<><div className="fw-semibold">{u.fullName}</div><div className="av-muted fs-14">{u.email}</div></>) },
    { key: 'roles', label: 'Vai trò', render: (u) => <div className="ad-tags">{(u.roles ?? []).map((r) => <span key={r} className="ad-tag">{roleLabel(r)}</span>)}</div> },
    { key: 'status', label: 'Trạng thái', render: (u) => <StatusBadge {...userStatusMeta(u.status)} /> },
    { key: 'createdAt', label: 'Ngày tạo', render: (u) => formatDateTime(u.createdAt) },
  ]

  return (
    <div className="ex-page">
      <PageHeader
        title="Người dùng"
        subtitle="Tạo tài khoản, gán vai trò, khóa / mở khóa."
        actions={(
          <button type="button" className="av-btn is-sm" onClick={() => { setNotice(''); setCreating(true) }}>
            <UserPlus size={16} aria-hidden="true" /> Tạo tài khoản
          </button>
        )}
      />
      <Alert variant="success">{notice}</Alert>

      <div className="ad-filters">
        <div className="av-search-wrap">
          <Search size={16} aria-hidden="true" />
          <input type="search" className="av-input" aria-label="Tìm người dùng" placeholder="Tìm theo tên hoặc email..." value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <select className="av-input" aria-label="Lọc theo vai trò" value={filters.role} onChange={(e) => update({ role: e.target.value })}>
          <option value="">Mọi vai trò</option>
          {ADMIN_ROLES.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
        </select>
        <select className="av-input" aria-label="Lọc theo trạng thái" value={filters.status} onChange={(e) => update({ status: e.target.value })}>
          <option value="">Mọi trạng thái</option>
          {Object.entries(USER_STATUS).map(([value, meta]) => <option key={value} value={value}>{meta.label}</option>)}
        </select>
      </div>

      <DataTable
        columns={columns}
        rows={data.items}
        rowKey="userId"
        loading={loading}
        error={error}
        onRetry={reload}
        emptyIcon={Users}
        emptyTitle={filters.search || filters.role || filters.status ? 'Không tìm thấy người dùng phù hợp' : 'Chưa có người dùng'}
        onRowClick={(u) => navigate(`/admin/users/${u.userId}`)}
        pagination={{ page: filters.page, pageSize: PAGE_SIZE, total: data.totalCount, onPageChange: (page) => update({ page }) }}
        caption="Danh sách người dùng"
      />

      {creating && (
        <CreateUserModal
          onHide={() => setCreating(false)}
          onCreated={(user) => {
            setCreating(false)
            setNotice(`Đã tạo tài khoản ${user.email}. Mã đặt mật khẩu đã gửi tới email; người dùng vào trang đăng nhập, bấm "Quên mật khẩu?" → "Tôi đã có mã" để đặt mật khẩu.`)
            reload()
          }}
        />
      )}
    </div>
  )
}
