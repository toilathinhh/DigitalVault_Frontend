import { describe, expect, it } from 'vitest'
import { auditActionLabel, auditEntityLabel, auditTarget, ownerAuditActionLabel } from './auditLabels'

// Mã lấy từ phản hồi thật của GET /me/activity (09/12/2026).
describe('Nhãn nhật ký hoạt động', () => {
  it('auditActionLabel_RealBackendCodes_Vietnamese', () => {
    expect(auditActionLabel('Payment.Created')).toBe('Tạo giao dịch thanh toán')
    expect(auditActionLabel('Auth.LoginSucceeded')).toBe('Đăng nhập thành công')
    expect(auditActionLabel('Auth.LoginFailed')).toBe('Đăng nhập thất bại')
    expect(auditActionLabel('Auth.LoggedOut')).toBe('Đăng xuất')
    expect(auditActionLabel('Auth.TwoFactorSetupStarted')).toBe('Bắt đầu thiết lập xác thực hai bước')
    expect(auditActionLabel('Asset.Created')).toBe('Tạo tài sản')
  })

  it('auditActionLabel_UnlistedEntityVerb_ComposesAndUnknownStaysRaw', () => {
    expect(auditActionLabel('Vault.Created')).toBe('Tạo kho')
    expect(auditActionLabel('Document.Downloaded')).toBe('Tải về tài liệu')
    // Không ghép khi một vế chưa biết (tránh dịch sai) → giữ nguyên mã.
    expect(auditActionLabel('Billing.Refunded')).toBe('Billing.Refunded')
    expect(auditActionLabel('LOGIN_FAILED')).toBe('LOGIN_FAILED')
    expect(auditActionLabel('Đăng nhập vào hệ thống')).toBe('Đăng nhập vào hệ thống')
    expect(auditActionLabel(undefined)).toBe('')
  })

  it('labels confirmed Owner action codes and leaves unlisted combinations neutral', () => {
    expect(ownerAuditActionLabel('Executor.Nominated')).toBe('Chỉ định người thi hành')
    expect(ownerAuditActionLabel('Vault.Downloaded')).toBe('Hoạt động chưa được phân loại')
  })

  it('auditTarget_PrefersEntityNameThenTranslatedTypeAndId', () => {
    expect(auditTarget({ entityName: 'Gói Premium', entityType: 'PaymentTransaction', entityId: 9 })).toBe('Gói Premium')
    expect(auditTarget({ entityName: null, entityType: 'PaymentTransaction', entityId: 4 })).toBe('Giao dịch thanh toán #4')
    expect(auditTarget({ entityType: 'User', entityId: 1 })).toBe('Tài khoản #1')
    expect(auditTarget({ entityType: 'SomethingNew', entityId: 3 })).toBe('SomethingNew #3')
    expect(auditTarget({ entityType: 'Session', entityId: null })).toBe('Phiên đăng nhập')
    expect(auditTarget({ entityType: null, entityId: null })).toBeNull()
    expect(auditEntityLabel('ExecutorAssignment')).toBe('Phân công người thi hành')
  })
})
