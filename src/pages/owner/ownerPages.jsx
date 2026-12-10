import OwnerSecurityPage from './OwnerSecurityPage'
import AssetsPage, { AssetDetailsPage, AssetWizardPage } from './AssetsPage'
import VaultsPage, { VaultDetailsPage } from './VaultsPage'
import OwnerBeneficiariesPage from './OwnerBeneficiariesPage'
import ExecutorAssignmentPage from './ExecutorAssignmentPage'
import ProofOfLifePage from './ProofOfLifePage'
import OwnerDashboardPage from './OwnerDashboardPage'
import { OwnerActivityPage, OwnerHandoversPage, OwnerHandoverDetailsPage, OwnerPlansAuditPage } from './OwnerSupportingPages'

export const ownerPages = {
  dashboard: <OwnerDashboardPage />,
  assets: <AssetsPage />, beneficiaries: <OwnerBeneficiariesPage />, executor: <ExecutorAssignmentPage />,
  'proof-of-life': <ProofOfLifePage />, handovers: <OwnerHandoversPage />, security: <OwnerSecurityPage />,
  'activity-log': <OwnerActivityPage />,
  plans: <OwnerPlansAuditPage />,
}
export const ownerExtraRoutes = [
  { path: 'assets/vaults', element: <VaultsPage /> },
  { path: 'assets/vaults/:vaultId', element: <VaultDetailsPage /> },
  { path: 'assets/vaults/:vaultId/assets/new', element: <AssetWizardPage /> },
  { path: 'assets/vaults/:vaultId/assets/:assetId', element: <AssetDetailsPage /> },
  { path: 'handovers/:caseId', element: <OwnerHandoverDetailsPage /> },
]
