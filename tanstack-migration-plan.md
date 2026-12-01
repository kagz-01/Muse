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
- [x] Keep a behavior-level mapping for each route: methods, auth/privacy,
  demo-vs-account behavior, persistence, validation, errors, and tests.
- [x] Classify each difference as an intentional improvement, a known Fresh
  defect, or remaining migration work; do not silently substitute behavior.
  The page batches above and API route mappings below record the compared
  methods, demo/account branches, persistence, validation/error cases, tests,
  and intentional differences. Remaining release blockers are listed
  separately; `/api/extract` is explicitly classified as an inherited Fresh
  SSRF risk rather than an untracked parity difference.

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
- [x] **Journal and threads:** `/journal`, `/journal/$id`, `/threads`, and
  `/threads/$id`. Both route groups now port Fresh's primary gallery/detail
  behavior: search and filters, mood/visibility states, favorite/pin/archive,
  create/open/save/delete flows, thread synthesis/artifact tabs, and demo-
  local/registered branches. Demo browser interaction verification is complete
  for the galleries and detail flows. Registered-account integration against
  isolated PostgreSQL verified journal and thread creation, list/detail reads,
  updates and archive state, thread synthesis persistence, deletion, and test
  data cleanup. A follow-up parity audit restored archive/unarchive in both
  galleries, custom journal moods and empty drafts, explicit journal type
  filtering, Fresh title/metadata presentation, and source-room thread counts.
  Browser checks exercised journal/thread archive and restore plus custom-mood
  autosave; focused metadata/API tests and the full 191-test suite pass. Custom
  mood persistence was route-unit tested but not re-run against PostgreSQL.
  Fresh's seed-only `BlueprintReview` is intentionally omitted: its fixed
  prototype item/room IDs are not backed by real records, and registered
  acceptance omits the required room ID. The “Contemplation Pulse” prompt is
  retained because Fresh and TanStack render the same static prompt.
- [x] **Discovery and public/community:** `/discover`, `/journal-community`,
  `/profile/$userId`. Discovery uses live community and journal data, personalized
  ranking, and working Read navigation. Community category tabs now rank/filter
  Trending, Fresh, Popular, and Synthesis entries. Public profiles use live
  privacy-filtered data and recent-synthesis links rather than Fresh's hardcoded
  mock stats. Discovery and community demo interactions are browser-checked,
  including all community categories, mood/tag filters, Read navigation, and
  narrow-screen layout. A static community-stream Read link renders the entry
  read-only when it is not in local demo storage.
  Public-profile mock-response checks cover desktop/mobile layout, synthesis
  links, unavailable-profile state, and clearance above fixed navigation. The
  profile route now renders nested public profiles through its outlet.
  Discovery cards now match Fresh's recommendation/score badge, avatar, mood,
  synthesis, engagement, and Like/Share/Read card structure.
  Registered-account API and UI flows were verified against an isolated
  non-production PostgreSQL database seeded with synthetic users and entries:
  the community stream filters private, archived, and unconnected content;
  public-profile aggregates exclude private/archived records and private/vaulted
  threads; accepted-connection access and profile/insight/thread visibility
  settings were verified. Journal view counts are unavailable in the current
  schema.
- [x] **Account and profile:** `/settings`, `/profile`, `/profile/edit`.
  Settings' five tabs and the profile Overview, Achievements, and Activity
  tabs were browser-checked, including narrow-screen layouts. `/profile/edit`
  redirects to `/settings`; the Data tab exposes export, reset, clear-local-data,
  and account-deletion controls. Registered-account UI and API flows were
  verified against an isolated non-production PostgreSQL database with synthetic
  users and records. Settings changes persisted to the account, preference reset
  restored defaults, duplicate username/email updates returned 409, password
  change rejected the old credential and accepted the new one, logout ended the
  session, and JSON/CSV exports returned account-scoped data and attachment
  headers. Profile rendered the registered user's identity, room/artifact/thread/
  journal counts, creative signature, activity, and all three tabs without
  horizontal overflow at 360px. Account deletion removed the synthetic user's
  data without affecting the second user; a forced database failure verified
  the transactional deletion rollback. The demo JSON/CSV export also includes
  Fresh's full demo profile and seeded journal entries. Browser export updated
  the last-export timestamp; the browser did not capture a completed download,
  so the actual file payload was verified through authenticated HTTP responses.
  Full 2FA setup/encryption deployment verification remains a separate open
  checklist item below.
