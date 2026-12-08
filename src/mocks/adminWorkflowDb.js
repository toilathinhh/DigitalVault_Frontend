// Synthetic Admin-only fixtures. No production data, credentials or secret payloads.
let state
export function resetAdminWorkflowDb() { state = null }
export function adminWorkflowDb() {
  if (!state) {
    const statuses = ['Draft', 'Pending_Legal', 'Approved', 'Additional_Info', 'Pending_Executor', 'In_Progress', 'Completed', 'Rejected', 'Declined', 'Cancelled']
    const now = '2026-12-08T02:00:00Z'
    const policies = {
      encryption: { activeKekVersion: 1, keyRotationDays: 90, enforceAtRestEncryption: true },
      backup: { enabled: true, schedule: '0 2 * * *', retentionDays: 30, destinationRegion: 'ap-southeast-1', lastRecordedBackupAt: null },
      life: { defaultFrequencyDays: 90, defaultGracePeriodDays: 30, reminderBeforeDays: 7, executorAcceptSlaDays: 7, coolingOffHours: 48 },
    }
    state = {
      policies,
      settings: [
        { key: 'handover.coolingOffHours', value: '48', updatedAt: now, updatedBy: 5 },
        { key: 'handover.executorAcceptSlaDays', value: '7', updatedAt: now, updatedBy: 5 },
        { key: 'handover.executorMaxActiveCases', value: '10', updatedAt: now, updatedBy: 5 },
        { key: 'handover.legalMaxActiveCases', value: '10', updatedAt: now, updatedBy: 5 },
        ...Object.entries({ encryption: 'encryption.policy', backup: 'backup.policy', life: 'deadManSwitch.defaults' }).map(([group, key]) => ({ key, value: JSON.stringify(policies[group]), updatedAt: now, updatedBy: 5 })),
      ],
      cases: Array.from({ length: 23 }, (_, index) => ({
        caseId: 101 + index, caseNumber: `HS-2026-${String(101 + index).padStart(4, '0')}`,
        vaultId: index + 1, vaultName: index === 0 ? 'Di sản gia đình' : `Kho di sản ${index + 1}`,
        vaultDescription: 'Hồ sơ mô phỏng phục vụ kiểm tra giao diện.', ownerId: 1, ownerName: 'Nguyễn Văn Chủ',
        executorId: 2, executorName: 'Trần Thi Hành', requestType: 'ExecutorReport', status: statuses[index % statuses.length],
        initiatedAt: new Date(Date.parse(now) - index * 86400000).toISOString(), executorAcceptDeadline: null,
        submittedAt: index % 10 === 1 ? now : null, releasedAt: null, completedAt: index % 10 === 6 ? now : null,
        declinedAt: null, declineReason: null, cancelledAt: index % 10 === 9 ? now : null,
        cancelReason: index % 10 === 9 ? 'Hồ sơ được hủy trên dữ liệu mô phỏng.' : null,
        version: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`, vaultHandoverInstructions: null,
        assets: [{ assetId: 1, assetName: 'Tài liệu gia đình', assetType: 'Document', description: null, status: 'Active', handoverInstructions: null,
          beneficiaries: [{ assignmentId: 1, beneficiaryId: 4, beneficiaryName: 'Phạm Thụ Hưởng', allocation: 100, status: 'Pending', receivedAt: null }] }],
        documents: [{ documentId: 1, caseId: 101 + index, documentType: 'DeathCertificate', status: 'Uploaded', fileName: 'giay-to-mau.pdf', contentType: 'application/pdf', sizeBytes: 24800, createdAt: now }],
        reviews: index % 10 === 1 ? [{ verificationId: 1, round: 1, status: 'Pending', assignmentMethod: 'SystemRandom', submittedAt: now, reviewedAt: null, comment: null }] : [],
        timeline: [{ historyId: 1, fromStatus: null, toStatus: statuses[index % statuses.length], action: 'OpenCollectingEvidence', actorRole: 'System', occurredAt: now, reason: null }],
      })),
    }
  }
  return state
}
