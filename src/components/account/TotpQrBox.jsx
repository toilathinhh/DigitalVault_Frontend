import { useEffect, useState } from 'react'
import { Check, Copy, QrCode } from 'lucide-react'
import QRCode from 'qrcode'

/**
 * Hiển thị mã QR quét bằng Google Authenticator / Authy từ `otpauthUri`
 * cùng khóa nhập thủ công (`manualKey`) có nút sao chép một chạm.
 */
export default function TotpQrBox({ otpauthUri, manualKey }) {
  const [qrState, setQrState] = useState({ uri: '', dataUrl: '' })
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!otpauthUri) return undefined
    let cancelled = false
    QRCode.toString(otpauthUri, {
      type: 'svg',
      width: 196,
      margin: 2,
      color: { dark: '#0a0a0a', light: '#ffffff' },
    })
      .then((svg) => {
        if (!cancelled) {
          setQrState({
            uri: otpauthUri,
            dataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
          })
        }
      })
      .catch(() => {
        if (!cancelled) setQrState({ uri: otpauthUri, dataUrl: '' })
      })
    return () => {
      cancelled = true
    }
  }, [otpauthUri])

  const svgDataUrl = otpauthUri && qrState.uri === otpauthUri ? qrState.dataUrl : ''

  const handleCopyKey = async () => {
    if (!manualKey) return
    try {
      await navigator.clipboard?.writeText(manualKey)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // Trình duyệt không hỗ trợ clipboard → người dùng vẫn chọn tay được.
    }
  }

  return (
    <div className="av-totp-box">
      <div className="av-totp-qr-wrap">
        {svgDataUrl ? (
          <img
            src={svgDataUrl}
            alt="Mã QR thiết lập ứng dụng xác thực"
            className="av-totp-qr-img"
            width={196}
            height={196}
          />
        ) : (
          <div className="av-totp-qr-fallback" aria-label="Không thể tạo mã QR">
            <QrCode size={40} aria-hidden="true" />
            <span>Dùng mã thủ công bên cạnh</span>
          </div>
        )}
      </div>

      <div className="av-totp-meta">
        <div className="av-totp-step-title">Bước 1: Quét mã QR bằng ứng dụng xác thực</div>
        <p className="av-muted fs-14 mb-3">
          Mở Google Authenticator, Microsoft Authenticator hoặc Authy rồi quét mã QR bên cạnh. Nếu không thể quét, hãy nhập khóa bí mật thủ công dưới đây:
        </p>

        {manualKey && (
          <div className="av-totp-key-row">
            <code className="av-totp-key-code">{manualKey}</code>
            <button
              type="button"
              className="av-ghost-btn is-sm"
              onClick={handleCopyKey}
            >
              {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
              <span>{copied ? 'Đã sao chép' : 'Sao chép khóa'}</span>
            </button>
          </div>
        )}

        <p className="av-hint mb-0">
          Khóa này chỉ hiển thị trong phiên thiết lập hiện tại. Không chia sẻ cho bất kỳ ai.
        </p>
      </div>
    </div>
  )
}
