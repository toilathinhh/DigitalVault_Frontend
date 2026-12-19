import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import OwnerTypedSecretFields from './OwnerTypedSecretFields'
import { secretFromFields } from '../../utils/owner/secret'
function Form() {
  const [fields, setFields] = useState([{ id: 'preset', source: 'preset', key: 'email', value: 'synthetic@example.com' }])
  return <><OwnerTypedSecretFields category="EmailAccount" fields={fields} onChange={setFields} /><button onClick={() => secretFromFields(fields)}>Rà soát</button></>
}
it('keeps a custom key editable when typing crosses a preset key without losing either row', async () => {
  const user = userEvent.setup(); render(<Form />)
  await user.click(screen.getByRole('button', { name: 'Thêm trường bí mật' }))
  const custom = screen.getByLabelText('Tên trường bí mật 1')
  await user.type(custom, 'emailBackup')
  expect(custom).toHaveValue('emailBackup')
  expect(custom).toBeInTheDocument()
  expect(screen.getByLabelText('Địa chỉ email')).toHaveValue('synthetic@example.com')
  await user.clear(custom); await user.type(custom, 'email')
  expect(screen.getByLabelText('Tên trường bí mật 1')).toHaveValue('email')
  await user.type(custom, 'Backup')
  expect(custom).toHaveValue('emailBackup')
})

it('shows and hides one secret value with its own eye button', async () => {
  const user = userEvent.setup(); render(<Form />)
  const email = screen.getByLabelText('Địa chỉ email')
  await user.click(screen.getByRole('button', { name: 'Thêm trường bí mật' }))
  const custom = screen.getByLabelText('Giá trị bí mật 1')
  expect(email).toHaveAttribute('type', 'password')
  await user.click(screen.getByRole('button', { name: 'Hiện Địa chỉ email' }))
  expect(email).toHaveAttribute('type', 'text')
  expect(custom).toHaveAttribute('type', 'password')
  await user.click(screen.getByRole('button', { name: 'Ẩn Địa chỉ email' }))
  expect(email).toHaveAttribute('type', 'password')
})
