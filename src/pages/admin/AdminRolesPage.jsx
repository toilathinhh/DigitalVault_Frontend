import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import * as adminApi from '../../callapi/adminApi'
import DataTable from '../../components/common/DataTable'
import PageHeader from '../../components/common/PageHeader'
import { roleLabel } from '../../utils/adminUsers'
import { translateApiError } from '../../utils/apiErrors'
import { groupCapabilities, roleDescription } from '../../utils/rbac'
import '../../styles/executor.css'
import '../../styles/admin.css'

/** /admin/roles — bảng quyền theo vai trò (GET /admin/rbac-matrix), chỉ xem. */
export default function AdminRolesPage() {
  const [roles, setRoles] = useState(null)
  const [error, setError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)

  useEffect(() => {
    let cancelled = false
    adminApi.getRbacMatrix()
      .then((res) => {
        if (cancelled) return
        setRoles(res ?? [])
        setError('')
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
        <div className="ad-role-grid">
          {roles.map((r) => (
            <section key={r.role} className="av-panel" aria-label={roleLabel(r.role)}>
              <h2 className="ex-panel-title mb-1">{roleLabel(r.role)}</h2>
              <p className="av-muted fs-14 mb-0">{roleDescription(r.role, r.description)}</p>
              {groupCapabilities(r.capabilities).map((g) => (
                <div key={g.title} className="ad-cap-group">
                  <h3>{g.title}</h3>
                  <ul>
                    {g.items.map((i) => <li key={i.code} title={i.code}>{i.label}</li>)}
                  </ul>
                </div>
              ))}
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
