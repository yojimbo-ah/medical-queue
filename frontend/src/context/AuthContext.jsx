import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

import {
  apiRequest,
  clearTokens,
  configureAuthHandlers,
  getAccessToken,
  storeTokens,
} from '../api/client.js'

const AuthContext = createContext(null)

function readRole(accessToken) {
  if (!accessToken) return null
  try {
    const payload = accessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(window.atob(payload)).role || null
  } catch {
    return null
  }
}

export function AuthProvider({ children }) {
  const [accessToken, setAccessToken] = useState(() => getAccessToken())

  const logout = useCallback(() => {
    clearTokens()
    setAccessToken(null)
  }, [])

  useEffect(() => {
    configureAuthHandlers({
      onTokenRefreshed: setAccessToken,
      onAuthExpired: logout,
    })
  }, [logout])

  const login = useCallback(async (username, password) => {
    const tokens = await apiRequest('auth/token/', {
      method: 'POST',
      auth: false,
      body: { username, password },
    })
    storeTokens(tokens)
    setAccessToken(tokens.access)
    return tokens
  }, [])

  const register = useCallback(async (details) => {
    const tokens = await apiRequest('auth/register/', {
      method: 'POST',
      auth: false,
      body: details,
    })
    storeTokens(tokens)
    setAccessToken(tokens.access)
    return tokens
  }, [])

  const value = useMemo(
    () => ({ accessToken, role: readRole(accessToken), login, register, logout }),
    [accessToken, login, register, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
