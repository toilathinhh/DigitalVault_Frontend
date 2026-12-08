import { useCallback, useEffect, useState } from 'react'
import { Globe, Laptop, LogOut, MonitorSmartphone, RotateCcw, Smartphone } from 'lucide-react'
import { accountApi } from '../../callapi/accountApi'
import { useAuth } from '../../hooks/useAuth'
import { translateApiError } from '../../utils/apiErrors'
import { formatDateTime, formatRelativeTime } from '../../utils/formatters'
import Alert from '../common/Alert'
import ConfirmModal from '../common/ConfirmModal'
import StatusBadge from '../common/StatusBadge'

function summarizeDevice(userAgent) {
  if (!userAgent) return 'Thiết bị chưa rõ trình duyệt'
  const ua = String(userAgent)
  const isMobile = /Mobile|Android|iPhone|iPad/i.test(ua)
  const browser = /Edg\//i.test(ua)
    ? 'Microsoft Edge'
    : /Chrome\//i.test(ua) && !/Edg\//i.test(ua)
      ? 'Google Chrome'
      : /Firefox\//i.test(ua)
        ? 'Mozilla Firefox'
        : /Safari\//i.test(ua) && !/Chrome\//i.test(ua)
          ? 'Safari'
          : null
  const os = /Windows/i.test(ua)
    ? 'Windows'
    : /Mac OS X|Macintosh/i.test(ua)
      ? 'macOS'
      : /Android/i.test(ua)
        ? 'Android'
        : /iPhone|iPad/i.test(ua)
          ? 'iOS'
          : /Linux/i.test(ua)
            ? 'Linux'
            : null
  if (browser && os) return `${browser} · ${os}`
  if (browser) return browser
  if (os) return isMobile ? `Thiết bị di động · ${os}` : `Trình duyệt · ${os}`
  return ua.length > 68 ? `${ua.slice(0, 68)}…` : ua
}

function isMobileAgent(userAgent) {
  return /Mobile|Android|iPhone|iPad/i.test(String(userAgent || ''))
}

/**
 * Danh sách phiên đăng nhập đang hoạt động (PROFILE-02):
 * Hiển thị thiết bị/trình duyệt, địa chỉ IP, thời điểm hoạt động/hết hạn và cho phép thu hồi từng phiên.
 */
