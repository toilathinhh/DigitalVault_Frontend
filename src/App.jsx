import InvitationsPage from './pages/common/InvitationsPage'
import { Navigate, Route, Routes } from 'react-router-dom'
import PortalLayout from './components/layout/PortalLayout'
import ProtectedRoute from './components/routing/ProtectedRoute'
import { PORTALS, portalItems } from './config/portals'
import ExecutorCaseDetailPage from './pages/executor/ExecutorCaseDetailPage'
import ExecutorCaseListPage from './pages/executor/ExecutorCaseListPage'
import ExecutorOrdersPage from './pages/executor/ExecutorOrdersPage'
import LegalCaseDetailPage from './pages/legal/LegalCaseDetailPage'
import LegalCaseListPage from './pages/legal/LegalCaseListPage'
import LegalHistoryPage from './pages/legal/LegalHistoryPage'
import AdminAuditLogsPage from './pages/admin/AdminAuditLogsPage'
import AdminDashboardPage from './pages/admin/AdminDashboardPage'
import AdminIntegrationsPage from './pages/admin/AdminIntegrationsPage'
import AdminRolesPage from './pages/admin/AdminRolesPage'
import AdminSecurityAlertsPage from './pages/admin/AdminSecurityAlertsPage'
import AdminUserDetailPage from './pages/admin/AdminUserDetailPage'
import AdminPlansPage from './pages/admin/AdminPlansPage'
import AdminSubscriptionDetailPage from './pages/admin/AdminSubscriptionDetailPage'
import AdminSubscriptionsPage from './pages/admin/AdminSubscriptionsPage'
import AdminUsersPage from './pages/admin/AdminUsersPage'
import AdminHandoverListPage from './pages/admin/AdminHandoverListPage'
import AdminHandoverDetailPage from './pages/admin/AdminHandoverDetailPage'
import AdminSettingsPage from './pages/admin/AdminSettingsPage'
import MockVnPayPage from './pages/payment/MockVnPayPage'
import VnPayReturnPage from './pages/payment/VnPayReturnPage'
import OwnerPlansPage from './pages/owner/OwnerPlansPage'
import LandingPage from './pages/LandingPage'
import LoginPage from './pages/auth/LoginPage'
import RegisterPage from './pages/auth/RegisterPage'
import OwnerWorkspace from './components/owner/OwnerWorkspace'
import { ownerPages, ownerExtraRoutes } from './pages/owner/ownerPages'
import AccountSettingsPage from './pages/common/AccountSettingsPage'
import NotificationsPage from './pages/common/NotificationsPage'
import PlaceholderPage from './pages/common/PlaceholderPage'
import BeneficiaryAssetDetailPage from './pages/beneficiary/BeneficiaryAssetDetailPage'
import BeneficiaryAssetsPage from './pages/beneficiary/BeneficiaryAssetsPage'
import BeneficiaryReceiptsPage from './pages/beneficiary/BeneficiaryReceiptsPage'
import BeneficiaryStatusPage from './pages/beneficiary/BeneficiaryStatusPage'
import { USE_MOCK } from './utils/env'
import { ROLE_INFO } from './utils/roleRoutes'

