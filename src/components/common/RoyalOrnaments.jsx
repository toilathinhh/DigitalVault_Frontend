import { Shield, LockKeyhole } from 'lucide-react'
import { useId } from 'react'

export function RoyalVaultEmblem() {
  return <div className="dv-vault-emblem" aria-hidden="true">
    <svg className="dv-emblem-circuit" viewBox="0 0 400 400" focusable="false"><circle cx="200" cy="200" r="166" /><circle cx="200" cy="200" r="145" /><path d="M0 120H65L105 160H140M0 280H65L105 240H140M400 120H335L295 160H260M400 280H335L295 240H260M200 0V55M200 345V400" /><circle cx="65" cy="120" r="3" /><circle cx="335" cy="280" r="3" /><circle cx="200" cy="55" r="3" /></svg>
    <div className="dv-emblem-shield"><Shield size={174} strokeWidth={.8} /><LockKeyhole className="dv-emblem-lock" size={54} strokeWidth={1.1} /></div>
    <span className="dv-emblem-rule" />
  </div>
}

export function SignalOrnament() {
  const id = useId()
  return (
    <div className="dv-signal-hud">
      <span className="dv-hud-label">Tín hiệu mô phỏng</span>
      <svg className="dv-hud-plot" aria-hidden="true" focusable="false" viewBox="0 0 480 92" preserveAspectRatio="none">
        <defs>
          <g id={id}>
            <path className="dv-hud-wave" d="M0 46q30 -29 60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0" />
            <circle cx="30" cy="31.5" r="2.6" /><circle cx="90" cy="60.5" r="2.4" />
            <circle cx="150" cy="31.5" r="2.6" /><circle cx="210" cy="60.5" r="2.4" />
            <circle cx="270" cy="31.5" r="2.6" /><circle cx="330" cy="60.5" r="2.4" />
            <circle cx="390" cy="31.5" r="2.6" /><circle cx="450" cy="60.5" r="2.4" />
          </g>
        </defs>
        <path className="dv-hud-baseline" d="M0 46H480" />
        <g className="dv-hud-motion">
          <use href={`#${id}`} />
          <use href={`#${id}`} x="480" />
        </g>
      </svg>
    </div>
  )
}

export function AssetTypeDescription({ category }) {
  const descriptions = {
    BankAccount: 'Tài khoản, ngân hàng và chỉ dẫn liên hệ.',
    Cryptocurrency: 'Ví, mạng lưới và thông tin khôi phục.',
    EmailAccount: 'Địa chỉ email và phương thức truy cập.',
    SocialMedia: 'Hồ sơ cá nhân và dấu ấn trên mạng.',
    CloudStorage: 'Thư mục, hình ảnh và dữ liệu lưu trữ.',
    Credential: 'Thông tin đăng nhập các dịch vụ số.',
    Document: 'Giấy tờ và hồ sơ tài liệu quan trọng.',
    Other: 'Các tài sản khác trong kế hoạch của bạn.',
  }
  return <small id={`asset-type-${category}-description`}>{descriptions[category]}</small>
}
