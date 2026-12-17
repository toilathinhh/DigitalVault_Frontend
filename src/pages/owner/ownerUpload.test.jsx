import { expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { api, prepareOwner, renderApp } from '../../test/ownerLecturer'
it('shows upload progress and aborts an in-flight operation without claiming success', async () => {
  await prepareOwner('draft'); const u = userEvent.setup(); let signal
  const upload = vi.spyOn(api, 'upload').mockImplementationOnce((_v, _a, _file, _type, options) => {
    signal = options.signal; options.onUploadProgress({ loaded: 5, total: 10 })
    return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))))
  }).mockResolvedValueOnce({ id: 'retry-document' })
  renderApp('/owner/assets?tab=documents')
  await u.upload(await screen.findByLabelText('Chọn tài liệu'), new File(['%PDF-1.4\nDemo'], 'demo.pdf', { type: 'application/pdf' }))
  const d = screen.getByRole('dialog'); await u.click(within(d).getByRole('button', { name: 'Tải lên', exact: true }))
  expect(await within(d).findByText(/Đã gửi 50%/)).toBeInTheDocument()
  await u.click(within(d).getByRole('button', { name: 'Dừng gửi' })); expect(signal.aborted).toBe(true)
  expect(await within(d).findByText(/Đã dừng yêu cầu/)).toBeInTheDocument()
  expect(screen.queryByText('Tài liệu đã được hệ thống ghi nhận.')).not.toBeInTheDocument()
  await u.click(within(d).getByRole('button', { name: 'Tải lên', exact: true }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(upload).toHaveBeenCalledTimes(2)
  expect(upload.mock.calls[1][4].signal).not.toBe(signal)
  expect(await screen.findByText('Tài liệu đã được hệ thống ghi nhận.')).toBeInTheDocument()
})