- [x] **Collaboration and insights:** `/connections`, `/streaks`, `/mirror`,
  `/ai-analysis`. Connections, Streak, Mirror, and AI Analysis routes are
  ported. Mirror and AI Analysis now carry Fresh's metadata titles/descriptions.
  AI Analysis is wired to the authenticated server helper. Demo browser checks
  verified Connections' Discover/Network/Collaborations views, map and profile
  filter, demo circle-join guard, and 375px layout; Streak's Momentum/Circle/
  Requests views, text/voice/camera placeholders, and 375px layout. Mirror and
  AI Analysis also rendered without horizontal overflow at 375px; no AI request
  was submitted. The direct-guest fallback now makes these surfaces accessible
  without a login cookie. A 360px browser pass confirmed Connections, Streak,
  Mirror, and AI Analysis render without horizontal overflow. Streak and Mirror
  loaded their demo-compatible states, and AI Analysis accepts reflection input.
  An isolated PostgreSQL 18 test database with synthetic accounts verified
  circle creation/join, public collaborator listing, collaboration fallback,
  streak preferences and privacy, private capture, freeze use, request citation
  persistence and acceptance, partner-only capture, reactions/comments, and
  Mirror activity and aggregates. Neural Link now sends a persisted request
  whose citation is visible to the recipient; Parallel Preview's accepted-link
  and public-data requirements were verified, including the no-public-data
  response without an AI call. Unit tests cover the successful synthesis path
  and AI Analysis schema validation without external AI calls. Mirror's active
  theme now shares Fresh's active-theme source. The default streak destination
  is explicitly labeled “Private item” and remains `is_public=false`.
  Media controls remain explicit placeholders, collaboration card action buttons
  remain inert, and Public Domains remain mock-only, matching Fresh.

### 2. Shared components

- [x] Compare the authenticated shell, navigation, profile overlay, themes,
  capture modal, notifications, and sync/offline indicators against Fresh.
  Shell, setup banner, bottom navigation, system menu, themes, capture, profile
  overlay, notifications, and sync badge are ported. A 375px browser check
  opened the notifications panel, system menu, and capture modal; theme cycling
  worked and its saved preference was restored afterward. Fresh's “Dismiss All”
  marks notifications read rather than removing them, and the TanStack action
  now matches that behavior. A follow-up 360px guest-session check confirmed
  dark-to-dim theme cycling, notification opening, capture opening, and no
  horizontal overflow. The sync badge displayed “Offline (0 pending)” when
  the browser went offline and returned to normal after reconnecting. A mocked
  registered session verified the profile overlay and room summary at 360px;
  guest mode correctly exposes Observer Mode instead. Fresh's active
  notification producers are capture and circle join (no follow/collaboration
  producer is wired); TanStack handles capture, successful circle joins, queued
  writes, and sync completion. Offline JSON writes for journals, rooms, threads,
  items, settings, and streaks are account-bound, session-checked before replay,
  and visibly reported; file uploads and auth/social/synthesis actions are not
  queued. The offline browser check queued a settings write for the mock account
  and replayed it after reconnecting. Queue tests cover account isolation,
  legacy locked entries, replay, and excluded authentication/multipart requests.
  A source audit found and fixed three remaining room/thread mutations that
  bypassed the queue. Failed client-error writes remain stored and the badge
  reports that attention is needed, but per-operation retry/discard controls are
  not provided. Browser checks used mocked sessions, not a registered
  PostgreSQL account.
- [x] Upload/extraction flows are ported; room artifacts, documents, URL
  ingestion, and cover images have end-to-end browser/isolated-DB verification.
  Streak media controls remain explicit placeholders as in Fresh.

### 3. API and server parity

