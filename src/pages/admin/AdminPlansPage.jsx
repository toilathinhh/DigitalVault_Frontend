import { useEffect, useState } from 'react'
import * as adminPaymentApi from '../../callapi/adminPaymentApi'
import AdminPaymentsPanel from '../../components/admin/AdminPaymentsPanel'
import AdminPlansPanel from '../../components/admin/AdminPlansPanel'
import PageHeader from '../../components/common/PageHeader'
import '../../styles/executor.css'
import '../../styles/admin.css'

const TABS = { plans: 'Gói dịch vụ', payments: 'Giao dịch' }

/** /admin/plans — quản lý gói dịch vụ và xem giao dịch thanh toán VNPay. */
export default function AdminPlansPage() {
  const [tab, setTab] = useState('plans')
  const [planOptions, setPlanOptions] = useState([])

  // Danh sách gói dùng cho bộ lọc "Mọi gói" ở tab Giao dịch.
  useEffect(() => {
    const controller = new AbortController()
    adminPaymentApi.listPlans(controller.signal).then((res) => setPlanOptions(Array.isArray(res) ? res : [])).catch(() => {})
    return () => controller.abort()
  }, [])

  return (
    <div className="ex-page">
      <PageHeader title="Gói & thanh toán" subtitle="Quản lý gói dịch vụ và theo dõi giao dịch VNPay." />
      <div className="av-filter-tabs mb-3" role="tablist" aria-label="Gói và thanh toán">
        {Object.entries(TABS).map(([key, label]) => (
          <button key={key} type="button" role="tab" className={`av-filter-tab${tab === key ? ' is-active' : ''}`} aria-selected={tab === key} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>
      {tab === 'plans' ? <AdminPlansPanel /> : <AdminPaymentsPanel plans={planOptions} />}
    </div>
  )
}