export default function SessionsSection({ onCountChange }) {
  const { logout } = useAuth()
  const [sessions, setSessions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [selected, setSelected] = useState(null)
  const [revoking, setRevoking] = useState(false)
  const [revokeError, setRevokeError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const refreshSessions = useCallback(() => {
    setLoading(true)
    setError('')
    setReloadKey((k) => k + 1)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    accountApi
      .getSessions(controller.signal)
      .then((list) => {
        if (!active) return
        const normalized = Array.isArray(list) ? list : []
        // Đưa phiên hiện tại lên đầu danh sách.
        normalized.sort((a, b) => Number(Boolean(b.isCurrent)) - Number(Boolean(a.isCurrent)))
        setSessions(normalized)
        onCountChange?.(normalized.length)
        setError('')
      })
      .catch((err) => {
        if (!active || err?.code === 'ERR_CANCELED') return
        setError(translateApiError(err))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [onCountChange, reloadKey])

  const handleConfirmRevoke = async () => {
    if (!selected) return
    setRevoking(true)
    setRevokeError('')
    try {
      await accountApi.revokeSession(selected.id)
      const wasCurrent = Boolean(selected.isCurrent)
      setSelected(null)
      if (wasCurrent) {
        logout()
        return
      }
      setNotice('Đã thu hồi phiên đăng nhập trên thiết bị đã chọn.')
      refreshSessions()
    } catch (err) {
      setRevokeError(translateApiError(err))
    } finally {
      setRevoking(false)
    }
  }

  return (
    <section className="av-panel" aria-label="Phiên đăng nhập đang hoạt động">
      <div className="av-section-header-row">
        <div>
          <h2 className="av-card-title mb-1">Phiên đăng nhập đang hoạt động</h2>
          <p className="av-muted fs-14 mb-0">
            Theo dõi các thiết bị đang giữ phiên đăng nhập của bạn và thu hồi ngay nếu phát hiện truy cập lạ.
          </p>
        </div>
        <button
          type="button"
          className="av-ghost-btn is-sm"
          disabled={loading}
          onClick={() => {
            setNotice('')
            refreshSessions()
          }}
        >
          <RotateCcw size={15} aria-hidden="true" />
          <span>Làm mới</span>
        </button>
      </div>

      {notice && <Alert variant="success">{notice}</Alert>}
      {error && <Alert variant="error">{error}</Alert>}

      {loading ? (
        <div className="av-skeleton px-0" aria-busy="true" aria-label="Đang tải danh sách phiên">
          <div className="av-skeleton-line" style={{ width: '48%' }} />
          <div className="av-skeleton-line" />
          <div className="av-skeleton-line" />
        </div>
      ) : sessions.length === 0 ? (
        <div className="av-empty py-4">
          <span className="av-icon-tile">
            <MonitorSmartphone size={22} aria-hidden="true" />
          </span>
          <h3>Không có phiên đăng nhập nào</h3>
          <p className="av-muted mb-0">Hệ thống chưa ghi nhận phiên hoạt động nào khác.</p>
        </div>
      ) : (
        <div className="av-session-list">
          {sessions.map((session) => {
            const DeviceIcon = isMobileAgent(session.userAgent) ? Smartphone : Laptop
            return (
              <div
                key={session.id}
                className={`av-session-card ${session.isCurrent ? 'is-current' : ''}`.trim()}
              >
                <div className="av-session-icon">
                  <DeviceIcon size={20} aria-hidden="true" />
                </div>
                <div className="av-session-body">
                  <div className="av-session-head">
                    <strong>{summarizeDevice(session.userAgent)}</strong>
                    {session.isCurrent ? (
                      <StatusBadge tone="success" label="Phiên hiện tại" />
                    ) : (
                      <StatusBadge tone="neutral" label="Thiết bị khác" />
                    )}
                  </div>
                  <div className="av-session-meta">
                    <span className="av-session-meta-item">
                      <Globe size={14} aria-hidden="true" />
                      <span>IP: {session.ip || 'Chưa ghi nhận'}</span>
                    </span>
                    <span>Hoạt động gần nhất: {formatRelativeTime(session.lastUsedAt)} ({formatDateTime(session.lastUsedAt)})</span>
                    <span>Khởi tạo: {formatDateTime(session.createdAt)}</span>
                    <span>Hết hạn: {formatDateTime(session.expiresAt)}</span>
                  </div>
                </div>
                <div className="av-session-actions">
                  <button
                    type="button"
                    className={`av-ghost-btn is-sm ${session.isCurrent ? '' : 'is-danger-outline'}`.trim()}
                    onClick={() => {
                      setRevokeError('')
                      setSelected(session)
                    }}
                  >
                    <LogOut size={15} aria-hidden="true" />
                    <span>Thu hồi phiên</span>
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <ConfirmModal
        show={Boolean(selected)}
        onHide={() => {
          setSelected(null)
          setRevokeError('')
        }}
        onConfirm={handleConfirmRevoke}
        loading={revoking}
        error={revokeError}
        variant="danger"
        title={selected?.isCurrent ? 'Thu hồi phiên hiện tại?' : 'Thu hồi phiên đăng nhập?'}
        message={
          selected?.isCurrent
            ? 'Bạn đang chọn thu hồi chính phiên trên thiết bị này. Hệ thống sẽ đăng xuất bạn ngay lập tức.'
            : 'Thiết bị này sẽ không thể làm mới phiên và phải đăng nhập lại từ đầu.'
        }
        confirmLabel="Thu hồi phiên"
      />
    </section>
  )
}
