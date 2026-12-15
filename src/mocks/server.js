import { setupServer } from 'msw/node'
import { handlers } from './handlers'
import { executorHandlers } from './handlers/executorHandlers'
import { legalHandlers } from './handlers/legalHandlers'
import { adminHandlers } from './handlers/adminHandlers'
import { adminWorkflowHandlers } from './handlers/adminWorkflowHandlers'
import { adminMonitoringHandlers } from './handlers/adminMonitoringHandlers'
import { adminPaymentHandlers } from './handlers/adminPaymentHandlers'
import { invitationHandlers } from './handlers/invitationHandlers'
import { paymentHandlers } from './handlers/paymentHandlers'

// Dùng cho Vitest.
// Handler Executor/Legal đăng ký riêng ở đây (không sửa handlers.js để tránh xung đột với nhánh khác)
// và phải đứng TRƯỚC: ownerHandlers trong handlers.js bắt mọi */api/v1/*.
export const server = setupServer(
  ...executorHandlers,
  ...legalHandlers,
  ...adminHandlers,
  ...adminWorkflowHandlers,
  // Phải đứng trước adminMonitoringHandlers: `/integrations/vnpay/check` sẽ bị `/integrations/:code/check` bắt mất.
  ...adminPaymentHandlers,
  ...adminMonitoringHandlers,
  ...paymentHandlers,
  ...invitationHandlers,
  ...handlers,
)