- [x] **Auth/account:** auth, 2FA, password reset/change, user settings/social,
  deletion, export, session, and demo handlers.
  Source routes exist for all listed handlers. Current focused tests cover
  login/logout/2FA, auth cookie helpers, settings preference merging, social,
  demo JSON/CSV export, and unauthenticated/demo guards for deletion and password
  changes; route-level tests also cover demo startup, session responses,
  registration (with mocked persistence), forgot-password privacy behavior,
  reset-token validation/clearing, and registered password-change/deletion
  paths with mocked persistence. A disposable PostgreSQL 18 cluster with the
  schema and migrations applied passed HTTP integration checks for guest and
  registered sessions, registration/login, settings persistence, password
  change/reset, 2FA enrollment/challenge/disable, JSON/CSV export, social
  request/accept, logout, and transactional account deletion. All accounts and
  data were synthetic; Supabase and production databases were not used.
  Registered-session database failures now surface instead of silently
  downgrading to demo access, and forgot-password responses are generic for
  both existing and missing accounts.
  Auth/account API route mapping (batch 1): `POST /api/auth/register` is
  unauthenticated, validates required form fields and duplicate email/username,
  writes the account, creates a session, and redirects with a session cookie;
  `POST /api/auth/login` validates credentials and either redirects with a
  session cookie or returns a 2FA challenge without issuing one; `POST
  /api/auth/logout` removes the current server session and clears both session
  cookies; `POST /api/auth/2fa` supports authenticated enrollment/verification/
  disable for registered accounts and a separate expiring login challenge;
  `POST /api/auth/demo` starts the demo session and redirects; `GET
  /api/auth/session` returns demo or registered identity data and rejects
  missing/stale sessions; `POST /api/auth/forgot-password` validates the email
  and returns the same success response for existing and missing accounts; and
  `POST /api/auth/reset-password` validates the reset token and expiry, updates
  the password, and clears the token. Focused route tests pass (19 tests across
  eight files). Compared with Fresh, TanStack's 2FA enrollment persists an
  encrypted secret and verifies it before activation; Fresh's verification
  accepts a client-supplied secret and does not persist enrollment. TanStack
  also adds a real logout endpoint where Fresh only resets client-side user
  state, and uses one forgot-password response for both account-existence
  cases. These are intentional security/privacy improvements. A local HTTP
  check found unsupported verbs falling through to the HTML app with status
  200; global request middleware now returns a JSON 404 for that fallback.
  Representative mismatched verbs across auth, account, circles, threads, and
  artifacts were verified over HTTP, while supported `GET /api/auth/session`
  still returns JSON 200. Deployment-level 2FA configuration remains open.
  Account endpoints in the same API batch: `GET/PUT /api/user/settings` reads
  and updates profile/preferences, with demo no-op behavior and validated,
  merged registered-account writes; `POST /api/user/change-password` verifies
  the old credential before saving a valid new one; `DELETE /api/user/delete`
  transactionally removes the registered account and clears its cookie only
  after success; and `GET /api/user/export` returns account-scoped JSON or CSV
  (or seeded demo export data). Tests and isolated-PostgreSQL HTTP checks cover
  these branches, conflicts, failed deletes, and export payloads.
- [x] **Personal data:** rooms, items, journal, threads, annotations, and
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
  thread reads have route-level regression tests. A disposable PostgreSQL 18
  HTTP run verified registered room/item/annotation/thread/journal create, read,
  update, and delete flows with synthetic data. A forced thread-delete failure
  preserved both the thread and its linked journal entry; guest journal/thread
  detail requests now return 404 without database queries instead of failing
  UUID conversion. Extraction route tests passed with stubbed network responses;
  no external AI or website was contacted. Supabase and production databases
  were not used.
  Personal-data API route mapping (batch 2): `GET/POST /api/rooms` and
  `POST /api/rooms/create` list/create rooms; `GET/PUT/DELETE /api/rooms/$id`
  load or mutate an accessible room; `GET/POST /api/items`, `DELETE
  /api/items/$id`, and `GET/POST /api/items/$id/annotate` cover room items and
  access-controlled annotations; `GET/POST /api/journal`,
  `GET/PUT/DELETE /api/journal/$id`, and `POST /api/journal/$id/extract` cover
  journal reads, writes, deletion, and public-spark extraction; and
  `GET/POST /api/threads`, `GET/PUT/DELETE /api/threads/$id`, plus
  `POST /api/threads/synthesize` and `/api/threads/parallel` cover thread CRUD
  and synthesis. Protected handlers require a session; demo reads use seeded
  room data or empty API results where the client owns demo-local journal/
  thread data, while account writes persist to PostgreSQL and check ownership
  or collaborator access. Route tests exercise the listed validation, privacy,
  demo, persistence, and transactional error paths. TanStack adds room detail
  GET, journal list/detail GET, and thread detail GET, which Fresh does not
  expose; these support its room workspace and account-backed page reads.
  Fresh's journal spark endpoint also reached a database query for demo users;
  TanStack now explicitly rejects demo extraction with 403 before database or
  AI access, covered by a regression test. The additional read routes and this
  explicit demo guard are intentional extensions/fixes, not parity regressions.
- [x] **Artifacts/synthesis:** URL ingest, document upload, parse, artifact
  creation, thread synthesis, and parallel synthesis.
  Focused artifact, parse, extraction, and parallel-synthesis tests pass
  (14 tests across four files). Against the isolated PostgreSQL database,
  synthetic HTTP checks verified room artifact persistence, thread synthesis
  persistence, and the empty-room rejection. URL ingestion, document upload,
  and room synthesis also passed through a local synthetic AI-service stub;
  no external AI or website was contacted. `/api/extract` matches Fresh but
  retains its inherited unauthenticated arbitrary-URL fetch behavior without
  private-address or redirect restrictions; this security issue is not changed
  as part of the parity port and should be addressed before public exposure.
  Artifacts/synthesis API route mapping (batch 3): `POST /api/artifacts/ingest-url`
  and `POST /api/artifacts/upload-document` require a registered session, valid
  room access, and valid URL/multipart input before forwarding to the configured
  AI service and persisting the result; `POST /api/synthesis/parse` validates a
  URL and returns Fresh-compatible mock metadata without fetching it;
  `POST /api/synthesis/create-artifact` validates room access and persists to
  the current artifacts schema. TanStack-only `GET /api/artifacts?roomId=...`
  requires room access (or returns an empty demo result), and
  `DELETE /api/artifacts/$id` is owner-scoped; demo writes are rejected. The
  public `GET /api/extract?url=...` fetches arbitrary caller-supplied URLs and
  returns Fresh-compatible metadata/fallback responses. Its inherited
  unauthenticated fetch and redirect behavior remains an explicit pre-release
  blocker, not a parity sign-off.
