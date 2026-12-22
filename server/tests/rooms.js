// Connect real clients to verify acknowledgements and private room membership.
import { once } from 'node:events';
import { expect } from 'vitest';
import { io } from 'socket.io-client';
import { ctx, customer } from './setup.js';
import { Order, Restaurant, User, DeliveryAgent } from '../src/models/index.js';
import { makePassword } from '../src/utils/passwords.js';
import { emitToRoom } from '../src/sockets/realtime.js';

// Make a local test socket without retrying denied connections.
function client(token) {
  return io(ctx.url, {
    auth: { token },
    reconnection: false,
    transports: ['websocket'],
    timeout: 3000,
  });
}
// Verify rejected credentials never reach the connection handler.
export async function invalid() {
  const blocked = await customer('Blocked');
  await User.findByIdAndUpdate(blocked.user.id, { mustChangePassword: true });
  for (const [token, reason] of [
    [makePassword(), 'UNAUTHENTICATED'],
    [blocked.token, 'PASSWORD_CHANGE_REQUIRED'],
  ]) {
    const socket = client(token);
    try {
      const [error] = await once(socket, 'connect_error');
      expect(error.message).toBe(reason);
    } finally {
      socket.disconnect();
    }
  }
}
// Check all automatic rooms and the map and order permission matrix.
export async function rooms() {
  const clients = [];
  const location = { type: 'Point', coordinates: [0, 0] };
  try {
    for (const [label, role] of [
      ['Buyer', 'user'],
      ['Stranger', 'user'],
      ['Staff', 'restaurant'],
      ['Rider', 'delivery'],
      ['Manager', 'admin'],
    ]) {
      const account = await customer(label);
      await User.findByIdAndUpdate(account.user.id, { role });
      if (role === 'restaurant')
        ctx.shop = await Restaurant.create({
          name: 'Test',
          osmType: 'way',
          osmId: 2,
          owner: account.user.id,
          location,
        });
      const socket = client(account.token);
      clients.push({ socket, account, role });
      await once(socket, 'connect');
      const joined = ctx.io.sockets.sockets.get(socket.id).rooms;
      expect(joined.has('user:' + account.user.id)).toBe(true);
      if (role !== 'user')
        expect(joined.has(role === 'restaurant' ? 'restaurant:' + ctx.shop.id : role)).toBe(
          true,
        );
      const result = await socket.timeout(2000).emitWithAck('map:join', {});
      expect(result.ok).toBe(['admin', 'user'].includes(role));
      expect((await socket.timeout(2000).emitWithAck('map:leave', {})).ok).toBe(true);
      expect(joined.has('map')).toBe(false);
    }
    const order = await Order.create({
      restaurant: ctx.shop.id,
      customer: clients[0].account.user.id,
      deliveryLocation: location,
    });
    const payload = { orderId: order.id };
    const room = 'order:' + order.id;
    for (const { socket, account } of clients) {
      const allowed = !['Stranger', 'Rider'].includes(account.user.name);
      const ack = await socket.timeout(2000).emitWithAck('order:track', payload);
      expect(ack).toEqual(allowed ? { ok: true } : { ok: false, error: 'FORBIDDEN' });
      expect(ctx.io.sockets.sockets.get(socket.id).rooms.has(room)).toBe(allowed);
    }
    const event = once(clients[0].socket, 'probe');
    emitToRoom(room, 'probe', 'ok');
    expect(await event).toEqual(['ok']);
    const agent = await DeliveryAgent.create({
      location,
      code: 'D1',
      status: 'BUSY',
      currentOrder: order.id,
    });
    await Order.findByIdAndUpdate(order.id, {
      status: 'ACCEPTED',
      'assignment.state': 'ASSIGNED',
      'assignment.assignedAgent': agent.id,
    });
    const rider = clients[3].socket;
    expect((await rider.timeout(2000).emitWithAck('order:track', payload)).ok).toBe(true);
    expect((await rider.timeout(2000).emitWithAck('order:untrack', payload)).ok).toBe(true);
    expect(ctx.io.sockets.sockets.get(rider.id).rooms.has(room)).toBe(false);
  } finally {
    for (const { socket } of clients) socket.disconnect();
  }
}
