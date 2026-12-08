import { render, screen, cleanup } from '@testing-library/react'
import CaseTimeline from './CaseTimeline'
import { adminCaseStatusMeta } from '../../utils/adminHandover'

it('uses neutral Admin wording while keeping the default Executor wording', () => {
  const entries = [{ historyId: 1, fromStatus: 'Draft', toStatus: 'Pending_Executor', action: 'AdminReassignExecutor', occurredAt: '2026-12-08T00:00:00Z' }]
  render(<CaseTimeline entries={entries} statusMeta={adminCaseStatusMeta} />)
  expect(screen.getByText(/Chờ người thi hành tiếp nhận/)).toBeInTheDocument()
  expect(screen.queryByText(/Chờ bạn tiếp nhận/)).not.toBeInTheDocument()
  cleanup()
  render(<CaseTimeline entries={entries} />)
  expect(screen.getByText(/Chờ bạn tiếp nhận/)).toBeInTheDocument()
})
