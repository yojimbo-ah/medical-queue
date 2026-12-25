const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api').replace(
  /\/$/,
  '',
)
const ACCESS_TOKEN_KEY = 'medqueue.access'
const REFRESH_TOKEN_KEY = 'medqueue.refresh'

let authHandlers = {
  onTokenRefreshed: () => {},
  onAuthExpired: () => {},
}

export class ApiError extends Error {
  constructor(message, statusCode, data) {
    super(message)
    this.name = 'ApiError'
    this.statusCode = statusCode
    this.data = data
  }
}

export function configureAuthHandlers(handlers) {
  authHandlers = { ...authHandlers, ...handlers }
}

export function storeTokens(tokens) {
  localStorage.setItem(ACCESS_TOKEN_KEY, tokens.access)
  if (tokens.refresh) localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refresh)
}

export function getAccessToken() {
  return localStorage.getItem(ACCESS_TOKEN_KEY)
}

export function clearTokens() {
  localStorage.removeItem(ACCESS_TOKEN_KEY)
  localStorage.removeItem(REFRESH_TOKEN_KEY)
}

function getErrorMessage(data) {
  if (typeof data?.detail === 'string') return data.detail
  if (typeof data === 'string' && data) return data
  if (data && typeof data === 'object') {
    return Object.entries(data)
      .map(([field, messages]) => {
        const text = Array.isArray(messages) ? messages.join(' ') : String(messages)
        return field === 'non_field_errors' ? text : `${field}: ${text}`
      })
      .join(' ')
  }
  return 'Une erreur inattendue est survenue.'
}

async function decodeResponse(response) {
  if (response.status === 204) return null
  const contentType = response.headers.get('content-type') || ''
  if (contentType.includes('application/json')) return response.json()
  return response.text()
}

async function send(path, options, accessToken) {
  const headers = new Headers(options.headers || {})
  if (options.body !== undefined && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
  }
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`)

  return fetch(`${API_BASE_URL}/${path.replace(/^\/+/, '')}`, {
    ...options,
    headers,
    body:
      options.body === undefined || options.body instanceof FormData
        ? options.body
        : JSON.stringify(options.body),
  })
}

async function refreshAccessToken() {
  const refresh = localStorage.getItem(REFRESH_TOKEN_KEY)
  if (!refresh) {
    clearTokens()
    authHandlers.onAuthExpired()
    return null
  }

  try {
    const response = await fetch(`${API_BASE_URL}/auth/token/refresh/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh }),
    })
    if (!response.ok) throw new Error('Refresh token expired')
    const tokens = await response.json()
    storeTokens({ access: tokens.access, refresh: tokens.refresh || refresh })
    authHandlers.onTokenRefreshed(tokens.access)
    return tokens.access
  } catch {
    clearTokens()
    authHandlers.onAuthExpired()
    return null
  }
}

export async function apiRequest(path, { auth = true, retry = true, ...options } = {}) {
  let response = await send(path, options, auth ? getAccessToken() : null)
  if (response.status === 401 && auth && retry) {
    const accessToken = await refreshAccessToken()
    if (accessToken) response = await send(path, options, accessToken)
  }
  if (response.status === 401 && auth) {
    clearTokens()
    authHandlers.onAuthExpired()
  }

  const data = await decodeResponse(response)
  if (!response.ok) {
    throw new ApiError(getErrorMessage(data), response.status, data)
  }
  return data
}