- [x] **Social/community:** profile visibility, followers, circles/membership,
  community stream, collaborators, collaborations, and perspectives.
  Focused social/community tests pass (37 tests across seven files), including
  stream visibility, follower mutations, circle creation, collaborator
  privacy, collaboration output, and social requests. Against the isolated
  PostgreSQL database, synthetic HTTP checks verified public/private profile
  visibility, accepted-connection stream access, archived-entry exclusion,
  follow/status/unfollow, circle create/join/leave/member reads, perspective
  counts, and collaboration listing. Demo circle membership reads now return
  empty/non-member states without querying PostgreSQL using synthetic IDs.
  Collaborator AI generation was verified with mocked provider tests; no
  external AI request was made. Existing desktop and narrow-screen browser
  checks remain recorded below. The follower API returns database-backed
  profile fields and counts instead of Fresh's in-memory random mock profiles.
  Fresh's Like/Share placeholders and inert collaboration card actions remain
  intentionally unchanged.
  Social/community API route mapping (batch 4): `GET/PATCH /api/profile` serves
  and updates the current account; `GET /api/profile/$userId` serves a
  privacy-filtered public profile; `GET /api/followers` and
  `GET /api/followers/status` read account-scoped follow data, while
  `POST /api/followers/follow` and `/unfollow` mutate it. The community routes
  expose `GET/POST /api/community/circles`, `GET /api/community/stream`,
  `GET /api/community/collaborators`, `GET /api/community/collaborations`, and
  `GET/POST /api/community/perspectives/$id`; circle membership uses
  `POST /api/circles/join`, `POST /api/circles/leave`, and
  `GET /api/circles/$id/members` plus `/membership`. `GET/POST
  /api/user/social` handles accepted entanglements, pending requests, partner
  sparks, requests/reactions/comments. Registered mutations are session-bound
  and verify ownership, accepted-connection, profile-visibility, or item-access
  rules as appropriate; guest reads use demo data and guest mutations are
  blocked or explicitly return empty states. Tests cover privacy filters,
  membership, follow status/mutations, collaborator data, and social actions.
  The database-backed follower profiles replace Fresh's random mock results
  intentionally; public Like/Share placeholders remain inert as in Fresh.
- [x] **Services/insights:** AI endpoints, health, greeting/joke, mirror, and
  streak APIs.
  Focused tests pass (45 tests across eight files) for AI validation/output,
  streak writes and privacy, mirror activity, health states, demo responses,
  greeting fallback/provider errors, and joke response content type. Synthetic
  registered-account HTTP checks against isolated PostgreSQL verified mirror
  and streak reads; greeting and emoji fallbacks, AI input validation, and the
  joke endpoint were also exercised without external calls. External AI and
  health probes were deliberately not sent; their response paths are covered
  by mocked-provider tests. The personalized greeting POST requires a session,
  unlike Fresh; this privacy guard is retained because the payload contains
  personal account metrics. The joke route now matches Fresh's plain-text
  response.
  Services/insights API route mapping (batch 5): `POST /api/ai/analyze` is a
  TanStack-only authenticated endpoint that validates one submitted reflection
  and validates the model response; Fresh has no equivalent analysis handler.
  `POST /api/ai/socratic` accepts caller-supplied recent text/context, while
  `POST /api/ai/suggest-emoji` requires a session and validates its response.
  Public `GET /api/health/services` reports configured service status;
  `GET/POST /api/personality/greeting` provides a session-aware greeting and
  keeps personalized generation session-bound; `GET /api/joke` returns plain
  text; `GET /api/mirror` returns demo-compatible data or registered-user
  activity; and `GET/POST /api/user/streaks` serves demo/account summaries and
  validates registered-account capture, privacy, and preference mutations.
  Focused tests cover these routes' auth, payload, output, provider-failure,
  demo, and persistence paths. Requiring a session for personalized greeting
  POST is an intentional privacy improvement over Fresh; external AI and health
  providers remain covered by stubs/mocks rather than live probes.
