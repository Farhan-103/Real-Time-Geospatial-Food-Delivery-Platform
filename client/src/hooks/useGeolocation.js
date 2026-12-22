// Resolve a customer's location and save only meaningful changes to the server.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client.js';
import { mapConfig } from '../map/mapConfig.js';
import { boxFromCenter, haversineMeters } from '../utils/geo.js';
import { useToast } from '../components/Toast.jsx';

// Check map support and suppress GPS jitter around the saved center.
export function moved(previous, point) {
  boxFromCenter(point.lat, point.lng, mapConfig.sideKm);
  return !previous || haversineMeters(previous, point) >= mapConfig.minMoveMeters;
}
// Ask the browser for one fresh reading without starting background tracking.
function read() {
  // Convert browser errors to a message that includes no location data.
  function request(resolve, reject) {
    // Send the user to manual location options on denial, timeout or missing GPS.
    function unavailable() {
      reject(
        new Error('Location unavailable. Choose another way to set your delivery point.'),
      );
    }
    if (!navigator.geolocation) return unavailable();
    navigator.geolocation.getCurrentPosition(resolve, unavailable, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 60000,
    });
  }
  return new Promise(request);
}
// Read the saved address before comparing it with a GPS or manually selected point.
export function useGeolocation(userId = '') {
  const pauseKey = 'addressRemoved.' + userId;
  const [paused, setPaused] = useState(sessionStorage.getItem(pauseKey) === 'yes');
  const toast = useToast();
  const [address, setAddress] = useState(null);
  const [accuracy, setAccuracy] = useState();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [discovery, setDiscovery] = useState('');
  const version = useRef(0);
  const notify = useRef(toast);
  notify.current = toast;
  // Only let the latest mounted request update this screen.
  const locate = useCallback(
    async function locate(choice) {
      const ticket = ++version.current;
      setDiscovery('');
      setBusy(true);
      setError('');
      try {
        const saved = (await api.get('/me/address'))?.address;
        if (ticket !== version.current) return;
        setAddress(saved);
        let point = choice,
          precision;
        if (choice === 'demo') point = await api.get('/map/demo-center');
        if (!choice) {
          const { coords } = await read();
          point = { lat: coords.latitude, lng: coords.longitude };
          precision = coords.accuracy;
        }
        if (ticket !== version.current) return;
        if (moved(saved?.location, point)) {
          const { address: next } = await api.put('/me/address', {
            lat: point.lat,
            lng: point.lng,
          });
          if (ticket !== version.current) return;
          setAddress(next);
          notify.current('Delivery location saved');
        } else notify.current('Location unchanged');
        sessionStorage.removeItem(pauseKey);
        setPaused(false);
        setAccuracy(precision);
        // Run independently so slow discovery never delays the active restaurant map.
        async function discover() {
          setDiscovery('Checking for nearby restaurants…');
          try {
            await api.post('/map/discover', {});
            if (ticket === version.current)
              setDiscovery(
                'Area checked. Only open restaurants that have gone live appear here.',
              );
          } catch {
            if (ticket === version.current)
              setDiscovery(
                'Discovery unavailable. Existing restaurants are still available. Try updating your location later.',
              );
          }
        }
        if (choice !== 'demo') void discover();
      } catch (e) {
        if (ticket === version.current) setError(e.message);
      } finally {
        if (ticket === version.current) setBusy(false);
      }
    },
    [pauseKey],
  );
  // Clear the saved address and pause automatic GPS saves in this tab.
  async function forget() {
    if (busy || !address) return;
    const ticket = ++version.current;
    setBusy(true);
    try {
      await api.delete('/me/address');
      sessionStorage.setItem(pauseKey, 'yes');
      if (ticket !== version.current) return;
      setDiscovery('');
      setAddress(null);
      setAccuracy(undefined);
      setError('');
      setPaused(true);
      notify.current('Saved address removed');
    } catch (e) {
      if (ticket === version.current) notify.current(e.message, true);
    } finally {
      if (ticket === version.current) setBusy(false);
    }
  }
  // Start once after the location explanation is visible.
  function start() {
    const counter = version;
    if (sessionStorage.getItem(pauseKey) === 'yes') setBusy(false);
    else void locate();
    // Ignore later browser callbacks once this dashboard is closed.
    return function cancel() {
      counter.current++;
    };
  }
  useEffect(start, [pauseKey, locate]);
  return { address, discovery, accuracy, busy, error, locate, forget, paused };
}
