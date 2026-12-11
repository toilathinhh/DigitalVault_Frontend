import { translateApiError } from '../../utils/apiErrors'
import { AlertTriangle, Inbox, RotateCcw } from 'lucide-react'

export default function OwnerAsyncState({ resource, empty, children }) {
  if (resource.loading) return <div className="own-loading" role="status" aria-label="Đang tải dữ liệu"><div /><div /><div /><span>Đang tải dữ liệu…</span></div>
  if (resource.error) return <section className="own-panel own-state" role="alert"><AlertTriangle /><h2>{resource.error.status === 404 ? 'Không tìm thấy nội dung' : resource.error.status === 403 ? 'Bạn chưa có quyền thực hiện' : 'Chưa thể tải dữ liệu'}</h2><p>{translateApiError(resource.error)}</p><button className="own-btn secondary" onClick={resource.reload}><RotateCcw size={16} />Thử lại</button></section>
  if (empty) return <section className="own-panel own-state"><Inbox /><h2>{empty}</h2><p>Chọn tác vụ phù hợp để tiếp tục kế hoạch của bạn.</p></section>
  return children
}
