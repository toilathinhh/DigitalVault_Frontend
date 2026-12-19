import { useEffect, useState } from 'react'
import { Activity, CheckCircle2, Plug, RotateCcw, XCircle } from 'lucide-react'
import { checkIntegration, listIntegrations } from '../../callapi/adminMonitoringApi'
import VnPayIntegrationCard from '../../components/admin/VnPayIntegrationCard'
import Alert from '../../components/common/Alert'
import DataTable from '../../components/common/DataTable'
import PageHeader from '../../components/common/PageHeader'
import StatusBadge from '../../components/common/StatusBadge'
import { translateApiError } from '../../utils/apiErrors'
import { formatDateTime } from '../../utils/formatters'
import '../../styles/executor.css'
import '../../styles/admin.css'
import '../../styles/adminMonitoring.css'

function checkStatusMeta(status) {
  if (!status) return { label: 'Chưa kiểm tra', tone: 'neutral' }
  const normalized = String(status).toLowerCase()
  if (['healthy', 'ok', 'connected', 'active', 'success'].includes(normalized)) {
    return { label: 'Kết nối ổn định', tone: 'success' }
  }
  if (['degraded', 'warning', 'slow'].includes(normalized)) {
    return { label: 'Hoạt động chậm', tone: 'warning' }
  }
  if (normalized === 'notconfigured') {
    return { label: 'Chưa cấu hình', tone: 'warning' }
  }
  if (['disabled', 'off', 'inactive'].includes(normalized)) {
    return { label: 'Đang tắt', tone: 'neutral' }
  }
  return { label: 'Lỗi kết nối', tone: 'danger' }
}

const HIDDEN_CODES = ['vnpay', 'email']

