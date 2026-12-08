import { setupWorker } from 'msw/browser'
import { handlers } from './handlers'
import { executorHandlers } from './handlers/executorHandlers'
import { legalHandlers } from './handlers/legalHandlers'
import { adminHandlers } from './handlers/adminHandlers'
import { adminMonitoringHandlers } from './handlers/adminMonitoringHandlers'

// Executor, Legal đứng trước: ownerHandlers trong handlers.js bắt mọi */api/v1/*.
export const worker = setupWorker(
  ...executorHandlers,
  ...legalHandlers,
  ...adminHandlers,
  ...adminMonitoringHandlers,
  ...handlers,
)