// Trang thật gắn theo mục menu của từng vai trò.
const PAGES = {
  Owner: {
    // Ưu tiên hơn ownerPages.plans (trang giữ chỗ cũ): gói dịch vụ + thanh toán VNPay.
    plans: <OwnerPlansPage />,
    notifications: <NotificationsPage role="Owner" />,
  },
  Executor: {
    orders: <ExecutorOrdersPage />,
    pending: <ExecutorCaseListPage group="pending" />,
    approved: <ExecutorCaseListPage group="approved" />,
    'in-progress': <ExecutorCaseListPage group="in-progress" />,
    history: <ExecutorCaseListPage group="history" />,
    mailbox: <NotificationsPage role="Executor" />,
  },
  LegalVerifier: {
    pending: <LegalCaseListPage group="pending" />,
    approved: <LegalCaseListPage group="approved" />,
    'additional-requests': <LegalCaseListPage group="additional-requests" />,
    rejected: <LegalCaseListPage group="rejected" />,
    history: <LegalHistoryPage />,
    notifications: <NotificationsPage role="LegalVerifier" />,
  },
  Beneficiary: {
    assets: <BeneficiaryAssetsPage />,
    status: <BeneficiaryStatusPage />,
    receipts: <BeneficiaryReceiptsPage />,
    notifications: <NotificationsPage role="Beneficiary" />,
  },
  Admin: {
    dashboard: <AdminDashboardPage />,
    users: <AdminUsersPage />,
    plans: <AdminPlansPage />,
    subscriptions: <AdminSubscriptionsPage />,
    roles: <AdminRolesPage />,
    handovers: <AdminHandoverListPage />,
    settings: <AdminSettingsPage />,
    'security-alerts': <AdminSecurityAlertsPage />,
    'audit-logs': <AdminAuditLogsPage />,
    integrations: <AdminIntegrationsPage />,
    notifications: <NotificationsPage role="Admin" />,
  },
}

// Đường dẫn chi tiết mở rộng theo từng vai trò (vd: assets/:grantId).
const EXTRA_ROUTES = {
  Beneficiary: [{ path: 'assets/:grantId', element: <BeneficiaryAssetDetailPage /> }],
  Admin: [{ path: 'users/:userId', element: <AdminUserDetailPage /> }, { path: 'subscriptions/:userId', element: <AdminSubscriptionDetailPage /> }, { path: 'handovers/:caseId', element: <AdminHandoverDetailPage /> }],
  Executor: [{ path: 'cases/:caseId', element: <ExecutorCaseDetailPage /> }],
  LegalVerifier: [{ path: 'cases/:caseId', element: <LegalCaseDetailPage /> }],
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      {/* Trang nhận lời mời (link trong email, đã gửi BE) và mục "Lời mời". Không bọc ProtectedRoute: người chưa đăng nhập cũng xem được. */}
      <Route path="/invitations" element={<InvitationsPage />} />
      {/* Return URL của VNPay (đăng ký với BE): hiện kết quả sau thanh toán. */}
      <Route path="/payment/vnpay-return" element={<ProtectedRoute role="Owner"><VnPayReturnPage /></ProtectedRoute>} />
      {USE_MOCK && <Route path="/payment/mock-vnpay" element={<ProtectedRoute role="Owner"><MockVnPayPage /></ProtectedRoute>} />}
      {Object.keys(PORTALS).map((role) => {
        const { prefix, home } = ROLE_INFO[role]
        return (
          <Route
            key={role}
            path={prefix}
            element={(
              <ProtectedRoute role={role}>
                <PortalLayout role={role} ownerTheme={role === 'Owner'} />
              </ProtectedRoute>
            )}
          >
            <Route index element={<Navigate to={home} replace />} />
            {role === 'Owner' ? <Route element={<OwnerWorkspace />}>
              {portalItems(role).map(item => <Route key={item.path} path={item.path} element={PAGES[role]?.[item.path] ?? ownerPages[item.path] ?? <PlaceholderPage title={item.label} />} />)}
              {ownerExtraRoutes.map(route => <Route key={route.path} path={route.path} element={route.element} />)}
            </Route> : portalItems(role).map((item) => (
              <Route
                key={item.path}
                path={item.path}
                element={PAGES[role]?.[item.path] ?? <PlaceholderPage title={item.label} />}
              />
            ))}
            {(EXTRA_ROUTES[role] ?? []).map((route) => (
              <Route key={route.path} path={route.path} element={route.element} />
            ))}
            <Route path="account" element={<AccountSettingsPage />} />
            <Route path="*" element={<Navigate to={home} replace />} />
          </Route>
        )
      })}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
