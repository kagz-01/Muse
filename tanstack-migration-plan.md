# TanStack Full Migration

Migration is still in progress. The authoritative Fresh implementation is retained at `fresh/`; matching file counts or a successful build do not establish behavioral parity. Keep each item below open until it has been checked against the Fresh implementation and verified in TanStack.

## Goal

Move every Fresh page, API, signal-backed product flow, database operation, and service integration into the root TanStack Start application, then verify parity and remove `fresh/`.

**Migration rule:** preserve Fresh's existing visual language and interaction
layout. TanStack may replace Preact/signals with React and server-backed data,
but it must not introduce a new page design or substitute simplified controls.

## Methodical verification checklist

The generated route comparison currently finds no Fresh-only URL paths. That
means the routes or explicit aliases exist; it does not mean their behavior has
passed parity review. Work through one numbered batch at a time and only check
it off after comparing Fresh and TanStack, testing the relevant interactions,
and recording any intentional differences or blockers.

### 0. Inventory and sign-off rules

- [x] Confirm Fresh page/API URL paths have TanStack routes or explicit aliases.
- [ ] Keep a behavior-level mapping for each route: methods, auth/privacy,
  demo-vs-account behavior, persistence, validation, errors, and tests.
- [ ] Classify each difference as an intentional improvement, a known Fresh
  defect, or remaining migration work; do not silently substitute behavior.

### 1. Product-page parity

- [x] **Landing and session:** `/`, `/auth`, `/reset-password`, `/greet/$name`,
  404, and shared layout. The landing, auth modal, reset-password, greeting,
  and 404 surfaces match Fresh's existing copy and UI structure. HTTP route
  checks pass, `/greet/$name` has a Muse title, unknown routes use the ported
  Muse 404 state, and `/api/auth/session` returns Fresh-compatible session fields.
- [x] **Home and creation:** `/dashboard`, `/create`, `/actions`. The dashboard
  and Create Hub restore Fresh's bento/capture, synthesis-hub, quick-seed,
  creation-card, and upcoming-synthesis structures. `/actions` uses the same
  Create Hub as Fresh. Room/thread creation dialogs retain Fresh's cover,
  emoji, mood, tags, theme, and draft controls.
- [x] **Rooms:** `/rooms`, `/rooms/$id`, `/rooms/$id/edit`, and the legacy
  `/dashboard/rooms/$id` redirect. Gallery/workspace/editor controls,
  uploads, empty/error states, and registered-account persistence were
  browser-checked against the isolated test database and local AI stub.
- [ ] **Journal and threads:** `/journal`, `/journal/$id`, `/threads`, and
  `/threads/$id`. Both route groups now port Fresh's primary gallery/detail
  behavior: search and filters, mood/visibility states, favorite/pin/archive,
  create/open/save/delete flows, thread synthesis/artifact tabs, and demo-
  local/registered branches. Demo browser interaction verification is complete
  for the galleries and detail flows; registered PostgreSQL verification
  remains open.
- [ ] **Discovery and public/community:** `/discover`, `/journal-community`,
  `/profile/$userId`. Discovery uses live community and journal data, personalized
  ranking, and working Read navigation. Community category tabs now rank/filter
  Trending, Fresh, Popular, and Synthesis entries. Public profiles use live
  privacy-filtered data and recent-synthesis links rather than Fresh's hardcoded
  mock stats. Discovery and community demo interactions have now been browser-
  checked, including narrow-screen overflow; registered-account database
  verification and public-profile visual parity remain open. Journal view counts
  are unavailable in the current schema.
- [ ] **Account and profile:** `/settings`, `/profile`, `/profile/edit`.
  Settings/profile ports exist and `/profile/edit` redirects to `/settings`.
  Settings covers profile, appearance, notifications, privacy/2FA, password,
  export, preference reset, logout, and account deletion. `/profile` loads
  live account data and local demo collections, with overview, achievements,
  creative-signature, and activity views. Demo browser checks verified Settings
  tab navigation, appearance and notification persistence, the 2FA demo guard,
  Profile views and settings navigation, the `/profile/edit` redirect, and
  narrow-screen layouts. Password, export, preference-reset, logout, and
  account-deletion interactions, plus registered-account/database verification,
  remain open. The demo JSON/CSV export API now includes Fresh's full demo
  profile and seeded journal entries. In Observer Mode, the Settings Data tab
  and export action rendered, the last-export timestamp updated, and browser-
  context checks returned JSON/CSV attachment headers and expected payload
  shapes. The harness did not capture a completed browser download, so the
  download UI remains partially verified.
