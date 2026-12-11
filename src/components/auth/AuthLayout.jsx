import SiteHeader from '../landing/SiteHeader'
import SeasonalDecoration from '../common/SeasonalDecoration'
import CircuitAccent from '../common/CircuitAccent'

/** Khung trang đăng nhập/đăng ký: giới thiệu bên trái, thẻ biểu mẫu bên phải (xếp chồng trên điện thoại). */
export default function AuthLayout({ kicker, title, lead, aside, children }) {
  return (
    <div className="av-auth">
      <SeasonalDecoration />
      <CircuitAccent placement="auth" />
      <SiteHeader />
      <main className="av-auth-main">
        <section className="av-auth-intro">
          <p className="av-kicker">{kicker}</p>
          <h1 className="av-auth-title">{title}</h1>
          <p className="av-auth-lead">{lead}</p>
          {aside}
        </section>
        <div className="av-auth-card">{children}</div>
      </main>
    </div>
  )
}
