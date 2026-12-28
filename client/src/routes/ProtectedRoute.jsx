import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { Loader } from '../components/Loader.jsx';

export function ProtectedRoute({ allowedRoles = [] }) {
  const { user, profile, loading } = useAuth();
  if (loading) return <Loader label="Checking your account…" />;
  if (!user) return <Navigate to="/login" replace />;
  if (allowedRoles.length && !allowedRoles.includes(profile?.role)) return <Navigate to="/" replace />;
  return <Outlet />;
}
