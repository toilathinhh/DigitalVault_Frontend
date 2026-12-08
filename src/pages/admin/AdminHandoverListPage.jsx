import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FileText } from 'lucide-react'
import PageHeader from '../../components/common/PageHeader'
import DataTable from '../../components/common/DataTable'
import StatusBadge from '../../components/common/StatusBadge'
import { useAdminResource } from '../../hooks/useAdminResource'
import { ADMIN_CASE_STATUS, adminCaseStatusMeta } from '../../utils/adminHandover'
import { translateApiError } from '../../utils/apiErrors'
import { formatDateTime } from '../../utils/formatters'
import '../../styles/executor.css'
import '../../styles/admin.css'
import '../../styles/adminWorkflow.css'

export default function AdminHandoverListPage() {
  const navigate = useNavigate()
  const [filters, setFilters] = useState({ status: '', page: 1, pageSize: 10 })
  const resource = useAdminResource('listHandoverCases', [filters])
  const data = resource.data
  const malformed = !resource.loading && !resource.error && (!Array.isArray(data?.items) || !Number.isInteger(data?.totalCount))
  const columns = [
    { key: 'caseNumber', label: 'Mã hồ sơ', render: row => <strong>{row.caseNumber}</strong> },
    { key: 'vaultName', label: 'Kho tài sản' },
    { key: 'ownerName', label: 'Chủ sở hữu' },
    { key: 'executorName', label: 'Executor' },
    { key: 'requestType', label: 'Loại yêu cầu' },
    { key: 'status', label: 'Trạng thái', render: row => <StatusBadge {...adminCaseStatusMeta(row.status)} /> },
    { key: 'initiatedAt', label: 'Ngày khởi tạo', render: row => formatDateTime(row.initiatedAt) },
  ]
  return <div className="ex-page">
    <PageHeader title="Hồ sơ bàn giao" subtitle="Theo dõi hồ sơ và các bên liên quan trên toàn hệ thống." />
    <div className="ad-filters"><label className="av-label">Trạng thái hồ sơ
      <select className="av-input" aria-label="Lọc trạng thái hồ sơ" value={filters.status} onChange={e => setFilters(f => ({ ...f, status: e.target.value, page: 1 }))}>
        <option value="">Tất cả trạng thái</option>{Object.entries(ADMIN_CASE_STATUS).map(([value, meta]) => <option key={value} value={value}>{meta.label}</option>)}
      </select>
    </label></div>
    <DataTable columns={columns} rows={data?.items ?? []} rowKey="caseId" caption="Danh sách hồ sơ bàn giao" loading={resource.loading}
      error={resource.error ? translateApiError(resource.error) : malformed ? 'Dữ liệu danh sách chưa đầy đủ. Vui lòng tải lại.' : ''}
      onRetry={() => resource.reload().catch(() => {})} emptyIcon={FileText} emptyTitle="Chưa có hồ sơ phù hợp"
      onRowClick={row => navigate(`/admin/handovers/${row.caseId}`)}
      pagination={{ page: filters.page, pageSize: filters.pageSize, total: data?.totalCount ?? 0, onPageChange: page => setFilters(f => ({ ...f, page })) }} />
  </div>
}
