import { createServer } from 'node:http';
import app from './server/app';
import { appEnv } from './server/env';
import { attachSocketServer } from './server/realtime/socket.js';

const httpServer = createServer(app);
attachSocketServer(httpServer);

httpServer.listen(appEnv.PORT, () => {
  console.log(`[chat-service] listening on :${appEnv.PORT}`);
});
