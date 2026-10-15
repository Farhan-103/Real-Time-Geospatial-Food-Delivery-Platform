require("dotenv").config();
const http = require("http");
const app = require("./app");
const connectDB = require("./config/db");
const socketUtil = require("./utils/socket");

const PORT = process.env.PORT || 5000;
// Connect to MongoDB
connectDB();

const server = http.createServer(app);
socketUtil.init(server);

server.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});