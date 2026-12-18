# HopeChat 2.0: app build guide

This is the guide for turning the approved HopeChat 2.0 prototype into the React Native app in this repo. Work through it one phase at a time. Each phase ends with working, checked screens and a short report to the user. Read the whole guide once before starting a phase.

---

## 1. Where things stand (16 Dec 2026)

- **Branch:** `chore/upgrade-rn-latest`. It has a lot of uncommitted work: the RN 0.89 upgrade, the HopeChat 2.0 restyle, the Hopenity story viewer and Create Story port, and the darker pink button colour. Before the first phase, ask the user whether to commit this as it is, or to start a new branch from it. Don't commit or push unless the user says so.
- **Baselines:** `npx tsc --noEmit` shows **57** errors (it must never go above that). `npx jest` passes **24/24**.
- **Never touch:** `docs/app-review-notes.txt`. It has the user's own unrelated edits.
- **Stack:**
  - Libraries: RN 0.89, React 19 (New Architecture), TypeScript 7 (tsgo), Jest 30, Reanimated 4.8, gesture-handler 3.5, `@gorhom/bottom-sheet`.
  - Tabs: native on iOS (Liquid Glass) and a custom tab bar elsewhere.
  - Calls: LiveKit.
- **Build and run (iOS):**
  - Pods: `cd ios && LANG=en_US.UTF-8 pod install`. Pods use dynamic frameworks.
  - Metro: `npx react-native start --port 8081`. Run it in the background.
  - Build: `xcodebuild -workspace ios/hopeChat.xcworkspace -scheme hopeChat -configuration Debug -derivedDataPath ios/build -destination 'id=<simulator id>' build`. Use the iOS Simulator tool: attach first, then build and launch.
- **Backend:** `../post4-blood-backend`. Hoppi shop data comes from the separate `api.hoppi.live` (see `src/services/hoppiService.ts`).

## 2. Sources of truth

| What | Where |
|---|---|
| Approved screens | `../Hopenity/UIUX-Redesign/prototype/hopechat.html` (built), sources in `apps/hopechat*.js`. Serve the folder with `python3 -m http.server 8766 --bind 127.0.0.1` from `../Hopenity/UIUX-Redesign/prototype` and open `http://127.0.0.1:8766/hopechat.html`. |
| What each screen needs from the backend | The handoff table at the bottom of the prototype page (`apps/hopechat.html`) |
| Endpoints, models, Ready vs New | `docs/hopechat-2.0-backend-guide.md` (sections 1–18; build order in §18) |
| Design skills | `../Hopenity/.claude/skills/`: `mobile-ui-audit`, `mobile-ui-elevate`, `mobile-design-lab`, `apple-design`, `ux-*` |

Every prototype screen has an id (`add('id', 'Flow', 'Name', 'description', …)`). The description explains why the screen is designed the way it is, so read it before building that screen. Screen ids by area:

| Area | Prototype file | Screen ids |
|---|---|---|
| Core chats, threads, calls, settings | `hopechat.js` | `chats`, `thread`, `msgactions`, `replying`, `attach`, `convinfo`, `groupinfo`, `callincoming`, `callconnecting`, `callaudio`, `callvideo`, `callreconnect`, `callfailed`, `callperm`, `callhistory`, `msgfailed`, `msgfailedsheet`, `blockreport`, `hcsettings` and the settings screens it links to |
| Booking | `hopechat-zb-booking.js` (replaces the booking screens in `hopechat.js`) | `booking`, `book*`, `bk*`, `bkchat` |
| Group management and pins | `hopechat-groups.js` | `grp*` |
| Chat lock and hidden chats | `hopechat-privacy.js` | `lk*`, `hd*` |
| Themes, emoji, effects | `hopechat-expression.js` | `fx*` |
| Polls, scheduled, translation, mentions, saved, reminders, location, catch-up | `hopechat-interactive.js` | `ix*` |
| Shop in chat: customer | `hopechat-shop.js` | `shc*` |
| Shop in chat: seller | `hopechat-seller.js` | `shs*` |
| Ads | `hopechat-ads.js` | `ad*` |
| Accessibility rules used everywhere | `hopechat-zz-a11y.css` and `.js` | (not screens) |

