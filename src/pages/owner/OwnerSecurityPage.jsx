import PageIcon from '../../components/common/PageIcon'
import { ShieldCheck, LockKeyhole } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { useOwnerResource } from '../../hooks/owner/useOwnerResource'
import OwnerAsyncState from '../../components/owner/OwnerAsyncState'
import OwnerAccountControls from '../../components/owner/OwnerAccountControls'

function twoFactorLabel(profile) {
  if (profile?.twoFactorEnabled === false) return 'Chưa bật'
  if (profile?.twoFactorEnabled !== true) return 'Chưa nhận trạng thái xác thực'
  const method = { Totp: 'Ứng dụng xác thực', Email: 'Email' }[profile.twoFactorMethod] || 'Chưa nhận phương thức'
  return 'Đã bật · ' + method
}
export default function OwnerSecurityPage() {
  const { status } = useAuth(), profile = useOwnerResource('profile')
  return <>
    <header className="own-heading"><div><span className="own-eyebrow">TÀI KHOẢN CỦA BẠN</span><h1><PageIcon />Cài đặt bảo mật</h1><p>Thông tin được tải từ tài khoản đang đăng nhập.</p></div><ShieldCheck size={26} /></header>
    <div className="own-columns"><section className="own-panel own-pad"><h2>Thông tin tài khoản</h2>
      <OwnerAsyncState resource={profile}>
        <dl className="own-details">
          <div><dt>Tên hiển thị</dt><dd>{profile.data?.fullName || 'Chưa nhận thông tin'}</dd></div>
          <div><dt>Tài khoản</dt><dd>{profile.data?.email || 'Chưa nhận thông tin'}</dd></div>
          <div><dt>Trạng thái phiên</dt><dd>{status === 'authenticated' ? 'Đã đăng nhập' : 'Đang kiểm tra phiên'}</dd></div>
          <div><dt>Xác thực hai bước</dt><dd>{twoFactorLabel(profile.data)}</dd></div>
          <div><dt>Các phiên khác</dt><dd>Chưa tải thông tin tại đây</dd></div>
        </dl>
      </OwnerAsyncState>
      <OwnerAccountControls profile={profile.data} onRefresh={profile.reload} />
    </section><aside className="own-panel own-pad"><LockKeyhole /><h2>Thận trọng với dữ liệu nhạy cảm</h2><p>Không lưu mật khẩu, khóa giải mã hoặc mã truy cập vào thông tin mô tả tài sản. Trạng thái tài khoản không phải bằng chứng tài sản đã được mã hóa.</p></aside></div>
  </>
}