- [ ] **Collaboration and insights:** `/connections`, `/streaks`, `/mirror`,
  `/ai-analysis`. Connections, Streak, Mirror, and AI Analysis routes are
  ported. Mirror and AI Analysis now carry Fresh's metadata titles/descriptions.
  AI Analysis is wired to the authenticated server helper. Demo browser checks
  verified Connections' Discover/Network/Collaborations views, map and profile
  filter, demo circle-join guard, and 375px layout; Streak's Momentum/Circle/
  Requests views, text/voice/camera placeholders, and 375px layout. Mirror and
  AI Analysis also rendered without horizontal overflow at 375px; no AI request
  was submitted. Registered database verification and deeper collaboration
  actions remain open. Media controls remain explicit placeholders, Mirror's
  activity stream remains empty and theme derivation differs from Fresh's
  active-theme signal, and Fresh's misleading “Publish to Network” wording
  needs final disposition.

### 2. Shared components

- [ ] Compare the authenticated shell, navigation, profile overlay, themes,
  capture modal, notifications, and sync/offline indicators against Fresh.
  Shell, setup banner, bottom navigation, system menu, themes, capture, profile
  overlay, notifications, and sync badge are ported. A 375px browser check
  opened the notifications panel, system menu, and capture modal; theme cycling
  worked and its saved preference was restored afterward. Fresh's “Dismiss All”
  marks notifications read rather than removing them, and the TanStack action
  now matches that behavior. The sync badge displayed “Offline (0 pending)” when
  the browser went offline and returned to normal after reconnecting. The
  profile overlay could not be opened in Observer Mode; registered-account
  verification, notification producers, and offline write queuing remain open.
- [x] Upload/extraction flows are ported; room artifacts, documents, URL
  ingestion, and cover images have end-to-end browser/isolated-DB verification.
  Streak media controls remain explicit placeholders as in Fresh.

### 3. API and server parity

- [ ] **Auth/account:** auth, 2FA, password reset/change, user settings/social,
  deletion, export, session, and demo handlers.
  Source routes exist for all listed handlers. Current focused tests cover
  login/logout/2FA, auth cookie helpers, settings preference merging, social,
  demo JSON/CSV export, and unauthenticated/demo guards for deletion and password
  changes; route-level tests also cover demo startup, session responses,
  registration (with mocked persistence), forgot-password privacy behavior,
  reset-token validation/clearing, and registered password-change/deletion
  paths with mocked persistence. Live PostgreSQL verification remains open.
- [ ] **Personal data:** rooms, items, journal, threads, annotations, and
  extraction handlers.
  Room list/detail, JSON/form creation, update, and deletion now have route tests
  for session/demo behavior, validation, row mapping, ownership, response shape,
  and transactional cleanup. TanStack adds demo room reads and room-detail GET
  for the guest workspace; Fresh has no detail GET and rejects demo list reads.
  TanStack also rejects empty updates and preserves other users' journal entries
  on room deletion, unlike Fresh's no-op update and broader cascade; these are
  intentional validation/data-preservation improvements. Room/item/annotation/
  artifact and journal/thread handlers are ported with unit coverage. Journal
  hash regeneration, Fresh-compatible public spark extraction, and collaborator
  thread reads have route-level regression tests; isolated database/browser
  verification exists for key flows. Live database verification remains open.
- [ ] **Artifacts/synthesis:** URL ingest, document upload, parse, artifact
  creation, thread synthesis, and parallel synthesis.
  Document/URL upload, extraction, parse, artifact creation, and synthesis
  handlers are ported with focused tests; isolated browser/AI verification exists.
