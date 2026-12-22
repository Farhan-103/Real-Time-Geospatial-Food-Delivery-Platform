// Check map events, GPS thresholds, stable markers and timer cleanup without network calls.
import { test, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { eventText, withLinks, linkedShop, mapEvents, pinFor } from '../src/map/model.js';
import { moved } from '../src/hooks/useGeolocation.js';
import { useCountdown } from '../src/hooks/useCountdown.js';
import { boxFromCenter } from '../src/utils/geo.js';

const center = { lat: 0, lng: 0 };
const shop = { id: 'shop', name: 'Kitchen', location: center };
const agent = { id: 'a', code: 'D3', location: center, status: 'OFFERED', orderId: 'o' };
const event = {
  id: '1',
  orderId: 'o',
  restaurantName: shop.name,
  orderShortId: 'A1B2C3',
  agentCode: 'D3',
  distanceMeters: 120,
  type: 'OFFERED',
};
const state = {
  box: boxFromCenter(0, 0, 2),
  agents: [agent],
  restaurants: [shop],
  recentLog: [],
};
// Check the seven human-readable assignment messages.
function messages() {
  const cases = {
    OFFERED: 'Offer D3 (120 m) → Kitchen',
    DECLINED: 'D3 declined',
    TIMEOUT: 'D3 did not answer',
    ACCEPTED: 'D3 accepted — assigned (#A1B2C3)',
    NO_AGENT: 'No agent available for #A1B2C3',
    CANCELLED: 'Order #A1B2C3 cancelled — D3 free',
    DELIVERED: 'Delivered — D3 is free',
  };
  for (const [type, text] of Object.entries(cases))
    expect(eventText({ ...event, type })).toBe(text);
}
// Verify outside events are ignored and an existing agent moving out is removed.
function local() {
  const far = { lat: 1, lng: 1 };
  const add = mapEvents['restaurant:live'];
  expect(
    add(state, { restaurant: { ...shop, id: 'b', location: far } }).restaurants.length,
  ).toBe(1);
  expect(
    mapEvents['restaurant:hidden'](state, { restaurantId: shop.id }).restaurants,
  ).toHaveLength(0);
  const refresh = mapEvents['agents:refreshed'];
  expect(refresh(state, { agents: [agent, agent] }).agents.length).toBe(1);
  expect(refresh(state, { agents: [{ ...agent, location: far }] }).agents.length).toBe(0);
  expect(mapEvents['agents:removed'](state, { ids: ['a'] }).agents).toHaveLength(0);
  const log = mapEvents['assignment:log'];
  expect(log(state, { event: { ...event, restaurantName: 'Far' } }).recentLog.length).toBe(0);
  let current = log(state, { event });
  expect(linkedShop(current, agent)?.id).toBe(shop.id);
  current = log(current, { event: { ...event, id: '2', type: 'DECLINED' } });
  expect(linkedShop(current, agent)).toBeUndefined();
  for (let i = 0; i < 25; i++) current = log(current, { event: { ...event, id: String(i) } });
  expect(current.recentLog).toHaveLength(20);
  expect(current.recentLog[0].id).toBe('24');
}
// Check all pin states and movement on either side of the configured default.
function pins() {
  expect(['FREE', 'OFFERED', 'BUSY'].map(pinFor)).toEqual(['free', 'offered', 'busy']);
  expect(moved(null, center)).toBe(true);
  expect(moved(center, { lat: 0.00089, lng: 0 })).toBe(false);
  expect(moved(center, { lat: 0.00091, lng: 0 })).toBe(true);
}
// Tick the clock past zero and verify new deadlines and unmount cleanup.
function countdown() {
  vi.useFakeTimers();
  try {
    // Produce a countdown from the test's deadline.
    function useTimer(end) {
      return useCountdown(end);
    }
    const view = renderHook(useTimer, {
      initialProps: new Date(Date.now() + 2500).toISOString(),
    });
    expect(view.result.current).toBe(3);
    // Advance the wall clock without sleeping.
    function tick() {
      vi.advanceTimersByTime(3000);
    }
    act(tick);
    expect(view.result.current).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    view.rerender(new Date(Date.now() + 5000).toISOString());
    expect(view.result.current).toBe(5);
    view.unmount();
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
}
test('all assignment messages', messages);
test('local updates, deduplication, lines and bounded history', local);
test('icon mapping and minimum movement', pins);
test('countdown stops on expiry or unmount', countdown);
// Check that a busy agent keeps its line until delivery even after the log fills.
function longDelivery() {
  const log = mapEvents['assignment:log'];
  let current = withLinks({ ...state, recentLog: [{ ...event, type: 'ACCEPTED' }] });
  for (let i = 0; i < 25; i++)
    current = log(current, {
      event: { ...event, id: 'new' + i, orderId: 'other' + i, type: 'NO_AGENT' },
    });
  expect(current.recentLog).toHaveLength(20);
  expect(linkedShop(current, agent)?.id).toBe(shop.id);
  current = log(current, { event: { ...event, id: 'last', type: 'DELIVERED' } });
  expect(linkedShop(current, agent)).toBeUndefined();
}
test('an active line outlasts the visible log and clears on delivery', longDelivery);
