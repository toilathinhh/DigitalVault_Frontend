import { setupWorker } from 'msw/browser'
import { handlers } from './handlers'
import { executorHandlers } from './handlers/executorHandlers'
import { legalHandlers } from './handlers/legalHandlers'
import { adminHandlers } from './handlers/adminHandlers'
import { adminWorkflowHandlers } from './handlers/adminWorkflowHandlers'
import { adminMonitoringHandlers } from './handlers/adminMonitoringHandlers'
import { adminPaymentHandlers } from './handlers/adminPaymentHandlers'
import { invitationHandlers } from './handlers/invitationHandlers'
import { paymentHandlers } from './handlers/paymentHandlers'

// Executor, Legal, Admin đứng trước: ownerHandlers trong handlers.js bắt mọi */api/v1/*.
export const worker = setupWorker(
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
