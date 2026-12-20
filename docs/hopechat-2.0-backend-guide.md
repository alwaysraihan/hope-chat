# HopeChat 2.0: backend change guide

What the 2.0 UI needs from `post4-blood-backend`, feature by feature. For each one the guide lists the endpoints, socket events and payload fields to add, the screen or component that uses them, and the app adapter to replace once the backend ships.

Source of the design: `Hopenity/UIUX-Redesign/prototype/apps/hopechat.*`. Its "Backend handoff" table, at the bottom of `hopechat.html`, marks which features are Ready and which are New. This guide covers the New ones, plus the gaps found while building.

## How the app is wired

- **Adapters:** every placeholder lives in `src/services/v2/`. Each function that returns placeholder data has a `// MOCK(backend): …` comment saying what the real call should be. Screens only read through these functions, so swapping one is a change in one file. To list them all: `grep -rn "MOCK(backend)" src/services/v2`.
- **Mock switch:** `src/services/v2/mockFlag.ts` exports `V2_MOCKS_ENABLED = __DEV__`.
  - Debug builds show the sample data, so the design can be reviewed.
  - Release builds show empty or "not available yet" states instead of sample data, because the adapters check the flag. The official account row is hidden, and sample alerts, sample files and the "Handled for you" list are empty. Reschedule returns "not available yet", and presence is reported as offline. Cancel reads "Request cancellation", because today a cancel is still a request that an admin approves.
  - When a feature ships, replace its adapter body with the real call. Once all adapters are real, delete the flag.
- **Paths below follow the app's existing conventions:**
  - `/api/v1/...` for most resources.
  - `/api/v2/chats/...` and `/api/v2/groups/...` for E2EE chats and groups.
  - `/api/v1/premium-calls/...` for booking. The app calls this `BASE` in `premiumCallService.ts`.
  - The paths are proposals. Rename them freely, then update the adapter to match.

---

## 1. Official HopeChat account (New)

A verified, read-only chat pinned for everyone. It holds update cards, allows reactions only, and lets people mute updates by category.

| Need | Detail | Used by | Swap in `officialAccount.ts` |
|---|---|---|---|
| System account | One user, for example `hopechat_official`, with `isOfficial: true`. The chat rejects every send with 403. The badge appears nowhere else. | HomeScreen (pinned row), OfficialChatScreen | n/a |
| Account summary | `GET /api/v1/official/account` → `{ id, name, verified, lastPreview, lastTime, unread, muted }` | HomeScreen pinned row | `getOfficialAccount` |
| Updates feed | `GET /api/v1/official/updates?cursor=` → `[{ id, createdAt, category: 'safety'\|'product'\|'offers'\|'tips', kicker, title (≤60), body (≤300), image?: url (16:9), action?: { label, deepLink }, reactions: [{ emoji, count }], myReactions: string[] }]`, oldest first | OfficialChatScreen, `components/official/UpdateCard.tsx` | `getOfficialUpdates` |
| Reactions | `POST` / `DELETE /api/v1/official/updates/:id/reactions { emoji }` → `{ reactions, myReactions }` | UpdateCard | `toggleOfficialReaction`, `myOfficialReactions` |
| Mute | `PUT /api/v1/official/mute { muted }`. Muting never blocks safety alerts. | OfficialChatScreen bottom bar | `getOfficialMuted`, `setOfficialMuted` |
| Category preferences | `GET` / `PUT /api/v1/me/official-prefs { category, enabled }`. The server rejects `safety: false`. | OfficialInfoScreen | `getOfficialPrefs`, `setOfficialPref` |
| Realtime | Socket `official:update` `{ update }`: bump unread and the preview, and append to the thread if it is open. Socket `official:unsend` `{ id }`: remove the card. | HomeScreen, OfficialChatScreen | wire in HomeScreen and OfficialChatScreen |
| Push | A normal push for each update, respecting mute and category. Safety alerts always push. | n/a | n/a |

**Admin side** (admin_web, later; see the admin note in the prototype):
- `POST /admin/hopechat/updates` creates or schedules an update, in Asia/Dhaka time. Audience can be everyone, or a filter by country, app version, platform and language.
- `GET /admin/hopechat/updates` lists updates with delivered, read, tap and reaction counts.
- `DELETE /admin/hopechat/updates/:id` unsends an update, with a reason, and is logged.
- Only Super admin can send. A safety alert needs a second admin to approve it. Sends go out in batches, and each one is written to the audit log.

## 2. Chat list extras

| Need | Detail | Used by | Swap |
|---|---|---|---|
| Muted state on rows | `PUT /api/v1/chats/:id/mute` already exists. Add `isMuted` (and `mutedUntil`) to each item of `GET /api/v1/chats`, and to the v2 list. | `components/home/ConversationItem.tsx` takes `muted` and shows a grey badge and a bell-off icon. HomeScreen doesn't pass it yet. | Map `isMuted` into `ConversationSummary` and pass `muted` in HomeScreen |
| Pinned state | The `/api/v1/chats/:id/pin` endpoint exists. Make sure `isPinned` is in the list payload so the pin icon shows. | ConversationItem | same |
| Chithi card count | Ready: uses `useChirkutBadge().unread`. Optional: `sealedCount` and `anonymousCount` for "2 sealed letters · one is anonymous". | `components/home/ChithiCard.tsx` | n/a |
| Message-request preview blur | UI only, not built yet. | MessegeRequestScreen | n/a |

## 3. Inside a conversation

Most of this is Ready. The prototype items below were **not built** because nothing exists for them yet. The UI hooks they would use are named.

| Feature | Needed | Where it would plug in |
|---|---|---|
| Files in the attach sheet | Upload endpoint for message kind `file` `{ name, mime, size, url }` (encrypted like other media), and a bubble for it | `components/message/v2/AttachSheet.tsx`, then an InboxContext handler, then ChatMessageBox |
| Share a Hopenity post or a Chithi from the composer | Composer handlers (posts arrive today only through `pendingShare`) | AttachSheet |
| Stickers and GIFs | `GET /api/v1/stickers/packs` → `[{ id, name, stickers: [{ id, url }] }]`; message kind `sticker` `{ packId, stickerId, url }` | Composer tray and a ChatMessageBox renderer |
| Product message kind | Optional. Product links already render through ProductCardPreview. A first-class kind `product` `{ productId, title, priceBDT, image, sellerName, inStock }` would remove the link fetch. | ChatMessageBox |
| Voice waveform | Waveform peaks (for example 48 values from 0 to 1) in the voice message payload. The recorder waveform is decorative today. | `components/message/VoiceRecorder.tsx`, AudioPlayer |
| Pinned messages | `GET /api/v2/chats/:id/pins`, `POST` / `DELETE /api/v2/chats/:id/messages/:mid/pin`; socket `message:pinned` `{ chatId, messageId, pinned }` | PinnedMessagesScreen (still an empty state), group thread header |
| "Active now" in the header | Presence. See §7. | MessageHeader |
| Forward limit ("after five forwards, one chat at a time") | `forwardCount` on the message, incremented by the server on forward | ForwardModal |
| Chat with a seller from Hoppi | Conversation type `shop` with the product attached as the first message | Inbox |

## 4. Chat info and groups

All mocks are in `src/services/v2/chatInfo.ts`.

| Feature | Needed | Used by | Swap |
|---|---|---|---|
| Shared photos, files and links | `GET /api/v2/chats/:id/media?kind=photo\|video\|file\|link&cursor=` returns one of these shapes: photo `{ id, url, thumbUrl, createdAt }`, file `{ id, name, mime, size, url, createdAt }` or link `{ id, url, title, createdAt }`. With E2EE the server may only hold encrypted blobs; if so, build this index on the device from decrypted messages instead. | MediaFilesLinksScreen, FilesScreen, LinksScreen | `getSharedPhotos`, `getSharedFiles`, `getSharedLinks` |
| | App change too: pass `conversationId` in `MediaTab` params (RootNavigator and the screens). | | |
| Theme catalogue | Optional: `GET /api/v1/chat-themes` → `[{ id, name, bg: string[], incoming, outgoing }]`. Saving (`/api/v1/chats/:id/theme`) and the `chat_theme_updated` socket event already work. | ThemeScreen | `getThemePreviews` |
| Verified safety number | `POST /api/v2/chats/:id/verified { peerUserId, verified }`. The app also needs a QR encoder and scanner (a new dependency, for example `react-native-qrcode-svg`). The code shown today is a decorative pattern. | SafetyNumberScreen | n/a |
| "Who can add people" | `addPolicy: 'everyone'\|'admins'` on group create and update | GroupSetupScreen, GroupInfoScreen | n/a (not in the UI yet) |
| Member roles | `members[].role: 'owner'\|'admin'\|'member'`. Only `isAdmin` exists today. | GroupInfoScreen | n/a |
| Join requests | `GET /api/v2/groups/:id/join-requests`, plus approve and deny | GroupInfoScreen ("admins see member requests first") | n/a |
| Invite link on/off | `DELETE /api/v2/groups/:id/invite-link` (revoke). Creating a link already exists. | GroupInfoScreen | n/a |

## 5. Booking for callers (New automation)

All mocks are in `src/services/v2/bookingCaller.ts`. These parts are already real and unchanged: `fetchWalletBalanceUSD`, `createWalletTopupCheckout`, `createBooking` (which returns `insufficientBalance` and `requiredUSD`), `requestBookingCancellation`, `reportBooking` and `refundedAmount`.

