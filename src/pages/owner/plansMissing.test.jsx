import { render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import OwnerPlansPage from './OwnerPlansPage'
import * as api from '../../callapi/paymentApi'
vi.mock('../../callapi/paymentApi')
it('does not draw fake usage or treat a missing paid price as free', async () => {
  api.listPlans.mockResolvedValue([{ id: 2, name: 'Gói chưa đủ dữ liệu', price: null, maxVaults: 5, maxStorageBytes: 1000 }])
  api.getMySubscription.mockResolvedValue({ planId: 1, planName: 'Gói của tôi', isFree: false, usage: null, maxVaults: 5, maxStorageBytes: 1000, endDate: null })
  api.listPayments.mockResolvedValue({ items: [], totalCount: 0 })
  render(<OwnerPlansPage />)
  await screen.findByText('Gói hiện tại: Gói của tôi')
  expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
  expect(screen.queryByText('Gói miễn phí, không giới hạn thời gian.')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Thanh toán gói Gói chưa đủ dữ liệu/ })).not.toBeInTheDocument()
  expect(screen.getAllByText(/Chưa có dữ liệu/).length).toBeGreaterThan(0)
})

it.each([null, undefined, 0])('does not offer payment for invalid plan id %s', async id => {
  api.listPlans.mockResolvedValue([{ id, name: 'Gói thiếu định danh', price: 100, maxVaults: 5, maxStorageBytes: 1000 }])
  api.getMySubscription.mockResolvedValue(null)
  api.listPayments.mockResolvedValue({ items: [], totalCount: 0 })
  render(<OwnerPlansPage />)
  await screen.findByRole('article', { name: 'Gói Gói thiếu định danh' })
  expect(screen.queryByRole('button', { name: /Thanh toán gói Gói thiếu định danh/ })).not.toBeInTheDocument()
})