## 3. Product standards (the user's rules)

1. **HopeChat is a communication app first.** Messaging, calls, groups, privacy, presence and notifications are the core.
   - Shopping, booking and ads only appear in shop or booking conversations, or behind one clear entry point. They never clutter personal chats.
   - The motto is "Familiar messaging. Extraordinary experience." Learn from WhatsApp, Telegram, iMessage, Signal and FaceTime without copying them.
2. **Keep everything that works today.** Don't remove features to make a screen cleaner. Don't rewrite navigation, state, API clients, sockets, LiveKit, media or notifications. Don't add packages without a strong reason, and ask first.
3. **Honest states only.**
   - Never show sent, delivered, read, online or connected before the backend confirms it.
   - Show sending, failed and retry.
   - Show empty, loading and error states.
4. **Never promise security we don't have.** The 1:1 key in `src/services/e2ee/conversationCrypto.ts` is made from user ids and the chat id, which the server knows. So it is not true end-to-end encryption. Real end-to-end encryption (E2EE v2) is built but sending is OFF (`src/services/e2ee/secureMessaging.ts:77`, `E2EE_V2_SENDING_ENABLED = false`). So:
   - Until the user decides to switch E2EE v2 on, UI copy must not say "end-to-end encrypted" or "HopeChat can't read your messages".
   - Use neutral copy such as "Messages are encrypted", or hide the line.
   - Raise this with the user in Phase 1.
