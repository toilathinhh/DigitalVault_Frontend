import {
  Activity, Archive, BadgeCheck, Bell, CircleCheck, Clock, CreditCard, FileText, FileX, Gavel, Gift,
  HeartPulse, History, Inbox, KeyRound, LayoutDashboard, Loader, Lock, Package, Plug, Receipt,
  ScrollText, Settings, ShieldAlert, ShieldCheck, ShieldHalf, UserCheck, UserCog, Users, Wallet,
} from 'lucide-react'

/**
 * Cấu hình cổng theo vai trò: phụ đề logo + nhóm mục sidebar.
 * `path` là đường dẫn con (sau prefix). `soon: true` = BE/FE chưa có → mục bị vô hiệu hóa.
 * Hiện tại tất cả trang đều là trang giữ chỗ; sẽ thay dần bằng trang thật.
 */
export const PORTALS = {
  Owner: {
    subtitle: 'Chủ sở hữu',
    sections: [
      {
        title: 'Kho di sản',
        items: [
          { path: 'assets', label: 'Tài sản của tôi', icon: Wallet },
          { path: 'beneficiaries', label: 'Người thụ hưởng', icon: Users },
          { path: 'executor', label: 'Người thi hành', icon: UserCheck },
          { path: 'handovers', label: 'Hồ sơ bàn giao', icon: FileText },
          { path: 'plans', label: 'Gói dịch vụ', icon: CreditCard },
        ],
      },
      {
        title: 'Theo dõi & tài khoản',
        items: [
          { path: 'proof-of-life', label: 'Điểm danh sự sống', icon: HeartPulse },
          { path: 'activity-log', label: 'Nhật ký hoạt động', icon: History },
          { path: 'security', label: 'Cài đặt bảo mật', icon: Lock },
          { path: 'notifications', label: 'Thông báo', icon: Bell },
        ],
      },
    ],
  },
  Executor: {
    subtitle: 'Người thi hành',
    sections: [
      {
        title: 'Hồ sơ di sản',
        items: [
          { path: 'orders', label: 'Hồ sơ được giao', icon: Inbox },
          { path: 'pending', label: 'Chờ thẩm định', icon: Clock },
          { path: 'approved', label: 'Pháp lý đã duyệt', icon: CircleCheck },
          { path: 'in-progress', label: 'Đang bàn giao', icon: Loader },
          { path: 'history', label: 'Lịch sử hoàn tất', icon: Archive },
        ],
      },
      {
        title: 'Tiện ích',
        items: [
          { path: 'mailbox', label: 'Thông báo', icon: Bell },
          { path: 'certificates', label: 'Chứng thư & SmartCA', icon: BadgeCheck, soon: true },
        ],
      },
    ],
  },
  LegalVerifier: {
    subtitle: 'Thẩm định pháp lý',
    sections: [
      {
        title: 'Thẩm định',
        items: [
          { path: 'pending', label: 'Hồ sơ chờ thẩm định', icon: Gavel },
          { path: 'approved', label: 'Đã duyệt', icon: CircleCheck },
          { path: 'additional-requests', label: 'Yêu cầu bổ sung', icon: ScrollText },
          { path: 'rejected', label: 'Hồ sơ bị từ chối', icon: FileX },
          { path: 'history', label: 'Lịch sử thẩm định', icon: History },
          { path: 'notifications', label: 'Thông báo', icon: Bell },
        ],
      },
    ],
  },
  Beneficiary: {
    subtitle: 'Người thụ hưởng',
    sections: [
      {
        title: 'Di sản được hưởng',
        items: [
          { path: 'assets', label: 'Tài sản được hưởng', icon: Gift },
          { path: 'status', label: 'Tiến trình bàn giao', icon: Activity },
          { path: 'receipts', label: 'Biên nhận', icon: Receipt },
          { path: 'notifications', label: 'Thông báo', icon: Bell },
          { path: 'keys', label: 'Khóa giải mã E2EE', icon: KeyRound, soon: true },
        ],
      },
    ],
  },
  Admin: {
    subtitle: 'Quản trị hệ thống',
    sections: [
      {
        title: 'Hệ thống',
        items: [
          { path: 'dashboard', label: 'Tổng quan hệ thống', icon: LayoutDashboard },
          { path: 'users', label: 'Người dùng', icon: Users },
          { path: 'roles', label: 'Vai trò', icon: UserCog },
          { path: 'hsm', label: 'Khóa mã hóa', icon: ShieldHalf },
          { path: 'handovers', label: 'Hồ sơ bàn giao', icon: FileText },
        ],
      },
      {
        title: 'Kinh doanh & vận hành',
        items: [
          { path: 'plans', label: 'Gói & thanh toán', icon: CreditCard },
          { path: 'subscriptions', label: 'Đăng ký gói', icon: Package },
          { path: 'security-alerts', label: 'Cảnh báo bảo mật', icon: ShieldAlert },
          { path: 'audit-logs', label: 'Nhật ký kiểm toán', icon: ShieldCheck },
          { path: 'integrations', label: 'Tích hợp dịch vụ', icon: Plug },
          { path: 'settings', label: 'Cấu hình tham số', icon: Settings },
          { path: 'notifications', label: 'Thông báo', icon: Bell },
        ],
      },
    ],
  },
}

export function portalItems(role) {
  return (PORTALS[role]?.sections ?? []).flatMap((s) => s.items)
}
