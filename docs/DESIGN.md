# Backend design notes (WhatsApp/Instagram-style)

This document describes a production-grade backend shape for:
- 1:1 and group chat
- text + file messages (< 50MB)
- realtime delivery + receipts
- audio/video calling (WebRTC)

Assumption: **Auth is a separate service** that issues JWTs and owns user profile data.

---

## 1) Services and responsibilities

### Auth service (separate)
- Register/login, password/OAuth
- Issues JWTs (access + refresh)
- Owns: `Users`, profile, privacy settings (if you want)

### Chat service (this repo)
- Conversation + membership (groups, roles)
- Messaging pipeline (store, fanout, receipts)
- Realtime gateway (Socket.IO / WebSocket)
- Attachments metadata (files stored in object storage)
- Call signaling + call audit

### Supporting infrastructure
- **Postgres**: source of truth for chat state.
- **Redis**: presence/typing, pubsub, rate-limit, ephemeral state.
- **Object storage** (S3/R2/GCS): file bytes; serve via signed URLs/CDN.
- **Queue** (optional but recommended): Kafka/RabbitMQ/SQS/Redis Streams for fanout, push notifications, indexing.

---

## 2) Data model (tables) and why they exist

These tables are in `prisma/schema.prisma`.

### `Conversation`
- One chat thread.
- `type`: `DIRECT` or `GROUP`.
- For direct conversations, you typically **enforce exactly 2 participants**.

### `ConversationParticipant`
- Many-to-many between conversation and user.
- Stores per-user settings:
  - `role` (owner/admin/member)
  - `isMuted`, `muteUntil`
  - `isArchived`
  - `pinnedAt`
  - `lastReadAt` (read pointer per user per conversation)
- `@@unique(conversationId, userId)` guarantees no duplicates.

### `Message`
- One message event in a conversation.
- `kind`: text/system/attachment.
- `clientNonce` supports client idempotency (prevent duplicates on retries).
- `replyToId` provides threading / reply previews.
- `deletedAt` for soft delete.

### `Attachment`
- Metadata for a file that lives in object storage.
- Typical fields:
  - `storageKey`: object key
  - `mimeType`, `sizeBytes`
  - `width/height` for images/videos, `durationMs` for audio/video
- If you need malware scanning, store scan status here too.

### `MessageReceipt`
- Per user, per message: `SENT` → `DELIVERED` → `READ`.
- Works well for 1:1 and small groups.
- For huge groups, replace with:
  - per-user `lastReadMessageId` (or `lastReadAt`) + derived reads,
  - and only keep explicit receipts for “important” messages.

### `MessageReaction`
- Emoji reactions per user per message.

### Calls: `Call`, `CallParticipant`, `CallSignalingEvent`
- Stores the “call session” and joins/leaves.
- **Media does not go through this DB**. It’s WebRTC peer-to-peer or via SFU.
- Signaling can be:
  - ephemeral only (Redis/pubsub), or
  - optionally persisted as `CallSignalingEvent` for debugging/replay.

### `UserBlock`
- “Block user” relationship to prevent DMs or hide presence.

### `Device`
- Track per-device push tokens and last seen.
- Used to send push notifications via APNs/FCM.

---

## 3) Message send flow (recommended)

1. Client calls `POST /api/messages` with `conversationId`, `text`, `clientNonce`.
2. Server verifies membership (`ConversationParticipant`).
3. Server writes `Message` in Postgres (transaction).
4. Server emits realtime event to conversation room:
   - `message:new` with message payload (or just `messageId`).
5. Delivery receipts:
   - “Delivered” when recipient device confirms receipt over WebSocket, or when push is accepted (depends on your definition).
   - “Read” when the user opens the conversation and updates `lastReadAt` (or explicit receipt).

For scale and reliability, steps (4–5) can be performed via a queue/outbox:
- write message + outbox event in the same transaction
- background worker reads outbox and publishes to Redis/Kafka + push service

---

## 4) Realtime (Socket.IO/WebSocket) channels

Typical events:
- `conversation:join` → join room (after auth/membership verification)
- `message:new` → broadcast to room
- `typing:start` / `typing:stop` → ephemeral (Redis TTL)
- `presence` → online/offline (Redis set or heartbeat)

Important:
- Keep realtime payloads small.
- Prefer “fetch by id” for heavy objects (attachments, previews).

---

## 5) Attachments (< 50MB) best practice

Do **not** upload files through your Node server in production.

Recommended approach:
1. Client requests a pre-signed upload URL: `POST /api/uploads/presign`.
2. Server checks auth + file constraints (mime, size).
3. Server returns pre-signed PUT URL + `storageKey`.
4. Client uploads directly to S3/R2.
5. Client sends message referencing the attachment metadata (`storageKey`, `sizeBytes`, etc.).

The current repo has a local `POST /api/uploads` as a development placeholder.

---

## 6) Audio/video call architecture (WebRTC)

### What the chat service does
- Signaling: exchange SDP offer/answer + ICE candidates.
- Room membership and access control.
- Call history/audit (optional).

### What you also need
- **STUN** server (helps NAT traversal). You can use public STUN in dev.
- **TURN** server for relay when P2P fails (production: run coturn).
- For group calls, strongly consider an **SFU**:
  - mediasoup, LiveKit, Janus, Jitsi, etc.

### Why not “stream through Node”
Node/Express is not designed to relay realtime media at scale.

---

## 7) Security & privacy checklist

- JWT verification + audience/issuer checks (from Auth service).
- Authorization on every action: membership, block rules, group roles.
- Rate limits: message sends, uploads, call signaling spam.
- Content moderation hooks: file scanning, URL expansion sandboxing.
- Encryption:
  - transport encryption (TLS) is mandatory
  - end-to-end encryption is a separate design (not included here)

---

## 8) Recommended indexes (what to keep fast)

- Messages:
  - `(conversationId, createdAt)` for pagination
  - `(senderUserId, createdAt)` for audit/user history
- Membership:
  - `ConversationParticipant.userId` to list user conversations
- Receipts:
  - `(userId, status)` to drive unread badges

---

## 9) “How many tables do I need?”

Practical answer:
- MVP (direct chat only, text only): **2–3** tables (`Conversation`, `ConversationParticipant`, `Message`)
- WhatsApp-like (groups, files, receipts, reactions, calls, devices): **9–11** tables
- Large-scale features (search, moderation, link previews, bots, payments): **+5 to +15**

