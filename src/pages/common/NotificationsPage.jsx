import { Link } from 'react-router-dom'
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Bell, BellDot, BellOff, CheckCheck, ListFilter, RotateCcw } from 'lucide-react'
import { getNotifications, getUnreadCount, markAllNotificationsRead, markNotificationRead } from '../../callapi/notificationApi'
import { useAuth } from '../../hooks/useAuth'
import { getSessionRevision } from '../../utils/tokenStorage'
import Alert from '../../components/common/Alert'
import AvModal from '../../components/common/AvModal'
import PageHeader from '../../components/common/PageHeader'
import StatusBadge from '../../components/common/StatusBadge'
import { notificationPresentation } from '../../utils/systemMessages'
import { translateApiError } from '../../utils/apiErrors'
import { formatDateTime, formatRelativeTime } from '../../utils/formatters'

import { OwnerNotificationCategory, OwnerNotificationIcon } from '../../components/owner/OwnerNotificationMeta'
import ownerStyles from '../../styles/owner/CommandCenter.module.css'

const PAGE_SIZE = 6
export default function NotificationsPage({ role } = {}) {
  const owner = role === 'Owner'
  const ownerId = useAuth().user?.userId, sessionRevision = getSessionRevision()
  const [statusFilter, setStatusFilter] = useState('all'), [page, setPage] = useState(1), [reloadTick, setReloadTick] = useState(0)
  const identity = `${ownerId}:${sessionRevision}:${statusFilter}:${page}:${reloadTick}`
  const [state, setState] = useState({ identity: '', data: null, count: null, error: '' })
  const [selected, setSelected] = useState(null), [mutation, setMutation] = useState(null), [actionError, setActionError] = useState(null)
  const mutationRef = useRef(null), currentIdentity = useRef(identity)
  useLayoutEffect(() => { currentIdentity.current = identity }, [identity])
  const data = state.identity === identity ? state.data : null, count = state.identity === identity ? state.count : null
  const error = state.identity === identity ? state.error : '', loading = state.identity !== identity
  const detail = selected?.ownerId === ownerId && selected?.sessionRevision === sessionRevision ? selected.item : null
  const busy = mutation?.ownerId === ownerId && mutation?.sessionRevision === sessionRevision
  const actionMessage = actionError?.identity === identity ? actionError.message : ''

  useEffect(() => {
    const controller = new AbortController()
    let current = true
    if (!ownerId) return undefined
    Promise.all([
      getNotifications({ status: statusFilter, page, pageSize: PAGE_SIZE }, { signal: controller.signal }),
      getUnreadCount({ signal: controller.signal }),
    ]).then(([result, unread]) => {
      if (!current || getSessionRevision() !== sessionRevision) return
      if (page > 1 && (page - 1) * PAGE_SIZE >= result.totalCount) { setPage(Math.max(1, Math.ceil(result.totalCount / PAGE_SIZE))); return }
      setState({ identity, data: result, count: unread.count, error: '' })
    }).catch(err => {
      if (current && getSessionRevision() === sessionRevision) setState({ identity, data: null, count: null, error: translateApiError(err) })
    })
    return () => { current = false; controller.abort() }
  }, [identity, ownerId, sessionRevision, statusFilter, page])
  useEffect(() => () => { mutationRef.current?.controller.abort() }, [ownerId, sessionRevision])
  const refresh = () => setReloadTick(tick => tick + 1)
  function filter(next) { if (next !== statusFilter) { setStatusFilter(next); setPage(1) } }
  async function mark(item) {
    if (mutationRef.current || (item ? item.isRead : !count)) return
    const request = { ownerId, sessionRevision, controller: new AbortController(), id: item?.id ?? 'all' }
    mutationRef.current = request
    setMutation(request); setActionError(null)
    try {
      if (item) await markNotificationRead(item.id, { signal: request.controller.signal })
      else await markAllNotificationsRead({ signal: request.controller.signal })
      if (getSessionRevision() !== sessionRevision || currentIdentity.current !== identity) return
      setSelected(previous => previous?.ownerId === ownerId && (!item || previous.item.id === item.id)
        ? { ...previous, item: { ...previous.item, isRead: true } } : previous)
      refresh()
    } catch (err) {
      if (getSessionRevision() === sessionRevision && currentIdentity.current === identity) setActionError({ identity, message: translateApiError(err) })
    } finally {
      if (mutationRef.current === request) { mutationRef.current = null; setMutation(null) }
    }
  }
  function open(item) { setSelected({ ownerId, sessionRevision, item }); if (!item.isRead) void mark(item) }
  const total = data?.totalCount ?? 0, totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const detailPresentation = detail && notificationPresentation(detail)
  const Wrapper = owner ? 'section' : Fragment
  return <Wrapper {...(owner ? { className: ownerStyles.inbox } : {})}>
    <PageHeader title="Thông báo" subtitle={owner ? "Theo dõi cập nhật về kho, bảo mật và quy trình bàn giao trên toàn tài khoản." : "Toàn bộ tài khoản, gồm các vai trò của bạn."} actions={<button type="button" className="av-ghost-btn is-sm" disabled={busy || loading || !count} onClick={() => mark(null)}><CheckCheck size={16} aria-hidden="true" /><span>{busy && mutation.id === 'all' ? 'Đang cập nhật...' : 'Đánh dấu tất cả đã đọc'}</span></button>} />
    <div className={owner ? `av-stat-grid ${ownerStyles.inboxStats}` : "av-stat-grid"}>
      <div className="av-stat-card">{owner && <span className={ownerStyles.metricIcon}><ListFilter size={21} aria-hidden="true" /></span>}<span className="av-stat-label">Kết quả theo bộ lọc</span><strong className="av-stat-value">{data ? total : '—'}</strong><span className="av-stat-sub">Số thông báo khớp trạng thái đang chọn</span></div>
      <div className="av-stat-card">{owner && <span className={ownerStyles.metricIcon}><BellDot size={21} aria-hidden="true" /></span>}<span className="av-stat-label">Chưa đọc</span><strong className="av-stat-value">{count ?? '—'}</strong><span className="av-stat-sub">Tổng chưa đọc của tài khoản</span></div>
    </div>
    <p className="av-muted fs-14">Đánh dấu tất cả sẽ áp dụng cho toàn bộ thông báo của tài khoản, kể cả các trang và vai trò khác.</p>
    <Alert variant="error">{actionMessage}</Alert>
    <div className="av-toolbar"><div className="av-filter-tabs" role="tablist" aria-label="Lọc trạng thái thông báo">
      {[['all', 'Tất cả'], ['unread', `Chưa đọc (${count ?? '—'})`], ['read', 'Đã đọc']].map(([value, label]) => <button key={value} type="button" role="tab" aria-selected={statusFilter === value} className={`av-filter-tab ${statusFilter === value ? 'is-active' : ''}`.trim()} disabled={busy} onClick={() => filter(value)}>{label}</button>)}
    </div></div>
    {error ? <div className="av-panel"><Alert variant="error">{error}</Alert><div className="d-flex justify-content-end"><button type="button" className="av-ghost-btn is-sm" onClick={refresh}><RotateCcw size={16} aria-hidden="true" />Thử lại</button></div></div>
      : loading ? <div className="av-panel av-notif-panel" aria-busy="true" aria-label="Đang tải danh sách thông báo"><div className="av-skeleton"><div className="av-skeleton-line" /><div className="av-skeleton-line" /><div className="av-skeleton-line" /></div></div>
        : !data.items.length ? <div className="av-panel av-empty"><span className="av-icon-tile"><BellOff size={22} aria-hidden="true" /></span><h2>Không có thông báo phù hợp</h2><p>Chưa có thông báo thuộc trạng thái đang chọn.</p></div>
          : <div className="av-panel av-notif-panel"><ul className="av-notif-list">{data.items.map(item => {
            const presentation = notificationPresentation(item)
            return <li key={item.id} className={`av-notif-item ${!item.isRead ? 'is-unread' : ''}`.trim()}>
            <span className="av-notif-dot" aria-hidden="true" />{owner ? <OwnerNotificationIcon item={item} /> : <span className="av-icon-tile"><Bell size={20} aria-hidden="true" /></span>}<div className="av-notif-body">{owner && <OwnerNotificationCategory item={item} />}<div className="av-notif-head"><h2 className="av-notif-title">{presentation.title}</h2><span className="av-notif-time" title={formatDateTime(item.createdAt)}>{formatRelativeTime(item.createdAt)}</span></div>{presentation.untranslated && <span className="av-muted fs-13">Thông báo hệ thống · Nội dung gốc chưa có bản dịch</span>}<p className="av-notif-summary">{presentation.message}</p><div className="av-notif-meta"><StatusBadge status={item.isRead ? 'Completed' : 'PendingVerification'} label={item.isRead ? 'Đã đọc' : 'Chưa đọc'} /><div className="av-notif-actions">{!item.isRead && <button type="button" className="av-ghost-btn is-sm" disabled={busy} onClick={() => mark(item)}>Đánh dấu đã đọc</button>}{owner && item.type === 'ExecutorInvitation' && <Link className="av-btn is-sm" to="/owner/executor?tab=received">Xem lời mời</Link>}<button type="button" className="av-btn is-sm" onClick={() => open(item)}>Xem chi tiết</button></div></div></div>
          </li>})}</ul><div className="av-pagination"><span className="av-pagination-info">Hiển thị {(page - 1) * PAGE_SIZE + 1}–{Math.min(total, page * PAGE_SIZE)} trên {total} thông báo</span>{totalPages > 1 && <div className="av-pagination-btns"><button type="button" className="av-ghost-btn is-sm" disabled={page <= 1 || busy} onClick={() => setPage(value => value - 1)}>Trước</button><span className="fs-14 av-muted px-2">Trang {page} / {totalPages}</span><button type="button" className="av-ghost-btn is-sm" disabled={page >= totalPages || busy} onClick={() => setPage(value => value + 1)}>Sau</button></div>}</div></div>}
    <AvModal className={owner ? ownerStyles.inboxDialog : undefined} show={Boolean(detail)} onHide={() => setSelected(null)} title={detailPresentation ? detailPresentation.title : 'Chi tiết thông báo'} subtitle={detail ? `Gửi lúc ${formatDateTime(detail.createdAt)}` : undefined} footer={<button type="button" className="av-ghost-btn is-sm" onClick={() => setSelected(null)}>Đóng</button>}>
      {detail && <><div className="av-notif-detail-meta">{owner && <OwnerNotificationCategory item={detail} />}<StatusBadge status={detail.isRead ? 'Completed' : 'PendingVerification'} label={detail.isRead ? 'Đã đọc' : 'Chưa đọc'} /></div>{detailPresentation.untranslated && <p className="av-muted fs-13">Thông báo hệ thống · Nội dung gốc chưa có bản dịch</p>}<p className="av-notif-detail-body">{detailPresentation.message}</p></>}
    </AvModal>
  </Wrapper>
}
