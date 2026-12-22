// Check GPS, manual fallback and movement against a local address stub.
import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, vi, test } from 'vitest';
import { useGeolocation } from '../src/hooks/useGeolocation.js';
import { ToastProvider } from '../src/components/Toast.jsx';
import { api } from '../src/api/client.js';

// Supply one simulated browser reading at a time, including a denial.
async function location() {
  let saved = null,
    latitude = 0,
    denied = false,
    writes = 0;
  // Read the current saved point or a demo point.
  async function get(path) {
    return path === '/map/demo-center' ? { lat: 0.02, lng: 0 } : { address: saved };
  }
  // Count saves without recording coordinates in test output.
  async function put(path, point) {
    expect(path).toBe('/me/address');
    writes++;
    saved = { location: point, text: 'Local place' };
    return { address: saved };
  }
  const discover = vi.spyOn(api, 'post').mockResolvedValue(undefined);
  vi.spyOn(api, 'get').mockImplementation(get);
  vi.spyOn(api, 'put').mockImplementation(put);
  // Verify the requested precision and timeout before answering.
  function getCurrentPosition(success, fail, options) {
    expect(options).toEqual({ enableHighAccuracy: true, maximumAge: 60000, timeout: 10000 });
    if (denied) fail();
    else success({ coords: { latitude, longitude: 0, accuracy: 620 } });
  }
  const browser = Object.create(navigator);
  Object.defineProperty(browser, 'geolocation', { value: { getCurrentPosition } });
  vi.stubGlobal('navigator', browser);
  const { result } = renderHook(useGeolocation, { wrapper: ToastProvider });
  // Wait until the initial permission request has finished.
  function ready() {
    expect(result.current.busy).toBe(false);
  }
  await waitFor(ready);
  expect(writes).toBe(1);
  expect(result.current.accuracy).toBe(620);
  expect(discover).toHaveBeenCalledWith('/map/discover', {});
  discover.mockRejectedValueOnce(new Error('Unavailable'));
  const initial = result.current.address;
  latitude = 0.0005;
  await act(result.current.locate.bind(null, undefined));
  expect(writes).toBe(1);
  expect(result.current.discovery).toMatch(/Discovery unavailable/);
  expect(initial === result.current.address).toBe(true);
  latitude = 0.001;
  await act(result.current.locate.bind(null, undefined));
  expect(writes).toBe(2);
  denied = true;
  await act(result.current.locate.bind(null, undefined));
  expect(result.current.error).toMatch(/unavailable/);
  await act(result.current.locate.bind(null, 'demo'));
  expect(writes).toBe(3);
  expect(discover).toHaveBeenCalledTimes(3);
  expect(result.current.error).toBe('');
  expect(result.current.accuracy).toBeUndefined();
  denied = false;
  await act(result.current.locate.bind(null, undefined));
  expect(writes).toBe(4);
  // Verify the UI clears the point only after successful deletion.
  const remove = vi
    .spyOn(api, 'delete')
    .mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValueOnce(undefined);
  await act(result.current.forget);
  expect(Boolean(result.current.address)).toBe(true);
  await act(result.current.forget);
  expect(remove).toHaveBeenCalledWith('/me/address');
  expect(result.current.address === null).toBe(true);
  expect(result.current.accuracy).toBeUndefined();
  const next = renderHook(useGeolocation, { wrapper: ToastProvider });
  expect(next.result.current.paused).toBe(true);
  expect(writes).toBe(4);
  saved = null;
  await act(next.result.current.locate.bind(null, 'demo'));
  expect(next.result.current.paused).toBe(false);
  expect(writes).toBe(5);
}
test('GPS saves only meaningful changes and supports denial, demo and retry', location);
