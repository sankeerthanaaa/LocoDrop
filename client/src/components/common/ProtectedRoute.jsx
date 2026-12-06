import { Navigate, Outlet } from 'react-router-dom'
import { useAuth, getRoleHome } from '../../context/AuthContext'
import LoadingSpinner from './LoadingSpinner'

const ProtectedRoute = ({ roles }) => {
  const { user, token, loading } = useAuth()

  if (loading) {
    return <LoadingSpinner />
  }

  if (!user || !token) {
    return <Navigate to="/login" replace />
  }

  if (roles && !roles.includes(user.role)) {
    return <Navigate to={getRoleHome(user.role)} replace />
  }

  return <Outlet />
}

export default ProtectedRoute
