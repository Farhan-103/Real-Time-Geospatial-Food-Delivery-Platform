// Keep only the token in this tab. The server restores the user after a reload.
const key = 'foodDelivery.token';
export const homes = {
  user: '/',
  restaurant: '/owner/orders',
  delivery: '/delivery',
  admin: '/admin',
};
// Resolve the initial route and reject any role outside the contract.
export function home(user) {
  if (!user || !Object.hasOwn(homes, user.role)) return '/login';
  return user.mustChangePassword ? '/owner/change-password' : homes[user.role];
}
// Read the current tab's bearer token for a request.
export function getToken() {
  return sessionStorage.getItem(key);
}
// Replace or remove the session without affecting other tabs.
export function saveToken(value) {
  if (value) sessionStorage.setItem(key, value);
  else sessionStorage.removeItem(key);
}
