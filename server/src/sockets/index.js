// Authenticate sockets on the same HTTP server as Express.
import { Server } from 'socket.io';
import { identify } from '../services/authService.js';
import { joinRooms, privateRooms } from './rooms.js';
import { setRealtime } from './realtime.js';
// Create an origin-restricted Socket.io server with private rooms.
export function attachSockets(http, env) {
  // Browser WebSocket upgrades also need the origin check.
  function allowRequest(req, done) {
    done(null, !req.headers.origin || req.headers.origin === env.CLIENT_ORIGIN);
  }
  const io = new Server(http, { cors: { origin: env.CLIENT_ORIGIN }, allowRequest });
  // Verify the JWT before joining any room or exposing the connection.
  async function handshake(socket, next) {
    try {
      const user = await identify(socket.handshake.auth?.token, env);
      if (user.mustChangePassword) return next(new Error('PASSWORD_CHANGE_REQUIRED'));
      socket.data.userId = user.id;
      socket.data.rooms = await privateRooms(user);
      next();
    } catch {
      next(new Error('UNAUTHENTICATED'));
    }
  }
  io.use(handshake);
  io.on('connection', joinRooms);
  setRealtime(io);
  return io;
}
