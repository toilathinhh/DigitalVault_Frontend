import { useEffect, useRef } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import {
  ArrowRight, Bell, FileSignature, Gift, HeartPulse, KeyRound, Lock, Plus, Scale, Settings, ShieldCheck,
  UserCheck, UserRound, Users,
} from 'lucide-react'
import LoadingScreen from '../components/common/LoadingScreen'
import AssetExplorer from '../components/landing/AssetExplorer'
import CircuitBackdrop from '../components/common/CircuitBackdrop'
import CircuitAccent from '../components/common/CircuitAccent'
import SeasonalDecoration from '../components/common/SeasonalDecoration'
import { RoyalVaultEmblem } from '../components/common/RoyalOrnaments'
import LandingFooter from '../components/landing/LandingFooter'
import SiteHeader from '../components/landing/SiteHeader'
import { useAuth } from '../hooks/useAuth'
import { useScrollReveal } from '../hooks/useScrollReveal'
import { homePathFor } from '../utils/roleRoutes'
import { getPortalPreference } from '../utils/tokenStorage'

const STEPS = [
  { title: 'Ghi lại tài sản', text: 'Tạo kho và thêm tài khoản ngân hàng, ví crypto, mạng xã hội, giấy tờ quan trọng.' },
  { title: 'Chọn người nhận', text: 'Chỉ định người thụ hưởng kèm tỷ lệ, và một người thi hành lo thủ tục.' },
  { title: 'Duy trì kết nối định kỳ', text: 'Bấm xác nhận "tôi vẫn ổn" theo chu kỳ bạn chọn, chỉ mất vài giây.' },
  { title: 'Bàn giao an toàn', text: 'Khi bạn im lặng quá hạn, hồ sơ được thẩm định pháp lý rồi mới trao cho người thân.' },
]

const FEATURES = [
  { icon: Lock, title: 'Mã hóa AES-256', text: 'Tài sản và giấy tờ được mã hóa trước khi lưu trữ.' },
  { icon: HeartPulse, title: 'Duy trì kết nối', text: 'Tự chọn chu kỳ và thời gian ân hạn trước khi bàn giao bắt đầu.' },
  { icon: Scale, title: 'Thẩm định pháp lý', text: 'Người thẩm định độc lập xem xét hồ sơ trước khi duyệt.' },
  { icon: FileSignature, title: 'Chữ ký số', text: 'Mọi bước nộp, duyệt và nhận tài sản đều có chữ ký số.' },
  { icon: Users, title: 'Nhiều người thụ hưởng', text: 'Chia tài sản theo tỷ lệ phần trăm rõ ràng cho từng người.' },
  { icon: Bell, title: 'Thông báo từng bước', text: 'Các bên được báo khi hồ sơ chuyển trạng thái.' },
]

const ROLES = [
  { icon: UserRound, title: 'Chủ sở hữu', text: 'Tạo kho, thêm tài sản, chọn người thụ hưởng và điểm danh định kỳ.' },
  { icon: UserCheck, title: 'Người thi hành', text: 'Nhận hồ sơ, nộp giấy tờ và lo thủ tục bàn giao thay chủ sở hữu.' },
  { icon: Scale, title: 'Người thẩm định', text: 'Xem xét hồ sơ độc lập, duyệt, từ chối hoặc yêu cầu bổ sung.' },
  { icon: Gift, title: 'Người thụ hưởng', text: 'Xác thực bằng mã OTP, theo dõi tiến trình và xác nhận đã nhận tài sản.' },
  { icon: Settings, title: 'Quản trị viên', text: 'Quản lý người dùng, gói dịch vụ và theo dõi nhật ký toàn hệ thống.' },
]

const LIFECYCLE = [
  { title: 'Tạo hồ sơ', who: 'Chủ sở hữu hoặc người thi hành' },
  { title: 'Tiếp nhận', who: 'Người thi hành' },
  { title: 'Nộp bằng chứng', who: 'Người thi hành' },
  { title: 'Thẩm định pháp lý', who: 'Người thẩm định' },
  { title: 'Bàn giao', who: 'Người thi hành' },
  { title: 'Xác nhận đã nhận', who: 'Người thụ hưởng' },
]

