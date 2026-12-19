import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Lock, PackageCheck, Search, ShieldCheck } from 'lucide-react'
import {
  STEP_UP_UPDATED_EVENT,
  formatCategoryLabel,
  getBeneficiaryDesignations,
  getBeneficiaryInheritances,
  getStepUpStatus,
  isStepUpRequiredError,
} from '../../callapi/beneficiaryApi'
import StepUpOtpModal from '../../components/beneficiary/StepUpOtpModal'
import StepUpStatusBanner from '../../components/beneficiary/StepUpStatusBanner'
import Alert from '../../components/common/Alert'
import PageHeader from '../../components/common/PageHeader'
import StatusBadge from '../../components/common/StatusBadge'
import { useAuth } from '../../hooks/useAuth'
import { translateApiError } from '../../utils/apiErrors'
import { formatDateTime } from '../../utils/formatters'

/** Trang danh sách tài sản số được phân bổ và đã mở khóa bàn giao cho Người thụ hưởng (GET /beneficiary/inheritances). */
export default function BeneficiaryAssetsPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const userEmail = user?.email || ''
  const [items, setItems] = useState([])
  const [ownerByVaultId, setOwnerByVaultId] = useState({})
  const [stepUp, setStepUp] = useState(() => getStepUpStatus(userEmail))
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [stepUpRequired, setStepUpRequired] = useState(false)
  const [error, setError] = useState('')
  const [otpModalOpen, setOtpModalOpen] = useState(false)
  const [pendingGrantId, setPendingGrantId] = useState('')

  const loadAssets = useCallback(async ({ keepLoading = false } = {}) => {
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
      setStepUpRequired(false)
      setStepUp(getStepUpStatus(userEmail))
    } catch (err) {
      if (isStepUpRequiredError(err)) {
        setItems([])
        setStepUpRequired(true)
        setError('')
        setStepUp(getStepUpStatus(userEmail))
      } else {
        setStepUpRequired(false)
        setError(translateApiError(err))
      }
    } finally {
      setLoading(false)
    }
  }, [userEmail])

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
        setStepUpRequired(false)
        setStepUp(getStepUpStatus(userEmail))
        setError('')
      })
      .catch((err) => {
        if (!active) return
        if (isStepUpRequiredError(err)) {
          setItems([])
          setStepUpRequired(true)
          setError('')
          setStepUp(getStepUpStatus(userEmail))
        } else {
          setStepUpRequired(false)
          setError(translateApiError(err))
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [userEmail])

  useEffect(() => {
    const onUpdated = () => setStepUp(getStepUpStatus(userEmail))
    window.addEventListener(STEP_UP_UPDATED_EVENT, onUpdated)
    return () => window.removeEventListener(STEP_UP_UPDATED_EVENT, onUpdated)
  }, [userEmail])

  const stats = useMemo(() => ({
    total: items.length,
    pendingReceipt: items.filter((g) => g.status === 'In_Progress').length,
    received: items.filter((g) => g.status === 'Received').length,
  }), [items])

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter((item) => {
      if (statusFilter && item.status !== statusFilter) return false
      if (q) {
        const ownerName = ownerByVaultId[item.vaultId] || ''
        const hay = `${item.assetName} ${item.vaultName} ${item.caseNumber} ${ownerName} ${formatCategoryLabel(item.category)}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [items, statusFilter, search, ownerByVaultId])

  const handleOpenGrant = (grantId) => {
    const currentStepUp = getStepUpStatus(user?.email || '')
    setStepUp(currentStepUp)
    if (currentStepUp.verified) {
      navigate(`/beneficiary/assets/${grantId}`)
      return
    }
    setPendingGrantId(String(grantId))
    setOtpModalOpen(true)
  }

  const handleOtpVerified = (newStatus) => {
    setStepUp(newStatus)
    if (pendingGrantId) {
      const targetId = pendingGrantId
      setPendingGrantId('')
      navigate(`/beneficiary/assets/${targetId}`)
      return
    }
    setStepUpRequired(false)
    loadAssets({ keepLoading: true })
  }

  return (
    <div className="av-page">
      <PageHeader
        title="Tài sản được hưởng"
        subtitle="Danh sách các phần tài sản số đã qua thẩm định pháp lý và được mở khóa quyền tiếp nhận dành cho bạn."
        actions={
          <Link to="/beneficiary/receipts" className="av-ghost-btn is-sm">
            <PackageCheck size={16} aria-hidden="true" />
            <span>Quản lý biên nhận</span>
          </Link>
        }
      />

      <StepUpStatusBanner
        stepUp={stepUp}
        loading={loading}
        onOpenStepUp={() => {
          setPendingGrantId('')
          setOtpModalOpen(true)
        }}
      />

      {!stepUpRequired && (
        <>
          <div className="av-stat-grid">
            <div className="av-stat-card">
              <span className="av-stat-label">Tổng phần tài sản mở khóa</span>
              <strong className="av-stat-value">{stats.total}</strong>
              <span className="av-stat-sub">Đã qua thẩm định và cấp quyền</span>
            </div>
            <div className="av-stat-card">
              <span className="av-stat-label">Chờ xác nhận nhận</span>
              <strong className="av-stat-value">{stats.pendingReceipt}</strong>
              <span className="av-stat-sub">Cần kiểm tra tài liệu và xác nhận</span>
            </div>
            <div className="av-stat-card">
              <span className="av-stat-label">Đã nhận bàn giao</span>
              <strong className="av-stat-value">{stats.received}</strong>
              <span className="av-stat-sub">Đã lưu biên nhận hoàn tất</span>
            </div>
          </div>

          <div className="av-toolbar">
            <div className="av-toolbar-meta">
              Hiển thị <strong>{filteredItems.length}</strong> phần tài sản phù hợp
            </div>
            <div className="av-toolbar-controls">
              <div className="av-search-wrap">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  className="av-input"
                  placeholder="Tìm tên tài sản, mã hồ sơ, kho di sản..."
                  aria-label="Tìm kiếm tài sản được hưởng"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <select
                className="av-input av-toolbar-select"
                aria-label="Lọc theo trạng thái tiếp nhận"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="">Tất cả trạng thái</option>
                <option value="In_Progress">Chờ xác nhận nhận</option>
                <option value="Received">Đã nhận bàn giao</option>
              </select>
            </div>
          </div>
        </>
      )}

      {error && (
        <div className="mb-4">
          <Alert variant="error">{error}</Alert>
          <button type="button" className="av-ghost-btn is-sm" onClick={() => loadAssets({ keepLoading: true })}>
            Thử lại
          </button>
        </div>
      )}

      {loading ? (
        <div className="av-panel" aria-busy="true">
          <div className="av-skeleton">
            <div className="av-skeleton-line" style={{ width: '40%' }} />
            <div className="av-skeleton-line" />
            <div className="av-skeleton-line" />
          </div>
        </div>
      ) : stepUpRequired ? (
        <div className="av-gate-card">
          <span className="av-icon-tile mx-auto mb-3">
            <Lock size={24} aria-hidden="true" />
          </span>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: 'var(--av-text)' }}>
            Cần xác thực OTP để xem danh sách tài sản được hưởng
          </h2>
          <p className="mt-2 mb-4" style={{ fontSize: 15, color: 'var(--av-text-soft)', lineHeight: 1.65 }}>
            Để bảo vệ quyền riêng tư và tài sản số được bàn giao, vui lòng xác nhận mã OTP gửi tới email đã đăng ký. Sau khi xác thực thành công, danh sách tài sản mở khóa sẽ tự động hiển thị ngay tại đây.
          </p>
          <button
            type="button"
            className="av-btn is-sm"
            onClick={() => {
              setPendingGrantId('')
              setOtpModalOpen(true)
            }}
          >
            <Lock size={16} aria-hidden="true" />
            <span>Xác thực OTP để mở khóa</span>
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="av-panel av-empty">
          <span className="av-icon-tile">
            <PackageCheck size={22} aria-hidden="true" />
          </span>
          <h2>Chưa có tài sản phù hợp bộ lọc</h2>
          <p>
            Không tìm thấy phần tài sản bàn giao nào khớp với điều kiện tìm kiếm hiện tại. Bạn có thể xóa bộ lọc để xem toàn bộ danh sách.
          </p>
          {(search || statusFilter) && (
            <button
              type="button"
              className="av-ghost-btn is-sm mt-3"
              onClick={() => {
                setSearch('')
                setStatusFilter('')
              }}
            >
              Xóa bộ lọc
            </button>
          )}
        </div>
      ) : (
        <div className="av-ben-grid">
          {filteredItems.map((item) => {
            const ownerName = ownerByVaultId[item.vaultId] || 'Chủ sở hữu kho di sản'
            return (
              <article key={item.grantId} className="av-ben-card">
                <div className="av-ben-card-head">
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--av-text-faint)' }}>
                      {item.caseNumber} • {item.vaultName}
                    </div>
                    <h2 className="av-ben-card-title mt-1">{item.assetName}</h2>
                  </div>
                  <StatusBadge status={item.status} />
                </div>

                <div className="av-ben-card-meta">
                  <div>
                    <div className="av-kv-label">Chủ sở hữu</div>
                    <div className="av-kv-val">{ownerName}</div>
                  </div>
                  <div>
                    <div className="av-kv-label">Tỷ lệ hưởng</div>
                    <div className="av-kv-val">{item.percentage}%</div>
                  </div>
                  <div>
                    <div className="av-kv-label">Phân loại</div>
                    <div className="av-kv-val">{formatCategoryLabel(item.category)}</div>
                  </div>
                  <div>
                    <div className="av-kv-label">Ngày mở khóa</div>
                    <div className="av-kv-val">{item.grantedAt ? formatDateTime(item.grantedAt) : '—'}</div>
                  </div>
                </div>

                <div className="av-ben-card-foot">
                  <span style={{ fontSize: 13, color: 'var(--av-text-faint)' }}>
                    Mã quyền: <strong>GRT-#{item.grantId}</strong>
                  </span>
                  <button
                    type="button"
                    className={stepUp?.verified ? 'av-btn is-sm' : 'av-ghost-btn is-sm'}
                    onClick={() => handleOpenGrant(item.grantId)}
                  >
                    {stepUp?.verified ? (
                      <>
                        <ShieldCheck size={15} aria-hidden="true" />
                        <span>Xem chi tiết tài sản</span>
                      </>
                    ) : (
                      <>
                        <Lock size={15} aria-hidden="true" />
                        <span>Xác thực &amp; mở khóa</span>
                      </>
                    )}
                    <ArrowRight size={14} aria-hidden="true" />
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <StepUpOtpModal
        show={otpModalOpen}
        onHide={() => {
          setOtpModalOpen(false)
          setPendingGrantId('')
        }}
        channelHint={user?.email || stepUp?.channelHint}
        onVerified={handleOtpVerified}
      />
    </div>
  )
}
