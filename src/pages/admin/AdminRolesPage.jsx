import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Briefcase, ChevronDown, Gift, Home, KeyRound, Scale, Settings, ShieldCheck, UserCog, Users } from 'lucide-react'
import * as adminApi from '../../callapi/adminApi'
import DataTable from '../../components/common/DataTable'
import PageHeader from '../../components/common/PageHeader'
import { roleLabel } from '../../utils/adminUsers'
import { translateApiError } from '../../utils/apiErrors'
import { groupCapabilities, roleDescription } from '../../utils/rbac'
import '../../styles/executor.css'
import '../../styles/admin.css'
import '../../styles/enhance.css'

const ROLE_LOOK = {
  Admin: { icon: Settings, tone: 'red' },
  Owner: { icon: Home, tone: 'blue' },
  Executor: { icon: Briefcase, tone: 'green' },
  LegalVerifier: { icon: Scale, tone: 'amber' },
  Beneficiary: { icon: Gift, tone: 'gray' },
}
const lookOf = (role) => ROLE_LOOK[role] ?? { icon: UserCog, tone: 'gray' }

/** /admin/roles — bảng quyền theo vai trò (GET /admin/rbac-matrix), chỉ xem. Số người lấy từ GET /admin/users?Role=. */
export default function AdminRolesPage() {
  const [roles, setRoles] = useState(null)
  const [counts, setCounts] = useState({})
  const [error, setError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)

  useEffect(() => {
    let cancelled = false
    adminApi.getRbacMatrix()
      .then((res) => {
        if (cancelled) return
        setRoles(res ?? [])
        setError('')
        // Số người chỉ để tham khảo: lỗi thì ẩn, không chặn trang.
        for (const r of res ?? []) {
          adminApi.listUsers({ role: r.role, page: 1, pageSize: 1 })
            .then((users) => {
              if (!cancelled && Number.isInteger(users?.totalCount)) setCounts((c) => ({ ...c, [r.role]: users.totalCount }))
            })
            .catch(() => {})
        }
      })
      .catch((err) => {
        if (!cancelled) setError(translateApiError(err))
      })
    return () => {
      cancelled = true
    }
  }, [reloadTick])

  return (
    <div className="ex-page">
      <PageHeader
        title="Vai trò"
        subtitle="Quyền của từng vai trò trong hệ thống. Bảng này chỉ để xem; gán vai trò ở trang Người dùng."
        actions={<Link to="/admin/users" className="av-ghost-btn is-sm text-decoration-none">Gán vai trò cho người dùng</Link>}
      />
      {!roles ? (
        <DataTable columns={[]} loading={!error} error={error} onRetry={() => setReloadTick((t) => t + 1)} />
      ) : (
        <div className="en-role-grid">
          {roles.map((r) => {
            const { icon: Icon, tone } = lookOf(r.role)
            return (
              <section key={r.role} className="av-panel" aria-label={roleLabel(r.role)}>
                <span className={`en-tile is-lg en-tone-${tone}`} aria-hidden="true"><Icon size={25} /></span>
                <h2 className="ex-panel-title mt-3 mb-1">{roleLabel(r.role)}</h2>
                <p className="av-muted fs-14 mb-0">{roleDescription(r.role, r.description)}</p>
                <div className="en-role-meta">
                  {counts[r.role] != null && <span><Users size={17} aria-hidden="true" /> {counts[r.role]} người</span>}
                  <span><KeyRound size={17} aria-hidden="true" /> {(r.capabilities ?? []).length} quyền</span>
                </div>
                {groupCapabilities(r.capabilities).map((g) => (
                  <details key={g.title} className="en-cap">
                    <summary>
                      <span className={`en-tile en-tone-${tone}`} aria-hidden="true"><ShieldCheck size={17} /></span>
                      <h3 className="en-cap-title">{g.title}</h3>
                      <span className="en-count">{g.items.length}</span>
                      <ChevronDown size={17} className="en-chevron" aria-hidden="true" />
                    </summary>
                    <ul>
                      {g.items.map((i) => <li key={i.code} title={i.code}>{i.label}</li>)}
                    </ul>
                  </details>
                ))}
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
