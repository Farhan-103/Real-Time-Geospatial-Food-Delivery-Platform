// Apply account and role restrictions before rendering a nested page.
import { Navigate, Outlet } from 'react-router';
import { useAuth } from '../hooks/useAuth.js';
import { home } from './session.js';

// Keep logged-in users out of public forms and enforce the forced-change exception.
export function RequireRole({ role, guest = false, change = false }) {
  const { user } = useAuth();
  const destination = home(user);
  if (guest)
    return destination === '/login' ? <Outlet /> : <Navigate to={destination} replace />;
  if (destination === '/login') return <Navigate to="/login" replace />;
  if (change)
    return user.mustChangePassword ? <Outlet /> : <Navigate to={destination} replace />;
  if (user.mustChangePassword || user.role !== role)
    return <Navigate to={destination} replace />;
  return <Outlet />;
}
