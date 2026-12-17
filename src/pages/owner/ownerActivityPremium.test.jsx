import { expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { api, prepareOwner, renderApp } from '../../test/ownerLecturer'
it('localizes action codes and distinguishes success, failure, pending and unknown outcomes', async () => {
  await prepareOwner()
  vi.spyOn(api, 'activity').mockResolvedValue({ totalCount: 4, items: [
    { id: '1', occurredAt: '2026-12-11T02:26:00Z', action: 'Tạo tài sản', actionCode: 'CREATE_ASSET', outcome: 'Success', resourceName: 'Tài sản' },
    { id: '2', action: 'ACCESS_DENIED', outcome: 'Failure' }, { id: '3', action: 'FUTURE_ACTION', outcome: 'Unknown' },
    { id: '4', action: 'Executor.Nominated', outcome: 'Pending' },
  ] })
  renderApp('/owner/activity-log')
  const success = (await screen.findByText('Tạo tài sản')).closest('tr')
  expect(success).toHaveClass('is-success'); expect(within(success).getByText('Tạo tài sản')).toBeInTheDocument()
  expect(screen.getByText('Truy cập bị từ chối').closest('tr')).toHaveClass('is-danger')
  expect(screen.getByText('Hoạt động chưa được phân loại').closest('tr')).toHaveClass('is-neutral')
  expect(screen.getByText('Chỉ định người thi hành').closest('tr')).toHaveClass('is-warning')
  expect(screen.queryByText(/CREATE_ASSET|ACCESS_DENIED|FUTURE_ACTION|Executor\.Nominated/)).not.toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Nhật ký hoạt động' })).toHaveAttribute('tabindex', '0')
})
it('keeps access actor and long resource metadata visible without adding mutation controls', async () => {
  await prepareOwner(); const u = userEvent.setup(), name = 'Hồ sơ dài '.repeat(20)
  vi.spyOn(api, 'accessLog').mockResolvedValue({ totalCount: 1, items: [{ id: '1', action: 'DOWNLOAD', outcome: 'Success', actorName: 'Người được phép', resourceName: name }] })
  renderApp('/owner/activity-log'); await u.click(await screen.findByRole('button', { name: 'Truy cập kho của tôi' }))
  const row = (await screen.findByText('Người được phép')).closest('tr')
  expect(row.textContent).toContain(name); expect(within(row).queryByRole('button')).not.toBeInTheDocument()
})
