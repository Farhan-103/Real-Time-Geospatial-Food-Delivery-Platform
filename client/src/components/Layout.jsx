// Share the public illustration and the authenticated role navigation.
import { Link, NavLink, Outlet } from 'react-router';
import { Brand } from './Icon.jsx';
import { DeliveryScene } from './DeliveryScene.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useSocketStatus } from '../hooks/useSocketEvent.js';
import { home } from '../auth/session.js';

// Pair account forms with a local street scene, hiding the artwork on small screens.
export function AccountLayout() {
  return (
    <main className="account">
      <section className="form-side">
        <Link className="brand-link" to="/login">
          <Brand />
        </Link>
        <div className="sheet">
          <Outlet />
        </div>
      </section>
      <aside className="poster" aria-hidden="true">
        <div className="tagline">
          Good food,
          <br />
          <em>right to your door.</em>
        </div>
        <DeliveryScene />
      </aside>
    </main>
  );
}
// List the navigation destinations for each role for the protected router.
export const navigation = {
  user: [
    ['/', 'Home'],
    ['/search', 'Search'],
    ['/orders', 'My orders'],
    ['/cart', 'Cart'],
  ],
  restaurant: [
    ['/owner/orders', 'Orders'],
    ['/owner/profile', 'Profile'],
    ['/owner/menu', 'Menu'],
    ['/owner/reviews', 'Reviews'],
  ],
  delivery: [['/delivery', 'Delivery console']],
  admin: [['/admin', 'Administration']],
};
// Render a route link with the current location highlighted.
function link([path, title]) {
  return (
    <NavLink key={path} end to={path}>
      {title}
    </NavLink>
  );
}
// Show role-specific navigation and a session exit on all protected pages.
export function Layout() {
  const { user, logout } = useAuth();
  const status = useSocketStatus();
  return (
    <>
      <header>
        <Link to={home(user)}>
          <Brand />
        </Link>
        <nav>{navigation[user.role].map(link)}</nav>
        <div className="account-actions">
          <span className="status" role="status">
            {status}
          </span>
          <button onClick={logout} className="link">
            Sign out
          </button>
        </div>
      </header>
      <main className="workspace">
        <Outlet />
      </main>
    </>
  );
}