- [x] For every handler, verify HTTP methods/statuses, authorization/privacy,
  validation, demo behavior, DB writes/reads, and useful failure responses;
  route presence and isolated unit tests alone do not sign it off. All API
  groups now have source-level method/behavior mappings, focused route tests,
  and registered-account HTTP integration evidence against isolated
  PostgreSQL. Safe guest HTTP reads and representative unsupported-method
  responses were also checked locally. The inherited `/api/extract` SSRF issue
  remains an explicit public-release security blocker, not an unclassified
  handler-parity gap.

### 4. Integration, release, and cleanup

- [x] Run registered-account integration tests against an explicitly
  configured non-production PostgreSQL database for the remaining API areas.
  Discovery/public-community and Account/Profile were verified using temporary
  isolated PostgreSQL 18 clusters; Collaboration and Insights was also verified
  using a temporary isolated PostgreSQL 18 cluster. Auth/account handlers have
  now also passed against a disposable PostgreSQL 18 cluster using synthetic
  accounts. Personal data, Artifacts/Synthesis, Social/Community, and
  Services/Insights have now also passed registered-account HTTP checks against
  the isolated PostgreSQL 18 database. Synthetic data only; no production or
  Supabase database was used.
- [ ] Apply and verify the 2FA database migration and server-only encryption
  key before enabling 2FA in a deployed environment.
- [x] Run the full test suite, TypeScript check, production build, and
  `git diff --check`. Latest validation: 218 tests pass, `tsc --noEmit`
  passes, the production build succeeds, and the diff check is clean.
  HTTP smoke checks confirm `/api/auth/session` returns the guest session
  (200), valid reads remain JSON, and representative unsupported API methods
  return JSON 404 rather than the HTML app fallback. `/api/extract` now blocks
  non-HTTP(S), local/private literal targets, private DNS answers, and private
  redirect destinations; focused SSRF guards pass.
- [ ] Complete the remaining browser/release regression. Guest Create Hub
  quick-thought saving and Create Thread modal creation/detail navigation were
  browser-checked with synthetic records; both records were removed afterward.
  Guest Dashboard quick capture was also browser-checked at 360px: it created
  a demo journal record and updated the Journal card, and the synthetic record
  was removed afterward. The dashboard had no horizontal overflow at 360px.
  Registered-account UI flows and the broader route/device sweep remain open.
- [ ] Confirm no TanStack route imports Fresh/Deno code, then remove `fresh/`
  and Fresh runtime files only after the parity matrix is signed off. A scan
  of `src/` found no Fresh or Deno imports; runtime removal remains gated on
  completion of the full parity sign-off.
- [x] Verify README, Docker, scripts, deployment, environment, and package
  configuration describe TanStack as the active Node application. README status
  now reflects the completed isolated-PostgreSQL API checks and remaining
  browser/release sign-off. Docker Compose passes the app's Groq, email, and
  TOTP server-only environment variables; Render documents the TOTP key.

## Current path-level audit

The generated route-tree comparison has no Fresh-only URL paths. Route presence and API behavior mappings are complete; the API handler/method audit is checked off, while full browser and release sign-off remains open. The canonical TanStack `/rooms/$id` workspace covers room artifacts, threads, upload, synthesis, and journal capture; the legacy `/dashboard/rooms/$id` URL redirects to it, and the previous room editor remains available at `/rooms/$id/edit`. Registered-account database behavior has been checked for the major API groups using isolated synthetic PostgreSQL; direct external AI/health checks were avoided and covered with local stubs or mocks. TanStack `/api/artifacts` was added to support the workspace and has no Fresh route counterpart. The unused TanStack-only `/api/social` duplicate was removed; `/api/followers/follow` remains the canonical follow endpoint. The Fresh `/api/user/social` response and item-access behavior has been ported and covered by API tests; collaboration and streak flows were also verified against isolated PostgreSQL with synthetic accounts. TanStack `/streaks` supports streak summaries, activity/spark feeds, momentum capture with daily streak accounting, privacy permissions, streakable-action preferences, freeze use, partner-circle listing, inbound request handling, public partner-spark viewing, reactions/comments, and partner-only parallel sparks guarded by accepted entanglements. Its private journal destination creates a private `journal_entries` record. Text/voice/camera/file/photo/video capture controls are present; like Fresh, media controls are placeholders, and the UI explicitly says files are not uploaded and media is not recorded. A database migration adds recipient-scoped item access for direct shares.

