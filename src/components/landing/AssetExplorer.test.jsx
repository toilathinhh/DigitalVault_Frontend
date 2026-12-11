import { render, screen, fireEvent } from '@testing-library/react'
import AssetExplorer from './AssetExplorer'

it('explores eight asset types and links to the handover process without sample account data', () => {
  render(<AssetExplorer />)
  const choices = screen.getAllByRole('button')
  expect(choices).toHaveLength(8)
  fireEvent.click(screen.getByRole('button', { name: /Ví tài sản số/ }))
  expect(screen.getByRole('button', { name: /Ví tài sản số/ })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('heading', { name: 'Ví tài sản số' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Xem quy trình bàn giao' })).toHaveAttribute('href', '#cach-hoat-dong')
})
