import { beforeEach, expect, it } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../../mocks/server'
import { renderApp } from '../../test/renderApp'
import { DEMO_PASSWORD } from '../../mocks/db'
import { resetOwnerDb } from '../../mocks/ownerDb'
import * as auth from '../../callapi/authApi'
import { saveTokens } from '../../utils/tokenStorage'

const timestamp = '2026-12-11T02:26:00Z'
beforeEach(async () => {
  resetOwnerDb()
  const { tokens } = await auth.login('multi@example.com', DEMO_PASSWORD)
  saveTokens(tokens)
})

it('preserves raw action identifiers and distinguishes actual success, failure and unknown results', async () => {
  server.use(http.get('*/api/v1/me/activity', () => HttpResponse.json({ page: 1, pageSize: 20, totalCount: 4, items: [
    { id: 1, timestamp, action: 'Asset.SecretViewed', result: 'Success', entityName: 'Hồ sơ gia đình' },
    { id: 2, timestamp, action: 'Asset.UpdateRejected', result: 'Failure', entityName: 'Tài sản bị khóa' },
    { id: 3, timestamp, action: 'Future.Operation', result: 'FutureResult', entityName: null },
    { id: 4, timestamp, action: 'Asset.Created', result: 'Success', entityName: 'Tài sản mới' },
  ] })))
  renderApp('/owner/activity-log')
  const success = (await screen.findByText('Asset.SecretViewed', { exact: true })).closest('tr')
  const failure = screen.getByText('Asset.UpdateRejected', { exact: true }).closest('tr')
  const unknown = screen.getByText('Future.Operation', { exact: true }).closest('tr')
  expect(success).toHaveClass('is-success')
  expect(within(success).getByText('Thành công')).toBeInTheDocument()
  expect(failure).toHaveClass('is-danger')
  expect(within(failure).getByText('Thất bại')).toBeInTheDocument()
  expect(unknown).toHaveClass('is-neutral')
  expect(within(unknown).getByText('Chưa xác định')).toBeInTheDocument()
  expect(unknown).not.toHaveClass('is-success')
  const translated = screen.getByText('Asset.Created', { exact: true }).closest('tr')
  expect(within(translated).getByText('Tạo tài sản', { exact: true })).toBeInTheDocument()
  expect(within(success).getByText('09:26 11 thg 12, 2026')).toHaveAttribute('datetime', timestamp)
  const region = screen.getByRole('region', { name: 'Nhật ký hoạt động', exact: true })
  expect(region).toHaveAttribute('tabindex', '0')
  expect(region).toHaveAttribute('aria-describedby')
  expect(within(region).getAllByRole('columnheader')).toHaveLength(5)
  expect(within(region).queryByRole('button')).not.toBeInTheDocument()
  expect(screen.getByText('Bộ lọc ngày áp dụng cho truy cập kho. Lọc theo loại hoạt động chưa được hỗ trợ. Nhật ký chỉ cho phép xem, không thể sửa hoặc xóa.')).toBeInTheDocument()
})

it('keeps vault access actor and exact entityName visible, with neutral missing data and full long identifiers', async () => {
  const longName = 'Hồ sơ tài sản đã được Backend xác nhận '.repeat(5).trim()
  const longAction = 'Vault.' + 'LongAuditIdentifier'.repeat(8)
  server.use(http.get('*/api/v1/owner/vaults/:vaultId/access-log', () => HttpResponse.json({ page: 1, pageSize: 20, totalCount: 2, items: [
    { id: 21, timestamp, action: longAction, result: 'Success', actorName: 'Người xem được phân quyền', entityName: longName },
    { id: 22, timestamp, action: 'Vault.Viewed', result: null, actorName: null, entityName: '  ', entityType: 'Asset', entityId: 42 },
  ] })))
  const user = userEvent.setup(); renderApp('/owner/activity-log')
  await user.click(await screen.findByRole('button', { name: 'Truy cập kho của tôi', exact: true }))
  const resource = await screen.findByText(longName, { exact: true })
  expect(resource).toHaveClass('own-audit-name')
  const row = resource.closest('tr')
  expect(within(row).getByText('Người xem được phân quyền')).toBeInTheDocument()
  expect(within(row).getByText(longAction, { exact: true }).tagName).toBe('CODE')
  const missing = screen.getByText('Vault.Viewed', { exact: true }).closest('tr')
  expect(within(missing).getAllByText('Chưa có thông tin')).toHaveLength(2)
  expect(within(missing).queryByText('Asset #42')).not.toBeInTheDocument()
  expect(missing).toHaveClass('is-neutral')
})
