import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuth, ROLE_HOME, getRoleHome } from './context/AuthContext'
import ProtectedRoute from './components/common/ProtectedRoute'
import LoadingSpinner from './components/common/LoadingSpinner'
import Navbar from './components/layout/Navbar'

import Login from './pages/auth/Login'
import Register from './pages/auth/Register'
import SenderDashboard from './pages/sender/SenderDashboard'
import PostOrder from './pages/sender/PostOrder'
import OrderDetail from './pages/sender/OrderDetail'
import AgentDashboard from './pages/agent/AgentDashboard'
import ActiveDelivery from './pages/agent/ActiveDelivery'
import AgentProfileView from './pages/agent/AgentProfileView'
import AdminDashboard from './pages/admin/AdminDashboard'
import AgentsList from './pages/admin/AgentsList'

const RoleRedirect = () => {
  const { user, token, loading } = useAuth()
  if (loading) return <LoadingSpinner />
  if (!user || !token) return <Navigate to="/login" replace />
  return <Navigate to={getRoleHome(user.role)} replace />
}

const PublicOnlyRoute = ({ children }) => {
  const { user, token, loading } = useAuth()
  if (loading) return <LoadingSpinner />
  if (user && token && ROLE_HOME[user.role]) {
    return <Navigate to={ROLE_HOME[user.role]} replace />
  }
  return children
}

const AppLayout = ({ children }) => (
  <div className="app-shell">
    <Navbar />
    <div className="app-main">{children}</div>
  </div>
)

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/"         element={<RoleRedirect />} />
        <Route path="/login"    element={<PublicOnlyRoute><Login /></PublicOnlyRoute>} />
        <Route path="/register" element={<PublicOnlyRoute><Register /></PublicOnlyRoute>} />

        {/* SENDER */}
        <Route element={<ProtectedRoute roles={['sender']} />}>
          <Route path="/sender/dashboard"  element={<AppLayout><SenderDashboard /></AppLayout>} />
          <Route path="/sender/post"       element={<AppLayout><PostOrder /></AppLayout>} />
          <Route path="/sender/orders/:id" element={<AppLayout><OrderDetail /></AppLayout>} />
        </Route>

        {/* AGENT */}
        <Route element={<ProtectedRoute roles={['agent']} />}>
          <Route path="/agent/dashboard" element={<AppLayout><AgentDashboard /></AppLayout>} />
          <Route path="/agent/active"    element={<AppLayout><ActiveDelivery /></AppLayout>} />
          <Route path="/agent/profile"   element={<AppLayout><AgentProfileView /></AppLayout>} />
        </Route>

        {/* ADMIN */}
        <Route element={<ProtectedRoute roles={['admin']} />}>
          <Route path="/admin/dashboard"  element={<AppLayout><AdminDashboard /></AppLayout>} />
          <Route path="/admin/agents"     element={<AppLayout><AgentsList /></AppLayout>} />
          <Route path="/admin/agents/:id" element={<AppLayout><AgentProfileView /></AppLayout>} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
