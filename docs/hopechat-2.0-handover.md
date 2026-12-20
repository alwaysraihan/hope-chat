# HopeChat 2.0 handover

Written 18 December 2026. Start here when you come back to this work. Copy-and-paste prompts are at the end.

**In short:** the app screens are nearly finished. Most of the remaining work is in the backend. Features without a server show sample data in debug builds, and an empty, hidden or "not available yet" state in release builds.

## Update, 19 December 2026

**App** (branch `feature/hopechat2-phase1`, still **not committed**: about 140 changed files):
- **True end-to-end encryption is switched on, safely.** `E2EE_V2_SENDING_ENABLED = true`. A 1:1 message uses the new format (HC2) only when **every** device of the other person reports `protocol >= 2`. Every other case gets today's format, so people on the current store app are never sent something they can't read. A chat that has already used HC2 refuses to fall back to the old format. Until the backend below is deployed, no device reports `protocol`, so everything still goes out in the old format.
- **Groups do not use the new encryption yet.** Sender keys have no way to be shared between members, so group sending stays on the old format. This is the next security task.
- **Group key rotation:** `src/services/e2ee/groupRekey.ts`. It is called from the `group:rekey` socket event and whenever a member leaves.
- **Connected to the new endpoints:** `groupAdmin.ts`, `pinnedMessages.ts` (through `v2Http.ts`). If the server doesn't have an endpoint yet, release builds show an empty state and debug builds show sample data.
- **Messages from a muted member, in announcement mode or in slow mode:** shown as a Toast, and slow mode blocks retry.
- **New message kinds:** the app sends `X-HopeChat-Kinds: 1`. A kind with no screen yet shows its fallback text.
- **Built:** `adbiz` (`BusinessOffersScreen`), `shsshare` (`ShareOfferSheet`) and `shscalllive` (`ShopCallShowing`), plus the seller-card buttons. None of these have been compared on the simulator yet. `shscalllive` can't be reached until a real shop call is wired.
- **Checks:** tsc 55, jest 26 suites and 143 tests pass, iOS debug build succeeds, release JS bundle succeeds. Jest now ignores `.claude/` worktrees.

**Backend** (`post4-blood-backend`, nothing pushed, nothing deployed, no migration run anywhere):
- **`hopechat2/fixes`** (`4470af4f`, worktree `.claude/worktrees/hc2-fixes`):
  - §19.1, §19.2 and §19.5 fixes.
  - Automatic refund for an unanswered booking. It is idempotent, and it also fixes an old double-refund bug in `rejectBooking`.
  - `ChatThread.keyEpoch` plus the `group:rekey` event.
  - `E2eeDevice.protocol`.
- **`hopechat2/groups-pins`** (`761c908d`, worktree `.claude/worktrees/hc2-groups`):
  - Stacked on `fixes`.
  - Group roles, rights, mute, ban, slow mode, announcement, invites, join requests, action log, ownership transfer, pinned messages, and typed message kinds.
  - Old apps get every new kind as plain text: over HTTP, the socket and push.
- **Migrations, in order.** All are additive. Run them before deploying the code.
  1. `20261222090000_group_key_epoch`
  2. `20261222090100_e2ee_device_protocol`
  3. `20261222090200_hopechat2_groups_pins_kinds`
- **Tests:** 2241 pass. Two files fail to load on this Mac only, because of the missing tfjs addon and env (`hlsPlaylistUrl`, `videoReprocessLongLane`).
- **Build:** needs `NODE_OPTIONS=--max-old-space-size=8192`.

**Still to do:**
- Group E2EE with sender-key distribution.
- Backend features 4 to 12 in the table below: themes and stickers, mentions, saved, reminders and polls, booking extras, call history, presence, devices, official account, shop chat, ads, live location, Hope.
- Notification extension to hide names in locked chats.
- Translation and QR packages (your decision).
- Android build, version numbers, two-phone tests, store notes.

### Deployed, 19 December 2026

- **Backend:** `main` is at `761c908d`, which includes `hopechat2/fixes` and `hopechat2/groups-pins`. It is pushed and live (helm revision 459).
- **Migrations:** the 3 migrations were applied by hand on node1, as `postgres` on the `hopenity` database, with `lock_timeout=2s` and retries. Afterwards, `hopenity_user` was granted access to the 6 new tables.
- **Backup:** the last good backup before this change is `/var/backups/postgres/20261218T180153Z`. The folder `20261219T125419Z` is from a backup that was cancelled part-way: delete it, and never restore from it.
- **To fix later:**
  - `~/.config/post4blood/env.write-vps` and the default in `backup-production-db.ts` still point at the old server `203.18.158.219`.
  - That address now presents a different SSH host key. Don't trust it.
- **App:** `feature/hopechat2-phase1` (`375329c`) is not pushed and not released yet.

## Where things are