/** /admin/integrations — Danh sách tích hợp dịch vụ bên ngoài và kiểm tra kết nối (GET /admin/integrations, POST /{code}/check). */
export default function AdminIntegrationsPage() {
  const [reloadTick, setReloadTick] = useState(0)
  const requestKey = String(reloadTick)
  const [loadState, setLoadState] = useState({ key: '', items: [], error: '' })
  const [checkResults, setCheckResults] = useState({})
  const [checkingCodes, setCheckingCodes] = useState({})
  const [checkError, setCheckError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    listIntegrations(controller.signal)
      .then((res) => {
        if (!active) return
        setLoadState({
          key: requestKey,
          items: Array.isArray(res) ? res : res?.items || [],
          error: '',
        })
      })
      .catch((err) => {
        if (!active || err?.code === 'ERR_CANCELED') return
        setLoadState({ key: requestKey, items: [], error: translateApiError(err) })
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [reloadTick, requestKey])

  const loading = loadState.key !== requestKey
  const error = loadState.key === requestKey ? loadState.error : ''
  // VNPay đã có thẻ riêng (VnPayIntegrationCard); thẻ email nhóm không dùng trên web.
  const items = loadState.key === requestKey ? loadState.items.filter((it) => !HIDDEN_CODES.includes(String(it.code).toLowerCase())) : []

  const refresh = () => {
    setCheckError('')
    setReloadTick((t) => t + 1)
  }

  const handleCheck = async (item) => {
    const code = item.code
    setCheckError('')
    setCheckingCodes((prev) => ({ ...prev, [code]: true }))
    try {
      const result = await checkIntegration(code)
      setCheckResults((prev) => ({ ...prev, [code]: result }))
      setLoadState((prev) => ({
        ...prev,
        items: prev.items.map((it) =>
          it.code === code
            ? {
                ...it,
                lastCheckedAt: result.checkedAt || new Date().toISOString(),
                lastCheckStatus: result.status || (result.healthy ? 'Healthy' : 'Unhealthy'),
              }
            : it,
        ),
      }))
    } catch (err) {
      setCheckError(translateApiError(err))
    } finally {
      setCheckingCodes((prev) => {
        const next = { ...prev }
        delete next[code]
        return next
      })
    }
  }

  const totalCount = items.length
  const enabledCount = items.filter((it) => it.isEnabled).length
  const disabledCount = totalCount - enabledCount
  const healthyCount = items.filter((it) => checkStatusMeta(it.lastCheckStatus).tone === 'success').length

  return (
    <div className="ex-page">
      <PageHeader
        title="Tích hợp dịch vụ"
        subtitle="Theo dõi trạng thái hoạt động các dịch vụ bên ngoài và kiểm tra kết nối trực tiếp."
        actions={(
          <button type="button" className="av-ghost-btn is-sm" onClick={refresh} disabled={loading}>
            <RotateCcw size={16} aria-hidden="true" />
            <span>Làm mới</span>
          </button>
        )}
      />

      {!loading && !error && totalCount > 0 && (
        <div className="ad-stat-grid mb-3" role="region" aria-label="Tổng quan dịch vụ tích hợp">
          <div className="av-stat-card">
            <span className="av-stat-label">Tổng dịch vụ</span>
            <strong className="av-stat-value">{totalCount}</strong>
          </div>
          <div className="av-stat-card">
            <span className="av-stat-label">Đang bật</span>
            <strong className="av-stat-value">{enabledCount}</strong>
          </div>
          <div className="av-stat-card">
            <span className="av-stat-label">Đang tắt</span>
            <strong className="av-stat-value">{disabledCount}</strong>
          </div>
          <div className="av-stat-card">
            <span className="av-stat-label">Kết nối ổn định</span>
            <strong className="av-stat-value">{healthyCount}</strong>
          </div>
        </div>
      )}

      <VnPayIntegrationCard />

      {checkError && <Alert variant="error">{checkError}</Alert>}

      {loading || error || items.length === 0 ? (
        <DataTable
          columns={[]}
          rows={[]}
          loading={loading}
          error={error}
          onRetry={refresh}
          emptyIcon={Plug}
          emptyTitle="Chưa có dịch vụ tích hợp nào"
          emptyDescription="Hệ thống hiện chưa cấu hình dịch vụ tích hợp bên ngoài."
        />
      ) : (
        <div className="adm-integration-grid" role="region" aria-label="Danh sách tích hợp dịch vụ">
          {items.map((item) => {
            const statusMeta = checkStatusMeta(item.lastCheckStatus)
            const lastResult = checkResults[item.code]
            const isChecking = Boolean(checkingCodes[item.code])

            return (
              <article key={item.code} className="adm-integration-card">
                <div className="adm-integration-head">
                  <div>
                    <h2 className="adm-integration-title">{item.displayName || item.code}</h2>
                    <span className="adm-code-chip">{item.code}</span>
                  </div>
                  <StatusBadge
                    tone={item.isEnabled ? 'success' : 'neutral'}
                    label={item.isEnabled ? 'Đang bật' : 'Đang tắt'}
                  />
                </div>

                <div className="adm-integration-meta">
                  <div className="adm-integration-row">
                    <span className="av-muted">Nhà cung cấp</span>
                    <strong>{item.provider || 'Chưa cấu hình'}</strong>
                  </div>
                  <div className="adm-integration-row">
                    <span className="av-muted">Trạng thái gần nhất</span>
                    <StatusBadge tone={statusMeta.tone} label={statusMeta.label} />
                  </div>
                  <div className="adm-integration-row">
                    <span className="av-muted">Kiểm tra lúc</span>
                    <span className="av-mono fs-13">
                      {item.lastCheckedAt ? formatDateTime(item.lastCheckedAt) : 'Chưa kiểm tra'}
                    </span>
                  </div>
                </div>

                {lastResult && (
                  <div
                    role="status"
                    className={`adm-check-result ${lastResult.healthy ? 'is-healthy' : 'is-unhealthy'}`}
                  >
                    <div className="d-flex align-items-center gap-2 fw-semibold">
                      {lastResult.healthy ? (
                        <CheckCircle2 size={16} aria-hidden="true" />
                      ) : (
                        <XCircle size={16} aria-hidden="true" />
                      )}
                      <span>{lastResult.healthy ? 'Kiểm tra kết nối thành công' : 'Kiểm tra kết nối thất bại'}</span>
                    </div>
                    {lastResult.message && <div>{lastResult.message}</div>}
                    <div className="fs-13 opacity-75">
                      Cập nhật: {formatDateTime(lastResult.checkedAt)}
                    </div>
                  </div>
                )}

                <div className="adm-integration-actions">
                  <span className="av-muted fs-13">
                    {lastResult?.status || item.lastCheckStatus || 'Sẵn sàng kiểm tra'}
                  </span>
                  <button
                    type="button"
                    className="av-btn is-sm"
                    disabled={isChecking}
                    onClick={() => handleCheck(item)}
                  >
                    <Activity size={15} aria-hidden="true" />
                    <span>{isChecking ? 'Đang kiểm tra...' : 'Kiểm tra kết nối'}</span>
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
