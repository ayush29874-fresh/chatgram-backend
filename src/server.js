import 'dotenv/config';
import http from 'node:http';
import { Server } from 'socket.io';
import app from './app.js';
import { connectDb } from './config/db.js';
import { registerSockets } from './sockets/index.js';

await connectDb();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: process.env.CLIENT_URL?.split(','), credentials: true },
  maxHttpBufferSize: 1e6,
});
registerSockets(io);

const port = process.env.PORT || 3000;
server.listen(port, () => console.log(`API + Socket.io on :${port}`));
