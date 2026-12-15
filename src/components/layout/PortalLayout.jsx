import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { LogOut, MailOpen, Menu, Settings, X } from 'lucide-react'
import { getUnreadCount, NOTIFICATION_UPDATED_EVENT } from '../../callapi/notificationApi'
import { PORTALS } from '../../config/portals'
import { useAuth } from '../../hooks/useAuth'
import { ROLE_INFO, roleLabel } from '../../utils/roleRoutes'
import { getSessionRevision } from '../../utils/tokenStorage'
import Logo from '../common/Logo'
import PortalSwitcher from './PortalSwitcher'
import CircuitBackdrop from '../common/CircuitBackdrop'
import CircuitAccent from '../common/CircuitAccent'
import SeasonalDecoration from '../common/SeasonalDecoration'
import SeasonalToggle from '../common/SeasonalToggle'

function initials(name) {
  const parts = (name || '?').trim().split(/\s+/)
  return (parts[parts.length - 1]?.[0] || '?').toUpperCase()
}

/** Khung chung cho mọi cổng: thanh bên trái + nội dung. Trên điện thoại thanh bên trượt ra từ nút menu. */
export default function PortalLayout({ role, ownerTheme = false }) {
  const { user, logout } = useAuth()
  const location = useLocation()
  const [openPath, setOpenPath] = useState(null)
  const sidebarRef = useRef(null), menuRef = useRef(null)
  const sessionRevision = getSessionRevision(), inboxIdentity = `${user?.userId}:${sessionRevision}`
  const [unread, setUnread] = useState({ identity: '', count: 0 })
  const unreadCount = unread.identity === inboxIdentity ? unread.count : 0
  // Menu tự đóng khi đổi trang: chỉ "mở" nếu vẫn đang ở trang lúc bấm mở.
  const open = openPath === location.pathname
  useEffect(() => {
    if (!ownerTheme) return undefined
    const sidebar = sidebarRef.current, media = window.matchMedia?.('(max-width: 991.98px)')
    const sync = () => { sidebar.inert = Boolean(media?.matches && !open) }
    sync(); media?.addEventListener('change', sync)
    if (open && media?.matches) sidebar.querySelector('button')?.focus()
    function keyboard(event) {
      if (!open) return
      if (event.key === 'Escape') { setOpenPath(null); menuRef.current?.focus() }
      if (event.key === 'Tab') {
        const items = [...sidebar.querySelectorAll('a,button,select')].filter(el => el.tabIndex >= 0 && el.getClientRects().length)
        if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items.at(-1)?.focus() }
        if (!event.shiftKey && document.activeElement === items.at(-1)) { event.preventDefault(); items[0]?.focus() }
      }
    }
    window.addEventListener('keydown', keyboard)
    return () => { sidebar.inert = false; media?.removeEventListener('change', sync); window.removeEventListener('keydown', keyboard) }
  }, [open, ownerTheme])
  const portal = PORTALS[role]
  const prefix = ROLE_INFO[role].prefix

  useEffect(() => {
    let cancelled = false
    let controller, generation = 0
    const ownerId = user?.userId
    const loadUnread = () => {
      if (!ownerId) return
      controller?.abort()
      controller = new AbortController()
      const current = ++generation
      getUnreadCount({ signal: controller.signal })
        .then((res) => {
          if (!cancelled && current === generation && getSessionRevision() === sessionRevision) setUnread({ identity: inboxIdentity, count: res.count })
        })
        .catch(() => {})
    }
    loadUnread()
    window.addEventListener(NOTIFICATION_UPDATED_EVENT, loadUnread)
    return () => {
      cancelled = true
      controller?.abort()
      window.removeEventListener(NOTIFICATION_UPDATED_EVENT, loadUnread)
    }
  }, [user?.userId, sessionRevision, inboxIdentity])

  // ProtectedRoute tự đưa về trang chủ khi phiên bị xóa.
  const onLogout = logout

  return (
    <div className={`av-shell${ownerTheme ? ' av-owner' : ''}`}>
      <aside ref={sidebarRef} className={`av-sidebar ${open ? 'is-open' : ''}`} aria-label="Thanh điều hướng">
        <CircuitBackdrop variant="business" />
        <SeasonalDecoration />
        <div className="av-sidebar-logo">
          <Logo subtitle={portal.subtitle} />
          <button type="button" className="av-icon-btn av-sidebar-close" onClick={() => setOpenPath(null)} aria-label="Đóng menu">
            <X size={20} />
          </button>
        </div>
        <PortalSwitcher roles={user?.roles} current={role} />
        <nav className="av-sidebar-nav">
          {portal.sections.map((section) => (
            <div key={section.title}>
              <div className="av-section-title">{section.title}</div>
              {section.items.map(({ path, label, icon: Icon, soon }) => {
                const isNotifItem = path === 'notifications' || path === 'mailbox'
                return (
                  <NavLink
                    key={path}
                    to={`${prefix}/${path}`}
                    className={({ isActive }) => `av-nav-item ${isActive ? 'active' : ''} ${soon ? 'is-disabled' : ''}`}
                    aria-disabled={soon ? 'true' : undefined}
                    tabIndex={soon ? -1 : undefined}
                  >
                    <Icon size={20} aria-hidden="true" />
                    <span>{label}</span>
                    {soon && <span className="av-nav-soon">Sắp có</span>}
                    {!soon && isNotifItem && unreadCount > 0 && (
                      <span className="av-nav-badge" aria-label={`${unreadCount} thông báo chưa đọc`}>
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </span>
                    )}
                  </NavLink>
                )
              })}
            </div>
          ))}
          {role !== 'Admin' && role !== 'LegalVerifier' && (
            <NavLink to="/invitations" className="av-nav-item">
              <MailOpen size={20} aria-hidden="true" />
              <span>Lời mời</span>
            </NavLink>
          )}
        </nav>
        <div className="av-seasonal-portal"><SeasonalToggle /></div>
        <div className="av-user-box">
          <NavLink
            to={`${prefix}/account`}
            className={({ isActive }) => `av-user-link ${isActive ? 'active' : ''}`.trim()}
            title="Tài khoản, bảo mật & nhật ký hoạt động"
            aria-label="Mở cài đặt tài khoản và bảo mật"
          >
            <span className="av-avatar" aria-hidden="true">{initials(user?.fullName)}</span>
            <div className="av-user-meta">
              <div className="av-user-name" title={user?.email}>{user?.fullName || user?.email}</div>
              <div className="av-user-role">{user?.email}</div>
            </div>
            <Settings size={16} className="av-user-gear" aria-hidden="true" />
          </NavLink>
          <button type="button" className="av-icon-btn" onClick={onLogout} aria-label="Đăng xuất" title="Đăng xuất">
            <LogOut size={20} />
          </button>
        </div>
      </aside>
      <div className={`av-backdrop ${open ? 'is-open' : ''}`} onClick={() => setOpenPath(null)} aria-hidden="true" />
      <div className="av-main">
        <CircuitAccent placement="workspace" layout={role === 'Owner' || role === 'Admin' ? 'dashboard' : 'workspace'} />
        <header className="av-topbar">
          <button ref={menuRef} type="button" className="av-icon-btn" onClick={() => setOpenPath(location.pathname)} aria-label="Mở menu" aria-expanded={ownerTheme ? open : undefined}>
            <Menu size={22} />
          </button>
          <Logo subtitle={roleLabel(role)} />
          <span className="av-seasonal-topbar"><SeasonalToggle /></span>
        </header>
        <main className="av-content">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