const FAQS = [
  {
    q: 'Nếu tôi quên điểm danh một lần thì sao?',
    a: 'Không sao. Sau khi quá hạn, bạn còn một khoảng thời gian ân hạn để xác nhận. Chỉ khi hết ân hạn, hồ sơ bàn giao mới được kích hoạt.',
  },
  {
    q: 'Ai được xem tài sản của tôi?',
    a: 'Chỉ bạn. Người thụ hưởng chỉ xem được phần được hưởng sau khi hồ sơ đã được thẩm định và bàn giao, và phải xác thực bằng mã OTP.',
  },
  {
    q: 'Người thi hành là ai?',
    a: 'Là người bạn tin tưởng, thay bạn nộp giấy tờ và theo dõi thủ tục bàn giao. Người này không tự ý lấy được tài sản.',
  },
  {
    q: 'Tôi có thể thay đổi người thụ hưởng không?',
    a: 'Có. Bạn sửa tỷ lệ, thêm hoặc thu hồi người thụ hưởng bất cứ lúc nào khi chưa có hồ sơ bàn giao đang xử lý.',
  },
]

export default function LandingPage() {
  const { status, user } = useAuth()
  const { hash } = useLocation()
  const mainRef = useRef(null)
  useScrollReveal(mainRef, status)

  // Đến từ trang khác với /#muc → cuộn tới mục đó khi trang đã hiển thị.
  useEffect(() => {
    if (status !== 'anonymous' || !hash) return
    document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView?.()
  }, [hash, status])

  if (status === 'checking') return <LoadingScreen />
  if (status === 'authenticated') {
    return <Navigate to={homePathFor(user.roles, { preferredRole: getPortalPreference() })} replace />
  }

  return (
    <div className="av-landing">
      <CircuitBackdrop variant="landing" />
      <SiteHeader onLanding />

      <main ref={mainRef}>
        <section className="av-hero" aria-labelledby="hero-title">
          <CircuitAccent placement="hero" />
          <SeasonalDecoration />
          <div className="dv-hero-copy">
          <span className="av-pill"><span className="av-pill-dot" aria-hidden="true" />Nền tảng di sản số cho người Việt</span>
          <h1 id="hero-title" className="av-hero-title">
            Tài sản số của bạn <span className="av-fade">vẫn đến tay người thân.</span>
          </h1>
          <p className="av-hero-lead">
            Lưu tài khoản, giấy tờ và tài sản số trong kho mã hóa. Hệ thống chỉ bàn giao cho người bạn chọn
            {' '}<strong>khi bạn không còn xác nhận kết nối.</strong>
          </p>
          <div className="av-hero-cta">
            <Link className="av-btn is-lg" to="/register">
              Bắt đầu miễn phí <ArrowRight size={18} aria-hidden="true" />
            </Link>
            <a className="av-ghost-btn is-lg" href="#cach-hoat-dong">Xem cách hoạt động</a>
          </div>
          <ul className="av-trust">
            <li><Lock size={16} aria-hidden="true" />Mã hóa AES-256</li>
            <li><KeyRound size={16} aria-hidden="true" />Xác thực hai lớp</li>
            <li><ShieldCheck size={16} aria-hidden="true" />Thẩm định pháp lý & ký số</li>
          </ul>
          </div>
          <RoyalVaultEmblem />
        </section>

        <AssetExplorer />

        <section id="cach-hoat-dong" className="av-section is-muted" aria-labelledby="how-title">
          <div className="av-container">
            <div className="av-narrow av-reveal">
              <p className="av-kicker">Cách hoạt động</p>
              <h2 id="how-title" className="av-section-heading">Bốn bước, thiết lập một lần</h2>
            </div>
            <ol className="av-steps-grid list-unstyled mb-0">
              {STEPS.map((s, i) => (
                <li className="av-card av-reveal" key={s.title} style={{ '--delay': `${i * 110}ms` }}>
                  <span className="av-step-no" aria-hidden="true">{i + 1}</span>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="tinh-nang" className="av-section" aria-labelledby="features-title">
          <div className="av-container">
            <div className="av-narrow av-reveal">
              <p className="av-kicker">Tính năng</p>
              <h2 id="features-title" className="av-section-heading">An toàn từ lúc lưu đến lúc trao</h2>
            </div>
            <ul className="av-feature-grid list-unstyled mb-0">
              {FEATURES.map(({ icon: Icon, title, text }, i) => (
                <li className="av-card av-reveal" key={title} style={{ '--delay': `${(i % 3) * 110}ms` }}>
                  <span className="av-icon-tile"><Icon size={20} aria-hidden="true" /></span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="vai-tro" className="av-section is-muted" aria-labelledby="roles-title">
          <div className="av-container">
            <div className="av-narrow av-reveal">
              <p className="av-kicker">Vai trò</p>
              <h2 id="roles-title" className="av-section-heading">Mỗi người một việc rõ ràng</h2>
              <p className="av-section-lead">Năm vai trò phối hợp để tài sản được bàn giao đúng người, đúng thủ tục.</p>
            </div>
            <ul className="av-role-grid list-unstyled mb-0">
              {ROLES.map(({ icon: Icon, title, text }, i) => (
                <li className="av-card av-reveal" key={title} style={{ '--delay': `${i * 90}ms` }}>
                  <span className="av-icon-tile"><Icon size={20} aria-hidden="true" /></span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="vong-doi" className="av-section" aria-labelledby="lifecycle-title">
          <div className="av-container">
            <div className="av-narrow av-reveal">
              <p className="av-kicker">Vòng đời hồ sơ</p>
              <h2 id="lifecycle-title" className="av-section-heading">Hồ sơ bàn giao đi qua từng bước</h2>
              <p className="av-section-lead">Mỗi bước đều được ghi nhật ký và có chữ ký số, nên luôn biết hồ sơ đang ở đâu.</p>
            </div>
            <ol className="av-lifecycle list-unstyled mb-0">
              {LIFECYCLE.map(({ title, who }, i) => (
                <li className="av-reveal" key={title} style={{ '--delay': `${i * 90}ms` }}>
                  <span className="av-step-no" aria-hidden="true">{i + 1}</span>
                  <div>
                    <strong>{title}</strong>
                    <span>{who}</span>
                  </div>
                </li>
              ))}
            </ol>
            <p className="av-lifecycle-note av-reveal">
              Nếu hồ sơ bị từ chối hoặc cần bổ sung, người thi hành nộp thêm giấy tờ và gửi lại.
              Chủ sở hữu có thể hủy hồ sơ khi hồ sơ chưa được duyệt.
            </p>
          </div>
        </section>

        <section id="hoi-dap" className="av-section is-muted" aria-labelledby="faq-title">
          <div className="av-narrow av-reveal">
            <p className="av-kicker">Hỏi đáp</p>
            <h2 id="faq-title" className="av-section-heading">Câu hỏi thường gặp</h2>
          </div>
          <div className="av-faq">
            {FAQS.map(({ q, a }, i) => (
              <details key={q} className="av-reveal" style={{ '--delay': `${i * 80}ms` }}>
                <summary>{q}<Plus size={20} aria-hidden="true" /></summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="av-section">
          <div className="av-cta-band av-reveal">
            <h2>Thiết lập kho di sản trong vài phút</h2>
            <p>Miễn phí để bắt đầu. Bạn có thể thay đổi mọi thứ bất cứ lúc nào.</p>
            <Link className="av-btn is-lg" to="/register">
              Tạo tài khoản <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>

      <LandingFooter />
    </div>
  )
}
