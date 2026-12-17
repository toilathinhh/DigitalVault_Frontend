import { lazy, Suspense, useState } from 'react'
import { Link, Outlet, useLocation, useMatch, useNavigate } from 'react-router-dom'
import { Archive, LockKeyhole } from 'lucide-react'
import { OwnerContext } from '../../contexts/ownerContext'
import { useOwnerResource } from '../../hooks/owner/useOwnerResource'
import { USE_MOCK } from '../../utils/env'
import { useAuth } from '../../hooks/useAuth'
import OwnerAsyncState from './OwnerAsyncState'
import { ownerStatusLabel } from '../../pages/owner/labels'
import '../../styles/owner/owner.css'

const OwnerDemoPanel = import.meta.env.VITE_USE_MOCK !== 'false'
  ? lazy(() => import('./OwnerDemoPanel'))
  : null

export default function OwnerWorkspace() {
  const [vaultPage, setVaultPage] = useState(1)
  const vaults = useOwnerResource('vaults', { page: vaultPage, pageSize: 20 })
  const location = useLocation(), navigate = useNavigate()
  const match = useMatch('/owner/assets/vaults/:vaultId/*')
  const params = new URLSearchParams(location.search)
  const ownerId = useAuth().user?.userId
  const urlId = match?.params.vaultId || params.get('vaultId') || null
  const [selection, setSelection] = useState({ ownerId, urlId, id: urlId })
  // Remember selection only in this mounted Owner workspace, never in browser storage.
  if (selection.ownerId !== ownerId || selection.urlId !== urlId) {
    setSelection({ ownerId, urlId, id: urlId || (selection.ownerId === ownerId ? selection.id : null) })
  }
  const remembered = selection.ownerId === ownerId ? selection.id : null
  const vaultId = urlId || remembered || vaults.data?.items[0]?.id || null
  const selectedVault = useOwnerResource('vault', vaultId)
  const vault = selectedVault.data
  if (!urlId && selection.id && selectedVault.error?.status === 404) setSelection({ ownerId, urlId, id: null })
  const realInvitationHub = !USE_MOCK && location.pathname === '/owner/executor'
  const independent = !/^\/owner\/(assets|beneficiaries)(\/|$)/.test(location.pathname)
  const chooseVault = (id) => {
    setSelection({ ownerId, urlId, id })
    const next = new URLSearchParams(location.search)
    next.set('vaultId', id)
    next.delete('assetId'); next.delete('page')
    navigate(`${location.pathname}?${next}`)
  }
  const reloadVaults = () => { vaults.reload(); selectedVault.reload() }
  return <OwnerContext.Provider value={{ vaults, vaultId, vault, vaultResource: selectedVault, reloadVaults }}>
    <div className="own-workspace">
      <div className="own-workspace-top"><span><LockKeyhole size={14} /> Không gian chủ sở hữu</span>{USE_MOCK && <span className="own-mock">DỮ LIỆU MÔ PHỎNG · KHÔNG CÓ MÃ HÓA THẬT</span>}</div>
      {!realInvitationHub && <OwnerAsyncState resource={vaults}>
        <div className="own-vault-context"><Archive size={22} /><div><label htmlFor="owner-vault">Kho đang quản lý</label><select id="owner-vault" value={vaultId || ''} onChange={e => chooseVault(e.target.value)} disabled={Boolean(match?.params.vaultId)}>{!vaults.data?.items.length && !vault && <option value="">Chưa có kho</option>}{vault && !vaults.data?.items.some(v => v.id === vault.id) && <option value={vault.id}>{vault.name}</option>}{vaults.data?.items.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}</select></div>{vault && <span className="own-status">{ownerStatusLabel(vault.status)}</span>}<Link className="own-text-link" to="/owner/assets/vaults">Quản lý kho →</Link></div>
        {(vaults.data?.totalCount > 20 || vaultPage > 1) && <div className="own-pagination"><span>Danh sách kho · Trang {vaultPage}</span><div><button className="own-btn secondary" disabled={vaultPage <= 1} onClick={() => setVaultPage(n => n - 1)}>Kho trước</button><button className="own-btn secondary" disabled={vaultPage * 20 >= (vaults.data?.totalCount || 0)} onClick={() => setVaultPage(n => n + 1)}>Kho tiếp theo</button></div></div>}
      </OwnerAsyncState>}
      {(independent || (!vaults.loading && !vaults.error)) && <Outlet key={`${ownerId}:${independent ? '' : vaultId}:${location.pathname}:${params.get('assetId') || ''}`} />}
      {OwnerDemoPanel && <Suspense fallback={null}><OwnerDemoPanel /></Suspense>}
    </div>
  </OwnerContext.Provider>
}