| What | Where |
|---|---|
| App | This repo, branch `feature/hopechat2-phase1` |
| Commits | `b7b7270` and `51c7ee8`, on this computer only, **not pushed** |
| Newer work | **Not committed.** About 125 changed or new files. Commit before doing anything else. |
| Backend | `post4-blood-backend`, branch `main`. No 2.0 code has been written there. It has one uncommitted file of yours, `values.hopenity-3box.yaml`. |
| Design rules | [Build guide](hopechat-2.0-build-guide.md) |
| Every screen and its state | [Screen check](hopechat-2.0-screen-check.md) |
| Every endpoint needed | [Backend guide](hopechat-2.0-backend-guide.md) (the § numbers below point there) |
| Sample-data code to replace | `src/services/v2/`, search for `MOCK(backend)` |

Last check, 18 December: 55 type errors (limit 57), 122 of 122 tests pass, and the iOS release build for the simulator succeeds.

## What is done

| Area | State |
|---|---|
| Chats, message requests, replies, reactions, unsend, 10-minute edit, forward | Live. Forward was not test-sent after its last change. |
| Audio and video calls, new call screens and call cards | Live. Not re-tested between two phones. |
| Booking a call, paying, withdrawing, asking to cancel | Live |
| Chithi, stories, menu, themes that already existed | Live |
| Chat lock, hidden chats, quick replies, Banglish, saved, reminders, scheduled messages | Work on the phone, no server needed |
| New dialogs and toasts, sheets, keyboard, dark and light | Done |
| Group tools, pins, polls, shop chat, ads, new stickers and effects | Screens done, **sample data only** |
| Hope AI agent | "Coming soon" page. It does not answer yet. |

Of the 268 prototype screens, 228 are checked. The other 40: 25 not compared, 9 waiting for the server, 3 simpler than the prototype, 3 not built.

## What is left in the app

### Before release

1. **Commit and push** the current work.
2. **Test on two real phones:** audio and video call, incoming call with the app closed, push, Face ID, shake to hide, live location, camera, forwarding a message.
3. **Android release build.** It has never been built for 2.0. It needs the Android SDK on the Mac and `android/app/my-upload-key.keystore` (the same key Hopenity uses).
4. **Raise the version numbers** on iOS and Android. Nothing was changed.
5. **Install the release build and tap through every tab.** Check that no sample data shows.
6. **Update the store screenshots and review notes.** Do not claim "end-to-end encrypted" for everything, or "HopeChat can't read your messages".

### Screens to finish

| Work | Screens |
|---|---|
| Build | `adbiz` (business offers chat), `shsshare` (share a shop offer outside the app), `shscalllive` (live shop call) |
| Add missing buttons on the seller's cards | `shsoffersent` (Share), `shsorderchat` (Edit, Open), `shscallinvite` (Reschedule, Cancel) |
| Compare with the prototype | The 25 marked "Not compared" in the [screen check](hopechat-2.0-screen-check.md) |

### Needs app code as well as the server, or no server

- **Hide names in notifications for locked and hidden chats (§13).** Needs a notification extension on iOS and a background handler on Android. Until then, a push can show the sender or text of a hidden chat.
- **Translation and voice transcripts (§15.3, §15.4).** Should run on the phone. Needs a package, so decide first.
- **Safety number QR code (§4).** Needs a QR package. The pattern shown today is decorative.
- **Connect each feature** when its endpoint ships: replace the function body in `src/services/v2/`. The screens should need little or no change.

## What is left in the backend

Suggested order. Nothing here has been started.

### 1. Small fixes first (§19)

- [ ] Show edits to the other person at once in v1 chats.
- [ ] Editing an old v2 message must not change the chat-list preview.
- [ ] Refuse edits to deleted messages, and empty edits.
- [ ] A deleted message request must stay deleted.
- [ ] Replying to a request: accept and send in one step.
- [ ] **Money:** refund automatically when a booking is not answered in time. Today the money stays held until the caller withdraws.
- [ ] Approve a cancel request automatically if the booking was never accepted.

### 2. Security fix (§11)

- [ ] **A member removed from a group can still decrypt new messages.** Change the group key when someone leaves or is removed. This also needs work in the app.

### 3. Features

| Order | Feature | Guide | App file to connect |
|---|---|---|---|
| 1 | Group roles, rights, requests, mute, slow mode, log | §11 | `groupAdmin.ts` |
| 2 | New message types (polls, offers, effects and others depend on this) | §15 intro, §16.1 | `interactive.ts` |
| 3 | Pinned messages | §12 | `pinnedMessages.ts` |
| 4 | Shared themes, stickers, GIFs, effects | §14 | `expression.ts` |
| 5 | Mentions, saved, reminders, polls | §15 | `interactive.ts` |
| 6 | Booking: instant cancel, reschedule, rating, no-show refund, creator rules | §5, §6 | `bookingCaller.ts`, `bookingCreator.ts` |
| 7 | Call history, online status, alert types, devices list | §7 to §10 | `callHistory.ts`, `alerts.ts`, `devices.ts` |
| 8 | Official HopeChat account and its admin page | §1 | `officialAccount.ts` |
| 9 | Shop chat: carts, offers, orders, returns, bKash | §16 | `shopChat.ts` |
| 10 | Ads (after shop chat) | §17 | `ads.ts` |
| 11 | Live location | §15.8 | `interactive.ts` |
| 12 | Hope: waitlist first, the assistant later | §19.3 | `hopeAgent.ts` |

