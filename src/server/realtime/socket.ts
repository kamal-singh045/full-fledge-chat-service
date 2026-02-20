import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { redisClient } from '../lib/redis.lib';

export function attachSocketServer(httpServer: HttpServer) {
  const io = new Server(httpServer, {
    cors: { origin: true, credentials: true },
  });

  io.use((socket, next) => {
    // Placeholder auth: use JWT (from auth-service) + map to userId
    const userId = socket.handshake.auth?.userId as string | undefined;
    if (!userId) return next(new Error('missing userId'));
    socket.data.userId = userId;
    next();
  });

  io.on('connection', async (socket) => {
    const userId = socket.data.userId as string;

    await redisClient.sadd(`presence:online`, userId);
    socket.on('disconnect', async () => {
      await redisClient.srem(`presence:online`, userId);
    });

    // Join rooms by conversationId after your app verifies membership.
    socket.on('conversation:join', async (payload: { conversationId: string }) => {
      await socket.join(payload.conversationId);
    });

    // Message fanout: after REST creates message, client can emit message id to notify.
    socket.on('message:created', async (payload: { conversationId: string; messageId: string }) => {
      io.to(payload.conversationId).emit('message:new', payload);
    });

    // WebRTC signaling (audio/video calls):
    // Clients exchange offer/answer/ice via this channel.
    socket.on('call:signal', async (payload: { callId: string; toUserId?: string; type: string; data: unknown }) => {
      if (payload.toUserId) {
        io.emit(`call:signal:${payload.toUserId}`, { ...payload, fromUserId: userId });
      } else {
        io.emit(`call:signal:broadcast:${payload.callId}`, { ...payload, fromUserId: userId });
      }
    });
  });

  return io;
}