Streak capture now supports private items, private journal entries, accepted-partner shares, creating a private room with the captured item, adding an item to an accessible room, and adding an item to an accessible thread. Room/thread selections load from authenticated APIs; server writes enforce room/thread access inside the streak transaction. Thread capture links the private item through `threads.artifact_ids`; Fresh's old `thread:general` implementation instead writes a non-UUID string as `items.room_id` and is broken. The user's decision is to keep network captures private; TanStack labels them “Private item” and sets `is_public=false` directly. Fresh's misleading “Publish to Network” wording is not copied. Isolated PostgreSQL verification for Streak and Collaboration is complete; remaining API work is the final handler-by-handler method/error audit.

### UI parity findings (in progress)

- Fresh's landing components and the TanStack landing page share the primary layout and copy; TanStack now also matches Fresh's title and description metadata. Browser verification confirmed the signup modal (`Begin Your Loop`), Watch Demo simulation, and Guest Access navigation into the seeded dashboard. Landing and Home rendered without horizontal overflow at a 360px viewport. Fresh's `#about` and `#ledger` navigation targets have no matching elements in either implementation (`#ecosystem` works); this is a shared Fresh defect. Fresh's grain overlay depends on an external image that returned HTTP 402 during verification, so TanStack does not reproduce that unreliable remote dependency.
- TanStack `/auth` now renders the existing authentication modal with Fresh's `mode=login|signup` behavior. TanStack `/reset-password` now matches Fresh's invalid-link, password confirmation, visibility toggle, success, and request payload behavior (`email`, `token`, and `newPassword`).
- The TanStack root now wraps authenticated routes in a React app shell, porting the Fresh header, setup banner, bottom cycle navigation, system menu, theme cycling, accent controls, floating synthesis controls, and three-step capture modal. A profile overlay includes room highlights, solo mode, community-sharing toggles, settings navigation, and cookie/session logout; the notification panel supports unread/read/dismiss actions and capture notifications, and its “Dismiss All” action now marks notifications read like Fresh. The sync badge reports offline state and pending legacy queue entries; browser checks covered offline queue replay and returned the badge to normal after reconnecting. At 375px, the notifications panel, system menu, and capture modal opened without horizontal overflow, and theme cycling worked with stored preferences restored afterward. A mocked registered session verified the profile overlay and room summary at 360px; guest Observer Mode correctly omits it. Follow/collaboration notification producers are not wired, matching Fresh's current producers; TanStack offline write queuing is integrated. Missing demo room, artifact, thread, and journal collections initialize with Fresh's demo seeds across the dashboard, Create Hub, capture modal, room workspace, and journal/thread views; explicitly empty collections remain empty. Create Hub totals exclude seeded artifacts already represented in Fresh's room counts and refresh after a successful demo seed. Demo persistence is browser-checked; registered writes use authenticated APIs and were verified against isolated PostgreSQL. Final route-level regression remains open.
- TanStack `/dashboard` now uses a React port of Fresh's `PulseHome` bento dashboard, including its quick journal capture, Fresh-compatible local demo journal persistence, cognitive-weather card, node graph, community pulse strip, and network telemetry. The parity follow-up corrected Fresh-style journal titles, removed the artificial four-item fallback, and preserves seeded journal metadata when quick capture rewrites demo storage. Browser verification confirmed a new capture retains entered whitespace and does not erase existing linked items/artifacts; the temporary test entry was removed. Guest Home rendered without horizontal overflow at 360px, and Fresh's demo `resonanceScore` of 781 is also the source of the dashboard's 781% signal value.
- TanStack `/create` ports Fresh's Create Hub layout, quick seed, journal start, and room/thread creation dialogs with demo localStorage persistence and authenticated API writes. Newly created demo rooms load in the TanStack room workspace, with local artifact, synthesis, and journal-reflection behavior. The room-creation modal includes Fresh's local/web cover image selection, emoji picker, room-mood grid, tag chips, custom HSL theme, and autosaved/resumable drafts; the room API persists the cover and custom theme fields. TanStack `/rooms` has the Fresh-style gallery, filters, room actions, creation modal, demo storage, browser-local vault gate, and Fresh's vertical room-breakdown chart. The room workspace supports cover images, sharing, public/private toggles, separate item/artifact collections, annotation and deletion, synthesis, and reflection capture; the editor includes Fresh's room settings and demo-local persistence. Demo synthesis includes local room items. Fresh's repeated Collab room list and fabricated "Contemplation Pulse" output are intentionally not copied; TanStack keeps one room list and real synthesis/reflection flows. The pinned-only empty-state correction avoids showing a misleading "No rooms created" message when all rooms are pinned. The older `items` records support annotations, while the separate TanStack `artifacts` records can be deleted but do not share that annotation API. Browser checks verified gallery/workspace/editor interactions at desktop and 375px without horizontal page overflow. Isolated PostgreSQL checks verified registered room/item/annotation and artifact persistence/deletion; document and URL ingestion plus synthesis used a local synthetic AI stub, and local cover-image upload persisted. Temporary rooms and artifacts were removed.
- TanStack `/settings` ports Fresh's five tabs, autosave, profile/social-link fields, location and timezone detection, appearance, notification preferences, privacy controls, password change, export, and data management. Partial profile/privacy updates preserve sibling preference fields, and username/email conflicts are reported. TOTP setup persists an encrypted pending secret, requires a valid code to enable or disable it, and gates password login behind a short-lived, rate-limited challenge. Registered-account settings and 2FA flows were verified against isolated PostgreSQL; the deployed database migration and server-only `MUSE_TOTP_ENCRYPTION_KEY` remain release prerequisites before enabling 2FA.
- TanStack `/profile` ports Fresh's profile overview, achievements, activity, identity details, and settings/logout actions. It loads authenticated API data and merges demo-local rooms, artifacts, threads, and journal entries; registered-account UI/API behavior was verified against isolated PostgreSQL. The legacy `/profile/edit` alias redirects to `/settings`, matching Fresh. TanStack `/profile/$userId` uses an authenticated API backed by live public journal/thread data rather than Fresh's hardcoded mock statistics. It enforces profile visibility, accepted-connection access, and insight/thread sharing preferences, and excludes private, archived, and vault records. Focused API privacy tests pass. Its nested route renders through the profile outlet; mocked-response browser checks verified desktop/360px layout, synthesis links, unavailable-profile state, and mobile clearance above fixed navigation. Registered PostgreSQL integration is recorded in the API group above.
- TanStack `/journal-community` now ports Fresh's Community Feed hero, metrics, category strip, and ranked public-entry cards using the authenticated community stream. The stream excludes archived entries, applies the profile visibility default consistently, avoids duplicate connection joins, and reports total/week counts. Journal view counts are not stored in the current schema, so view totals remain zero; Fresh's Like/Share actions are also inert. Ranking tests pass; browser checks verified category filtering, Read navigation, and 360px layout without horizontal overflow. Added bottom padding so the last card clears fixed navigation.
- TanStack `/threads` and `/journal` display, open, and delete locally stored demo records as well as API-backed records; their Create Hub demo flows have corresponding local-storage readers. The Threads detail restores Fresh's cover/header, privacy and thread controls, Synthesis Web, Contemplation Pulse, and artifact timeline using its source-room and artifact data. Its nested route renders through the Threads route outlet. Browser checks covered demo persistence for privacy/favorite/pin/archive and artifact removal, plus a narrow viewport without horizontal overflow. Journal detail restores Fresh's attachment controls, linked-artifact selector, export modal, and input-sensitive floating context. Browser checks covered demo room linking, URL/file attachments, export selection, context matching, and no horizontal overflow at 375px; the composer is positioned above the shared fixed navigation so its controls remain accessible. Registered-account API/database behavior was verified against isolated PostgreSQL; remaining work is the final browser/release sweep. TanStack `/actions` renders the same Create Hub as Fresh's `/actions` alias. TanStack `/discover` ports Fresh's recommendation weights, weekly trending window, grouped default mood/tag views, user preferences, and discovery statistics; the public stream includes author favorite state, and focused algorithm tests cover ranking and filtering. Browser checks verified the empty state, mood/tag filters, and no horizontal overflow at 360px. Discovery cards match Fresh's recommendation and score badges, avatar, mood, synthesis, engagement, and Like/Share/Read card structure. Registered-account API behavior was checked against isolated PostgreSQL. TanStack `/mirror` ports Fresh's Live Cognitive Mirror dashboard, including mood/content summaries, 31-day word activity, insight cards, resonance profile, and event stream; it uses the TanStack journal/thread/profile APIs and local demo records. UI was browser-checked, including no horizontal overflow at 375px. The mirror API includes recent registered journal/thread activity and Fresh-compatible demo response fields; isolated PostgreSQL verification passed, and its active theme shares Fresh's active-theme source. TanStack `/ai-analysis` sends the user's reflection to authenticated `/api/ai/analyze`, which uses the server-side Groq helper to return schema-validated patterns, possible conceptual frameworks, recommendations, and a Socratic question. The UI restores Fresh's summary cards while explicitly limiting analysis to the submitted reflection; it does not fabricate history or collaborator matches. The existing `/api/ai/socratic` endpoint remains available. Fresh's dynamic `/profile/$userId` page displays hardcoded mock statistics and has no data API; TanStack replaces those fabricated values with live, privacy-filtered profile data.
- Journal/Threads UI follow-up: compared with Fresh, gallery deletes use the styled confirmation modal; “New Journal Entry” creates a draft and opens its detail page, while “New Synthesis” opens the existing thread-creation modal with available rooms. Guest-session browser checks verified journal search/private filtering and draft create/open/delete; Threads search/mood filtering and modal creation; and vault prompting from a locked card’s external link without leaving `/threads`. Temporary test records were deleted and the seeded journal/thread records remained. The vault overlay is pointer-transparent so it does not block the card’s controls. Registered-account persistence was verified against isolated PostgreSQL without Supabase; the current full suite has 218 passing tests, and TypeScript and production build checks pass.
- TanStack `/api/community/circles` returns Fresh-compatible circle data for demo and registered users and supports transactional circle creation with founder membership. `/connections` now has Discover (feed/map), Network (collaborator matches and active circles), and Collaborations tabs backed by the community stream, collaborator, collaboration, and circle endpoints; its demo feed and tabs were browser-checked at desktop and 375px. The WisdomMap now includes Fresh's node graph, animated links, focused perspectives, pattern clusters, and sync status; node selection was browser-checked. The stream and collaborator queries honor Fresh's public-profile/accepted-connection visibility rules, and registered-user match/profile fields are derived from public item data rather than placeholders. Isolated PostgreSQL checks verified circle creation/join, collaborator visibility, and collaboration listing. Collaboration card action buttons remain inert, matching Fresh. Neural Link now stores the sender's citation with the connection request, and the recipient can accept it through Streak Requests; Parallel Preview requires an accepted entanglement and public item data. Its query now matches the project schema. Public Domains cards remain mock-only, and Connections Solo Mode follows the app-shell privacy toggle and replaces communal content with Fresh's Sovereign Silence view.

