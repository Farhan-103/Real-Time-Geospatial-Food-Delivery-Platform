// Load an active screen once, replay events during loading and restore it after reconnect.
import { useEffect, useState } from 'react';
import { useAuth } from './useAuth.js';

const noEvents = {};
// Use a stable key and module-level loader so ordinary renders never refetch.
export function useSnapshot(key, load, events = noEvents, room = null) {
  const { socket } = useAuth();
  const [result, setResult] = useState({});
  const [attempt, setAttempt] = useState(0);
  // Start a new request after a manual retry or successful action.
  function retry() {
    setAttempt(attempt + 1);
  }
  // Limit subscriptions and in-flight results to this particular page.
  function watch() {
    if (!key) return;
    let version = 0,
      pending = [],
      current;
    const clean = [];
    const payload = room === 'map' ? {} : { orderId: key };
    // Apply live changes in arrival order, including those received during a snapshot.
    for (const [name, reduce] of Object.entries(events)) {
      // Ignore old pages and queue events until a snapshot exists.
      function receive(message) {
        if (pending) pending.push([reduce, message]);
        else {
          current = reduce(current, message);
          setResult({ key, data: current });
        }
      }
      clean.push(socket.on(name, receive));
    }
    // Drop stale responses after a center change, navigation or another reconnect.
    async function refresh() {
      const ticket = ++version;
      pending = [];
      try {
        let value = await load(key);
        if (ticket !== version) return;
        for (const [reduce, message] of pending) value = reduce(value, message);
        pending = null;
        current = value;
        setResult({ key, data: value });
      } catch (error) {
        if (ticket === version) setResult({ key, error });
      }
    }
    // Join before requesting the snapshot so the room has no event gap.
    async function join() {
      if (room) await socket.emitWithAck(room === 'map' ? 'map:join' : 'order:track', payload);
    }
    // Show REST data even if the live connection fails.
    function failed() {
      void refresh();
    }
    clean.push(socket.rejoin({ join, reload: refresh, onError: failed }));
    if (socket.getStatus() !== 'Connected') void refresh();
    // Leave server rooms and detach all page-specific callbacks.
    return function stop() {
      version++;
      for (const off of clean) off();
      if (room && socket.getStatus() === 'Connected')
        void socket
          .emitWithAck(room === 'map' ? 'map:leave' : 'order:untrack', payload)
          .catch(ignoreLeave);
    };
  }
  useEffect(watch, [key, load, events, room, socket, attempt]);
  return { ...(result.key === key ? result : {}), retry };
}
// Leaving a disconnected room needs no retry because membership is already lost.
function ignoreLeave() {}