- [ ] **Social/community:** profile visibility, followers, circles/membership,
  community stream, collaborators, collaborations, and perspectives.
  The routes are ported and privacy/ranking/circle/collaboration tests pass;
  live PostgreSQL and full browser verification remain open. The follower API
  now returns database-backed profile fields and counts instead of Fresh's
  in-memory random mock profiles. Demo list/status requests avoid database
  access, follow status uses the authenticated session identity, and focused
  tests cover listing and mutations.
- [ ] **Services/insights:** AI endpoints, health, greeting/joke, mirror, and
  streak APIs.
  AI, health, greeting, mirror, joke, and streak routes are present and focused
  tests cover the core AI, streak, and mirror-adjacent flows. The service-health
  aggregation now has deterministic tests for healthy and degraded dependencies.
  The personality greeting has route tests for authentication, validation,
  fallback, Groq response cleanup, and upstream errors. Its personalized POST
  requires a session, unlike Fresh; this privacy guard is retained because the
  payload contains personal account metrics. Encryption-key and live database
  verification remain open.
- [ ] For every handler, verify HTTP methods/statuses, authorization/privacy,
  validation, demo behavior, DB writes/reads, and useful failure responses;
  route presence and isolated unit tests alone do not sign it off.

### 4. Integration, release, and cleanup

- [ ] Run registered-account integration tests against an explicitly
  configured non-production PostgreSQL database; none is configured in the
  current environment.
- [ ] Apply and verify the 2FA database migration and server-only encryption
  key before enabling 2FA in a deployed environment.
- [ ] Run full tests, build, and HTTP checks; complete browser checks when the
  browser connection is available. The 190-test suite and production build
  passed. Read-only HTTP smoke checks returned `/` 200, unauthenticated
  `/api/auth/session` 401 (matching Fresh), `/greet/migration-check` 200, and
  an unknown route 404. Full browser/regression verification remains open.
- [ ] Confirm no TanStack route imports Fresh/Deno code, then remove `fresh/`
  and Fresh runtime files only after the parity matrix is signed off. A scan
  of `src/` found no Fresh or Deno imports; runtime removal remains gated on
  completion of the full parity sign-off.
- [ ] Verify README, Docker, scripts, deployment, environment, and package
  configuration describe the TanStack-only app.

## Current path-level audit

The current generated route-tree comparison has no Fresh-only URL paths. This establishes route presence only; handler methods, authorization, persistence, errors, and UI behavior still need a route-by-route parity matrix. The canonical TanStack `/rooms/$id` workspace covers room artifacts, threads, upload, synthesis, and journal capture; the legacy `/dashboard/rooms/$id` URL redirects to it, and the previous room editor remains available at `/rooms/$id/edit`. Non-demo database and AI-service behavior still needs integration verification. TanStack `/api/artifacts` was added to support the workspace and has no Fresh route counterpart. The unused TanStack-only `/api/social` duplicate was removed; `/api/followers/follow` remains the canonical follow endpoint. The Fresh `/api/user/social` response and item-access behavior has been ported and covered by API tests, but PostgreSQL integration remains unverified. TanStack `/streaks` supports streak summaries, activity/spark feeds, momentum capture with daily streak accounting, privacy permissions, streakable-action preferences, freeze use, partner-circle listing, inbound request handling, public partner-spark viewing, reactions/comments, and partner-only parallel sparks guarded by accepted entanglements. Its private journal destination creates a private `journal_entries` record. Text/voice/camera/file/photo/video capture controls are now present; like Fresh, media controls are placeholders, and the UI explicitly says files are not uploaded and media is not recorded. A database migration adds recipient-scoped item access for direct shares.

Streak capture now supports private items, private journal entries, accepted-partner shares, creating a private room with the captured item, adding an item to an accessible room, and adding an item to an accessible thread. Room/thread selections load from authenticated APIs; server writes enforce room/thread access inside the streak transaction. Thread capture links the private item through `threads.artifact_ids`; Fresh's old `thread:general` implementation instead writes a non-UUID string as `items.room_id` and is broken. The user's decision is to keep network captures private; TanStack labels them explicitly and sets `is_public=false` directly. Fresh's “Publish to Network” label remains misleading until its reference behavior is corrected or removed during final cleanup. PostgreSQL integration verification is still outstanding.

