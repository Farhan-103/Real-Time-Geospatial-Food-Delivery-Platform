const { Server } = require("socket.io");

let io;

module.exports = {
  init: (server) => {
    io = new Server(server, { cors: { origin: process.env.CLIENT_URL || "*" } });
    io.on("connection", (socket) => {
      socket.on("join", (userId) => {
        socket.join(userId);
      });
    });
    return io;
  },
  getIO: () => {
    if (!io) {
      throw new Error("Socket.io not initialized!");
    }
    return io;
  }
};
