import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { DEMO_PASSWORD, db } from '../../mocks/db'
import { ownerDb, resetOwnerDb } from '../../mocks/ownerDb'
import { renderApp } from '../../test/renderApp'

const PASSWORD = DEMO_PASSWORD

async function loginAsOwner(user) {
  const banner = await screen.findByRole('banner')
  await user.click(within(banner).getByRole('link', { name: 'Đăng nhập' }))
  const form = await screen.findByRole('form', { name: 'Đăng nhập' })
  await user.type(within(form).getByLabelText('Email'), 'multi@example.com')
  await user.type(within(form).getByLabelText('Mật khẩu'), PASSWORD)
  await user.click(within(form).getByRole('button', { name: 'Đăng nhập' }))
  await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/executor/orders'))
  await user.selectOptions(screen.getByLabelText('Bạn đang dùng với vai trò'), 'Owner')
  await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/owner/assets'))
  await user.click(screen.getByRole('link', { name: 'Người thụ hưởng' }))
  await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/owner/beneficiaries'))
}

beforeEach(() => {
  resetOwnerDb()
  const vault = ownerDb().vaults.find((v) => v.ownerId === 6)
  const asset1 = ownerDb().assets.find((a) => a.vaultId === vault.id)
  const asset2Id = '62'
  ownerDb().assets.push({
    ...asset1,
    id: asset2Id,
    name: 'Ví lưu trữ lạnh Ledger Nano X',
    category: 'Crypto',
    version: crypto.randomUUID(),
  })
  ownerDb().allocations.push({
    id: '13',
    vaultId: vault.id,
    assetId: asset1.id,
    userId: 4,
    fullName: 'Phạm Thụ Hưởng',
    email: 'beneficiary@example.com',
    points: 6000,
    percentage: 60,
    status: 'Active',
    version: 'v1',
  })

  const vault2Id = '66'
  ownerDb().vaults.push({
    id: vault2Id,
    ownerId: 6,
    name: 'Kho tài sản công việc',
    description: '',
    status: 'Draft',
    version: crypto.randomUUID(),
    updatedAt: new Date().toISOString(),
  })
  ownerDb().assets.push({
    id: '66',
    vaultId: vault2Id,
    name: 'Tài khoản Google Workspace & Tên miền',
    category: 'BusinessAccount',
    description: '',
    maskedIdentifier: 'Metadata mẫu',
    hasSecret: false,
    status: 'Active',
    version: crypto.randomUUID(),
    updatedAt: new Date().toISOString(),
  })
})