Matching URL paths do not establish parity for HTTP methods, authorization, persistence, error handling, or page behavior.

- Follow-up parity verification: Discovery's mood/tag filters and 360px layout were browser-checked, including selection of a tag derived from an isolated private demo entry. All four Community Feed categories were checked at 360px; its static-stream `Read` fallback rendered a read-only Community Reflection, and the mocked public-profile page was verified at desktop and mobile widths, including synthesis navigation and its unavailable state. Synthetic browser records were removed afterward. Public `Read` links fall back to the authenticated, read-only privacy-filtered community stream when an entry is not in local demo storage. Community pagination was checked with synthetic demo records, and category ranking/filter tests pass. `Load More` compares the visible count with the active category's filtered list. Registered-account API/database verification for Journal/Threads and Discovery/community/profile is complete; the remaining overall checklist is the final browser/release sweep and configuration-gated items. Fresh's Like/Share placeholders remain intentionally inert.

TanStack `/api/ai/suggest-emoji` now requires a session and matches Fresh's three-emoji fallback when `GROQ_API_KEY` is absent; when configured, it calls Groq from the server and validates the three-emoji response. TanStack `/api/ai/socratic` now uses the same server-side Groq configuration, passes the user name, recent text, and context items, and surfaces configuration/upstream errors rather than returning a deterministic substitute. Both endpoints share the Groq completion helper; the app deployment configuration exposes the optional secret.

