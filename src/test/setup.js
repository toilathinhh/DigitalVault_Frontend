import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, beforeEach } from 'vitest'
import { resetDb } from '../mocks/db'
import { resetExecutorDb } from '../mocks/executorDb'
import { resetPaymentDb } from '../mocks/paymentDb'
import { resetInvitationDb } from '../mocks/invitationDb'
import { installGoogleStub } from './googleStub'
import { server } from '../mocks/server'
import { webcrypto } from 'node:crypto'
import { resetAdminWorkflowDb } from '../mocks/adminWorkflowDb'

// jsdom lacks SubtleCrypto; use the actual platform implementation for mock verifier tests.
if (!crypto.subtle) Object.defineProperty(crypto, 'subtle', { value: webcrypto.subtle, configurable: true })

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
beforeEach(() => {
  resetDb()
  resetAdminWorkflowDb()
  resetExecutorDb()
  resetPaymentDb()
  resetInvitationDb()
  installGoogleStub()
  window.sessionStorage.clear()
})
afterEach(() => {
  cleanup()
  server.resetHandlers()
})
afterAll(() => server.close())
