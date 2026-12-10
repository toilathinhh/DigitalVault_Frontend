// MOCK_ONLY: non-sensitive metadata in memory. Never persist business data in auth localStorage.
const vaultId = String
const assetId = String
const now = () => new Date().toISOString()
function seed() {
  return {
    vaults: [
      { id: vaultId(1), ownerId: 1, name: 'Di sản gia đình', description: 'Hồ sơ mẫu để chuẩn bị kế hoạch di sản.', status: 'Draft', version: crypto.randomUUID(), updatedAt: now() },
      { id: vaultId(6), ownerId: 6, name: 'Kho cá nhân', description: '', status: 'Draft', version: crypto.randomUUID(), updatedAt: now() },
      { id: vaultId(9), ownerId: 1, name: 'Kho đang bàn giao', description: 'Hồ sơ mẫu đang được xem xét, không cho phép chỉnh sửa.', status: 'UnderHandover', version: crypto.randomUUID(), updatedAt: now() },
    ],
    assets: [
      { id: assetId(1), vaultId: vaultId(1), name: 'Tài khoản ngân hàng gia đình', category: 'BankAccount', description: 'Liên hệ ngân hàng theo hướng dẫn hồ sơ.', maskedIdentifier: '•••• 4829', hasSecret: false, status: 'Active', version: crypto.randomUUID(), updatedAt: now() },
      { id: assetId(2), vaultId: vaultId(1), name: 'Hồ sơ tài sản gia đình', category: 'Document', description: '', maskedIdentifier: 'Metadata mẫu', hasSecret: false, status: 'Active', version: crypto.randomUUID(), updatedAt: now() },
      { id: assetId(6), vaultId: vaultId(6), name: 'Tài sản cá nhân mẫu', category: 'Other', description: '', maskedIdentifier: 'Chưa có định danh', hasSecret: false, status: 'Active', version: crypto.randomUUID(), updatedAt: now() },
      { id: assetId(9), vaultId: vaultId(9), name: 'Hồ sơ đang bàn giao', category: 'Document', description: '', maskedIdentifier: 'Metadata mẫu', hasSecret: false, status: 'Active', version: crypto.randomUUID(), updatedAt: now() },
    ],
    allocations: [], executors: {}, documents: [], life: {}, secrets: {},
    cases: [{ id: '1', ownerId: 1, vaultId: vaultId(9), vaultName: 'Kho đang bàn giao', status: 'Pending_Legal', createdAt: now(), source: 'ProofOfLifeOverdue' }],
    events: [], accessEvents: [],
  }
}
let state = seed()
export const ownerDb = () => state
export const nextOwnerId = field => String(Math.max(0, ...(state[field] || []).map(row => Number(row.id) || 0)) + 1)
export function resetOwnerDb() { state = seed() }
