import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../useAuth'
import { getSessionRevision } from '../../utils/tokenStorage'

export function useInvitationResource(load, enabled = true) {
  const accountId = useAuth().user?.userId
  const session = getSessionRevision()
  const [revision, setRevision] = useState(0)
  const [data, setData] = useState(null)
  const reload = useCallback(() => setRevision(value => value + 1), [])
  useEffect(() => {
    const controller = new AbortController()
    if (!accountId || !enabled) return undefined
    load(controller.signal).then(
      value => { if (!controller.signal.aborted) setData({ accountId, session, load, revision, data: value }) },
      error => { if (!controller.signal.aborted) setData({ accountId, session, load, revision, error }) },
    )
    return () => controller.abort()
  }, [accountId, session, load, enabled, revision])
  if (!enabled) return { reload, loading: false }
  if (!data || data.accountId !== accountId || data.session !== session || data.load !== load || data.revision !== revision) return { reload, loading: true }
  return { data: data.data, error: data.error, reload }
}
