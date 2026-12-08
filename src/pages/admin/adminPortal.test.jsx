import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { DEMO_PASSWORD, db } from '../../mocks/db'
import { renderApp } from '../../test/renderApp'

const location = () => screen.getByTestId('location').textContent
const findUser = (email) => db().users.find((u) => u.email === email)
const usersTable = () => screen.getByRole('table', { name: 'Danh sách người dùng' })

async function loginAsAdmin(user) {
  renderApp('/login')
  const form = await screen.findByRole('form', { name: 'Đăng nhập' })
  await user.click(within(form).getByLabelText('Email'))
  await user.paste('admin@example.com')
  await user.click(within(form).getByLabelText('Mật khẩu'))
  await user.paste(DEMO_PASSWORD)
  await user.click(within(form).getByRole('button', { name: 'Đăng nhập' }))
  await waitFor(() => expect(location()).toBe('/admin/users'))
}

async function openUser(user, email) {
  await loginAsAdmin(user)
  await user.click(within(await screen.findByRole('table', { name: 'Danh sách người dùng' })).getByText(email))
  await screen.findByRole('button', { name: 'Gán vai trò' })
}

describe('Quản trị – tổng quan và vai trò', () => {
  it('adminDashboard_ShowsStats', async () => {
    const user = userEvent.setup()
    await loginAsAdmin(user)
    await user.click(screen.getByRole('link', { name: /Tổng quan hệ thống/ }))
    const users = await screen.findByRole('region', { name: 'Người dùng' })
    expect(within(within(users).getByRole('group', { name: 'Đã khóa' })).getByText('1')).toBeInTheDocument()
  })

  it('adminRoles_ShowsPermissionMatrix', async () => {
    const user = userEvent.setup()
    await loginAsAdmin(user)
    await user.click(screen.getByRole('link', { name: 'Vai trò' }))
    const legal = await screen.findByRole('region', { name: 'Người thẩm định pháp lý' })
    expect(within(legal).getByText(/Duyệt, từ chối/)).toBeInTheDocument()
  })
})

describe('Quản trị – người dùng', () => {
  it('adminUsers_FilterByRoleAndSearch', async () => {
    const user = userEvent.setup()
    await loginAsAdmin(user)
    await within(await screen.findByRole('table', { name: 'Danh sách người dùng' })).findByText('owner@example.com')

    await user.selectOptions(screen.getByLabelText('Lọc theo vai trò'), 'LegalVerifier')
    await waitFor(() => expect(within(usersTable()).queryByText('owner@example.com')).not.toBeInTheDocument())
    expect(within(usersTable()).getByText('verifier@example.com')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Lọc theo vai trò'), '')
    await user.type(screen.getByLabelText('Tìm người dùng'), 'locked@')
    await waitFor(() => expect(within(usersTable()).queryByText('verifier@example.com')).not.toBeInTheDocument())
    await waitFor(() => expect(within(usersTable()).getByText('locked@example.com')).toBeInTheDocument())
  })

  it('adminUsers_CreateExecutorWithProfile_AndRejectDuplicateEmail', async () => {
    const user = userEvent.setup()
    await loginAsAdmin(user)
    await user.click(screen.getByRole('button', { name: 'Tạo tài khoản' }))
    const dialog = await screen.findByRole('dialog', { name: 'Tạo tài khoản' })
    await user.type(within(dialog).getByLabelText(/Họ và tên/), 'Thi Hành Mới')
    await user.type(within(dialog).getByLabelText(/^Email/), 'owner@example.com')
    await user.click(within(dialog).getByRole('button', { name: 'Tạo tài khoản' }))
    expect(await within(dialog).findByText('Email này đã được sử dụng.')).toBeInTheDocument()

    await user.clear(within(dialog).getByLabelText(/^Email/))
    await user.type(within(dialog).getByLabelText(/^Email/), 'executor9@example.com')
    await user.type(within(dialog).getByLabelText(/Tổ chức/), 'Văn phòng A')
    await user.click(within(dialog).getByRole('button', { name: 'Tạo tài khoản' }))

    expect(await screen.findByText(/Đã tạo tài khoản executor9@example.com/)).toBeInTheDocument()
    expect(findUser('executor9@example.com')).toMatchObject({ roles: ['Executor'], professional: { maxActiveCases: 5, organization: 'Văn phòng A' } })
  })

  it('adminUserDetail_LockAndUnlock', async () => {
    const user = userEvent.setup()
    await openUser(user, 'executor@example.com')

    await user.click(screen.getByRole('button', { name: 'Khóa tài khoản' }))
    let dialog = await screen.findByRole('dialog', { name: 'Khóa tài khoản' })
    await user.click(within(dialog).getByRole('button', { name: 'Khóa' }))
    expect(within(dialog).getByText('Vui lòng nhập lý do khóa tài khoản.')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Lý do khóa'), 'Đăng nhập bất thường')
    await user.click(within(dialog).getByRole('button', { name: 'Khóa' }))
    expect(await screen.findByText('Đã khóa tài khoản.')).toBeInTheDocument()
    expect(findUser('executor@example.com').status).toBe('Locked')

    await user.click(await screen.findByRole('button', { name: 'Mở khóa' }))
    dialog = await screen.findByRole('dialog', { name: 'Mở khóa tài khoản' })
    await user.click(within(dialog).getByRole('button', { name: 'Mở khóa' }))
    expect(await screen.findByText('Đã mở khóa tài khoản.')).toBeInTheDocument()
    expect(findUser('executor@example.com').status).toBe('Active')
  })

  it('adminUserDetail_UpdateRolesAndProfessionalProfile', async () => {
    const user = userEvent.setup()
    await openUser(user, 'minhanh@example.com')
    expect(screen.queryByRole('form', { name: 'Hồ sơ chuyên môn' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Gán vai trò' }))
    const dialog = await screen.findByRole('dialog', { name: 'Gán vai trò' })
    await user.click(within(dialog).getByLabelText('Người thẩm định pháp lý'))
    await user.click(within(dialog).getByRole('button', { name: 'Lưu vai trò' }))
    expect(await screen.findByText('Đã cập nhật vai trò.')).toBeInTheDocument()

    const form = await screen.findByRole('form', { name: 'Hồ sơ chuyên môn' })
    await user.clear(within(form).getByLabelText('Số hồ sơ nhận tối đa'))
    await user.type(within(form).getByLabelText('Số hồ sơ nhận tối đa'), '12')
    await user.click(within(form).getByRole('button', { name: 'Lưu hồ sơ chuyên môn' }))
    expect(await screen.findByText('Đã lưu hồ sơ chuyên môn.')).toBeInTheDocument()
    expect(findUser('minhanh@example.com').professional.maxActiveCases).toBe(12)
  })

  it('adminUserDetail_Self_CannotLockOrDropAdminRole', async () => {
    const user = userEvent.setup()
    await openUser(user, 'admin@example.com')
    expect(screen.getByRole('button', { name: 'Khóa tài khoản' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Gán vai trò' }))
    const dialog = await screen.findByRole('dialog', { name: 'Gán vai trò' })
    expect(within(dialog).getByLabelText('Quản trị viên')).toBeDisabled()
  })
})
