import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../../contexts/authContextInstance'
import { ownerApi } from '../../services/owner'
import { useOwnerResource } from './useOwnerResource'

function Probe({ vaultId }) {
  const resource = useOwnerResource('asset', vaultId, 'asset')
  return <p>{resource.loading ? 'loading' : resource.error ? 'error' : resource.data.name}</p>
}
const tree = (ownerId, vaultId) => <AuthContext.Provider value={{ user: { userId: ownerId } }}><Probe vaultId={vaultId} /></AuthContext.Provider>
afterEach(() => vi.restoreAllMocks())

describe('Owner response isolation', () => {
  it('discards a delayed response after the authenticated owner changes', async () => {
    const calls = []
    vi.spyOn(ownerApi, 'asset').mockImplementation((_v, _a, signal) => new Promise(resolve => calls.push({ resolve, signal })))
    const view = render(tree(1, 'old'))
    view.rerender(tree(6, 'new'))
    expect(calls[0].signal.aborted).toBe(true)
    await act(async () => calls[1].resolve({ name: 'New owner record' }))
    await act(async () => calls[0].resolve({ name: 'Old owner record' }))
    expect(screen.getByText('New owner record')).toBeInTheDocument()
    expect(screen.queryByText('Old owner record')).not.toBeInTheDocument()
  })
  it('hides previous metadata immediately when the resource scope changes', async () => {
    const calls = []
    vi.spyOn(ownerApi, 'asset').mockImplementation((_v, _a, signal) => new Promise(resolve => calls.push({ resolve, signal })))
    const view = render(tree(6, 'first'))
    await act(async () => calls[0].resolve({ name: 'Previous metadata' }))
    expect(screen.getByText('Previous metadata')).toBeInTheDocument()
    view.rerender(tree(6, 'foreign'))
    expect(screen.queryByText('Previous metadata')).not.toBeInTheDocument()
    expect(screen.getByText('loading')).toBeInTheDocument()
    view.unmount()
    expect(calls[1].signal.aborted).toBe(true)
    await act(async () => calls[1].resolve({ name: 'Discarded after unmount' }))
  })
})
