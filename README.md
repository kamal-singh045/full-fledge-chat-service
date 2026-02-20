# Chat Service (Backend)

This repo is a **chat service** (like WhatsApp/Instagram DM) intended to run **alongside a separate Auth service**.

Detailed design: see `docs/DESIGN.md`.

## Why Postgres (recommended) vs Mongo

For an “advanced chat” backend, **Postgres** is usually the better default:
- Strong consistency + transactions for message writes, edits, deletes, receipts.
- Efficient indexes for **unread counts**, pagination, search, participant membership.
- Clear data model for groups, roles, blocks, devices, call audit.

MongoDB can work (especially for fast iteration), but unread counts, receipts, and many-to-many relations usually become more complex.

## Core architecture (high level)

- **Auth service**: user profile + JWT issuance; this chat-service trusts JWTs and uses `userId` as the identity key.
- **Chat service (this repo)**:
  - REST for create/read/update operations (conversations, messages, uploads).
  - WebSocket (Socket.IO) for realtime events: new messages, typing, presence, call signaling.
- **Object storage** (S3/R2/GCS/Azure Blob): store files (< 50MB), images, videos; DB stores only metadata + storage key.
- **Redis**: presence, pub/sub, rate limiting, fanout helpers (and/or stream queues).
- **Calls**: media is **WebRTC**. This service is only the signaling plane. For production group calls, use an **SFU** (Janus/mediasoup/LiveKit).

## Tables / schemas you typically need

Minimum set for a production-grade chat:

1. `Conversation` – a direct or group thread.
2. `ConversationParticipant` – membership, roles, mute/archive/pin, lastReadAt.
3. `Message` – text/system messages; references sender and conversation.
4. `Attachment` – file metadata + object-storage key (not the bytes).
5. `MessageReceipt` – per-user delivery/read status (or an optimized alternative for large groups).
6. `MessageReaction` – emoji reactions per user.
7. `Call` – call session record (audio/video).
8. `CallParticipant` – who joined/left.
9. `CallSignalingEvent` (optional) – persisted signaling/debugging.
10. `UserBlock` – blocklist to prevent DMs/visibility.
11. `Device` – per-device push tokens + lastSeen.

That’s **~9–11 tables** depending on whether you persist signaling, receipts strategy, and how deep you go on moderation.

## Local setup

- Copy env: `cp .env.example .env`
- Start infra: `docker compose up -d`
- Install deps: `npm i`
- Generate Prisma client: `npm run prisma:generate`
- Run migrations (creates tables): `npm run prisma:migrate`
- Start dev: `npm run dev`

## API notes

Auth is stubbed with `x-user-id` header and Socket.IO `handshake.auth.userId`.
Replace this with JWT verification against your auth service.
