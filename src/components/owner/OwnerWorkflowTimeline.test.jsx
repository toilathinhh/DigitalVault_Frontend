import { render, screen } from '@testing-library/react'
import OwnerWorkflowTimeline from './OwnerWorkflowTimeline'

it('shows the recorded exception as current and does not add later steps on that branch', () => {
  const events = [
    { id: '12', label: 'VerifierRequestInfo', toStatus: 'Additional_Info', occurredAt: '2026-12-16T12:00:00Z', reason: 'Bổ sung bản công chứng' },
    { id: '11', label: 'SubmitForLegalReview', toStatus: 'Pending_Legal', occurredAt: '2026-12-16T12:00:00Z' },
  ]
  const { container } = render(<OwnerWorkflowTimeline events={events} record={{ status: 'Additional_Info' }} />)
  const rows = screen.getAllByRole('listitem')
  expect(rows[0]).toHaveTextContent('Nộp xác minh pháp lý')
  expect(rows[1]).toHaveAttribute('aria-current', 'step')
  expect(rows[1]).toHaveTextContent('Bổ sung bản công chứng')
  expect(container.querySelector('[data-state="upcoming"]')).toBeNull()
  expect(events[0].label).toBe('VerifierRequestInfo')
})