describe('Quản lý người thụ hưởng & phân bổ tài sản (Owner)', () => {
  it('hiển thị kho đang quản lý, tiến độ phân bổ từng tài sản và đổi kho mượt mà', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await loginAsOwner(user)

    expect(await screen.findByText('Tài sản cá nhân mẫu')).toBeInTheDocument()
    expect(screen.getByText('60% / 100%')).toBeInTheDocument()
    expect(screen.getByText('0% / 100%')).toBeInTheDocument()

    // Đổi sang kho thứ hai bằng dropdown Kho đang quản lý của không gian Owner
    const vaultSelect = screen.getByLabelText('Kho đang quản lý')
    await user.selectOptions(vaultSelect, '66')

    expect(await screen.findByText('Tài khoản Google Workspace & Tên miền')).toBeInTheDocument()
  })

  it('kiểm tra đầy đủ luật nghiệp vụ và sửa tỷ lệ phân bổ theo contract Swagger', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await loginAsOwner(user)

    expect(await screen.findByText('Tài sản cá nhân mẫu')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Phân bổ tài sản' }))
    const dialog = await screen.findByRole('dialog')

    // 1. Tự chỉ định chính email của mình (CANNOT_ALLOCATE_TO_SELF)
    await user.type(within(dialog).getByLabelText(/Email người thụ hưởng/i), 'multi@example.com')
    await user.type(within(dialog).getByLabelText(/Tỷ lệ phân bổ/i), '20')
    await user.click(within(dialog).getByRole('button', { name: 'Lưu phân bổ' }))
    expect(await within(dialog).findByText('Bạn không thể tự chỉ định chính mình làm người thụ hưởng.')).toBeInTheDocument()

    // 2. Nhập quá phần còn lại (ALLOCATION_EXCEEDS_100)
    const emailInput = within(dialog).getByLabelText(/Email người thụ hưởng/i)
    const pctInput = within(dialog).getByLabelText(/Tỷ lệ phân bổ/i)
    await user.clear(emailInput)
    await user.type(emailInput, 'minhanh@example.com')
    await user.clear(pctInput)
    await user.type(pctInput, '50')
    await user.click(within(dialog).getByRole('button', { name: 'Lưu phân bổ' }))
    expect(await within(dialog).findByText('Tài sản này chỉ còn 40% chưa phân bổ.')).toBeInTheDocument()

    // 3. Tài khoản bị khóa / chưa tồn tại (BENEFICIARY_NOT_ELIGIBLE)
    await user.clear(emailInput)
    await user.type(emailInput, 'locked@example.com')
    await user.clear(pctInput)
    await user.type(pctInput, '40')
    await user.click(within(dialog).getByRole('button', { name: 'Lưu phân bổ' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Email này chưa có tài khoản hoạt động hoặc không đủ điều kiện làm người thụ hưởng.',
    )

    // 4. Phân bổ trùng người thụ hưởng trên cùng tài sản (DUPLICATE_BENEFICIARY)
    await user.clear(emailInput)
    await user.type(emailInput, 'beneficiary@example.com')
    await user.click(within(dialog).getByRole('button', { name: 'Lưu phân bổ' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Người thụ hưởng này đã được phân bổ cho tài sản này rồi.',
    )

    // 5. Phân bổ 30% hợp lệ cho minhanh@example.com và sửa lại thành 40% qua PUT /allocations/{id}
    await user.clear(emailInput)
    await user.type(emailInput, 'minhanh@example.com')
    await user.clear(pctInput)
    await user.type(pctInput, '30')
    await user.click(within(dialog).getByRole('button', { name: 'Lưu phân bổ' }))

    expect(await screen.findByText(/Đã phân bổ 30% tài sản cho minhanh@example.com/)).toBeInTheDocument()
    expect((await screen.findAllByText('Nguyễn Minh Anh')).length).toBeGreaterThan(0)
    const targetUser = db().users.find((u) => u.email === 'minhanh@example.com')
    expect(targetUser.roles).toContain('Beneficiary')

    // Sửa tỷ lệ từ 30% -> 40%
    const editBtn = await screen.findByRole('button', {
      name: 'Sửa tỷ lệ của Nguyễn Minh Anh tại Tài sản cá nhân mẫu',
    })
    await user.click(editBtn)
    const editDialog = await screen.findByRole('dialog')
    const editInput = within(editDialog).getByLabelText(/Tỷ lệ phân bổ mới/i)
    await user.clear(editInput)
    await user.type(editInput, '40')
    await user.click(within(editDialog).getByRole('button', { name: 'Cập nhật tỷ lệ' }))

    expect(await screen.findByText(/Đã cập nhật tỷ lệ phân bổ của Nguyễn Minh Anh thành 40%/)).toBeInTheDocument()
  })

  it('hỗ trợ phân bổ cả kho và gỡ người thụ hưởng khỏi kho', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await loginAsOwner(user)

    expect(await screen.findByText('Tài sản cá nhân mẫu')).toBeInTheDocument()

    // Phân bổ cả kho 25% cho minhanh@example.com
    await user.click(screen.getByRole('button', { name: 'Phân bổ tài sản' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Áp dụng cả kho' }))
    await user.type(within(dialog).getByLabelText(/Email người thụ hưởng/i), 'minhanh@example.com')
    await user.click(within(dialog).getByRole('button', { name: '25%' }))
    await user.click(within(dialog).getByRole('button', { name: 'Lưu phân bổ' }))

    expect(await screen.findByText(/Đã phân bổ 25% cho 2 tài sản khả dụng trong kho/)).toBeInTheDocument()

    // Chuyển sang tab Danh sách người thụ hưởng và gỡ Phạm Thụ Hưởng
    await user.click(screen.getByRole('tab', { name: /Danh sách người thụ hưởng/i }))
    const row = (await screen.findByText('beneficiary@example.com')).closest('tr')
    await user.click(within(row).getByRole('button', { name: 'Gỡ khỏi kho' }))

    const confirmDialog = await screen.findByRole('dialog')
    await user.click(within(confirmDialog).getByRole('button', { name: 'Gỡ khỏi kho' }))

    expect(await screen.findByText(/Đã gỡ Phạm Thụ Hưởng khỏi kho/)).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Lịch sử phân bổ đã thu hồi' })).toBeInTheDocument()
    expect(screen.getAllByText('Đã thu hồi').length).toBeGreaterThan(0)
  })
})
