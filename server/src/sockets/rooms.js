// Control room membership from trusted database records.
import { Restaurant, Order, User } from '../models/index.js';
import { canReadOrder } from '../services/orderViews.js';
import Joi from 'joi';
const orderSchema = Joi.object({
  orderId: Joi.string().hex().length(24).lowercase().required(),
}).required();
const empty = Joi.object({}).required();
// Resolve private room names before accepting a connection.
export async function privateRooms(user) {
  const rooms = ['user:' + user.id];
  if (['admin', 'delivery'].includes(user.role)) rooms.push(user.role);
  if (user.role === 'restaurant') {
    const restaurant = await Restaurant.findOne({ owner: user.id }).select('_id');
    if (restaurant) rooms.push('restaurant:' + restaurant.id);
  }
  return rooms;
}
// Check order ownership or an active assigned task before joining.
async function canTrack(user, id) {
  const order = await Order.findById(id).select('customer restaurant status assignment');
  return Boolean(order) && (await canReadOrder(order, user));
}
// Validate the event payload and apply the requested membership change.
async function changeRoom(socket, event, input) {
  const map = event.startsWith('map:');
  const { value, error } = (map ? empty : orderSchema).validate(input);
  if (error) return { ok: false, error: 'VALIDATION_ERROR' };
  const room = map ? 'map' : 'order:' + value.orderId;
  if (event === 'map:leave' || event === 'order:untrack') await socket.leave(room);
  else {
    // Recheck the current account when requesting new access.
    const user = await User.findOne({
      _id: socket.data.userId,
      isActive: true,
      mustChangePassword: false,
    });
    if (
      !user ||
      !(map ? ['user', 'admin'].includes(user.role) : await canTrack(user, value.orderId))
    )
      return { ok: false, error: 'FORBIDDEN' };
    await socket.join(room);
  }
  return { ok: true };
}
// Attach the four contract events and acknowledge each request once.
export function joinRooms(socket) {
  socket.join(socket.data.rooms);
  for (const event of ['map:join', 'map:leave', 'order:track', 'order:untrack']) {
    // Ignore missing callbacks and keep database errors private.
    async function receive(input, ack) {
      if (typeof ack !== 'function') return;
      try {
        ack(await changeRoom(socket, event, input));
      } catch {
        ack({ ok: false, error: 'INTERNAL' });
      }
    }
    socket.on(event, receive);
  }
}
