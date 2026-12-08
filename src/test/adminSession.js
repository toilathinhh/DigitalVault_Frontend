import { db } from '../mocks/db'
import { issueMockTokens } from '../mocks/sessions'
import { saveTokens } from '../utils/tokenStorage'
import { renderApp } from './renderApp'

export function renderAdmin(path, email = 'admin@example.com') {
  saveTokens(issueMockTokens(db().users.find(u => u.email === email)))
  return renderApp(path)
}
