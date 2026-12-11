import { useCallback, useEffect, useMemo, useState } from 'react'
import { CheckCircle2, FileCheck2, Search } from 'lucide-react'
import {
  formatCategoryLabel,
  getBeneficiaryDesignations,
  getBeneficiaryInheritances,
} from '../../callapi/beneficiaryApi'
import ReceiptDetailModal from '../../components/beneficiary/ReceiptDetailModal'
import Alert from '../../components/common/Alert'
import DataTable from '../../components/common/DataTable'
import PageHeader from '../../components/common/PageHeader'
import StatusBadge from '../../components/common/StatusBadge'
import { translateApiError } from '../../utils/apiErrors'
import { formatDateTime } from '../../utils/formatters'

/** Trang quản lý biên nhận và xác nhận hoàn tất bàn giao tài sản số (GET /beneficiary/inheritances + POST /receipt). */
export default function BeneficiaryReceiptsPage() {
  const [items, setItems] = useState([])
  const [ownerByVaultId, setOwnerByVaultId] = useState({})
  const [receiptDetailsByGrant, setReceiptDetailsByGrant] = useState({})
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedReceipt, setSelectedReceipt] = useState(null)
  const [banner, setBanner] = useState('')

  const loadReceipts = useCallback(async ({ keepLoading = false } = {}) => {
    if (keepLoading) setLoading(true)
    setError('')
    try {
      const [inheritRes, designations] = await Promise.all([
        getBeneficiaryInheritances({ page: 1, pageSize: 100 }),
        getBeneficiaryDesignations().catch(() => []),
      ])
      const owners = {}
      designations.forEach((d) => {
        owners[d.vaultId] = d.ownerName
      })
      setItems(inheritRes.items || [])
      setOwnerByVaultId(owners)
    } catch (err) {
      setError(translateApiError(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([
      getBeneficiaryInheritances({ page: 1, pageSize: 100 }),
      getBeneficiaryDesignations().catch(() => []),
    ])
      .then(([inheritRes, designations]) => {
        if (!active) return
        const owners = {}
        designations.forEach((d) => {
          owners[d.vaultId] = d.ownerName
        })
        setItems(inheritRes.items || [])
        setOwnerByVaultId(owners)
        setError('')
      })
      .catch((err) => {
        if (!active) return
        setError(translateApiError(err))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const enrichedItems = useMemo(() => {
    return items.map((it) => {
      const saved = receiptDetailsByGrant[it.grantId]
      return {
        ...it,
        ownerName: ownerByVaultId[it.vaultId] || 'Chủ sở hữu kho di sản',
        receiptId: saved?.receiptId ?? null,
        receiptNote: saved?.note ?? null,
      }
    })
  }, [items, ownerByVaultId, receiptDetailsByGrant])

  const stats = useMemo(() => ({
    total: enrichedItems.length,
    pending: enrichedItems.filter((i) => i.status === 'In_Progress').length,
    confirmed: enrichedItems.filter((i) => i.status === 'Received').length,
  }), [enrichedItems])

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase()
    return enrichedItems.filter((item) => {
      if (statusFilter && item.status !== statusFilter) return false
      if (q) {
        const hay = `GRT-#${item.grantId} ${item.caseNumber} ${item.assetName} ${item.vaultName}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [enrichedItems, statusFilter, search])

  const handleConfirmed = (res) => {
    setReceiptDetailsByGrant((prev) => ({
      ...prev,
      [res.grantId]: res,
    }))
    setBanner(`Đã ghi nhận xác nhận biên nhận #${res.receiptId} cho "${res.assetName}".`)
    loadReceipts()
  }

  const columns = [
    {
      key: 'grantId',
      label: 'Mã quyền / Hồ sơ',
      render: (row) => (
        <div>
          <div className="fw-bold" style={{ color: 'var(--av-text)' }}>
            {row.receiptId ? `BN-#${row.receiptId}` : `GRT-#${row.grantId}`}
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--av-text-faint)' }}>
            Hồ sơ {row.caseNumber}
          </div>
        </div>
      ),
    },
    {
      key: 'assetName',
      label: 'Tài sản số bàn giao',
      render: (row) => (
        <div>
          <div className="fw-semibold" style={{ color: 'var(--av-text)' }}>
            {row.assetName}
          </div>
          <div style={{ fontSize: 13, color: 'var(--av-text-soft)' }}>
            {row.vaultName} • {formatCategoryLabel(row.category)} • {row.percentage}%
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Trạng thái',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'time',
      label: 'Mốc thời gian',
      render: (row) => (
        <span style={{ fontSize: 13.5, color: 'var(--av-text-soft)' }}>
          {row.receivedAt
            ? `Xác nhận ${formatDateTime(row.receivedAt)}`
            : row.grantedAt
              ? `Mở khóa ${formatDateTime(row.grantedAt)}`
              : '—'}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Thao tác',
      render: (row) => (
        <button
          type="button"
          className={row.status === 'In_Progress' ? 'av-btn is-sm' : 'av-ghost-btn is-sm'}
          onClick={(e) => {
            e.stopPropagation()
            setSelectedReceipt(row)
          }}
        >
          {row.status === 'In_Progress' ? (
            <>
              <CheckCircle2 size={15} aria-hidden="true" />
              <span>Xác nhận nhận</span>
            </>
          ) : (
            <span>Xem chứng từ</span>
          )}
        </button>
      ),
    },
  ]

  return (
    <div className="av-page">
      <PageHeader
        title="Biên nhận bàn giao"
        subtitle="Kiểm tra chứng từ bàn giao, xác nhận đã tiếp nhận tài sản an toàn và tra cứu lịch sử đóng hồ sơ."
      />

      {banner && <Alert variant="success">{banner}</Alert>}

      <div className="av-stat-grid">
        <div className="av-stat-card">
          <span className="av-stat-label">Tổng biên nhận</span>
          <strong className="av-stat-value">{stats.total}</strong>
          <span className="av-stat-sub">Biên nhận thuộc quyền của bạn</span>
        </div>
        <div className="av-stat-card">
          <span className="av-stat-label">Chờ xác nhận</span>
          <strong className="av-stat-value">{stats.pending}</strong>
          <span className="av-stat-sub">Cần xác nhận sau khi kiểm tra</span>
        </div>
        <div className="av-stat-card">
          <span className="av-stat-label">Đã xác nhận</span>
          <strong className="av-stat-value">{stats.confirmed}</strong>
          <span className="av-stat-sub">Đã lưu chứng từ kiểm toán</span>
        </div>
      </div>

      <div className="av-toolbar">
        <div className="av-toolbar-meta">
          Hiển thị <strong>{filteredItems.length}</strong> biên nhận bàn giao
        </div>
        <div className="av-toolbar-controls">
          <div className="av-search-wrap">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              className="av-input"
              placeholder="Tìm mã quyền, tài sản, hồ sơ..."
              aria-label="Tìm kiếm biên nhận"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="av-input av-toolbar-select"
            aria-label="Lọc trạng thái biên nhận"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="In_Progress">Chờ xác nhận nhận</option>
            <option value="Received">Đã nhận bàn giao</option>
          </select>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={filteredItems}
        rowKey="grantId"
        loading={loading}
        error={error}
        onRetry={() => loadReceipts({ keepLoading: true })}
        onRowClick={(row) => setSelectedReceipt(row)}
        emptyIcon={FileCheck2}
        emptyTitle="Chưa có biên nhận bàn giao"
        emptyDescription="Biên nhận bàn giao sẽ xuất hiện tại đây khi có tài sản số được mở khóa cho bạn."
        caption="Danh sách biên nhận bàn giao tài sản số"
      />

      <ReceiptDetailModal
        show={!!selectedReceipt}
        onHide={() => setSelectedReceipt(null)}
        receipt={selectedReceipt}
        onConfirmed={handleConfirmed}
      />
    </div>
  )
}
