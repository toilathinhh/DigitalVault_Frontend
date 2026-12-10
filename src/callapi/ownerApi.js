import axiosClient, { API_BASE_URL } from './axiosClient'
import { USE_MOCK } from '../utils/env'
import { getAccessToken } from '../utils/tokenStorage'
import { assertRemoteOwnerSession, createDeployedOwnerApi, ownerApiBase } from './ownerRemoteApi'

const baseURL = ownerApiBase(API_BASE_URL)
async function request(method, url, data, options = {}) {
  if (!USE_MOCK) assertRemoteOwnerSession(getAccessToken())
  // Axios merges plain objects and drops some valid dictionary keys; serialize secrets first.
  const body = data && Object.hasOwn(data, 'secret')
    ? { data: JSON.stringify(data), headers: { ...options.headers, 'Content-Type': 'application/json' } }
    : { data }
  const response = await axiosClient.request({ baseURL, method, url, ...options, ...body })
  return response.data
}

// Both transports use the Backend DTO contract and the same UI projections.
export const ownerApi = createDeployedOwnerApi(request)
export const ownerCapabilities = Object.freeze({ readiness: true, executorManagement: true, instructions: true })
