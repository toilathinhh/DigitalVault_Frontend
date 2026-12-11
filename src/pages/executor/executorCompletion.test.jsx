import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import * as auth from '../../callapi/authApi'
import { DEMO_PASSWORD } from '../../mocks/db'
import { executorDb } from '../../mocks/executorDb'
import { server } from '../../mocks/server'
import { renderApp } from '../../test/renderApp'
import { saveTokens } from '../../utils/tokenStorage'

const completionPath = '*/api/v1/executor/cases/506/complete'
const actionName = 'Hoàn tất bàn giao'
const caseHeading = 'Hồ sơ HS-2026-006'

async function login(email = 'executor@example.com') {
  const { tokens, challenge } = await auth.login(email, DEMO_PASSWORD)
  saveTokens(tokens || await auth.verifyTwoFactor(challenge.challengeId, '123456'))
}

async function openCompletion() {
  const user = userEvent.setup()
  renderApp('/executor/cases/506')
  await user.click(await screen.findByRole('button', { name: actionName, exact: true }))
  const dialog = await screen.findByRole('dialog')
  return { user, dialog, submit: within(dialog).getByRole('button', { name: actionName, exact: true }) }
}

it('sends one completion request and waits for the confirmed server state before refreshing', async () => {
  await login()
  let calls = 0
  server.use(http.post(completionPath, async () => {
    calls++
    await delay(200)
    const data = executorDb().cases.find(row => row.caseId === 506)
    data.status = 'Completed'
    data.completedAt = new Date().toISOString()
    return HttpResponse.json({ caseId: 506, status: data.status, completedAt: data.completedAt })
  }))
  const { user, submit, dialog } = await openCompletion()
  await user.dblClick(submit)
  expect(within(dialog).getByRole('button', { name: /Đang xử lý/ })).toBeDisabled()
  expect(screen.queryByText('Đã hoàn tất bàn giao.')).not.toBeInTheDocument()
  expect(await screen.findByText('Đã hoàn tất bàn giao.')).toBeInTheDocument()
  await waitFor(() => expect(screen.getByText('Hoàn tất', { selector: '.av-badge span' })).toBeInTheDocument())
  expect(screen.queryByRole('button', { name: actionName })).not.toBeInTheDocument()
  expect(calls).toBe(1)
})

it.each([401, 403, 409])('shows status %s without showing a completion success message', async status => {
  await login()
  server.use(http.post(completionPath, () => HttpResponse.json({ status }, { status })))
  const { user, dialog, submit } = await openCompletion()
  await user.click(submit)
  expect(await within(dialog).findByRole('alert')).toHaveTextContent(
    status === 401 ? /Phiên đăng nhập/ : status === 403 ? /không có quyền/ : /trạng thái|thay đổi/,
  )
  expect(screen.queryByText('Đã hoàn tất bàn giao.')).not.toBeInTheDocument()
})

it('leaves the action unavailable unless assigned to the current vault', async () => {
  await login()
  executorDb().assignments = executorDb().assignments.filter(row => row.vaultId !== 19)
  renderApp('/executor/cases/506')
  await screen.findByRole('heading', { name: caseHeading })
  expect(await screen.findByText('Bạn chưa có phân công đang hiệu lực cho kho này.')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: actionName })).not.toBeInTheDocument()
})

it.each(['Approved', 'Completed'])('does not show the action for a %s case', async status => {
  await login()
  executorDb().cases.find(row => row.caseId === 506).status = status
  renderApp('/executor/cases/506')
  await screen.findByRole('heading', { name: caseHeading })
  expect(screen.queryByRole('button', { name: actionName })).not.toBeInTheDocument()
})

it.each(['owner', 'verifier', 'beneficiary', 'admin'])('keeps the action out of the %s portal', async role => {
  await login(`${role}@example.com`)
  renderApp('/executor/cases/506')
  await screen.findByRole('heading', { name: /không (có quyền|đủ quyền)/i })
  expect(screen.queryByRole('button', { name: actionName })).not.toBeInTheDocument()
})

it.each([null, { caseId: 999, status: 'Completed' }, { caseId: 506, status: 'In_Progress' }])('does not claim completion for a malformed or mismatched success response: %j', async result => {
  await login()
  let calls = 0
  server.use(http.post(completionPath, () => { calls++; return HttpResponse.json(result) }))
  const { user, dialog, submit } = await openCompletion()
  await user.click(submit)
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('Máy chủ chưa xác nhận hoàn tất hồ sơ')
  expect(screen.queryByText('Đã hoàn tất bàn giao.')).not.toBeInTheDocument()
  expect(executorDb().cases.find(row => row.caseId === 506).status).toBe('In_Progress')
  expect(calls).toBe(1)
})

it('keeps a failed completion retry explicit after a network failure and never marks mock state complete', async () => {
  await login()
  let calls = 0
  server.use(http.post(completionPath, () => { calls++; return HttpResponse.error() }))
  const { user, dialog, submit } = await openCompletion()
  await user.dblClick(submit)
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('Không kết nối được máy chủ')
  expect(screen.queryByText('Đã hoàn tất bàn giao.')).not.toBeInTheDocument()
  expect(executorDb().cases.find(row => row.caseId === 506).status).toBe('In_Progress')
  expect(calls).toBe(1)
})

it('rechecks server state before another submission when completion committed but its response was lost', async () => {
  await login()
  let writes = 0, reads = 0, releaseRead
  const waitForRead = new Promise(resolve => { releaseRead = resolve })
  server.use(
    http.get('*/api/v1/executor/cases/506', async () => {
      if (++reads > 1) await waitForRead
      return HttpResponse.json(executorDb().cases.find(row => row.caseId === 506))
    }),
    http.post(completionPath, () => {
      writes++
      executorDb().cases.find(row => row.caseId === 506).status = 'Completed'
      return HttpResponse.error()
    }),
  )
  const { user, dialog, submit } = await openCompletion()
  await user.click(submit)
  await waitFor(() => expect(reads).toBeGreaterThan(1))
  try {
    await waitFor(() => expect(within(dialog).getByRole('status')).toHaveTextContent('Đang kiểm tra lại hồ sơ'))
    expect(submit).toBeDisabled()
    await user.click(submit)
    expect(writes).toBe(1)
  } finally {
    releaseRead()
  }
  expect(await screen.findByText('Hoàn tất', { selector: '.av-badge span' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: actionName, exact: true })).not.toBeInTheDocument()
  expect(screen.queryByText('Đã hoàn tất bàn giao.')).not.toBeInTheDocument()
  expect(writes).toBe(1)
})
