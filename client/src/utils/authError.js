export const getAuthErrorMessage = (err, mode = 'login') => {
  if (!err) {
    return mode === 'register'
      ? 'Registration failed. Please try again.'
      : 'Sign in failed. Please try again.'
  }

  // Network / timeout / CORS / server unreachable
  if (!err.response) {
    if (err.code === 'ECONNABORTED' || err.message?.toLowerCase().includes('timeout')) {
      return 'Server took too long to respond (it may be waking up). Please try again.'
    }
    return 'Network error: Unable to reach the server. Please check your connection and try again.'
  }

  const { status, data } = err.response
  const code = data?.code

  if (status === 400) {
    if (Array.isArray(data?.errors) && data.errors.length > 0) {
      return data.errors.map((item) => item.message).filter(Boolean).join('. ')
    }
    return data?.message || 'Please check your input and try again.'
  }

  if (status === 404 || code === 'USER_NOT_FOUND') {
    return data?.message || 'No account found with this email address.'
  }

  if (status === 401 || code === 'INVALID_PASSWORD') {
    return data?.message || 'Incorrect password. Please try again.'
  }

  if (status === 403 || code === 'ROLE_INVALID') {
    return data?.message || 'Your account does not have permission to sign in.'
  }

  if (status === 409) {
    return data?.message || 'An account with this email is already registered.'
  }

  if (status === 429) {
    return data?.message || 'Too many attempts. Please wait a few minutes and try again.'
  }

  if (status >= 500) {
    return 'Server error. Please try again in a moment.'
  }

  return data?.message || (mode === 'register' ? 'Registration failed.' : 'Sign in failed.')
}
