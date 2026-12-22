// Define the public forms, forced password page and role-specific client routes.
import { Basket } from './pages/user/Basket.jsx';
import { Dashboard } from './pages/user/Dashboard.jsx';
import { Search } from './pages/user/Search.jsx';
import { Restaurant } from './pages/user/Restaurant.jsx';
import { Cart } from './pages/user/Cart.jsx';
import { Orders } from './pages/user/Orders.jsx';
import { Tracking } from './pages/user/Tracking.jsx';
import { Navigate, Routes, Route } from 'react-router';
import { RequireRole } from './auth/RequireRole.jsx';
import { AuthProvider } from './auth/AuthProvider.jsx';
import { AccountLayout, Layout, navigation } from './components/Layout.jsx';
import { ToastProvider } from './components/Toast.jsx';
import { Login } from './pages/public/Login.jsx';
import { Register } from './pages/public/Register.jsx';
import { Claim } from './pages/public/Claim.jsx';
import { ChangePassword } from './pages/owner/ChangePassword.jsx';

import { Queue } from './pages/owner/Queue.jsx';

import { Reviews } from './pages/owner/Reviews.jsx';
import { lazy, Suspense } from 'react';
import { Console } from './pages/delivery/Console.jsx';
// Load the six admin tools only when the protected admin route opens.
function loadAdmin() {
  return import('./pages/admin/Admin.jsx');
}
const Admin = lazy(loadAdmin);
// Fetch owner editing tools when their screens are first opened.
function loadMenu() {
  return import('./pages/owner/Menu.jsx');
}
// Keep profile editing out of the public sign-in bundle.
function loadProfile() {
  return import('./pages/owner/Profile.jsx');
}
const Menu = lazy(loadMenu),
  Profile = lazy(loadProfile);
const pages = {
  '/owner/profile': Profile,
  '/owner/menu': Menu,
  '/owner/orders': Queue,
  '/owner/reviews': Reviews,
  '/admin': Admin,
  '/delivery': Console,
};
// Use the same role information for the navigation and its protected routes.
function group([role, links]) {
  if (role === 'user')
    return (
      <Route key={role} element={<RequireRole role="user" />}>
        <Route element={<Layout />}>
          <Route element={<Basket />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/search" element={<Search />} />
            <Route path="/restaurants/:id" element={<Restaurant />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/orders" element={<Orders />} />
            <Route path="/orders/:id" element={<Tracking />} />
          </Route>
        </Route>
      </Route>
    );
  // Match each protected navigation link to its role page.
  function page([path]) {
    const Page = pages[path];
    return (
      <Route
        key={path}
        path={path}
        element={
          <Suspense fallback={<p role="status">Loading…</p>}>
            <Page />
          </Suspense>
        }
      />
    );
  }
  return (
    <Route key={role} element={<RequireRole role={role} />}>
      <Route element={<Layout />}>{links.map(page)}</Route>
    </Route>
  );
}
// Mount shared providers inside the active browser or test router.
export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <Routes>
          <Route element={<AccountLayout />}>
            <Route element={<RequireRole guest />}>
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/claim" element={<Claim />} />
            </Route>
            <Route element={<RequireRole change />}>
              <Route path="/owner/change-password" element={<ChangePassword />} />
            </Route>
          </Route>
          {Object.entries(navigation).map(group)}
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </AuthProvider>
    </ToastProvider>
  );
}
