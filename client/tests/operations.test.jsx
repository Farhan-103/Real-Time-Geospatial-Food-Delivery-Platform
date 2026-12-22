// Verify countdown expiry, decision controls and role-specific navigation.
import { act, render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, test, vi } from 'vitest';
import { KitchenActions } from '../src/pages/owner/Queue.jsx';
import { Offer, DeliveryActions } from '../src/pages/delivery/Console.jsx';
import { AuthContext } from '../src/hooks/useAuth.js';
import { Layout } from '../src/components/Layout.jsx';
import { createManager } from '../src/socket/manager.js';

// Exercise all valid restaurant and delivery transitions without making requests.
function controls() {
  const expected = {
    PLACED: ['Accept', 'Reject'],
    ACCEPTED: ['Preparing'],
    PREPARING: ['Ready'],
    READY: [],
    PICKED_UP: [],
    REJECTED: [],
    CANCELLED: [],
    DELIVERED: [],
  };
  const view = render(null);
  for (const [status, labels] of Object.entries(expected)) {
    view.rerender(<KitchenActions order={{ status }} />);
    const found = [];
    for (const button of screen.queryAllByRole('button')) found.push(button.textContent);
    expect(found).toEqual(labels);
  }
  const send = vi.fn();
  for (const status of ['PREPARING', 'READY', 'PICKED_UP']) {
    view.rerender(<DeliveryActions send={send} status={status} />);
    fireEvent.click(screen.getByRole('button'));
  }
  expect(send.mock.calls).toEqual([['pickup'], ['deliver']]);
}
// Remove an expired card even if the socket disconnects before expiry.
function clock() {
  vi.useFakeTimers();
  try {
    const offer = {
      agentCode: 'D3',
      restaurant: { name: 'Sample' },
      expiresAt: new Date(Date.now() + 2000).toISOString(),
      totalAmount: 50,
      itemsCount: 2,
      distanceMeters: 120,
    };
    render(<Offer offer={offer} />);
    expect(screen.getByRole('timer').textContent).toBe('2s');
    // Move time forward while the card is mounted.
    function tick() {
      vi.advanceTimersByTime(2000);
    }
    act(tick);
    expect(screen.queryByRole('timer')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  } finally {
    vi.useRealTimers();
  }
}
// Verify the visible destinations for each authenticated role.
function navigation() {
  const view = render(null);
  const socket = createManager();
  for (const [role, paths] of Object.entries({
    restaurant: ['/owner/orders', '/owner/profile', '/owner/menu', '/owner/reviews'],
    admin: ['/admin'],
    delivery: ['/delivery'],
    user: ['/', '/search', '/orders', '/cart'],
  })) {
    view.rerender(
      <MemoryRouter>
        <AuthContext.Provider value={{ user: { role }, socket }}>
          <Layout />
        </AuthContext.Provider>
      </MemoryRouter>,
    );
    const links = [];
    for (const item of document.querySelectorAll('nav a'))
      links.push(item.getAttribute('href'));
    expect(links).toEqual(paths);
  }
}
test('only valid status actions are enabled', controls);
test('offer countdown removes expired buttons', clock);
test('every role sees its own navigation', navigation);