### UI parity findings (in progress)

- Fresh's landing components and the TanStack landing page share the same primary layout and copy.
- TanStack `/auth` now renders the existing authentication modal with Fresh's `mode=login|signup` behavior. TanStack `/reset-password` now matches Fresh's invalid-link, password confirmation, visibility toggle, success, and request payload behavior (`email`, `token`, and `newPassword`).
- The TanStack root now wraps authenticated routes in a React app shell, porting the Fresh header, setup banner, bottom cycle navigation, system menu, theme cycling, accent controls, floating synthesis controls, and three-step capture modal. A profile overlay now includes room highlights, solo mode, community-sharing toggles, settings navigation, and cookie/session logout; the notification panel supports unread/read/dismiss actions and capture notifications, and its “Dismiss All” action now marks notifications read like Fresh. The sync badge reports offline state and pending legacy queue entries; a browser offline toggle displayed “Offline (0 pending)” and returned to normal after reconnecting. At 375px, the notifications panel, system menu, and capture modal opened without horizontal overflow, and theme cycling worked with stored preferences restored afterward. The profile overlay remains unverified because Observer Mode does not expose it. Follow/collaboration notification producers and TanStack offline write queuing are not yet integrated. Missing demo room, artifact, thread, and journal collections now initialize with Fresh's demo seeds across the dashboard, Create Hub, capture modal, room workspace, and journal/thread views; explicitly empty collections remain empty. Create Hub totals exclude seeded artifacts already represented in Fresh's room counts and refresh after a successful demo seed. End-to-end persistence and remaining page parity still need verification.
- TanStack `/dashboard` now uses a React port of Fresh's `PulseHome` bento dashboard, including its quick journal capture, Fresh-compatible local demo journal persistence, cognitive-weather card, node graph, community pulse strip, and network telemetry. Compare remaining visual/interaction details against Fresh before marking it complete.
- TanStack `/create` now ports Fresh's Create Hub layout, quick seed, journal start, and room/thread creation dialogs with demo localStorage persistence and authenticated API writes. Newly created demo rooms load in the TanStack room workspace, with local artifact, synthesis, and journal-reflection behavior. The room-creation modal now includes Fresh's local/web cover image selection, emoji picker, room-mood grid, tag chips, custom HSL theme, and autosaved/resumable drafts; the room API persists the cover and custom theme fields. Visual interaction and authenticated PostgreSQL verification remain outstanding. TanStack `/rooms` now has the Fresh-style gallery, filters, room actions, creation modal, demo storage, browser-local vault gate, and Fresh's vertical room-breakdown chart. The room workspace now supports cover images, sharing, public/private toggles, separate item/artifact collections, annotation and deletion, synthesis, and reflection capture; the editor includes Fresh's room settings and demo-local persistence. Demo synthesis includes local room items. Fresh's repeated Collab room list and fabricated "Contemplation Pulse" output are intentionally not copied; TanStack keeps one room list and real synthesis/reflection flows. The pinned-only empty-state correction avoids showing a misleading "No rooms created" message when all rooms are pinned. The older `items` records support annotations, while the separate TanStack `artifacts` records can be deleted but do not share that annotation API. Browser checks verified gallery/workspace/editor interactions at desktop and 375px without horizontal page overflow. Isolated PostgreSQL checks verified registered room/item/annotation and artifact persistence/deletion; document and URL ingestion plus synthesis used a local synthetic AI stub, and local cover-image upload persisted. Temporary rooms and artifacts were removed.
- TanStack `/settings` now ports Fresh's five tabs, autosave, profile/social-link fields, location and timezone detection, appearance, notification preferences, privacy controls, password change, export, and data management. Partial profile/privacy updates preserve sibling preference fields, and username/email conflicts are reported. TOTP setup now persists an encrypted pending secret, requires a valid code to enable or disable it, and gates password login behind a short-lived, rate-limited challenge. Apply `database/migrations/2026_11_26_add_two_factor_auth.sql` and set the server-only `MUSE_TOTP_ENCRYPTION_KEY` before enabling 2FA. Registered-account database writes and full parity still need integration verification.
- TanStack `/profile` now ports Fresh's profile overview, achievements, activity, identity details, and settings/logout actions. It loads authenticated API data and merges demo-local rooms, artifacts, threads, and journal entries; verify parity details and registered-account/database behavior before marking it complete. The legacy `/profile/edit` alias now redirects to `/settings`, matching Fresh. TanStack `/profile/$userId` now uses an authenticated API backed by live public journal/thread data rather than Fresh's hardcoded mock statistics. It enforces profile visibility, accepted-connection access, and insight/thread sharing preferences, and excludes private, archived, and vault records. Focused API privacy tests pass; registered PostgreSQL integration and visual parity checks remain outstanding.
- TanStack `/journal-community` now ports Fresh's Community Feed hero, metrics, category strip, and ranked public-entry cards using the authenticated community stream. The stream excludes archived entries, applies the profile visibility default consistently, avoids duplicate connection joins, and reports total/week counts. Journal view counts are not stored in the current schema, so view totals remain zero; Fresh's Like/Share actions and category buttons are also inert. Ranking tests pass; browser visual verification remains outstanding.
- TanStack `/threads` and `/journal` now display, open, and delete locally stored demo records as well as API-backed records; their Create Hub demo flows have corresponding local-storage readers. The Threads detail now restores Fresh's cover/header, privacy and thread controls, Synthesis Web, Contemplation Pulse, and artifact timeline using its source-room and artifact data. Its nested route now renders through the Threads route outlet. Browser checks covered demo persistence for privacy/favorite/pin/archive and artifact removal, plus a narrow viewport without horizontal overflow. Journal detail now renders through its nested route outlet and restores Fresh's attachment controls, linked-artifact selector, export modal, and input-sensitive floating context. Browser checks covered demo room linking, URL/file attachments, export selection, context matching, and no horizontal overflow at 375px; the composer is positioned above the shared fixed navigation so its controls remain accessible. Registered-account/database verification remains open, so the combined checklist item stays unchecked. TanStack `/actions` now renders the same Create Hub as Fresh's `/actions` alias. TanStack `/discover` now ports Fresh's recommendation weights, weekly trending window, grouped default mood/tag views, user preferences, and discovery statistics; the public stream includes author favorite state, and focused algorithm tests cover ranking and filtering. Browser checks verified the empty state, mood/tag filters, and no horizontal overflow at a 375px viewport. Discovery still needs registered-account/database verification and card-level visual parity; TanStack now renders Fresh's Like/Share/Read controls, which remain unwired as they are in Fresh's Discovery Feed. TanStack `/mirror` now ports Fresh's Live Cognitive Mirror dashboard, including mood/content summaries, 31-day word activity, insight cards, resonance profile, and event stream; it uses the TanStack journal/thread/profile APIs and local demo records. UI was browser-checked, including no horizontal overflow at 375px. Registered-account behavior remains unverified, the mirror API currently returns an empty activity stream, and the theme profile is derived from journal tags/thread themes rather than Fresh's active-theme signal. TanStack `/ai-analysis` now sends the user's reflection to authenticated `/api/ai/analyze`, which uses the server-side Groq helper to return schema-validated patterns, possible conceptual frameworks, recommendations, and a Socratic question. The UI restores Fresh's summary cards while explicitly limiting analysis to the submitted reflection; it does not fabricate history or collaborator matches. The existing `/api/ai/socratic` endpoint remains available. Fresh's dynamic `/profile/$userId` page displays hardcoded mock statistics and has no data API; TanStack replaces those fabricated values with its live, privacy-filtered profile data.
- Journal/Threads UI follow-up: compared with Fresh, gallery deletes use the styled confirmation modal; “New Journal Entry” creates a draft and opens its detail page, while “New Synthesis” opens the existing thread-creation modal with available rooms. Guest-session browser checks verified journal search/private filtering and draft create/open/delete; Threads search/mood filtering and modal creation; and vault prompting from a locked card’s external link without leaving `/threads`. Temporary test records were deleted and the seeded journal/thread records remained. The vault overlay is pointer-transparent so it does not block the card’s controls. The 171-test suite and production build pass. Registered-account persistence remains open until Supabase is configured.
- TanStack `/api/community/circles` returns Fresh-compatible circle data for demo and registered users and supports transactional circle creation with founder membership. `/connections` now has Discover (feed/map), Network (collaborator matches and active circles), and Collaborations tabs backed by the community stream, collaborator, collaboration, and circle endpoints; its demo feed and tabs were browser-checked at desktop and 375px. The WisdomMap now includes Fresh's node graph, animated links, focused perspectives, pattern clusters, and sync status; node selection was browser-checked. The stream and collaborator queries honor Fresh's public-profile/accepted-connection visibility rules, and registered-user match/profile fields are derived from public item data rather than placeholders. Registered database flows remain unverified. The collaborations API now returns both Fresh demo sparks and generates registered-user copy from the user's public items. Collaboration card action buttons remain inert, matching Fresh. Neural Link and Parallel Preview are ported; parallel synthesis requires an accepted entanglement and uses only public items. Public Domains cards now match Fresh's static sample; they remain mock-only. The Connections Solo Mode state now follows the app-shell privacy toggle and replaces the communal content with Fresh's Sovereign Silence view.

