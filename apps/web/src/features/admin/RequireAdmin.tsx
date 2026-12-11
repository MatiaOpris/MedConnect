import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../auth/context/AuthContext';

export function RequireAdmin() {
  const { user, isRestoring } = useAuth();
  if (isRestoring) return <p role="status">Se verifică sesiunea…</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin') return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}
