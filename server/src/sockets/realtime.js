// Let services publish events without requiring a running socket server in unit tests.
let current;
// Set the server used for later room notifications.
export function setRealtime(io) {
  current = io;
}
// Send one event only to members of its authorized room.
export function emitToRoom(room, event, payload) {
  current?.to(room).emit(event, payload);
}

// End delivery tracking on terminal orders without removing customers or owners.
export function endTracking(orderId) {
  current?.in('delivery').socketsLeave('order:' + orderId);
}