TanStack `/api/synthesis/parse` now matches Fresh's common-domain mock metadata and unknown-URL response shape. TanStack `/api/synthesis/create-artifact` now validates the parsed metadata and room access, then writes to the actual `artifacts` schema (`room_id`, `type`, `source_url`, `unstructured_data`). It requires a room because the current schema does not permit standalone artifacts. The `/create` page now offers link preview, room selection, and artifact saving, while retaining room/journal/thread navigation. Browser verification confirmed preview rendering at 375px and a clear 403 message for demo-mode saves. A guest quick-thought save was browser-verified, including its localStorage record and updated artifact count; the synthetic record was removed afterward. Registered-account persistence remains unverified for this specific flow. The Create Thread modal now matches Fresh's draft autosave/resume and emoji-enabled fields; demo threads can be created without an anchor room. Browser verification confirmed guest creation without an anchor room and navigation to the new thread's detail route; the modal rendered without horizontal overflow at 360px, and the synthetic thread was removed afterward. Registered-account UI/persistence verification remains open. Registered creation retains an anchor-room requirement because Fresh's API requires `roomId` although its modal omits it.

TanStack `/api/extract` now also checks Fresh's `twitter:description` and `twitter:image` metadata fallbacks after the existing Open Graph/description tags. Like Fresh, it still fetches caller-supplied URLs without restricting private addresses or redirects; treat this as an inherited SSRF risk and fix it before exposing the endpoint publicly.

## Done When

- Every Fresh product page and API listed in this plan is reachable in TanStack.
- No route depends on `fresh/` code or Deno imports.
- Build and tests pass.
- HTTP route/API parity checks pass.
- `fresh/` is removed.
- README, Docker, scripts and package configuration describe TanStack only.