**Avoid:** message search, chat summaries and scheduled messages on the server. Each would break encryption (§18).

## Decisions only you can make

1. Is cash on delivery allowed in shop chat? It shows in debug only until you confirm.
2. What are the delivery fees for each district?
3. Keep the edit time at 10 minutes, or use 15 like WhatsApp?
4. Which packages may be added for QR codes, translation and transcripts?
5. Release now with the live features only, or wait for group roles and pins?

## Suggested next steps

1. Commit and push the app.
2. Test on two phones and build Android.
3. Do the small backend fixes and the group key fix.
4. Release the live features.
5. Add the backend features one at a time, and connect each in the app.

## Prompts for later

Paste one per new session. Use them in order. Open the session in the repo named above each prompt.

### Prompt 1: finish the app for release (`hope-chat`)

```text
Continue HopeChat 2.0. Read docs/hopechat-2.0-handover.md first, then docs/hopechat-2.0-screen-check.md and docs/hopechat-2.0-build-guide.md.

Work on branch feature/hopechat2-phase1. First run git status and tell me what is not committed.

Do the app work under "Before release" and "Screens to finish". Compare each screen with the prototype in Hopenity/UIUX-Redesign/prototype/apps/ (hopechat.* files), in light and dark, on the iOS simulator. List the steps that I must do on real phones.

Rules:
- Keep every feature that works today. Never fake a state or promise security we don't have.
- Sample data only behind V2_MOCKS_ENABLED.
- Use Dialog and Toast, never Alert.alert. No emoji as icons. White text on pink uses colors.primaryStrong.
- Do not send, call, block, accept or delete anything with real people. Do not make payments.
- Do not touch docs/app-review-notes.txt.
- Ask me before committing, pushing, adding packages, changing version numbers or deploying.

Done means: type check has no more than 57 errors, jest passes, the iOS release build works, the screen check is updated, and you tell me plainly what was not tested.
```

### Prompt 2: small backend fixes (`post4-blood-backend`)

```text
Read ../hope-chat/docs/hopechat-2.0-handover.md, then section 19 of ../hope-chat/docs/hopechat-2.0-backend-guide.md.

Make a new branch. Do every fix in 19.1, 19.2 and 19.5. Skip Hope (19.3). Check each problem in the current code before you change it, because the guide may be out of date.

Rules:
- Old app versions must keep working. Do not rename or remove fields.
- Refunds must be safe to run twice: never refund the same booking two times.
- Do not touch my uncommitted Helm values file.
- Add tests for each fix.
- Do not run anything against the production database. Ask me before committing, pushing, running migrations or deploying.

Finish with a short list: what changed, how it was tested, and what the app must change.
```

### Prompt 3: group key security fix (`post4-blood-backend`, with `hope-chat`)

```text
Read section 11 of ../hope-chat/docs/hopechat-2.0-backend-guide.md. It says a member removed from a HopeChat group can still decrypt new messages.

First prove whether this is true in the current backend and app code. Do not change anything yet. Then give me a plan to change the group key when someone leaves or is removed, covering old app versions, people who are offline, and people with several devices. Wait for my OK before writing code.
```

### Prompt 4: one backend feature at a time (`post4-blood-backend`)

Change the first line for each feature in the table above.

```text
Feature: group roles and rights (section 11).

Read ../hope-chat/docs/hopechat-2.0-handover.md, then that section and section 18 of ../hope-chat/docs/hopechat-2.0-backend-guide.md. Build only this feature, on a new branch.

Check what already exists before adding anything. Chat groups are ChatThread rows served by /api/v2/groups, not the community groups in /api/v1/groups. The server must enforce every rule itself and must never need to read encrypted message text.

Include the Prisma migration, endpoints, socket events, push and tests. Old app versions must keep working. Ask me before running migrations, committing, pushing or deploying.

Finish by listing the final paths and response shapes, so the app can be connected.
```

### Prompt 5: connect a feature in the app (`hope-chat`)

```text
Feature: group roles and rights. Its backend is ready on branch <branch name> in ../post4-blood-backend.

Read docs/hopechat-2.0-handover.md. Replace the MOCK(backend) functions for this feature in src/services/v2/groupAdmin.ts with real calls, using the real routes and response shapes in the backend code, not the guide's proposals. Keep the screens as they are unless the data needs a change. Handle loading, empty, error and offline states.

Test with a test account and a test group only. Then update the backend guide, the screen check and the handover. Type check has no more than 57 errors and jest passes. Ask me before committing or pushing.
```
