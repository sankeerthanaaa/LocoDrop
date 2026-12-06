import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { getMe } from '../api/auth'
import LoadingSpinner from '../components/common/LoadingSpinner'

const AuthContext = createContext(null)
const VALID_ROLES = ['sender', 'agent', 'admin']

export const ROLE_HOME = {
  sender: '/sender/dashboard',
  agent:  '/agent/dashboard',
  admin:  '/admin/dashboard',
}

export const getRoleHome = (role) => ROLE_HOME[role] || '/login'

const normalizeUser = (raw) => {
  if (!raw || typeof raw !== 'object') return null
  return {
    id: raw.id || raw._id,
    name: raw.name,
    email: raw.email,
    role: raw.role,
    phone: raw.phone || '',
  }
}

const isTokenExpired = (jwtToken) => {
  if (typeof jwtToken !== 'string') return true
  const parts = jwtToken.split('.')
  if (parts.length !== 3) return true

  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    const payload = JSON.parse(atob(padded))
    if (typeof payload.exp === 'number' && Date.now() >= payload.exp * 1000) {
      return true
    }
    return false
  } catch {
    return true
  }
}

const clearStoredAuth = () => {
  localStorage.removeItem('dx_token')
  localStorage.removeItem('dx_user')
}

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null)
  const [token, setToken] = useState(() => localStorage.getItem('dx_token') || null)
  const [loading, setLoading] = useState(true)

  const logout = useCallback(() => {
    setUser(null)
    setToken(null)
    clearStoredAuth()
  }, [])

  const login = useCallback((userData, jwt) => {
    const normalized = normalizeUser(userData)
    setUser(normalized)
    setToken(jwt)
    localStorage.setItem('dx_token', jwt)
    localStorage.setItem('dx_user', JSON.stringify(normalized))
  }, [])

  useEffect(() => {
    let active = true

    const restoreSession = async () => {
      const storedToken = localStorage.getItem('dx_token')
      const storedUserRaw = localStorage.getItem('dx_user')

      if (!storedToken || isTokenExpired(storedToken)) {
        if (active) {
          logout()
          setLoading(false)
        }
        return
      }

      let cachedUser = null
      if (storedUserRaw) {
        try {
          const parsed = normalizeUser(JSON.parse(storedUserRaw))
          if (parsed?.id && VALID_ROLES.includes(parsed.role)) {
            cachedUser = parsed
          }
        } catch {
          cachedUser = null
        }
      }

      try {
        const res = await getMe()
        if (!active) return
        const freshUser = normalizeUser(res.data)
        if (!freshUser?.id || !VALID_ROLES.includes(freshUser.role)) {
          logout()
        } else {
          setUser(freshUser)
          setToken(storedToken)
          localStorage.setItem('dx_user', JSON.stringify(freshUser))
        }
      } catch (err) {
        if (!active) return
        const status = err.response?.status
        if (status === 401 || status === 403 || status === 404) {
          logout()
        } else if (cachedUser) {
          // Keep verified cached session if backend is temporarily unreachable
          setUser(cachedUser)
          setToken(storedToken)
        } else {
          logout()
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    restoreSession()
    return () => {
      active = false
    }
  }, [logout])

  useEffect(() => {
    const handleUnauthorized = () => logout()

    const handleStorageSync = (e) => {
      if (e.key && e.key !== 'dx_token' && e.key !== 'dx_user') return
      const nextToken = localStorage.getItem('dx_token')
      const nextUserRaw = localStorage.getItem('dx_user')

      if (!nextToken || isTokenExpired(nextToken)) {
        setUser(null)
        setToken(null)
        return
      }

      try {
        const nextUser = nextUserRaw ? normalizeUser(JSON.parse(nextUserRaw)) : null
        if (nextUser?.id && VALID_ROLES.includes(nextUser.role)) {
          setToken(nextToken)
          setUser(nextUser)
        } else {
          logout()
        }
      } catch {
        logout()
      }
    }

    window.addEventListener('auth:unauthorized', handleUnauthorized)
    window.addEventListener('storage', handleStorageSync)
    return () => {
      window.removeEventListener('auth:unauthorized', handleUnauthorized)
      window.removeEventListener('storage', handleStorageSync)
    }
  }, [logout])

  return (
    <AuthContext.Provider value={{ user, token, loading, login, logout }}>
      {loading ? (
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <LoadingSpinner text="Restoring session..." />
        </div>
      ) : (
        children
      )}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
