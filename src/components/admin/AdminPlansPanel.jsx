import { useEffect, useState } from 'react'
import { CreditCard, Pencil, Plus, Power } from 'lucide-react'
import * as adminPaymentApi from '../../callapi/adminPaymentApi'
import Alert from '../common/Alert'
import ConfirmModal from '../common/ConfirmModal'
import DataTable from '../common/DataTable'
import StatusBadge from '../common/StatusBadge'
import PlanFormModal from './PlanFormModal'
import { translateApiError } from '../../utils/apiErrors'
import { formatDuration, formatStorage, formatVnd } from '../../utils/payment'

/** Tab "Gói dịch vụ": danh sách (kể cả gói đã tắt), thêm, sửa, bật / tắt. */
export default function AdminPlansPanel() {
  const [plans, setPlans] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reloadTick, setReloadTick] = useState(0)
  const [editor, setEditor] = useState(null) // { plan } — plan null = thêm mới
  const [toggling, setToggling] = useState(null)
  const [toggleBusy, setToggleBusy] = useState(false)
  const [toggleError, setToggleError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    adminPaymentApi
      .listPlans(controller.signal)
      .then((res) => {
        setPlans(Array.isArray(res) ? res : res?.items ?? [])
        setError('')
      })
      .catch((err) => {
        if (controller.signal.aborted) return // request bị hủy (đổi trang / StrictMode) không phải lỗi
        setError(translateApiError(err))
        setPlans((p) => p ?? [])
      })
    return () => controller.abort()
  }, [reloadTick])

  const reload = () => setReloadTick((t) => t + 1)

  const confirmToggle = async () => {
    setToggleBusy(true)
    setToggleError('')
    try {
      await adminPaymentApi.setPlanActive(toggling.id, !toggling.isActive)
      setNotice(`Đã ${toggling.isActive ? 'tắt' : 'bật'} gói "${toggling.name}".`)
      setToggling(null)
      reload()
    } catch (err) {
      setToggleError(translateApiError(err))
    } finally {
      setToggleBusy(false)
    }
  }

  const columns = [
    { key: 'name', label: 'Gói', render: (p) => <strong>{p.name}{p.isFree && <span className="ad-tag ms-2">Miễn phí</span>}</strong> },
    { key: 'price', label: 'Giá', render: (p) => (p.isFree ? '0 ₫' : formatVnd(p.price)) },
    { key: 'durationDays', label: 'Thời hạn', render: (p) => (p.isFree ? 'Không giới hạn' : formatDuration(p.durationDays)) },
    { key: 'maxVaults', label: 'Số kho', render: (p) => p.maxVaults },
    { key: 'maxStorageBytes', label: 'Dung lượng', render: (p) => formatStorage(p.maxStorageBytes) },
    { key: 'activeSubscribers', label: 'Đang dùng', render: (p) => `${p.activeSubscribers ?? 0} người` },
    { key: 'isActive', label: 'Trạng thái', render: (p) => <StatusBadge tone={p.isActive ? 'success' : 'neutral'} label={p.isActive ? 'Đang bán' : 'Đã tắt'} /> },
    {
      key: 'actions',
      label: 'Thao tác',
      render: (p) => (
        <div className="d-flex gap-2">
          <button type="button" className="av-ghost-btn is-sm" onClick={() => { setNotice(''); setEditor({ plan: p }) }} aria-label={`Sửa gói ${p.name}`}>
            <Pencil size={14} aria-hidden="true" /> Sửa
          </button>
          <button type="button" className="av-ghost-btn is-sm" onClick={() => { setToggleError(''); setToggling(p) }} aria-label={`${p.isActive ? 'Tắt' : 'Bật'} gói ${p.name}`}>
            <Power size={14} aria-hidden="true" /> {p.isActive ? 'Tắt' : 'Bật'}
          </button>
        </div>
      ),
    },
  ]

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-3 gap-2 flex-wrap">
        <p className="av-muted mb-0">Gói tắt sẽ không còn hiện cho Chủ sở hữu mua mới.</p>
        <button type="button" className="av-btn is-sm" onClick={() => { setNotice(''); setEditor({ plan: null }) }}>
          <Plus size={16} aria-hidden="true" /> Thêm gói
        </button>
      </div>
      <Alert variant="success">{notice}</Alert>
      <DataTable
        columns={columns}
        rows={plans ?? []}
        loading={plans === null}
        error={error}
        onRetry={reload}
        emptyIcon={CreditCard}
        emptyTitle="Chưa có gói dịch vụ"
        caption="Danh sách gói dịch vụ"
      />

      {editor && (
        <PlanFormModal
          plan={editor.plan}
          onHide={() => setEditor(null)}
          onSaved={(saved, wasEditing) => {
            setEditor(null)
            setNotice(wasEditing ? `Đã lưu gói "${saved.name}".` : `Đã thêm gói "${saved.name}".`)
            reload()
          }}
        />
      )}

      <ConfirmModal
        show={Boolean(toggling)}
        onHide={() => setToggling(null)}
        onConfirm={confirmToggle}
        title={toggling?.isActive ? 'Tắt gói dịch vụ?' : 'Bật gói dịch vụ?'}
        subtitle={toggling?.name}
        message={toggling?.isActive
          ? `Gói sẽ không còn hiện cho Chủ sở hữu mua mới.${toggling.activeSubscribers > 0 ? ` Hiện có ${toggling.activeSubscribers} người đang dùng gói này; hãy cân nhắc trước khi tắt.` : ''}`
          : 'Gói sẽ hiện lại cho Chủ sở hữu mua.'}
        confirmLabel={toggling?.isActive ? 'Tắt gói' : 'Bật gói'}
        variant={toggling?.isActive ? 'danger' : 'primary'}
        loading={toggleBusy}
        error={toggleError}
      />
    </div>
  )
}
