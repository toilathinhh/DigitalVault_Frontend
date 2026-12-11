import { StrictMode } from 'react'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import SeasonalEffectProvider from './SeasonalEffectProvider'
import SeasonalToggle from '../components/common/SeasonalToggle'
import SeasonalEffectBoundary from '../components/common/SeasonalEffectBoundary'
import SeasonalDecoration from '../components/common/SeasonalDecoration'

const KEY = 'aeterna.christmas.enabled'
function mount(path = '/', withDecoration = true) { return render(<StrictMode><MemoryRouter initialEntries={[path]}><SeasonalEffectProvider><p>Business content</p><SeasonalToggle />{withDecoration && <SeasonalDecoration />}</SeasonalEffectProvider></MemoryRouter></StrictMode>) }
let listener, media
beforeEach(() => {
  localStorage.removeItem(KEY)
  listener = null
  media = { matches: false, addEventListener: vi.fn((_, fn) => { listener = fn }), removeEventListener: vi.fn() }
  vi.stubGlobal('matchMedia', vi.fn(() => media))
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

const control = () => screen.getByRole('combobox', { name: /Hiệu ứng Giáng sinh/ })

it.each(['/owner/assets', '/admin/dashboard', '/executor/pending', '/verifier/pending', '/beneficiary/assets', '/payment/vnpay-return'])('never overlays %s without a decoration slot', path => {
  localStorage.setItem(KEY, 'full')
  const { container } = mount(path, false)
  expect(container.querySelector('.av-christmas')).toBeNull()
})

it('renders the old particle effect only in a decoration slot and persists each level', () => {
  const { container, unmount } = mount()
  expect(control()).toHaveValue('off')
  expect(container.querySelector('.av-christmas')).toBeNull()
  for (const [level, count] of [['light', 24], ['festive', 40], ['full', 56]]) {
    fireEvent.change(control(), { target: { value: level } })
    expect(control()).toHaveValue(level)
    expect(localStorage.getItem(KEY)).toBe(level)
    expect(container.querySelectorAll('.av-snowflake')).toHaveLength(count)
    expect(container.querySelector('.av-christmas')).toHaveAttribute('aria-hidden', 'true')
  }
  fireEvent.change(control(), { target: { value: 'off' } })
  expect(container.querySelector('.av-christmas')).toBeNull()
  expect(localStorage.getItem(KEY)).toBe('off')
  unmount()
  expect(media.removeEventListener).toHaveBeenCalled()
})

it.each([['true', 'festive'], ['false', 'off'], ['full', 'full'], ['invalid', 'off']])('restores %s as %s', (stored, level) => {
  localStorage.setItem(KEY, stored)
  mount()
  expect(control()).toHaveValue(level)
})

it('restores preference and respects reduced motion live without changing preference', () => {
  localStorage.setItem(KEY, 'true')
  media.matches = true
  const { container } = mount()
  expect(control()).toHaveValue('festive')
  expect(container.querySelector('.av-christmas')).toBeNull()
  act(() => { media.matches = false; listener({ matches: false }) })
  expect(container.querySelector('.av-christmas')).toBeInTheDocument()
  act(() => { media.matches = true; listener({ matches: true }) })
  expect(container.querySelector('.av-christmas')).toBeNull()
  expect(localStorage.getItem(KEY)).toBe('true')
})

it('keeps application usable when localStorage access is denied', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied') })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied') })
  mount()
  fireEvent.change(control(), { target: { value: 'full' } })
  expect(control()).toHaveValue('full')
  expect(screen.getByText('Business content')).toBeInTheDocument()
})

it('isolates effect crashes from the business subtree', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  function BrokenEffect() { throw new Error('effect failure') }
  render(<><p>Business survives</p><SeasonalEffectBoundary><BrokenEffect /></SeasonalEffectBoundary></>)
  expect(screen.getByText('Business survives')).toBeInTheDocument()
})

it('supports legacy media-query listeners without crashing the application root', () => {
  const legacy = { matches: false, addListener: vi.fn(), removeListener: vi.fn() }
  vi.stubGlobal('matchMedia', vi.fn(() => legacy))
  const { unmount } = mount()
  expect(screen.getByText('Business content')).toBeInTheDocument()
  expect(legacy.addListener).toHaveBeenCalled()
  unmount()
  expect(legacy.removeListener).toHaveBeenCalled()
})
