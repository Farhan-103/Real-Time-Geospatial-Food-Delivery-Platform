// Manage the one Socket.io connection for this tab and restore subscriptions after reconnects.
import { io } from 'socket.io-client';
import { settings } from '../config.js';

// Create an isolated manager so changing users cannot carry over old subscriptions.
export function createManager() {
  let socket;
  let status = 'Offline';
  const listeners = new Map();
  const joins = new Set();
  const subscribers = new Set();
  // Notify React about connection changes without exposing the token.
  function update(value) {
    status = value;
    for (const notify of subscribers) notify();
  }
  // Register a listener even if the session is still connecting.
  function on(name, handler) {
    if (!listeners.has(name)) listeners.set(name, new Set());
    const group = listeners.get(name);
    if (!group.has(handler)) {
      group.add(handler);
      socket?.on(name, handler);
    }
    return off.bind(null, name, handler);
  }
  // Remove a page's handler when it unmounts.
  function off(name, handler) {
    listeners.get(name)?.delete(handler);
    socket?.off(name, handler);
  }
  // Send an acknowledged event without buffering stale actions while offline.
  async function emitWithAck(name, payload = {}) {
    if (!socket?.connected) throw new Error('Connection unavailable');
    const result = await socket.timeout(8000).emitWithAck(name, payload);
    if (!result?.ok) throw new Error(result?.error ?? 'Request failed');
    return result;
  }
  // Rejoin first, then load a fresh snapshot for an active screen.
  async function restore(entry) {
    try {
      await entry.join?.();
      if (joins.has(entry) && socket?.connected) await entry.reload?.();
    } catch (error) {
      if (joins.has(entry)) entry.onError?.(error);
    }
  }
  // Register a screen once, including screens mounted after initial connection.
  function rejoin(entry) {
    joins.add(entry);
    if (socket?.connected) void restore(entry);
    return joins.delete.bind(joins, entry);
  }
  // A new connection loses old room memberships on the server.
  function connected() {
    update('Connected');
    for (const entry of joins) void restore(entry);
  }
  // Report lost connections and let Socket.io retry transport failures.
  function disconnected(reason) {
    update('Reconnecting');
    if (reason === 'io server disconnect') socket?.connect();
  }
  // Authentication failures require session recovery instead of transport retries.
  function failed(error) {
    if (error.message === 'UNAUTHENTICATED')
      window.dispatchEvent(new Event('session-expired'));
    else if (error.message === 'PASSWORD_CHANGE_REQUIRED')
      window.dispatchEvent(new Event('change-required'));
    else update('Reconnecting');
  }
  // Release network handlers on logout or account change.
  function stop() {
    socket?.removeAllListeners();
    socket?.disconnect();
    socket = undefined;
    update('Offline');
  }
  // Start the socket only for an authenticated account with a permanent password.
  function start(token) {
    stop();
    update('Connecting');
    socket = io(settings.socket, { auth: { token }, autoConnect: false });
    socket.on('connect', connected);
    socket.on('disconnect', disconnected);
    socket.on('connect_error', failed);
    for (const [name, group] of listeners) for (const fn of group) socket.on(name, fn);
    socket.connect();
    return stop;
  }
  // Register a React connection indicator.
  function subscribe(fn) {
    subscribers.add(fn);
    return subscribers.delete.bind(subscribers, fn);
  }
  // Return the current label for useSyncExternalStore.
  function getStatus() {
    return status;
  }
  return { start, stop, on, off, emitWithAck, rejoin, subscribe, getStatus };
}
