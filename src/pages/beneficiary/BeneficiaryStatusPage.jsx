import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, GitBranch, Lock, PackageCheck, ShieldCheck } from 'lucide-react'
import {
  STEP_UP_UPDATED_EVENT,
  getBeneficiaryDesignations,
  getBeneficiaryInheritances,
  getStepUpStatus,
  isStepUpRequiredError,
} from '../../callapi/beneficiaryApi'
import InheritanceProgressTimeline from '../../components/beneficiary/InheritanceProgressTimeline'
import StepUpOtpModal from '../../components/beneficiary/StepUpOtpModal'
import StepUpStatusBanner from '../../components/beneficiary/StepUpStatusBanner'
import Alert from '../../components/common/Alert'
import PageHeader from '../../components/common/PageHeader'
import StatusBadge from '../../components/common/StatusBadge'
import { useAuth } from '../../hooks/useAuth'
import { translateApiError } from '../../utils/apiErrors'
import { formatDateTime } from '../../utils/formatters'
import { caseStatusMeta } from '../../utils/handoverStatus'
import { beneficiaryCaseStatus, beneficiaryTimeline } from '../../utils/beneficiaryTimeline'

/** Trang theo dõi kho chỉ định (GET /beneficiary/designations) và tiến trình hồ sơ bàn giao (dựng từ GET /beneficiary/inheritances). */
export default function BeneficiaryStatusPage() {
  const { user } = useAuth()
  const userEmail = user?.email || ''
  const [designations, setDesignations] = useState([])
  const [cases, setCases] = useState([])
  const [stepUp, setStepUp] = useState(() => getStepUpStatus(userEmail))
  const [stepUpRequired, setStepUpRequired] = useState(false)
  const [otpModalOpen, setOtpModalOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const fetchStatus = useCallback(async () => {
    // /beneficiary/designations không cần OTP, còn /beneficiary/inheritances yêu cầu step-up trên BE thật.
    const desList = await getBeneficiaryDesignations()
    const ownerByVault = {}
    desList.forEach((d) => {
      ownerByVault[d.vaultId] = d.ownerName
    })

    let inheritRes
    try {
      inheritRes = await getBeneficiaryInheritances({ page: 1, pageSize: 100 })
    } catch (err) {
      if (isStepUpRequiredError(err)) {
        return { desList, enrichedCases: [], needsStepUp: true }
      }
      throw err
    }

    const map = new Map()
    ;(inheritRes.items || []).forEach((g) => {
      if (!map.has(g.caseId)) {
        map.set(g.caseId, {
          caseId: g.caseId,
          caseNumber: g.caseNumber,
          vaultId: g.vaultId,
          vaultName: g.vaultName,
          ownerName: ownerByVault[g.vaultId] || 'Chủ sở hữu kho di sản',
          grantedAt: g.grantedAt,
          grants: [],
        })
      }
      map.get(g.caseId).grants.push(g)
    })

    const rawCases = Array.from(map.values())
    const enrichedCases = rawCases.map((c) => ({
      ...c,
      confirmedGrants: c.grants.filter((g) => g.status === 'Received').length,
      totalGrants: c.grants.length,
      handoverStatus: beneficiaryCaseStatus(c.grants),
      timeline: beneficiaryTimeline(c.grants),
    }))

    return { desList, enrichedCases, needsStepUp: false }
  }, [])

  const reload = useCallback(() => {
    setLoading(true)
    setError('')
    fetchStatus()
      .then(({ desList, enrichedCases, needsStepUp }) => {
        setDesignations(desList)
        setCases(enrichedCases)
        setStepUpRequired(needsStepUp)
        setStepUp(getStepUpStatus(userEmail))
      })
      .catch((err) => setError(translateApiError(err)))
      .finally(() => setLoading(false))
  }, [fetchStatus, userEmail])

  useEffect(() => {
    let active = true
    fetchStatus()
      .then(({ desList, enrichedCases, needsStepUp }) => {
        if (!active) return
        setDesignations(desList)
        setCases(enrichedCases)
        setStepUpRequired(needsStepUp)
        setStepUp(getStepUpStatus(userEmail))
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
  }, [fetchStatus, userEmail])

  useEffect(() => {
    const onUpdated = () => setStepUp(getStepUpStatus(userEmail))
    window.addEventListener(STEP_UP_UPDATED_EVENT, onUpdated)
    return () => window.removeEventListener(STEP_UP_UPDATED_EVENT, onUpdated)
  }, [userEmail])

  return (
    <div className="av-page">
      <PageHeader
        title="Tiến trình bàn giao"
        subtitle="Theo dõi các kho di sản bạn được chỉ định, chặng thẩm định pháp lý và tiến độ hoàn tất từng hồ sơ bàn giao."
        actions={
          <Link to="/beneficiary/assets" className="av-ghost-btn is-sm">
            <PackageCheck size={16} aria-hidden="true" />
            <span>Tài sản được hưởng</span>
          </Link>
        }
      />

      <StepUpStatusBanner stepUp={stepUp} loading={loading} onOpenStepUp={() => setOtpModalOpen(true)} />

      {error && (
        <div className="mb-4">
          <Alert variant="error">{error}</Alert>
          <button type="button" className="av-ghost-btn is-sm" onClick={reload}>
            Thử lại
          </button>
        </div>
      )}

      {loading ? (
        <div className="av-panel" aria-busy="true">
          <div className="av-skeleton">
            <div className="av-skeleton-line" style={{ width: '44%' }} />
            <div className="av-skeleton-line" />
            <div className="av-skeleton-line" />
          </div>
        </div>
      ) : (
        <div className="d-flex flex-column gap-4">
          {designations.length > 0 && (
            <section className="av-panel">
              <div className="d-flex align-items-center gap-2 mb-1">
                <ShieldCheck size={18} style={{ color: 'var(--av-text)' }} aria-hidden="true" />
                <h2 className="av-card-title mb-0">Kho di sản bạn được chỉ định ({designations.length})</h2>
              </div>
              <p className="av-card-sub">
                Thông tin tài sản chỉ mở khóa sau khi hồ sơ bàn giao hoàn tất thẩm định pháp lý; các kho chưa mở khóa chỉ hiển thị trạng thái tổng quan.
              </p>
              <div className="av-file-list">
                {designations.map((d) => (
                  <div key={d.vaultId} className="av-file-row">
                    <div>
                      <div className="fw-semibold" style={{ fontSize: 15, color: 'var(--av-text)' }}>
                        {d.vaultName}
                      </div>
                      <div className="av-file-meta">Chủ sở hữu: {d.ownerName}</div>
                    </div>
                    <StatusBadge status={d.status} />
                  </div>
                ))}
              </div>
            </section>
          )}

          {stepUpRequired ? (
            <div className="av-gate-card">
              <span className="av-icon-tile mx-auto mb-3">
                <Lock size={24} aria-hidden="true" />
              </span>
              <h2 style={{ fontSize: 22, fontWeight: 700, color: 'var(--av-text)' }}>
                Cần xác thực OTP để xem tiến trình chi tiết hồ sơ bàn giao
              </h2>
              <p className="mt-2 mb-4" style={{ fontSize: 15, color: 'var(--av-text-soft)', lineHeight: 1.65 }}>
                Hoàn tất xác thực mã OTP gửi tới email đã đăng ký để tải danh sách hồ sơ bàn giao và trạng thái tiếp nhận tài sản của bạn.
              </p>
              <button type="button" className="av-btn is-sm" onClick={() => setOtpModalOpen(true)}>
                <Lock size={16} aria-hidden="true" />
                <span>Xác thực OTP để mở khóa</span>
              </button>
            </div>
          ) : cases.length === 0 ? (
            <div className="av-panel av-empty">
              <span className="av-icon-tile">
                <GitBranch size={22} aria-hidden="true" />
              </span>
              <h2>Chưa có hồ sơ bàn giao nào được mở khóa</h2>
              <p>Các hồ sơ di sản đã qua thẩm định pháp lý và bắt đầu bàn giao tới tài khoản của bạn sẽ hiển thị tiến trình chi tiết tại đây.</p>
            </div>
          ) : (
            cases.map((item) => (
              <section key={item.caseId} className="av-panel">
                <div className="d-flex align-items-start justify-content-between gap-3 flex-wrap mb-3">
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--av-text-faint)' }}>
                      MÃ HỒ SƠ: {item.caseNumber} {item.grantedAt ? `• MỞ KHÓA LÚC ${formatDateTime(item.grantedAt)}` : ''}
                    </div>
                    <h2 className="av-card-title mt-1">{item.vaultName}</h2>
                    <p className="av-card-sub mb-0">
                      Chủ sở hữu: <strong>{item.ownerName}</strong>
                    </p>
                  </div>
                  <div className="d-flex align-items-center gap-2 flex-wrap">
                    <span style={{ fontSize: 13.5, color: 'var(--av-text-soft)' }}>
                      Đã xác nhận <strong>{item.confirmedGrants}/{item.totalGrants}</strong> phần tài sản
                    </span>
                    <StatusBadge {...caseStatusMeta(item.handoverStatus)} />
                  </div>
                </div>

                <InheritanceProgressTimeline handoverStatus={item.handoverStatus} timeline={item.timeline} />

                <div className="mt-4 pt-3" style={{ borderTop: '1px solid var(--av-border)' }}>
                  <div className="av-kv-label mb-2">Các phần tài sản trong hồ sơ này</div>
                  <div className="av-file-list">
                    {item.grants.map((g) => (
                      <div key={g.grantId} className="av-file-row">
                        <div>
                          <div className="fw-semibold" style={{ fontSize: 14.5, color: 'var(--av-text)' }}>
                            {g.assetName} ({g.percentage}%)
                          </div>
                          <div className="av-file-meta">
                            Mã quyền: GRT-#{g.grantId}
                            {g.receivedAt ? ` • Xác nhận lúc ${formatDateTime(g.receivedAt)}` : ''}
                          </div>
                        </div>
                        <div className="d-flex align-items-center gap-2 flex-wrap">
                          <StatusBadge status={g.status} />
                          <Link to={`/beneficiary/assets/${g.grantId}`} className="av-ghost-btn is-sm">
                            <span>Mở chi tiết</span>
                            <ArrowRight size={14} aria-hidden="true" />
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            ))
          )}
        </div>
      )}

      <StepUpOtpModal
        show={otpModalOpen}
        onHide={() => setOtpModalOpen(false)}
        channelHint={user?.email || stepUp?.channelHint}
        onVerified={(status) => {
          setStepUp(status)
          setStepUpRequired(false)
          reload()
        }}
      />
    </div>
  )
}
