import { Link } from 'react-router-dom'
import Logo from '../common/Logo'
import SeasonalToggle from '../common/SeasonalToggle'

const SECTIONS = [
  { id: 'cach-hoat-dong', label: 'Cách hoạt động' },
  { id: 'tinh-nang', label: 'Tính năng' },
  { id: 'vai-tro', label: 'Vai trò' },
  { id: 'hoi-dap', label: 'Hỏi đáp' },
]

/**
 * Menu trên cùng cho trang chủ và trang đăng nhập/đăng ký.
 * onLanding: đang ở trang chủ → link mục dùng "#id" để cuộn ngay; trang khác → về "/#id".
 */
export default function SiteHeader({ onLanding = false }) {
  return (
    <header className="av-nav">
      <div className="av-nav-inner">
        <Link to="/" className="text-decoration-none" aria-label="AeternaVault, về trang chủ">
          <Logo />
        </Link>
        <nav className="av-nav-links" aria-label="Mục lục trang">
          {SECTIONS.map(({ id, label }) => (onLanding
            ? <a key={id} href={`#${id}`}>{label}</a>
            : <Link key={id} to={{ pathname: '/', hash: `#${id}` }}>{label}</Link>))}
        </nav>
        <div className="av-nav-actions">
          <SeasonalToggle />
          <Link className="av-ghost-btn is-sm" to="/login">Đăng nhập</Link>
          <Link className="av-btn is-sm" to="/register">Tạo tài khoản</Link>
        </div>
      </div>
    </header>
  )
}
