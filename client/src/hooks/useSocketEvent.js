// Scope socket events, room restoration and status to the current React screen.
import { useEffect, useSyncExternalStore } from 'react';
import { useAuth } from './useAuth.js';
// Attach one event listener and automatically remove it on unmount.
export function useSocketEvent(name, handler) {
  const { socket } = useAuth();
  // Subscribe again when the event, listener or user changes.
  function listen() {
    return socket.on(name, handler);
  }
  useEffect(listen, [socket, name, handler]);
}
// Restore the active screen's rooms and request a fresh snapshot on reconnect.
export function useRejoin(join, reload, onError) {
  const { socket } = useAuth();
  // Unregister this screen before a different screen takes over.
  function register() {
    return socket.rejoin({ join, reload, onError });
  }
  useEffect(register, [socket, join, reload, onError]);
}
// Return a live connection label for the authenticated layout.
export function useSocketStatus() {
  const { socket } = useAuth();
  return useSyncExternalStore(socket.subscribe, socket.getStatus);
}