Matching URL paths do not establish parity for HTTP methods, authorization, persistence, error handling, or page behavior.

- Follow-up parity verification: Discovery's mood/tag filters and 375px layout were browser-checked. Its public `Read` links now fall back to an authenticated, read-only view of entries returned by the privacy-filtered community stream; this fixes the demo stream's mismatch with locally stored journal IDs without making another user's entry editable. Community pagination was checked with synthetic demo records, and category ranking/filter tests pass. `Load More` now compares the visible count with the active category's filtered list, avoiding a no-op button for smaller categories. The combined Journal/Threads and Discovery/community/profile checklist remains open pending registered-account/database verification; Fresh's Like/Share placeholders remain intentionally inert.

TanStack `/api/ai/suggest-emoji` now requires a session and matches Fresh's three-emoji fallback when `GROQ_API_KEY` is absent; when configured, it calls Groq from the server and validates the three-emoji response. TanStack `/api/ai/socratic` now uses the same server-side Groq configuration, passes the user name, recent text, and context items, and surfaces configuration/upstream errors rather than returning a deterministic substitute. Both endpoints share the Groq completion helper; the app deployment configuration exposes the optional secret.

TanStack `/api/synthesis/parse` now matches Fresh's common-domain mock metadata and unknown-URL response shape. TanStack `/api/synthesis/create-artifact` now validates the parsed metadata and room access, then writes to the actual `artifacts` schema (`room_id`, `type`, `source_url`, `unstructured_data`). It requires a room because the current schema does not permit standalone artifacts. The `/create` page now offers link preview, room selection, and artifact saving, while retaining room/journal/thread navigation. Browser verification confirmed preview rendering at 375px and a clear 403 message for demo-mode saves. Quick-thought seeding has been source-reviewed for local-demo and authenticated API paths; live browser interaction and registered PostgreSQL persistence remain unverified. The Create Thread modal now matches Fresh's draft autosave/resume and emoji-enabled fields; demo threads can be created without an anchor room. Registered creation retains an anchor-room requirement because Fresh's API requires `roomId` although its modal omits it. Browser interaction and registered PostgreSQL verification remain open.

TanStack `/api/extract` now also checks Fresh's `twitter:description` and `twitter:image` metadata fallbacks after the existing Open Graph/description tags.

## Done When

- Every Fresh product page and API listed in this plan is reachable in TanStack.
- No route depends on `fresh/` code or Deno imports.
- Build and tests pass.
- HTTP route/API parity checks pass.
- `fresh/` is removed.
- README, Docker, scripts and package configuration describe TanStack only.