| Feature | Needed | Used by | Swap |
|---|---|---|---|
| Creator policy and auto-confirm | Add to `GET …/premium-calls/profile/:userId`: `autoConfirm`, `ratingAvg`, `callsCount`, `policy: { freeChangeHours, fullRefundHours, noShowMinutes, confirmWithinHours, payoutDelayHours }` | BookCallScreen (policy lines, pay sheet), BookingConfirmedScreen | `getCreatorBookingMeta`, `getCreatorBookingMetaSync` |
| Booking status on create | `createBooking` returns `status: 'PENDING'\|'CONFIRMED'` | BookCall → BookingConfirmed `{ bookingId, pending }` | n/a |
| Next free time on cards | `nextFreeAt` (ISO) on each `GET …/premium-calls/directory` card | BookingScreen cards | `nextFreeLabel` |
| Popular this week | Ordering or a flag on the directory | BookingScreen | `popularThisWeek` |
| Refund preview | `GET …/premium-calls/bookings/:id/refund-preview` → `{ refundAmount, fraction, reason }` | BookingCancelScreen | `getRefundPreview` (calculated on the device today) |
| Instant cancel | `POST …/premium-calls/bookings/:id/cancel { reason }`: applies the policy refund to the wallet right away and sets `refundedAmount` and `refundedAt` | BookingCancelScreen | `cancelBookingNow` (falls back to `cancel-request` today), then set `CANCEL_IS_INSTANT = true` |
| Instant reschedule | `PATCH …/premium-calls/bookings/:id/reschedule { scheduledAt }`: inside the free window it confirms at once. It re-checks clashes, notifies the creator and moves the reminders. | BookingRescheduleScreen | `rescheduleBooking` (a no-op in debug, "not available" in release) |
| Rating | `POST …/premium-calls/bookings/:id/rating { stars, tags[] }`; also `ratingAvg` on the profile | BookingRateScreen | `submitBookingRating` |
| Creator presence | See §7 | BookingWaitingRoomScreen | `getCreatorPresence` |
| Auto-refund when not confirmed | `confirmBy` (ISO) on PENDING bookings. A scheduled job cancels them at that time, refunds fully, and sends a push saying why. | BookingConfirmedScreen (pending state) | `confirmDeadline` |
| No-show refund | Track joins in the call room on the server. If the creator hasn't joined `noShowMinutes` after the start, a job sets `NO_SHOW`, refunds, and pushes to the caller. | BookingNoShowScreen (reads the existing `refundedAmount` and `refundedAt`) | n/a |
| Payout hold | `payoutAt` on the booking, 24 h after the call. `reportBooking` inside that window pauses the release. | BookCall pay sheet, BookingRateScreen | `payoutAt` |
| Reminders | Server push 1 h and 10 min before the call, to both sides. Today `bookingNotifications.ts` schedules only local reminders. | n/a | Keep the local ones as a fallback |

## 6. Booking for creators (New)

All mocks are in `src/services/v2/bookingCreator.ts`. These parts are real: the timeline, money and "Needs you" (from `fetchMyBookings('callee')`), Accept and Decline (`confirmBooking`, `rejectBooking`), and PremiumCallSetup's save.

| Feature | Needed | Used by | Swap |
|---|---|---|---|
| Booking rules | `GET` / `PATCH …/premium-calls/rules` → `{ autoConfirm, minNoticeHours, windowDays, breakMinutes, maxCallsPerDay, changeCutoffHours, refundCutoffHours, paused, daysOff: [{ from, to }] }`. These must be **enforced** in `…/profile/:id/slots/:date` and in `createBooking`. When `autoConfirm` is false, bookings stay PENDING. | BookingRulesScreen | `getBookingRules`, `saveBookingRules` |
| "Handled for you" summary | `GET …/premium-calls/automation/summary?range=week` → `[{ kind: 'reminders'\|'changes'\|'refunds'\|'payouts', count, detail }]` | CreatorDashboardScreen | `getHandledForYou` |
| Response deadline | `respondBy` on PENDING bookings. This is the same job as `confirmBy` in §5. | BookingRequestScreen | `getRequestDeadline` |
| Caller on a booking | `caller: { id, name, avatarUrl }` in `CallBooking`. Today the screen shows "A caller". | BookingRequestScreen, CreatorDashboardScreen | Read it in the screen |
| Suggest another time | `POST …/premium-calls/bookings/:id/suggest-times`: sends the creator's open slots to the caller, and the caller picks one (push, plus a caller screen later) | BookingRequestScreen | `suggestAnotherTime` |
| Pending vs released money | A wallet-ledger figure for payouts held and released. Today it is calculated on the device from booking statuses. | CreatorDashboardScreen | n/a |
| Hope Wish on/off | An explicit `hopeWishEnabled` flag. Today an empty price means off. | PremiumCallSetupScreen | n/a |
| Push for a new request | The push payload should carry `{ type: 'BOOKING_REQUEST', bookingId }` so a tap opens `BookingRequest { bookingId }`. The tap handler is not wired yet. | BookingRequestScreen | `getSampleRequest` (delete once every entry passes an id) |

## 7. Presence (shared)

One feature, used by the thread header ("Active now"), chat info and the booking waiting room.

- `GET /api/v1/users/:id/presence` → `{ online, lastSeenAt }`.
- Socket `presence:update` `{ userId, online, lastSeenAt }`, sent to contacts only, and respecting a "hide active status" privacy setting.
- Swap: `getCreatorPresence` in `bookingCaller.ts`. Check that MessageHeader's "Active now" line reads real presence and doesn't fall back to a constant.

## 8. Alerts tab

Mocks are in `src/services/v2/alerts.ts`. The existing `GET /api/v1/notifications` source is kept.

| Need | Detail | Swap |
|---|---|---|
| HopeChat categories | Add `category: 'calls'\|'bookings'\|'requests'\|'chithi'` and an `action: { label, route, params }` to notification rows, and support `?category=` filtering. Types: `MISSED_CALL` (Call back), `BOOKING_CONFIRMED` and `BOOKING_REMINDER` (Join → `BookingWaitingRoom { bookingId }`), `BOOKING_COMPLETED` (Rate → `BookingRate { bookingId }`), `GROUP_JOIN_REQUEST` (Review), `CHITHI_RECEIVED` (Open → `Chirkut`). | `fetchMockAlerts` |
| Action routes | The mock "Call back" and "Review" actions open `NewChat` as placeholders. Point them at the call or chat-info flow once real rows carry params. | NotificationsScreen |

## 9. Chithi, menu and sign-in

