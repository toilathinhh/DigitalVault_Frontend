import { render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import ProofOfLifePage from './ProofOfLifePage'
import { useOwnerResource } from '../../hooks/owner/useOwnerResource'
vi.mock('../../hooks/owner/useOwnerResource', () => ({ useOwnerResource: vi.fn() }))
it('names connection maintenance and shows missing server dates without inventing history', () => {
  useOwnerResource.mockReturnValue({ data: { status: 'Paused', intervalDays: 30, graceDays: 7, lastConfirmedAt: null, nextDueAt: null }, reload: vi.fn() })
  render(<ProofOfLifePage />)
  expect(screen.getByRole('heading', { name: 'Duy trì kết nối' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Xác nhận kết nối' })).toBeInTheDocument()
  expect(screen.queryByText(/2026/)).not.toBeInTheDocument()
  expect(screen.getByText(/Lịch sử các kỳ kiểm tra hiện chưa khả dụng/)).toBeInTheDocument()
})
