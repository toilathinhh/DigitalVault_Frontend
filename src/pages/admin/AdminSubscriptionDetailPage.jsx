import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { CalendarPlus, Gift, XCircle } from 'lucide-react'
import * as adminPaymentApi from '../../callapi/adminPaymentApi'
import SubscriptionActionModal from '../../components/admin/SubscriptionActionModal'
import Alert from '../../components/common/Alert'
import DataTable from '../../components/common/DataTable'
import PageHeader from '../../components/common/PageHeader'
import StatusBadge from '../../components/common/StatusBadge'
import { subscriptionSourceLabel, subscriptionStatusMeta } from '../../utils/adminPayment'
import { translateApiError } from '../../utils/apiErrors'
import { formatDateTime } from '../../utils/formatters'
import { formatStorage } from '../../utils/payment'
import '../../styles/executor.css'
import '../../styles/admin.css'

const DONE_MESSAGE = { grant: 'Đã tặng gói dịch vụ.', extend: 'Đã gia hạn gói.', cancel: 'Đã hủy gói, người dùng trở về gói miễn phí.' }

/** /admin/subscriptions/:userId — gói hiện tại, lịch sử đăng ký và thao tác tặng / gia hạn / hủy. */
export default function AdminSubscriptionDetailPage() {
  const { userId } = useParams()
  const [data, setData] = useState(null)
  const [plans, setPlans] = useState([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [action, setAction] = useState(null)
  const [reloadTick, setReloadTick] = useState(0)

  useEffect(() => {
    let cancelled = false
    adminPaymentApi
      .getOwnerSubscription(userId)
      .then((res) => {
        if (cancelled) return
        setData(res)
        setError('')
      })
      .catch((err) => {
        if (!cancelled) setError(translateApiError(err))
      })
    return () => {
      cancelled = true
    }
  }, [userId, reloadTick])

  useEffect(() => {
    const controller = new AbortController()
    adminPaymentApi.listPlans(controller.signal).then((res) => setPlans(Array.isArray(res) ? res : [])).catch(() => {})
    return () => controller.abort()
  }, [])

  const reload = () => {
    setData(null)
    setReloadTick((t) => t + 1)
  }

  if (!data) {
    return (
      <div className="ex-page">
        <PageHeader title="Đăng ký gói" backTo="/admin/subscriptions" backLabel="Đăng ký gói" />
        <DataTable columns={[]} loading={!error} error={error} onRetry={reload} />
      </div>
    )
  }

  const current = data.current
  const paid = current && !current.isFree
  const userLabel = `${data.userFullName} (${data.userEmail})`
  const columns = [
    { key: 'planName', label: 'Gói', render: (s) => s.planName },
    { key: 'status', label: 'Trạng thái', render: (s) => <StatusBadge {...subscriptionStatusMeta(s.status)} /> },
    { key: 'source', label: 'Nguồn', render: (s) => subscriptionSourceLabel(s.source) },
    { key: 'startsAt', label: 'Bắt đầu', render: (s) => formatDateTime(s.startsAt) },
    { key: 'expiresAt', label: 'Hết hạn', render: (s) => formatDateTime(s.expiresAt) },
  ]

  return (
    <div className="ex-page">
      <PageHeader
        title={data.userFullName}
        subtitle={data.userEmail}
        backTo="/admin/subscriptions"
        backLabel="Đăng ký gói"
        actions={(
          <div className="ex-action-bar">
            <button type="button" className="av-btn is-sm" onClick={() => { setNotice(''); setAction('grant') }}>
              <Gift size={16} aria-hidden="true" /> Tặng gói
            </button>
            {paid && (
              <>
                <button type="button" className="av-ghost-btn is-sm" onClick={() => { setNotice(''); setAction('extend') }}>
                  <CalendarPlus size={16} aria-hidden="true" /> Gia hạn
                </button>
                <button type="button" className="av-ghost-btn is-sm" onClick={() => { setNotice(''); setAction('cancel') }}>
                  <XCircle size={16} aria-hidden="true" /> Hủy gói
                </button>
              </>
            )}
          </div>
        )}
      />
      <Alert variant="success">{notice}</Alert>

      {current && (
        <section className="av-panel" aria-labelledby="sub-current-title">
          <h2 id="sub-current-title" className="ex-panel-title">Gói hiện tại: {current.planName}</h2>
          <div className="adm-kv-list">
            <div className="adm-kv-item"><span className="adm-kv-label">Hiệu lực</span><span className="adm-kv-value">{current.isFree || !current.endDate ? 'Gói miễn phí, không giới hạn thời gian' : `${formatDateTime(current.startDate)} → ${formatDateTime(current.endDate)}`}</span></div>
            <div className="adm-kv-item"><span className="adm-kv-label">Số kho</span><span className="adm-kv-value">{current.usage?.vaultCount ?? 0} / {current.maxVaults}</span></div>
            <div className="adm-kv-item"><span className="adm-kv-label">Dung lượng</span><span className="adm-kv-value">{formatStorage(current.usage?.storageUsedBytes ?? 0)} / {formatStorage(current.maxStorageBytes)}</span></div>
          </div>
        </section>
      )}

      <section className="ex-section mt-4" aria-labelledby="sub-history-title">
        <div className="ex-section-head"><h2 id="sub-history-title">Lịch sử đăng ký</h2></div>
        <DataTable columns={columns} rows={data.history ?? []} rowKey="subscriptionId" emptyTitle="Chưa có lịch sử đăng ký" caption="Lịch sử đăng ký gói" />
      </section>

      {action && (
        <SubscriptionActionModal
          kind={action}
          userId={data.userId}
          userLabel={userLabel}
          plans={plans}
          onHide={() => setAction(null)}
          onDone={(kind) => {
            setAction(null)
            setNotice(DONE_MESSAGE[kind])
            reload()
          }}
        />
      )}
    </div>
  )
}