- **Chithi reply** (ChirkutNoteScreen): shown only when `note.sender.userKey` is set. It opens NewChat today. It should open or create a DM with that user (the existing peer-chat create call), then go to Inbox. No new endpoint is needed.
- **Menu counts** ("1 today", "2 sealed"): need a small `GET /api/v1/me/hopechat-summary` → `{ bookingsToday, sealedChithi }`. These are not rendered yet.
- **Device approval:** to show "iPhone 13 · Dhaka", the `requiresApproval` login response needs `deviceName` with the model and city, plus `expiresAt`, which is already used. "I don't have that phone" needs an email-verification fallback endpoint.
- **Settings rows** still hidden in the old code (read receipts, typing indicator, who can message me, quiet hours): re-enable them in SettingsScreen when they ship. Quiet hours needs a new settings field. Storage shipped in Phase 1 and is device-only (`src/services/v2/storage.ts`, real cache sizes, no backend).
- **Devices and sessions (New, Phase 1 UI built):** DevicesScreen uses `src/services/v2/devices.ts`, which is a mock in debug builds and shows only this phone in release. Needs `GET /api/v1/auth/sessions` → `[{ id, deviceName, platform, city, lastUsedAt, current }]` and `DELETE /api/v1/auth/sessions/:id` (revokes that session's tokens and its push/VoIP tokens).
- **Report with messages (New):** the block-or-report sheet says "Sends a report to HopeChat to review", because `reportAbuse.ts` posts only the person and chat id to `/api/v1/reports`. To match the prototype ("Sends the last 5 messages"), the app must decrypt the last 5 messages on the device and send them only when the reporter opts in. That needs a `messages: [{ id, senderId, text, sentAt }]` field (max 5) on `POST /api/v1/reports`, stored only with the report.
- **Lock-screen previews (Partial):** the setting is stored on the device (`src/services/v2/notifPrefs.ts`, off by default), and local Notifee banners respect it. Remote pushes iOS displays without app code still carry the text. The server needs the user's preference (`showPreviews: boolean` in user settings) and should send "New message" without a sender or preview when it is off.

## 10. Calls

The call states are Ready: the change is visual only, driven by LiveKit connection states and the `call_ringing` socket event.

- **Call history (New, Phase 1 UI built):** CallHistoryScreen uses `src/services/v2/callHistory.ts`, which is a mock; its Menu row appears only when `V2_MOCKS_ENABLED`. Needs `GET /api/v2/calls?filter=all|missed&cursor=` → `{ items: [{ id, conversationId, peerUserId, peer: { name, avatarUrl }, kind: 'audio'|'video', direction: 'in'|'out', status: 'answered'|'missed'|'declined'|'failed', startedAt, durationSec }], nextCursor }`. Calls today exist only as per-chat call_log messages.

One optional item: the incoming-call "Message" reply (decline and send a canned text) needs IncomingCallScreen to open `Inbox` and send through the existing send path. No backend change is needed.


---

# Part 2: prototype features added after sections 1–10

Sections 11–17 cover the feature areas prototyped later (group management, pins, chat lock, expression, interactive chat, shop in chat, ads). Same rules as above: the paths are proposals, and every mock lives in `src/services/v2/` behind `V2_MOCKS_ENABLED` from `mockFlag.ts`.

**The adapter files named below do not exist yet.** The code phase creates them. Each will follow the existing pattern: a `// MOCK(backend): …` comment on every function that returns sample data, and `V2_MOCKS_ENABLED` checked inside the adapter so release builds show an empty or "not available yet" state instead of sample data.

**Status words.** Ready means the route or model was found in `post4-blood-backend` (or the app's `src/services`), and the proof is named. New means it was not found. Partial means a nearby piece exists, and the gap is stated.

**Two traps to know before reading on:**
- **v1 groups are not chat groups.** `/api/v1/groups` (`src/api/v1/group/groupRouter.ts`, models `Group`, `GroupMember`, `GroupQuestion`, `GroupUserBan`) is the Hopenity community feature. It already has roles, join approval, bans and member lists, but it is a different product from a HopeChat group chat. Chat groups are `ChatThread` rows with `isGroup = true`, served by `/api/v2/groups` (`src/api/v2/groups/`). Do not wire HopeChat to the v1 group routes, and do not assume the v1 `Group` model's features exist on `ChatThread`.
- **Content is E2EE ciphertext.** In the app, v2 message `content` is `HC1:` (1:1) or `HCG1:` (group) plus base64 ciphertext (`src/services/e2ee/conversationCrypto.ts`, `groupConversationCrypto.ts`). The server stores `ChatMessage.content` and a separate `preview` column. Anything below that says "the server must read the message" is flagged as an E2EE conflict, with the safe option.

---

## 11. Group management (New)

Mocks in `src/services/v2/groupAdmin.ts` (new). Screens `grpmanage` through `grpleft`.

**What exists today (Ready), all in `src/api/v2/groups/groupsRouter.ts`:**
- `POST /api/v2/groups`, `GET` / `PATCH /api/v2/groups/:groupId`
- `POST /api/v2/groups/:groupId/members`, `DELETE …/members/:userId`, `DELETE …/members/me`
- `PATCH …/members/:userId` (`setMemberRole`, sets `isAdmin` true or false)
- `POST` / `DELETE …/invite-link`, `GET` / `POST /api/v2/groups/join/:code`
- Model `ChatThread` (`prisma/schema/messaging.prisma`): `groupAdminUserIds String[]`, `createdByUserId`, `groupInviteCode`, `mutedByUserIds`. The group limit is `MAX_GROUP_SIZE` in `groupsService.ts`.

**What is missing.** Roles are a single admin array, so there is no owner or per-admin rights. There is no member mute, no ban, no join-request queue, no slow mode, no announcement mode, no invite expiry or use limit, and no audit log. `createdByUserId` can serve as the owner until a real role column exists. Section 4 already lists member roles, join requests and invite revoke; this section replaces those rows with the full design.

### Data model

```prisma
// Replaces ChatThread.groupAdminUserIds as the source of truth.
// Migrate: createdByUserId -> OWNER, groupAdminUserIds -> ADMIN, everyone else -> MEMBER.
model ChatGroupMember {
  id           Int       @id @default(autoincrement())
  threadId     Int
  userId       String
  role         String    @default("MEMBER")   // OWNER | ADMIN | MEMBER
  rights       Json?     // admins only: { editInfo, addMembers, approveJoins, pin, deleteOthers, ban }
  mutedUntil   DateTime? // null = not muted; far-future date = until unmuted
  joinedVia    String?   // CREATED | ADDED | INVITE_LINK | REQUEST
  addedById    String?
  status       String    @default("ACTIVE")   // ACTIVE | LEFT | REMOVED | BANNED
  joinedAt     DateTime  @default(now())
  @@unique([threadId, userId])
  @@index([threadId, status, role])
}

// Added to ChatThread (group threads only):
//   whoCanSend        String  @default("ALL")      // ALL | ADMINS (announcement mode)
//   whoCanEditInfo    String  @default("ALL")      // ALL | ADMINS
//   whoCanAdd         String  @default("ADMINS")   // ALL | ADMINS   (this is addPolicy in section 4)
//   whoCanPin         String  @default("ADMINS")   // ALL | ADMINS
//   slowModeSeconds   Int     @default(0)          // 0, 10, 30, 60, 300, 900, 3600
//   approveNewMembers Boolean @default(false)

model ChatGroupInvite {
  id               Int       @id @default(autoincrement())
  threadId         Int
  code             String    @unique
  createdById      String
  expiresAt        DateTime?
  maxUses          Int?
  useCount         Int       @default(0)
  requiresApproval Boolean   @default(false)
  revokedAt        DateTime?
}

model ChatGroupJoinRequest {
  id          Int       @id @default(autoincrement())
  threadId    Int
  userId      String
  inviteId    Int?
  status      String    @default("PENDING")   // PENDING | APPROVED | DECLINED
  decidedById String?
  decidedAt   DateTime?
  createdAt   DateTime  @default(now())
  @@unique([threadId, userId, status])
}

model ChatGroupBan {
  threadId    Int
  userId      String
  bannedById  String
  reason      String?
  createdAt   DateTime @default(now())
  @@id([threadId, userId])
}

// Admin audit trail. Admins only. Delete rows older than 30 days (nightly job).
model ChatGroupAction {
  id        Int      @id @default(autoincrement())
  threadId  Int
  actorId   String
  action    String   // PROMOTE | DEMOTE | MUTE | UNMUTE | REMOVE | BAN | APPROVE | DECLINE | PERMS | INVITE_RESET | PIN | UNPIN | DELETE_MSG
  targetId  String?
  detail    Json?
  createdAt DateTime @default(now())
  @@index([threadId, createdAt])
}
```

### Endpoints

| Need | Endpoint | Used by | Swap |
|---|---|---|---|
| Member list with role, mute and join source | `GET /api/v2/groups/:groupId/members?q=&cursor=` → `[{ userId, name, image, role, mutedUntil, joinedVia, joinedAt }]`. Today member data is inside `GET /:groupId`. | grpmembers, grpmembersearch | `getGroupMembers` |
| Promote or demote | Extend `PATCH …/members/:userId` to `{ role: 'ADMIN'\|'MEMBER', rights? }`. Keep `{ isAdmin }` working until the app ships. Owner only for rights changes. | grpmemberadmin, grpadminrights | `setMemberRole` |
| Mute a member | `PUT …/members/:userId/mute { duration: '1h'\|'8h'\|'1w'\|'forever' }`, `DELETE` to unmute | grpmute | `muteMember` |
| Remove | `DELETE …/members/:userId?deleteRecent=true&ban=true`. Extends the existing route. | grpremoveconfirm | `removeMember` |
| Admin list and rights | `GET …/admins`, `PUT …/admins/:userId/rights` (owner only) | grpadmins, grpadminrights | `getAdminRights`, `setAdminRights` |
| Group permissions | `PATCH /api/v2/groups/:groupId` accepts `whoCanSend`, `whoCanEditInfo`, `whoCanAdd`, `whoCanPin`, `slowModeSeconds`, `approveNewMembers` | grpperms, grpannounce, grpslow | `updateGroupPermissions` |
| Invite link | `POST …/invite-link { expiresAt?, maxUses?, requiresApproval? }` (extends the existing route), `GET …/invite-link` → `{ code, url, expiresAt, maxUses, useCount, requiresApproval }`, `DELETE` revokes, `POST …/invite-link/reset` revokes and creates. The QR is drawn on the app. | grpinvite, grpinviteset, grpresetlink | `getInviteLink`, `resetInviteLink` |
| Join by link | `POST /api/v2/groups/join/:code` returns `{ status: 'JOINED'\|'PENDING' }` | join screen | n/a |
| Join requests | `GET …/join-requests`, `POST …/join-requests/:requestId/approve`, `POST …/join-requests/:requestId/decline { ban? }`, plus a bulk form `POST …/join-requests/decide { ids, decision }` | grprequests | `getJoinRequests`, `decideJoinRequests` |
| Recent actions | `GET …/actions?cursor=` (admins only, last 30 days) | grplog | `getGroupActions` |
| Leave and transfer | `DELETE …/members/me?newOwnerId=`. If the owner leaves with no `newOwnerId`: longest-serving admin, then longest-serving member. | grpleaveowner, grpleaveconfirm | `leaveGroup` |

### What the server must enforce

- Every action checks the caller's role and the specific right. UI hiding is not enough. The owner is never removable, mutable or demotable by an admin. An admin cannot act on another admin unless the owner granted `ban` and `deleteOthers`.
- `whoCanSend = ADMINS`: `POST /api/v2/chats/:chatId/messages` (`messagingRouter.ts`) returns 403 to non-admins in that thread. A muted member (`mutedUntil` in the future) gets 403 with `mutedUntil` in the body.
- `slowModeSeconds`: reject a send from a non-admin if their previous send in the thread was less than N seconds ago. Return 429 with `retryAfterSeconds`, so the app can run the countdown on the send button. Keep the last-send time in Redis, keyed by thread and user. Admins are exempt.
- Banned users cannot rejoin through any link. Joining via `ChatGroupInvite` checks expiry, `maxUses` and revocation in one transaction (increment `useCount` with a conditional update), then respects `MAX_GROUP_SIZE`.
- Member add by anyone follows `whoCanAdd`. `approveNewMembers` turns every add and link join into a `PENDING` request.
- A role, permission or invite change posts one system message in the group ("Rahim is now an admin") and one `ChatGroupAction` row.
- "Delete recent" on removal marks that user's messages from the last 24 hours as deleted for everyone (`ChatMessage.deletedAt`). Do this in the same transaction as the removal.

### Push and notifications

- Promoted to admin, rights changed, muted, removed, banned: push to that person only. Declined requests send no push.
- Join request: push to admins who hold `approveJoins`, batched ("3 people want to join"). The existing `GROUP_JOIN_REQUEST` alert type (§8) is the row.
- Approved: push to the requester. Group permission changes: no push, a system message only.
- A muted member still receives messages. Muting limits sending, not receiving.

### Privacy and E2EE

- Roles, mutes and permissions are metadata the server already has, so none of this conflicts with E2EE.
- **Group keys:** removing or banning a member must rotate the sender key (`senderKey.ts`, `groupKeyring.ts` in the app). Otherwise the removed person can still decrypt new messages. The server cannot do this alone: the next sender distributes a new key to the remaining members. Add a `keyEpoch Int` on `ChatThread` that increments on every removal, and have the app compare it before encrypting.
- "Delete recent" works on message ids and senders, which the server sees, so it needs no plaintext.
- The audit log stores user ids and action names, never message text.

---

## 12. Pinned messages (New)

Mocks in `src/services/v2/pinnedMessages.ts` (new). Screens `grpmsgactions`, `grppin*`, `grpthreadpins`, `grpdmpins`, `grppinned`, `grpunpin*`. This extends the one-line row in §3.

**Do not confuse with chat pinning.** `PATCH /api/v2/chats/:chatId/pin` and `PATCH /api/v1/chats/:chatId/pin` (`messagingRouter.ts`, `chatRouter.ts`) pin a conversation to the top of the chat list. Message pins are new, and there is nothing in `prisma/schema/messaging.prisma` or `chat.prisma` for them.

```prisma
model ChatPinnedMessage {
  id         Int       @id @default(autoincrement())
  chatKind   String    // DM | GROUP
  chatId     Int       // ChatThread.id (v2) or Chat.id (v1)
  messageId  Int
  pinnedById String
  scope      String    @default("EVERYONE")   // EVERYONE | SELF   (SELF is allowed in DMs only)
  ownerId    String?   // set when scope = SELF; the only user who can see it
  expiresAt  DateTime? // 24h, 7d, or null = forever
  createdAt  DateTime  @default(now())
  @@index([chatKind, chatId, createdAt])
  @@unique([chatKind, chatId, messageId, scope, ownerId])
}
```

| Need | Endpoint | Swap |
|---|---|---|
| List | `GET /api/v2/chats/:chatId/pins` → `[{ messageId, pinnedById, scope, expiresAt, createdAt, preview }]`, newest first, expired rows removed | `getPins` |
| Pin | `POST /api/v2/chats/:chatId/messages/:mid/pin { scope: 'EVERYONE'\|'SELF', duration: '24h'\|'7d'\|'forever' }` | `pinMessage` |
| Unpin one | `DELETE /api/v2/chats/:chatId/messages/:mid/pin` | `unpinMessage` |
| Unpin all | `DELETE /api/v2/chats/:chatId/pins` (own self pins in a DM, or every pin if the caller is allowed) | `unpinAll` |
| Socket | `message:pinned { chatId, messageId, pinned, scope, expiresAt }`, sent for `EVERYONE` pins only | wire in the thread screens |

### What the server must enforce

- Cap of 5 active pins per chat for `EVERYONE` pins, returning 409 with `{ code: 'PIN_LIMIT' }` so the app can show `grppinlimit` and offer to replace the oldest. `SELF` pins have their own cap of 5 per user per chat.
- In groups, `EVERYONE` is the only scope. Pinning requires `whoCanPin = ALL`, or an admin (and an admin needs the `pin` right, §11). Otherwise 403 (`grppindenied`).
- In a DM, either person may pin for everyone. A `SELF` pin is never sent to the other person: no socket event, no push, no system message, and it is excluded from the other person's `GET …/pins`. This is the most important rule on this screen.
- Reject a pin on a deleted or "deleted for me" message.
- Expiry: filter on `expiresAt` at read time, and run a cleanup job. Do not rely on the app to expire pins. The app also refreshes on foreground.
- When a message is deleted for everyone, its pin is deleted too.

### Push and notifications

- No push for a pin. An `EVERYONE` pin posts a small system line in the thread ("Rahim pinned a message"), which follows normal mute rules. A `SELF` pin posts nothing.

### Privacy and E2EE

- The server holds only message ids. The pinned banner text comes from decrypting the message on the device. Do not copy plaintext into the pin row, and treat `ChatMessage.preview` as server-visible (see §17 for the check that it is generic for encrypted messages).

---

## 13. Chat lock and hidden chats (New, mostly on the device)

Mocks in `src/services/v2/chatPrivacy.ts` (new). Screens `lk*` (18) and `hd*` (12).

**This is a device feature.** The server needs almost nothing:

| Part | Where it lives |
|---|---|
| Lock on or off for a chat, passcode hash, Face ID or fingerprint preference | Device only: Keychain / Keystore plus local storage. The server never sees it. |
| Hidden flag and the secret code hash | Device only. Multi-device sync is optional (below). |
| Shake gesture, cooldown (5 tries, then 30 s, 1 min, 5 min), hide content in the app switcher | Device only |
| Reset the lock with the account password | **Ready.** `POST /api/v1/auth/login` (`src/api/v1/auth/authRouter.ts`) re-authenticates. After success the app clears the local lock. No new endpoint. |
| Honest copy | "A screen lock, not extra encryption." A locked chat is already end-to-end encrypted. The lock only stops someone holding the unlocked phone. |

**Say this plainly to users and in the app review notes:** chat lock does not make messages safer in transit or at rest on the server. It does not protect against someone who knows the passcode, and a reset by password deletes the lock but does not delete any messages.

### What the server must do (the only server work)

These rules need the server to know which chats are locked or hidden for a user. That conflicts with "the server never sees it". Two options:

1. **Device-side only (recommended, no server data).** A notification service extension on iOS (and a data-only push handled by a headless task on Android) receives the push, checks the local lock list, and rewrites the text before display. The server sends the same push as always. Unread counts, search and the tab badge are computed on the device from the local lock list. The server learns nothing.
2. **Server-assisted (only if the extension is not feasible).** Store one flag per user and chat in the encrypted chat settings blob (below). The server cannot read that blob, so it still cannot filter. In practice option 2 requires a plaintext flag, which is a privacy loss. Avoid it.

If a plaintext flag is ever accepted, this is the minimum:

```prisma
// Optional. Do not build unless option 1 proves impossible.
model ChatUserPreference {  // existing model, prisma/schema/chat.prisma
  // ADD:
  lockedNotifyMode String? // null | GENERIC | SILENT
}
```

and the server must then:

| Rule | Detail |
|---|---|
| Notification text | For `GENERIC`: push title "HopeChat", body "New message", no sender name, no preview. For `SILENT`: no visible notification (data push only, no sound, no badge). Applies in `pushNotificationService.sendMessageNotification` (`src/services/pushNotificationService.ts`). |
| Unread badge and tab badge | Exclude those chats from `GET /api/v2/chats/unread-count` (`messagingRouter.ts`) and from the app-icon badge count in the push payload. |
| Search | Exclude those chats from any server search. In-chat search is device-side anyway (§16). |
| Chat list payload | A hidden chat is still returned by `GET /api/v2/chats` (the app filters it), so the server does not need to hide it. Do not add a "hidden" filter server-side: it would tell the server which chats are secret. |
| Call and group notifications | Calls from a hidden chat still ring. Group mentions in a locked group show the generic text. |

### Multi-device

- A new device does not inherit the lock or the hidden list. After approval (`DeviceApprovalRequest`, `E2eeDevice`), the user sets the lock again. If sync is wanted later, put the hidden set in the encrypted vault (`PUT /api/v1/e2ee/vault`, `src/api/v1/e2ee/e2eeRouter.ts`, model `E2eeKeyVault`) as a client-encrypted field. That route exists today, so no new endpoint is needed.

### Privacy and E2EE

- No conflict with E2EE, as long as option 1 is used. Never log lock failures server-side. Never send the passcode hash or the secret code anywhere.

---

## 14. Themes, emoji and effects

Mocks in `src/services/v2/expression.ts` (new). Screens `fx*` (18).

### What is Ready

| Piece | Proof |
|---|---|
| Per-chat theme, saved per user | `GET` / `PATCH /api/v1/chats/:chatId/theme` (`src/api/v1/chat/chatRouter.ts`), stored in `ChatUserPreference.theme` (`prisma/schema/chat.prisma`). The server emits socket `chat_theme_updated` (`src/api/v1/chat/chatService.ts`). **Note:** it is one value per user, not shared. |
| Any-emoji reactions | `POST /api/v2/chats/:chatId/messages/:messageId/react` (`messagingRouter.ts`). `reactToMessage` in `messagingService.ts` only checks the length (16 characters or fewer), and `ChatMessageReaction.emoji` and `MessageReaction.emoji` are plain strings. No emoji list to extend. |
| Reaction details (who reacted) | `GET /api/v2/chats/:chatId/messages/:messageId/reactions` (`messagingRouter.ts`, `getMessageReactions`). It was found, so the "list reactors" read is not needed. |
| Remove own reaction | The same `react` route toggles: sending the same emoji again removes it (`messagingService.ts`, the `existing.emoji === emoji` branch). |
| Sticker library | `GET /api/v1/stickers` and `/api/v2/stickers` (`src/api/v1/sticker/stickerRouter.ts`), models `StickerPack` and `Sticker` (`prisma/schema/sticker.prisma`, with `IMAGE` and `TEXT` kinds and Bangla and English `keywords`). §3 says `GET /api/v1/stickers/packs`. The real path is the root `/stickers`, and the pack fields are `name`, `name_bn`, `status` and `position`. |
| Word-effect relay | Socket `word_effect { chatId, emoji, word }` is relayed to the chat room (`src/services/socketService.ts`). This covers live play. Phrase lists and toggles are New. |

### What is New

| Need | Detail | Swap |
|---|---|---|
| Theme catalogue | `GET /api/v1/chat-themes` → `[{ id, name, bg: string[], incoming, outgoing, wallpaperUrl?, animated, version }]`. Version it so an old app falls back to a flat colour for an unknown id. (§4 lists the simpler form.) | `getThemePreviews` |
| Shared theme | Today the theme is per user. To sync: add `ChatTheme { chatKind, chatId, themeId, setById, updatedAt }`, make `PATCH …/theme` write it, emit `chat_theme_updated` to both people, and post one system message ("Rahim changed the theme"). For groups, only an admin with `editInfo` may change it (§11). | `setChatTheme` |
| Apply to all chats | `PUT /api/v1/me/default-theme { themeId }`: used when a chat has no `ChatTheme` row. | `setDefaultTheme` |
| Wallpaper | Local only. Blur and dim are per-chat local settings. Sync is opt-in and, if added, uploads through `/api/v1/upload` and stores `wallpaperUrl` on `ChatTheme`. Uploaded wallpapers need the same moderation as other uploads. | n/a |
| Reaction preferences | `GET` / `PUT /api/v1/me/expression-prefs { quickReactions: string[] (6), bigEmoji, effectsEnabled, wordEffects: { [phrase]: bool }, gifWifiOnly }`. Per user. | `getExpressionPrefs`, `setExpressionPrefs` |
| Installed sticker packs | `GET` / `PUT /api/v1/me/sticker-packs` (ordered list of installed pack ids). The store view is `GET /api/v1/stickers` plus `installed: bool`. Add `manifest { size, format: 'webp'\|'lottie' }` to each pack. | `getInstalledPacks` |
| GIF search proxy | `GET /api/v1/gifs/search?q=&cursor=` and `/trending`: the server calls Giphy or Tenor. | `searchGifs` |
| Send with effect | An `effect` field (`confetti`, `balloons`, `slam`, `invisible_ink`, …) on the message, validated against an allow-list. The recipient plays it once. | `sendWithEffect` |
| Emoji keyword index (Bangla and romanised) | Static JSON shipped in the app. No server work. | n/a |

### What the server must enforce

- Reaction and effect names are validated. Unknown values are stored as plain, never executed.
- GIF proxy: rate limit per user, cache results, and **never forward the user id, device id or chat id to Giphy or Tenor**. Send the query only, plus a coarse locale. Use the server's own API key. This also hides the user's IP from the provider.
- A theme change in a group needs the `editInfo` right. In a DM, either person may change it, and the other sees a system message, so it is never silent.
- An effect never changes the message body, so a client that does not know the effect still shows the text.

### Push and notifications

- A reaction pushes only to the message author, following mute rules (no change to today's behaviour). Theme changes and effects send no extra push. The notification text for an effect message is the normal message text.

### Privacy and E2EE

- Reactions, theme ids, pack ids and effect names are metadata the server already sees. **Invisible ink is a client effect:** the message is delivered and encrypted normally, and the "revealed" flag stays on the device. It protects against a glance, not against the recipient.
- Word effects are matched on the device against decrypted text, so the server never sees the phrase. The existing `word_effect` socket event sends the word to the server in plaintext (`socketService.ts`, `word.slice(0, 64)`). In E2EE chats, send only the `emoji`, and leave `word` empty.
- Accessibility: the app checks `AccessibilityInfo.isReduceMotionEnabled` and shows still frames. The backend only needs to keep the `animated` flag on themes.

---

## 15. More ways to chat

Mocks in `src/services/v2/interactive.ts` (new). Screens `ix*` (25). This section has the most E2EE conflicts. Each feature has a **Recommendation** line.

### Message types and the shared rule

Today `ChatMessage.messageType` is a free string with default `"text"` (`prisma/schema/messaging.prisma`). Add these types: `poll`, `location_live`, `product_cards`, `offer`, `order_update`, `cart_request`. Their structured payload goes **inside the encrypted `content`** unless the server must act on it. Where the server must act on it, the payload is a separate plaintext field, and that is called out below.

### 15.1 Polls (New)

```prisma
model ChatPoll {
  id          Int       @id @default(autoincrement())
  messageId   Int       @unique
  chatKind    String
  chatId      Int
  multiple    Boolean   @default(false)
  anonymous   Boolean   @default(false)
  closesAt    DateTime?
  closedAt    DateTime?
  closedById  String?
  options     ChatPollOption[]
}
model ChatPollOption { id Int @id @default(autoincrement()) pollId Int  position Int  @@index([pollId]) }
model ChatPollVote   { pollId Int  optionId Int  userId String  createdAt DateTime @default(now()) @@id([pollId, optionId, userId]) }
```

- `POST /api/v2/chats/:chatId/polls { options[], multiple, anonymous, closesAt }` creates the message and poll. `PUT …/polls/:pollId/vote { optionIds }` votes and changes votes. `POST …/polls/:pollId/close`. `GET …/polls/:pollId` → counts, `myVotes`, and a voter list only if not anonymous.
- The server enforces one vote set per user, 2 to 12 options, no votes after `closesAt`, and only the creator or a group admin can close. For anonymous polls the voter list is never returned to anyone, but `ChatPollVote.userId` is needed to stop double votes, so say so honestly in the UI.
- **E2EE:** the question and option text are encrypted in the message. The server stores option positions and counts only. Counts are plaintext metadata. Recommendation: accept this.
- Push: a poll is a normal message. Closing posts a system line. A vote sends no push.

### 15.2 Scheduled messages (New, E2EE conflict)

- **The conflict.** A server queue needs the server to hold content until `send_at`. The content is ciphertext, so the server can hold it, but the sender's session keys keep advancing (double ratchet, `doubleRatchet.ts`). A message encrypted now and sent in three days uses a stale ratchet state, and the recipient may fail to decrypt it, or an in-between message may use the same counter.
- **Recommendation: device-side scheduling, with a server wake-up only.** The app encrypts at send time, not at schedule time. The app keeps the draft locally and schedules a local notification and a background task. It sends when the time arrives. If the phone is off or the app is killed, the message sends late, and the app says so ("Sends when your phone is next online"). Nothing is added to the server.
- **If a true server queue is demanded:** encrypt with a one-off per-message key wrapped to the recipient's identity key (a sealed-box style message, not a ratchet message), store `{ chat, ciphertext, sendAt }` in `ChatScheduledMessage`, and have a worker insert it at `send_at`. The recipient must support that message type. This is a bigger build and weaker (no forward secrecy for that message). Offer it later, not at launch.
- If the server queue is built anyway: `GET /api/v2/chats/scheduled`, `PATCH …/scheduled/:id`, `POST …/scheduled/:id/send-now`, `DELETE …/scheduled/:id`. Cap at 50 per user. Cancel when the user is blocked, removed from the group, or the chat is deleted. Push to the sender when it sends or fails.

### 15.3 Translation (New, device-side)

- **Recommendation: on-device translation packs (about 38 MB, downloaded on Wi-Fi).** Keeps E2EE. Never send message text to a translation API. If product asks for cloud translation, make it a per-message, explicit "send this message to be translated" action with a warning, never automatic.
- Backend: store the per-chat setting only, `translateTo String?` in the user's chat preferences (`ChatUserPreference`, `prisma/schema/chat.prisma`). It could also stay local. Optional.

### 15.4 Voice transcripts (New, device-side)

- On-device speech-to-text (Bangla and English). Optional: the sender attaches the transcript to the message payload (inside the ciphertext), so the receiver does not need to transcribe. Needs nothing on the server beyond the waveform peaks already listed in §3.

### 15.5 Mentions (New)

- The app sends `mentions: [userId]` with the message. For E2EE the mention list must be readable by the server to notify through mute, so send it as a **plaintext array of user ids only** (`ChatMessage.mentionedUserIds String[]`), never the surrounding text. Names are inside the ciphertext.
- The server enforces that mentioned users are members. Push to a mentioned user **even if the group is muted** (but not if they muted mentions, a per-user flag), text "Rahim mentioned you".
- Unread mentions: `unreadMentions` per chat in `GET /api/v2/chats` (alongside `unreadByUser` in `ChatThread`), cleared when the message is read. `GET /api/v2/chats/:chatId/mentions` lists them for the `ixmentions` strip.

### 15.6 Saved messages (New)

- `GET /api/v2/me/saved`, `PUT` / `DELETE /api/v2/me/saved/:chatId/:messageId`. Model `SavedMessage { userId, chatKind, chatId, messageId, createdAt }`.
- **E2EE:** the server stores only the reference. The list screen decrypts the messages on the device. If the sender later deletes for everyone, the saved copy is gone too. That is expected, and the screen says so. Do not copy plaintext to a server-side "saved" table.

### 15.7 Reminders (New)

- `POST /api/v2/me/reminders { chatId, messageId, remindAt }`, `GET`, `PATCH` (snooze), `DELETE`. Model `MessageReminder { userId, chatKind, chatId, messageId, remindAt, doneAt }`.
- **Recommendation:** device-side local notifications with Done and Snooze actions, plus the server record for multi-device. The push text is generic ("Reminder: a message from Rahim"), because the server cannot show the message text. A worker sends the push at `remindAt` if no device has fired it.

### 15.8 Live location (New)

```prisma
model LiveLocationShare {
  id         Int      @id @default(autoincrement())
  chatKind   String
  chatId     Int
  userId     String
  startedAt  DateTime @default(now())
  expiresAt  DateTime            // 15m, 1h or 8h
  stoppedAt  DateTime?
  lastLat    Float?
  lastLng    Float?
  lastAt     DateTime?
}
```

- `POST /api/v2/chats/:chatId/live-location { duration }`, `PUT …/live-location/:id { lat, lng }` every 5 to 15 s (rate limited), `DELETE …/live-location/:id` to stop. Updates are streamed by socket `location:update { chatId, userId, lat, lng, at }` to chat members only.
- The server enforces: expiry (a job stops shares at `expiresAt` and clears `lastLat` and `lastLng`), one active share per user per chat, no updates after stop, and no history kept. Coordinates are deleted when the share ends.
- **E2EE conflict:** the server sees coordinates if it relays plaintext. **Recommendation:** send each update as ciphertext through the chat's session (`location:update { ciphertext }`), and let the server relay without reading. Keep only `expiresAt` and `stoppedAt` in plaintext. Drop `lastLat` and `lastLng` from the table. A recipient who joins mid-share gets the last update from the live socket or waits for the next one.
- Push: one push on start ("Rahim is sharing live location"), none for updates. A final system line on stop or expiry. The app needs the two-step permission (while-using, then always) and a background mode.

### 15.9 In-chat search (New, E2EE conflict)

- **The conflict.** The server holds ciphertext, so it cannot search message text.
- **Recommendation: an on-device index, built from decrypted messages as they are received and opened.** Search then covers only messages that device has decrypted. After a new install, the index is rebuilt as history is restored (`archive.ts`, `encryptedBackup.ts`), and the app says "Searching messages on this phone". Type filters (photo, link, file, voice) use `messageType` and media metadata, which the server does see, so they can use `GET /api/v2/chats/:chatId/media?kind=` from §4 or the same local index.
- Do not build a server-side text search endpoint for E2EE chats. The existing `/api/v1/search` (`src/api/v1/search/searchRouter.ts`) searches users, posts, pages and requests, not chat messages, and should stay that way.
- Exclude locked and hidden chats from any global search (§13).

### 15.10 Catch up (AI summary) (New, E2EE conflict)

- **The conflict.** A summary endpoint that takes a chat and an unread range would need the server to read the messages. That ends end-to-end encryption for those messages and sends them to an AI provider.
- **Recommendation: on-device summarisation only**, using a small local model or the platform's on-device model, run on the unread messages already decrypted on the phone. If the device cannot run one, hide the banner. Do not ship a server summary endpoint.
- **If a cloud summary is ever required**, make it an explicit per-use action: the user taps "Summarise with HopeChat AI", sees a dialog saying "These messages will be sent to our servers and an AI service. They will no longer be end-to-end private for this summary", and the app sends only the selected unread messages, once. The server must not store them or the summary, must not log them, and must use a provider that does not train on the data. Disabled by default in chats with disappearing messages on.
- Never summarise automatically. Never include locked or hidden chats.

### 15.11 Quick replies, Banglish, data saver

| Feature | Status | Detail |
|---|---|---|
| Quick replies | Ready, local | Stored locally per user. Cross-device sync is New: `GET` / `PUT /api/v2/me/quick-replies`, a short list of strings. Plaintext on the server is acceptable only if the user is told. Otherwise keep it in the encrypted vault. |
| Banglish to Bangla | New, device-side | On-device transliteration. No API. |
| Data saver | Ready, local | A local setting. It needs `size` and `mime` in media message metadata (§3, §4). If the metadata is inside the ciphertext, the app already has it after decryption, but cannot decide before downloading. Put `mediaBytes` in plaintext message metadata. |

---

## 16. Shop in chat: customers and sellers

Mocks: `src/services/v2/shopCustomer.ts` and `src/services/v2/shopSeller.ts` (new). Customer screens `shc*` (25), seller screens `shs*` (34).

### What is Ready, and what is not

| Piece | Status | Proof |
|---|---|---|
| Hoppi product and shop data (catalogue, stock, live price) | Ready | `src/services/hoppiService.ts`: `fetchSellerProducts` (`GET api.hoppi.live/add-product/by-seller/:sellerId`), `fetchProductBySlug`, `fetchMySellerProfile` (`/seller/my-profile`). The Hoppi API is a separate service, not in `post4-blood-backend`. |
| Customer cart read | Partial | `fetchMyCart` (`GET api.hoppi.live/cart?userId=`) and `fetchMyPurchases` (`GET api.hoppi.live/orders`) exist in the app. Cart writes and the grouped-by-shop view were not found. |
| Hoppi account link | Ready | `getHoppiSession` (`POST api.hoppi.live/auth/customer-token`) and `src/services/hopenityLinking.ts` |
| HopeChat balance as a payment method | Ready | `GET /api/v1/wallet/balance` and `POST /api/v1/wallet/shop/spend { amountBdt, orderId, description }` in `src/api/v1/wallet/walletRouter.ts`. Insufficient-balance behaviour should be confirmed in `walletService.spendForShopOrder` before the app relies on a specific error code. |
| Refund to HopeChat balance | Ready | `POST /api/v1/wallet/internal/shop-refund` (`walletRouter.ts`). It is internal (secret header), idempotent on `refundKey`, and called by the Hoppi backend. The app never calls it. |
| bKash, Nagad, card for a gateway payment | Partial | `adsService.ts` supports `paymentMethod: "social_balance"\|"bkash"\|"nagad"\|"card"` through the hosted PayStation checkout (`src/common/services/paystation.service.ts`). That is for ad budgets. Shop order payments through the same gateway were not found in this repo, so treat them as New on the Hoppi side. |
| COD order creation and per-district delivery | Unconfirmed | Described as Ready for the Hoppi web checkout. The code is not in this repo or the app's `src/services`. Verify in the Hoppi backend before marking Ready. |
| Hoppi seller order list and statuses | Unconfirmed | Same as above. Hoppi Seller exists, but its routes were not found here. |
| Chat with a seller from Hoppi (conversation type `shop`) | New | §3 row. `Chat` has `userAProfileType` / `userAPageId` (`prisma/schema/chat.prisma`), so a page can already be a chat participant. Linking a page to a Hoppi shop is New. |

The rest is New. The chat side belongs in `post4-blood-backend`. Commerce (cart, orders, returns) belongs in the Hoppi backend, which HopeChat calls with the customer token. Do not duplicate the order model in HopeChat. HopeChat stores only message references.

### 16.1 Chat message types

Add to `ChatMessage.messageType`: `product_cards`, `offer`, `cart_request`, `order_update`, `call_invite`.

- **Product card:** `{ productId, shopId, variantId?, titleSnapshot, priceBdtAtSend, imageUrl, stockAtSend }`. The app compares with live price and stock when it renders (`shcprice`, `shcoos`) and shows "Price changed" or "Out of stock".
- **Multi-product (carousel):** `{ items: ProductCard[] }`, 2 to 10 items.
- **Offer:** `{ offerId, items[], offerPriceBdt, qty, expiresAt, claimOnce }`.
- **Cart request, order update, call invite:** below.

Product, price and shop ids must be readable by the server only where it enforces something (offer expiry, claim once, grants). Titles and images for display can stay in the ciphertext. Where the server needs `offerId`, `shopId` and `expiresAt`, send them as plaintext message metadata.

### 16.2 Customer: cart, access grants, checkout

```prisma
model ChatCartAccessGrant {
  id           Int       @id @default(autoincrement())
  customerId   String
  shopId       String
  chatKind     String
  chatId       Int
  scope        String    // THIS_ORDER | UNTIL_REVOKED
  status       String    // PENDING | ACTIVE | DECLINED | REVOKED | EXPIRED
  requestedAt  DateTime  @default(now())
  decidedAt    DateTime?
  revokedAt    DateTime?
  cooldownUntil DateTime?   // 7 days after a decline
  orderId      String?      // set for THIS_ORDER; the grant ends when the order is placed
  @@index([customerId, shopId, status])
}
```

| Need | Endpoint | Swap (`shopCustomer.ts`) |
|---|---|---|
| Add to cart from chat | Hoppi `POST /cart/items { productId, variantId, qty }` | `addToCart` |
| Cart grouped by shop | Hoppi `GET /cart?groupBy=shop` (extends the existing `/cart`) | `getCart` |
| Seller asks to see the cart | `POST /api/v2/shop/cart-access/requests { shopId, chatId }`. Creates a `PENDING` grant and posts a `cart_request` message in the chat. Blocked while `cooldownUntil` is in the future (429). | n/a (seller side) |
| Customer decides | `POST /api/v2/shop/cart-access/:id/accept { scope }` or `/decline` | `respondCartAccess` |
| Customer revokes | `DELETE /api/v2/shop/cart-access/:id` | `revokeCartAccess` |
| List grants | `GET /api/v2/shop/cart-access?role=customer` | `getCartGrants` |
| Seller reads or edits the cart | `GET` / `PUT /api/v2/shop/cart-access/:id/cart`: only lines for that shop, each with `addedBy: 'customer'\|'seller'` | n/a (seller side) |
| Checkout | Hoppi `POST /orders { address, deliveryZone, paymentMethod, shopIds }`: one order per shop | `placeOrder` |
| Order confirmation and tracking in chat | The Hoppi backend calls `POST /api/v2/shop/order-events { orderId, status }` (internal secret). That posts an `order_update` card to the right chat. | `getOrderThread` |
| Payment status | Hoppi `GET /orders/:id/payment` → `{ status, failureCode }`. The cart is kept on failure. | `getPaymentStatus` |
| Returns and problems | Hoppi `POST /orders/:id/returns { itemId, reason, photoUrls[], refundTo: 'ORIGINAL'\|'BALANCE' }`. Sets `shopReplyBy` = now + 48 h and escalates to support when it passes. | `submitReturn` |
| Call or booking about a product | The §5 booking API with `productId` added to the booking, plus a `call_invite` message | `bookProductCall` |

**Consent and scoping, enforced by the server:**
- A seller sees nothing until the customer accepts. Only a `PENDING` grant exists before that, and it exposes no cart data.
- A grant is scoped to one shop. The seller endpoints return and accept only that shop's lines. A line the seller adds is tagged `addedBy: 'seller'` and the customer can remove it.
- `THIS_ORDER` ends when that order is placed. `UNTIL_REVOKED` stays until the customer revokes it. Revoking takes effect at once, and any open seller request fails with 403.
- Every cart change by the seller posts a line in the chat with an Undo ("Tangail Taat Ghar added 1 item"). A decline sets a 7-day pause before the seller can ask again.
- A blocked, removed or reported shop loses all grants immediately.

### 16.3 Seller

```prisma
model ChatShopConversationMeta {  // staff-only, never shown to the customer
  id          Int      @id @default(autoincrement())
  shopId      String
  customerId  String
  chatId      Int
  stage       String   @default("NEW")   // NEW | ASKED_PRICE | ORDERED | PAID | SHIPPED
  note        String?
  updatedAt   DateTime @updatedAt
  @@unique([shopId, customerId])
}
model ChatOffer { id Int @id @default(autoincrement()) code String @unique shopId String items Json offerPriceBdt Int qty Int expiresAt DateTime restrictToUserId String? maxUses Int? useCount Int @default(0) revokedAt DateTime? }
model ChatSavedReply { id Int @id @default(autoincrement()) shopId String shortcut String text String productId String? }
model ChatShopHours { shopId String @id weekly Json awayMessage String? lastAwaySentTo Json @default("{}") }
```

| Need | Endpoint | Swap (`shopSeller.ts`) |
|---|---|---|
| Inbox with stages and filters | `GET /api/v2/shop/inbox?stage=&cursor=`, `PATCH …/inbox/:chatId { stage, note }`. Staff only. | `getShopInbox`, `setStage` |
| Customer panel | `GET /api/v2/shop/customers/:customerId` → `{ note, orderCount, totalSpentBdt, lastOrderAt }`. Order figures come from the Hoppi seller API. | `getCustomerPanel` |
| Product picker | Ready: `fetchSellerProducts` (`hoppiService.ts`) | `getPickerProducts` |
| Offer and link | `POST /api/v2/shop/offers`, `DELETE …/offers/:id` (revoke), public `hoppi.live/o/:code`. `POST …/offers/:code/claim` is atomic: it checks expiry, `maxUses`, `restrictToUserId` and revocation, increments `useCount`, then creates an order or cart line. | `createOffer`, `revokeOffer` |
| Cart access request | See 16.2 | `requestCartAccess` |
| Create order from chat | `POST /api/v2/shop/draft-orders { chatId, items, deliveryFee, paymentMode: 'ONLINE'\|'COD' }` → a draft in Hoppi plus a deep link the customer opens to pay | `createDraftOrder` |
| Orders list and detail | Hoppi seller orders (Unconfirmed, see the table above). New: each status change posts an `order_update` card to the chat. | `getShopOrders` |
| Ship and tracking | Hoppi seller API | `markShipped` |
| Refund | Hoppi `POST /seller/orders/:id/refund { amountBdt, reason }` calls `/api/v1/wallet/internal/shop-refund` when the customer paid from balance, or the gateway refund for bKash and card. Partial amounts allowed, never above the amount paid. | `refundOrder` |
| Calls with products | `call_invite` message, a reminder push 15 minutes before, and a socket signal `call:show-product { callId, productId }` that the callee's screen shows | `scheduleProductCall` |
| Saved replies | `GET` / `POST` / `PUT` / `DELETE /api/v2/shop/replies`. Placeholders `{name}` and `{shop}` are filled on the device. | `getSavedReplies` |
| Away message and hours | `GET` / `PUT /api/v2/shop/hours` (weekly hours in Asia/Dhaka plus `awayMessage`). The auto-reply sends once per customer per 24 h, tracked in `lastAwaySentTo`. | `getHours`, `setHours` |
| Connect a Hoppi shop to a page | Link `Page` (`prisma/schema/page.prisma`) to a Hoppi `shopId`, plus catalogue sync. The account link exists (`getHoppiSession`). | `connectShop` |

### What the server must enforce

- **Shop staff only:** inbox stages, customer notes and the customer panel are readable only by the shop's roles (`PageRole`, `prisma/schema/page.prisma`). A customer never sees the stage or the note.
- **Price and stock are authoritative on Hoppi.** The price in a card is a snapshot. At checkout the order uses the live price, or the offer price if a valid `ChatOffer` applies. Never trust a price sent by the app.
- **Offers:** claim once, expiry, restrict to one customer and revoke are all checked on the server in one transaction.
- **Payments:** wallet spend is idempotent on `orderId`. A failed online payment keeps the cart and returns a `failureCode` (`CANCELLED`, `INSUFFICIENT_FUNDS`, `TIMEOUT`, `GATEWAY_ERROR`). Insufficient HopeChat balance returns a body the app can turn into a top-up prompt (`POST /api/v1/wallet/topup/checkout` exists). Never accept card numbers in HopeChat. Card and mobile-wallet payment happens on the gateway page.
- **Refunds:** to the original method. Idempotent. Partial refunds sum to no more than the amount paid. The 48-hour shop reply deadline on returns is enforced by a job that escalates to support.
- **Orders from chat:** one order per shop. A draft order can only be paid by the customer it was made for.

### Push and notifications

- New product or offer message, order update, cart access request, accept or decline, refund, return reply: a normal chat push, subject to chat mute. Order and payment updates should push even if the shop chat is muted, because they are transactional. Marketing offers must obey mute.
- Seller: push on a new customer message, a new order, a return request and a call 15 minutes ahead. Away message sends no push to the seller.
- Cart access: push to the customer with generic text ("A shop wants to see your cart"). Decline sends no push to the seller. The seller sees a status in the chat.

### Privacy and E2EE

- The chat text is E2EE, but the commerce data is **not private from Hoppi**: orders, addresses and payments are held by the Hoppi backend by design. Say this in the privacy copy.
- Message references to offers and products carry ids as plaintext metadata where the server must act, and keep everything else in the ciphertext.
- The delivery address is sent to Hoppi at checkout, never inside a chat message. Do not post the address into the chat.
- Return photos upload through `/api/v1/upload` and go to the shop and support only.
- Cart-access consent is a server rule (see above). Hiding buttons in the app is not enough.

---

## 17. Ads in HopeChat

Mocks in `src/services/v2/ads.ts` (new). Screens `ad*` (13) for people, `adnew1..5`, `adnewdone`, `adresults` for advertisers.

### What exists (and what it is not)

The backend already has an ads system for the Hopenity feed, in `src/api/v1/ads/` (`adsRouter.ts` mounted at `/api/v1/ads` and `/api/v2/ads`), with models `AdCampaign`, `AdCampaignCard`, `AdDeliveryDaily`, `AdCampaignPayment`, `AdImpressionReservation`, `AdPricingConfig`, `AdPromoCode` (`prisma/schema/finance.prisma`). Routes include `GET /config`, `POST /estimate`, `POST /checkout`, `GET /campaigns`, `PATCH /campaigns/:id`, `GET /campaigns/:id/performance`, `POST /events` and `GET /custom-audiences`. Payment supports `social_balance`, `bkash`, `nagad` and `card` (`paymentMethod` in `adsService.ts`).

Everything HopeChat-specific below is **New**. Reuse `AdCampaign`, billing and reporting where possible, and add a `placement` of `HOPECHAT_LIST`, `HOPECHAT_OFFERS` or `HOPECHAT_CLICK_TO_CHAT` rather than building a second ads system. Confirm `AdCampaign` can carry the greeting, quick replies and product list first.

**Ready:** the Hoppi catalogue for the product picker (`fetchSellerProducts`, `src/services/hoppiService.ts`).

### Endpoints and models

```prisma
// Per chat, set when the chat was started from an ad. Kept on the chat for the life of the chat.
model ChatAdOrigin {
  chatKind    String
  chatId      Int
  adId        Int
  campaignId  Int
  startedAt   DateTime @default(now())
  @@id([chatKind, chatId])
}
model UserAdPreference { userId String @id interests String[] limitAds Boolean @default(false) hiddenAdvertiserIds String[] @default([]) updatedAt DateTime @updatedAt }
model AdReport { id Int @id @default(autoincrement()) userId String adId Int reason String createdAt DateTime @default(now()) }
```

| Need | Endpoint | Used by | Swap |
|---|---|---|---|
| Chat-list ad slot | `GET /api/v2/ads/hopechat/slot` → `{ adId, advertiser: { id, name, logo, verified }, headline, body, cta, whyToken } \| null`. At most one per session. Placed below pinned and unread chats. The server returns null when the user has set `limitAds`, is a minor, or has no eligible ad. | adchats, adrowmenu | `getChatListAd` |
| Hide, report, unhide | `POST /api/v2/ads/:adId/hide`, `POST /api/v2/ads/:adId/report { reason }`, `DELETE /api/v2/ads/hidden/:advertiserId`, `GET /api/v2/ads/hidden` | adhideok, adreport, adhiddenlist | `hideAdvertiser`, `reportAd`, `getHiddenAdvertisers` |
| Why this ad | `GET /api/v2/ads/:adId/why` → `{ criteria: [...], matchedSignals: [...] }`, in plain words ("You follow cooking pages", "You are in Dhaka") | adwhy | `getWhyThisAd` |
| Ad preferences | `GET` / `PUT /api/v2/me/ad-preferences { interests, limitAds }` | adprefs | `getAdPreferences`, `setAdPreferences` |
| Click-to-chat | `POST /api/v2/ads/:adId/start-chat` → creates (or reuses) the shop chat, writes the ad card as the first message, writes `ChatAdOrigin`, and records the click | adstart, adthread | `startAdChat` |
| Business offers channel | `GET /api/v2/ads/hopechat/offers?cursor=` → sponsored cards, in a read-only official channel, the same way as the official account in §1 (`officialAccount.ts`). Sends are rejected with 403. | adbiz | `getBusinessOffers` |
| Advertiser: create | `POST /api/v2/ads/hopechat/campaigns { shopId, productIds, greeting, quickReplies[], audience, dailyBudgetBdt, totalBudgetBdt, startAt, endAt }`. Goes to review. | adnew1..5 | `createAdCampaign` |
| Advertiser: manage | `GET /api/v2/ads/hopechat/campaigns`, `PATCH …/:id { status: 'PAUSED'\|'ACTIVE' }` (an edit to a live ad sends it back to review, as `AdCampaign` already does) | adresults | `getAdCampaigns`, `setAdCampaignStatus` |
| Advertiser: results | `GET /api/v2/ads/hopechat/campaigns/:id/results` → `{ reach, chats, orders, spendBdt, costPerChat }` | adresults | `getAdResults` |
| Budget payment | Reuse `POST /api/v1/ads/checkout` (`adsRouter.ts`). It already supports bKash, Nagad, card and balance. | adnew4 | `payForAdCampaign` |
| Impression and click tracking | Reuse `POST /api/v1/ads/events` | all | `trackAdEvent` |

### What the server must enforce

- **Targeting is server-side only, and never uses message content.** Allowed signals: declared interests (`UserInterest`), followed pages, coarse location, language, age band, shop activity. Not allowed: anything from chats, the contents of locked or hidden chats, or who a person talks to. State this in the privacy policy and `adwhy`.
- **Placement:** one ad per session, never above pinned or unread chats, never inside a conversation list of a locked or hidden chat, never to a minor or a user with `limitAds`.
- **Hiding an advertiser** is permanent until unhidden. The server must stop returning any ad from that advertiser, including the offers channel.
- **Click-to-chat:** an ad card is the first message and is clearly labelled "Sponsored". The advertiser can reply, but cannot message anyone who did not click. The chat is a normal message request (`ChatStatus.REQUESTED`) until accepted, unless the person tapped through, which counts as consent. The advertiser cannot see the person's phone, address or profile beyond the name and photo they show to any seller.
- **`adOrigin` stays on the chat** so "Why am I seeing this shop" keeps working. It records the ad and the date only.
- **Campaign review:** greeting and quick replies run through the existing moderation path before approval. Budget is held at creation and billed per chat started (or per the existing `AdPricingConfig` metering). Daily cap, pause, and refund of unspent budget follow `campaignFunding.ts`.
- **Reporting:** `AdReport` goes to the existing moderation queue. Three reports from different people pause the campaign pending review.
- **Frequency:** the same ad is not shown again within 24 hours after a hide, a dismiss or a click.

### Push and notifications

- **No ad is ever sent as a push notification.** Not for the chat-list slot, not for the offers channel. The offers channel has its own mute and defaults to no push.
- A reply from an advertiser in an ad-started chat pushes like any message.
- Advertiser: push on campaign approved, rejected, paused for budget, and on the daily results summary if enabled.

### Privacy and E2EE

- The ad slot and the offers channel are not chats, so they do not touch E2EE. Click-to-chat creates a normal E2EE chat, with the ad card as plaintext metadata on the first message (it is public ad content).
- Never use decrypted message content, on any device, to pick or target an ad. The server cannot read it, and the app must not report it.
- Respect the system "limit ad tracking" setting, and keep `adwhy` and `adprefs` honest: they describe what is really used.

---

## 18. Suggested build order

What unblocks the most comes first.

1. **Group permissions and roles (§11)**, starting with `ChatGroupMember`, `whoCanSend`, `slowModeSeconds`, and `whoCanPin`. The pin rules (§12), the theme-change rule (§14) and the mention push (§15.5) all check the group role, so build it once. It also fixes a real gap: today a removed member can still decrypt new group messages (rotate the sender key).
2. **Message types and plaintext metadata (§15 intro, §16.1)**: `messageType` allow-list, `mentionedUserIds`, `mediaBytes`, and the `effect` field. Polls, mentions, offers, order cards, call invites and live location all depend on this, and it forces the E2EE decisions early.
3. **Pinned messages (§12)**: a small model, five endpoints and one socket event. It replaces an empty screen in the app today.
4. **Shared themes and expression prefs (§14)**: mostly extends routes that already exist (`/api/v1/chats/:chatId/theme`, `react`, `/api/v1/stickers`), so it is quick and visible.
5. **Mentions, saved, reminders, polls (§15.5 to 15.7, 15.1)**: server work is small, and the E2EE conflicts are settled by keeping content in ciphertext.
6. **Shop chat (§16) in this order:** product cards and offers; cart-access grants (the consent rules must exist before any seller screen ships); order events from Hoppi; refunds and returns; calls with products. Wallet spend and refund already exist. Verify the Hoppi side first, because the table in §16 lists what could not be confirmed.
7. **Ads (§17)**: after shop chat, because click-to-chat needs shop conversations, and the advertiser tools need the Hoppi catalogue. Reuse `AdCampaign` and `/api/v1/ads/checkout` before building anything new.
8. **Live location (§15.8)**: needs the encrypted relay and a background mode on both platforms.
9. **Device-side work (no backend): chat lock and hidden chats (§13), translation, voice transcripts, Banglish, in-chat search, catch-up AI.** These have no server dependency and can ship at any time. The notification service extension for §13 is the one piece with schedule risk.
10. **Defer or avoid:** server-side scheduled messages (§15.2, device scheduling first), cloud catch-up summaries (§15.10), and server-side message search (§15.9). Each one breaks end-to-end encryption.

---

## 19. Fixes found in the final app round (small, do these first)

These were checked against the current `post4-blood-backend` code. Each one is a small change in existing code. Nothing here needs a new table except Hope.

### 19.1 Editing a message

The app shows Edit for **10 minutes** after sending. The server already uses the same limit (`MESSAGE_EDIT_WINDOW_MS` in `chatService.ts` and `messagingService.ts`). WhatsApp allows 15 minutes: to change it, edit both server constants and `MESSAGE_EDIT_WINDOW_MS` in the app's `src/utils/messageMerge.ts` together.

| Problem today | Where | Change |
|---|---|---|
| In v1 chats the other person sees an edit only on the next refresh (up to 15 seconds). v2 sends a socket event, v1 does not. | `chatController.ts` `editMessage` | After success, emit `message_edited` to the chat room and both users, with the same payload shape as v2. The app already listens for it. |
| Editing an **older** v2 message replaces the chat-list preview with the old message's text. | `messagingService.ts` `editMessage` | Update `lastMessagePreview` only when the edited message is the newest in the thread. |
| A deleted message can be given text again. | `editMessage` in v1 and v2 | Refuse when `deletedAt` is set. |
| v2 accepts an empty edit. | `messagingController.ts` `editMessage` | Refuse empty content, and apply the same length limit as sending. |
| The refusal is 403 in v1 and 400 in v2, and the text is hard-coded. | Both | Use one status, and add `code: "EDIT_WINDOW_EXPIRED"` so the app can translate it. |

### 19.2 Message requests

| Problem today | Where | Change |
|---|---|---|
| A deleted request comes back on the next load. `DELETE` sets `ChatUserPreference.deletedAt`, but the requests list ignores it. The app hides these on one phone only (`src/services/v2/deletedRequests.ts`). | `chatRepository.ts`, the query behind `GET /api/v1/chats/requests` | Leave out chats whose preference `deletedAt` is later than the last message. Then delete the app file. |
| Replying to a request takes two calls: accept, then send. If the second one fails, the request is accepted with no reply. | v1 and v2 send (the "Accept this message request before replying" check) | When the receiver replies, accept and save the message in one transaction, then emit the usual accepted event. Keep the accept endpoint for the button. |
| The app works out "messages left" by counting what it has loaded. | Request row and send response | Return `requestMessagesLeft` (limit is `MESSAGE_REQUEST_LIMIT`, 3). |

### 19.3 Hope, the AI agent

Hope is a "Coming soon" introduction, as in the prototype. It does not answer, and joining the list is saved on the phone only (`src/services/v2/hopeAgent.ts`).

**Now (waitlist):**
- `User.hopeWaitlistAt` (nullable date).
- `POST /api/v1/hope/waitlist` (safe to call twice) and `GET /api/v1/hope/waitlist` → `{ joined }`.
- One push to everyone on the list at launch. Until this exists the app must not promise a message.

**Later (a working assistant):**
- `POST /api/v1/hope/messages` `{ text, sharedMessages?: [{ sender, text, at }] }`, streamed back. Keep the model key on the server, never in the app.
- Encrypted chats: the server cannot read them, so the app must send only the messages the person picks, for that one question. Do not store or log them.
- Per-user daily limit, a report button on each answer, and an off switch.
- Bookings: Hope may suggest a slot. The person confirms and pays in the normal booking screens.

### 19.4 What release builds hide until the server work is done

`V2_MOCKS_ENABLED` is off in release builds, so features without a server show an empty or "not available yet" state. Before telling users about a feature, check that its adapter makes a real call: `grep -rn "MOCK(backend)" src/services/v2`.

### 19.5 Bookings

| Problem today | Where | Change |
|---|---|---|
| A request nobody answered stays `PENDING` after the call time. The app shows "No answer in time", but the money stays held until the caller withdraws. | The booking status job (§5) | When `scheduledAt` passes and the booking is still `PENDING`, cancel it, refund in full and notify the caller. |
| A cancel request (`cancelStatus = REQUESTED`) can stay open after the call time. | Cancel approval | Approve it automatically when the booking was never accepted. |
