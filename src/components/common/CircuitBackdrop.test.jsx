import { render } from '@testing-library/react'
import CircuitBackdrop from './CircuitBackdrop'
it.each(['landing', 'business'])('renders an inaccessible decorative SVG layer for %s without text or dashboard data', variant => {
  const { container } = render(<CircuitBackdrop variant={variant} />)
  const layer = container.firstChild
  expect(layer).toHaveAttribute('aria-hidden', 'true')
  expect(layer).toHaveAttribute('data-variant', variant)
  expect(layer.textContent).toBe('')
  expect(container.querySelectorAll('svg')).toHaveLength(2)
  expect(container.querySelectorAll('.dv-circuit-signal').length).toBeLessThanOrEqual(8)
  expect(container.querySelector('button,a,input,img')).toBeNull()
})
