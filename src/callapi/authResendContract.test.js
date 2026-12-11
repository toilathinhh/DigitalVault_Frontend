import { describe, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../mocks/server'
import { resendTwoFactor, resendVerification } from './authApi'

describe('Shared Auth resend endpoints from current Swagger — synthetic transport', () => {
  it('resends email verification with only the email field and accepts HTTP 204', async () => {
    let body
    server.use(http.post('*/api/v1/auth/resend-verification', async ({ request }) => { body = await request.json(); return new HttpResponse(null, { status: 204 }) }))
    await resendVerification('synthetic@example.test')
    expect(body).toEqual({ email: 'synthetic@example.test' })
  })
  it('resends a login 2FA challenge with only its challengeId and accepts HTTP 204', async () => {
    let body
    server.use(http.post('*/api/v1/auth/2fa/resend', async ({ request }) => { body = await request.json(); return new HttpResponse(null, { status: 204 }) }))
    await resendTwoFactor('synthetic-challenge')
    expect(body).toEqual({ challengeId: 'synthetic-challenge' })
  })
})
