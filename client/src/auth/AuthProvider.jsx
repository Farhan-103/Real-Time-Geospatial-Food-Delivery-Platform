// Restore this tab's session and coordinate account changes with the router and socket.
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router';
import { api } from '../api/client.js';
import { AuthContext } from '../hooks/useAuth.js';
import { createManager } from '../socket/manager.js';
import { home, getToken, saveToken } from './session.js';

// Provide verified user data and session actions to the application.
export function AuthProvider({ children }) {
  const navigate = useNavigate();
  const [socket] = useState(createManager);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(getToken()));
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  // Disconnect immediately and remove the current tab's identity.
  const clearSession = useCallback(
    function clearSession() {
      socket.stop();
      saveToken(null);
      setUser(null);
      setError('');
      setLoading(false);
    },
    [socket],
  );
  // Send the signed-out user back to the public login form.
  const logout = useCallback(
    function logout() {
      clearSession();
      navigate('/login', { replace: true });
    },
    [clearSession, navigate],
  );
  // React to HTTP or socket authentication failures while a session is active.
  function watchSession() {
    // Block all business screens until the account is updated.
    function force() {
      socket.stop();
      // Keep the current identity only if the session is still open.
      setUser(function requireChange(current) {
        return current ? { ...current, mustChangePassword: true } : null;
      });
      navigate('/owner/change-password', { replace: true });
    }
    window.addEventListener('session-expired', logout);
    window.addEventListener('change-required', force);
    // Release window handlers when the provider is replaced.
    return function cleanup() {
      window.removeEventListener('session-expired', logout);
      window.removeEventListener('change-required', force);
    };
  }
  useEffect(watchSession, [logout, navigate, socket]);
  // A token alone never grants access. Check the account on initial load.
  function restore() {
    const token = getToken();
    if (!token) return;
    let active = true;
    // Preserve a valid session during temporary network failures.
    async function load() {
      try {
        const data = await api.get('/auth/me');
        if (active && token === getToken()) {
          if (home(data.user) === '/login') clearSession();
          else setUser(data.user);
        }
      } catch (err) {
        if (active && getToken()) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    // Ignore an old response after this provider unmounts.
    return function cancel() {
      active = false;
    };
  }
  // Run only on boot or an explicit retry, not on every navigation.
  useEffect(restore, [attempt, clearSession]);
  // Opening a session starts exactly one connection and logout cleans it up.
  function connect() {
    if (user && !user.mustChangePassword) return socket.start(getToken());
  }
  useEffect(connect, [socket, user]);
  // Exchange the form for a session and follow the server's actual role.
  async function signIn(fields, register = false) {
    const data = await api.post(register ? '/auth/register' : '/auth/login', fields);
    const next = home(data.user);
    if (next === '/login' || !data.token)
      throw new Error('This account has no supported role.');
    saveToken(data.token);
    setUser(data.user);
    navigate(next, { replace: true });
  }
  // Confirm the forced change with the server before unlocking owner pages.
  async function changePassword(fields) {
    await api.post('/auth/change-password', fields);
    const data = await api.get('/auth/me');
    setUser(data.user);
    navigate(home(data.user), { replace: true });
  }
  // Retry session restore after a temporary connection issue.
  function retry() {
    setLoading(true);
    setError('');
    setAttempt(attempt + 1);
  }
  if (loading)
    return (
      <main className="center" role="status">
        Restoring your session…
      </main>
    );
  if (error)
    return (
      <main className="center">
        <p role="alert">{error}</p>
        <button onClick={retry}>Try again</button>
        <button onClick={logout}>Sign out</button>
      </main>
    );
  return (
    <AuthContext.Provider value={{ user, socket, signIn, logout, changePassword }}>
      {children}
    </AuthContext.Provider>
  );
}