5. **Accessibility: WCAG 2.2 AA.**
   - Tap targets are at least 44pt.
   - Body text contrast is at least 4.5:1.
   - White text on pink uses `colors.primaryStrong` (#D62A68), never `colors.primary` (#FF4E8C, only 3.1:1). Sent bubbles use `colors.bubbleOut`, which is the same #D62A68.
   - Never rely on colour alone.
   - Give every icon-only button an `accessibilityLabel` and `accessibilityRole`.
   - Respect Reduce Motion (`useReducedMotion` from Reanimated).
   - Support Dynamic Type where it's practical.
6. **Psychology.**
   - Use defaults that protect people.
   - Prefer undo over "are you sure?".
   - Show prices and refunds before anyone commits.
   - No fake urgency and no dark patterns.
7. **Visuals.**
   - Use the kit in `src/ui` and the tokens in `src/ui/tokens.ts` and the theme in `src/context/ThemeContext.tsx`.
   - Avoid gradients, extra glass (glass is only for floating bars and sheets), random shadows, cards inside cards, and emoji used as icons.
   - One primary action per screen.
   - Keep Bangla copy. Bangla text uses Hind Siliguri at 1.6 line height.
8. **Performance.**
   - Message lists stay virtualised.
   - No heavy animations on scroll.
   - Images are sized and cached.
   - Test long chats.
   - Never break the composer when the keyboard opens.

## 4. How to build (engineering rules)

- **UI kit first.** Read `src/ui/index.tsx` before building screens. It has `LargeTitleHeader`, `NavHeader`, `IconButton`, `SearchField`, `Chip`, `ChipRow`, `SectionLabel`, `Group`, `Row`, `Button`, `Avatar`, `CountBadge`, `Pill`, `Card` and `EmptyState`. Add to the kit rather than restyling inside screens. Prefer new kit pieces that several screens share, such as `StatusChip`, `PriceRow`, `StickyActionBar`, `ConsentSheet` and `MessageStatus`.
- **Theme.** Read colours with `useTheme()`. Never hard-code the brand pink. Fix `src/services/v2/chatInfo.ts`: its Default and Sunset presets still use `#FF4E8C` as the outgoing bubble colour, and should use `#D62A68`.
- **Data the backend doesn't have yet.**
  - Put it in an adapter in `src/services/v2/<area>.ts`, using the pattern in `mockFlag.ts` and `chatInfo.ts`.
  - Screens import only from that adapter.
  - Every sample value has a `// MOCK(backend): …` comment naming the endpoint from the backend guide.
  - It returns sample data only when `V2_MOCKS_ENABLED` is true (that is, `__DEV__`). Release builds get empty data, and the screen shows its empty state.
  - Don't invent API calls. When the backend guide marks something Ready, call the real endpoint.
- **Traps.**
  - `/api/v1/groups` is the Hopenity communities feature, not chat groups. Chat groups are `/api/v2/groups` (ChatThread).
  - v1 and v2 chat ids can collide (see the backend pairing memory).
  - The stickers route is `GET /api/v1/stickers`, not `/stickers/packs`.
  - Reactions toggle when the same emoji is sent again.
  - The chat theme is per user, so syncing it to both people is New.
- **Navigation.** Register new screens in `src/navigation/RootNavigator.tsx`, typed like the existing ones. Keep the existing route names.
- **Native.**
  - Shake to reveal hidden chats needs the accelerometer. Check whether a package is already installed before asking to add one, and always offer the secret-code fallback.
  - Biometrics for chat lock: check what's installed (for example `react-native-keychain` or the local-auth package). If none is, ask the user.
- **Size.** Keep screens under about 400 lines. Split sections into `src/components/<area>/`.

## 5. Phases

Follow the backend guide's order (§18), but build the UI first with adapters, so every phase can be shown on the simulator straight away. Do one phase per session, or two small ones.

### Phase 0: Setup (short)
- Ask the user how to handle the uncommitted work (commit, or a new branch).
- Confirm the tsc and jest baselines.
- Get Metro and the simulator build running.
- Ask the E2EE question from §3.4: switch on v2 sending, or use neutral copy?

### Phase 1: Core messaging polish
Screens:
- **Chat list:** the two Chithi letters as normal rows that open the letter; preview icons inline; Locked chats folder row (wired in Phase 4).
- **Thread:** delivery states sending → sent → delivered → read, using real socket events only; failed message with retry or delete (`msgfailed`, `msgfailedsheet`); typing indicator.
- **Message actions** menu, **reply** and **attach** sheet.
- **Calls:** `callincoming`, `callconnecting` (calling and ringing), `callaudio`, `callvideo`, `callreconnect`, `callfailed`, `callperm` (mic or camera off) and `callhistory`. Tie these to real LiveKit states.
- **Settings** (`hcsettings`, `hcdevices`, `hcblocked`, `hcnotifset`, `hcstorage`, `blockreport`): devices and sessions, blocked people, notifications (lock-screen previews off by default), data and storage; Block and Report as separate choices.

Done when: every state matches the prototype, nothing is faked, and the call states follow LiveKit events.

### Phase 2: Booking redesign
Restyle the existing booking screens to `hopechat-zb-booking.js`. The existing screens are: `BookingScreen`, `BookCallScreen`, `BookingConfirmedScreen`, `BookingWaitingRoomScreen`, `BookingRescheduleScreen`, `BookingCancelScreen`, `BookingNoShowScreen`, `BookingRateScreen`, `BookingRequestScreen`, `BookingRulesScreen`, `MyBookingsScreen` and `CreatorDashboardScreen`.
- The flow has two steps: choose a time, then pay. The price is always visible.
- Use plain status chips.
- Show the refund before cancelling.
- Add a booking card in the chat (`bkchat`).
- Data comes from `src/services/v2/bookingCaller.ts` and `bookingCreator.ts` plus the real endpoints in backend guide §5–6.

### Phase 3: Group management and pinned messages
`grp*` screens:
- manage group, members and roles, admin rights, permissions, announcement mode, slow mode
- invite link and QR, join requests, recent actions
- leave and hand over ownership
- pin and unpin, the pin banner, and the pinned list (`PinnedMessagesScreen` exists)

The existing `/api/v2/groups` endpoints are Ready for admin true or false only. Everything else uses adapters (backend guide §11–12).

### Phase 4: Chat lock and hidden chats (on the device)
`lk*` and `hd*` screens:
- A passcode per chat, plus biometrics.
- A Locked chats folder.
- Notifications without a name or preview for locked chats.
- A pause after wrong tries, and reset with the account password.
- Hidden chats: shake to reveal, a secret code in search, and hide again on a timer.

Store data in the keychain or secure storage. The list syncs through the E2EE vault (backend guide §13). Copy must say this is a screen lock, not extra encryption.

### Phase 5: Themes, emoji and effects
`fx*` screens:
- Theme gallery (`ThemeScreen` exists) and wallpapers.
- Emoji keyboard with Bangla search, any-emoji reactions (`ReactionsScreen` exists), sticker store, GIFs.
- Send with effect, and word effects (`WordEffectsScreen` exists).

All motion has a Reduce Motion fallback.

### Phase 6: More ways to chat
`ix*` screens: polls, scheduled messages, translation, voice transcripts, @mentions, saved messages, reminders, live location, search in chat, catch-up summary, quick replies, Banglish to বাংলা, data saver.

Keep the E2EE rules from backend guide §15: schedule on the device, summarise on the device, and index search on the device.

### Phase 7: Shop in chat
`shc*` (customer) and `shs*` (seller) screens.
- **Customer:** product cards and carousel, add to cart with undo, cart, cart-access consent, one-page checkout (cash on delivery by default, then bKash, Nagad, card and HopeChat balance), payment failed and retry, order placed, the order card and tracking in the chat, returns.
- **Seller:** shop inbox, product picker, offer builder, viewing a shared cart, orders, calls about a product, saved replies.

Use `hoppiService.ts` for the catalogue and the wallet endpoints for balance. Cash on delivery and per-district delivery are Unconfirmed, so check them with the user. Shopping appears only in shop chats.

### Phase 8: Ads
`ad*` screens: one "Sponsored" row below the pinned and unread chats, click-to-chat ads, "Why this ad", ad preferences, and shop campaigns.
- Never put ads inside personal or group chats.
- Never use message content for ads.

All of this is New, so it's adapter-only until the backend ships.

## 6. Workflow for each screen

1. Open the prototype screen and read its description. Note every state it shows.
2. Find the existing screen or component. Keep its data flow and replace only the presentation.
3. Build it with kit components and theme tokens. Put missing data in a `src/services/v2` adapter with `MOCK(backend)` comments.
4. Add accessibility labels and roles, check that tap targets are 44pt, and provide a Reduce Motion path.
5. Run `npx tsc --noEmit` (no more than 57 errors) and `npx jest` (all pass). Add a test for any new adapter or helper logic.
6. Build, launch on the simulator, and screenshot it next to the prototype, in light and dark. Fix differences until they match.
7. Report: screens done, a screenshot comparison, mocks added (with endpoints), and anything left or unverified.

## 7. Using agents (to keep the token cost low)

- Run one Sonnet agent per independent area, each in its own files. For example, the booking screens and the group screens can run side by side. Two agents never edit the same file.
- Each brief points to this guide and lists the exact screens and files. Ask for a report under 250 words.
- The lead session does the simulator screenshots and the final check. An agent's report is not proof, so check the diff and the screen.

## 8. Final checklist for each phase

- [ ] Every screen in the phase matches the prototype in light and dark.
- [ ] No existing feature was removed. Old flows still work: send, receive, calls, media, notifications.
- [ ] No fake states and no unverified security copy.
- [ ] Mocks are only behind `V2_MOCKS_ENABLED`. A release build shows empty states, not sample data.
- [ ] tsc is no worse than 57, and jest passes.
- [ ] The accessibility pass is done: labels, 44pt targets, contrast, Reduce Motion.
- [ ] The backend guide is updated if a contract changed.
- [ ] Nothing is committed unless the user said so.
