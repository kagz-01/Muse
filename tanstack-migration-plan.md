# TanStack Full Migration

Migration is still in progress. The authoritative Fresh implementation is retained at `fresh/`; matching file counts or a successful build do not establish behavioral parity. Keep each item below open until it has been checked against the Fresh implementation and verified in TanStack.

## Goal

Move every Fresh page, API, signal-backed product flow, database operation, and service integration into the root TanStack Start application, then verify parity and remove `fresh/`.

## Tasks

- [ ] Inventory every Fresh page, API route, and route alias against TanStack, with a behavior-level parity checklist.
- [ ] Port and verify shared server modules for journal, items, threads, streaks, profile/settings, community, artifacts, synthesis, and exports.
- [ ] Port and verify every product page, including dynamic routes, layouts, and compatibility aliases.
- [ ] Port and verify every API handler, including authentication, authorization, demo behavior, validation, and persistence.
- [ ] Wire and verify AI engine, uploads, extraction, health, and account flows in the TanStack runtime.
- [ ] Add focused route, server, and build tests covering migrated flows.
- [ ] Verify every Fresh page/API has an equivalent and run build, tests, and HTTP behavior checks.
- [ ] Remove `fresh/` and Deno Fresh runtime files only after parity verification passes.
- [ ] Verify deployment, README, Docker, environment, and package configuration for the final TanStack-only tree.

## Current path-level audit

The current generated route-tree comparison has no Fresh-only URL paths. This establishes route presence only; handler methods, authorization, persistence, errors, and UI behavior still need a route-by-route parity matrix. The canonical TanStack `/rooms/$id` workspace covers room artifacts, threads, upload, synthesis, and journal capture; the legacy `/dashboard/rooms/$id` URL redirects to it, and the previous room editor remains available at `/rooms/$id/edit`. Non-demo database and AI-service behavior still needs integration verification. TanStack `/api/artifacts` was added to support the workspace and has no Fresh route counterpart. The unused TanStack-only `/api/social` duplicate was removed; `/api/followers/follow` remains the canonical follow endpoint. The Fresh `/api/user/social` response and item-access behavior has been ported and covered by API tests, but PostgreSQL integration remains unverified. TanStack `/streaks` supports streak summaries, activity/spark feeds, momentum capture with daily streak accounting, privacy permissions, streakable-action preferences, freeze use, partner-circle listing, inbound request handling, public partner-spark viewing, reactions/comments, and partner-only parallel sparks guarded by accepted entanglements. Its private journal destination creates a private `journal_entries` record. Text/voice/camera/file/photo/video capture controls are now present; like Fresh, media controls are placeholders, and the UI explicitly says files are not uploaded and media is not recorded. A database migration adds recipient-scoped item access for direct shares.

Streak capture now supports private items, private journal entries, accepted-partner shares, creating a private room with the captured item, adding an item to an accessible room, and adding an item to an accessible thread. Room/thread selections load from authenticated APIs; server writes enforce room/thread access inside the streak transaction. Thread capture links the private item through `threads.artifact_ids`; Fresh's old `thread:general` implementation instead writes a non-UUID string as `items.room_id` and is broken. The user's decision is to keep network captures private; TanStack labels them explicitly and sets `is_public=false` directly. Fresh's “Publish to Network” label remains misleading until its reference behavior is corrected or removed during final cleanup. PostgreSQL integration verification is still outstanding.

### UI parity findings (in progress)

- Fresh's landing components and the TanStack landing page share the same primary layout and copy.
- TanStack `/auth` now renders the existing authentication modal with Fresh's `mode=login|signup` behavior. TanStack `/reset-password` now matches Fresh's invalid-link, password confirmation, visibility toggle, success, and request payload behavior (`email`, `token`, and `newPassword`).
- The TanStack root now wraps authenticated routes in a React app shell, porting the Fresh header, setup banner, bottom cycle navigation, system menu, theme cycling, accent controls, floating synthesis controls, and three-step capture modal. A profile overlay now includes room highlights, solo mode, community-sharing toggles, settings navigation, and cookie/session logout; the notification panel supports unread/read/dismiss actions and capture notifications, and the sync badge reports offline state and pending legacy queue entries. Follow/collaboration notification producers and TanStack offline write queuing are not yet integrated. Demo rooms, artifacts, threads, and journal entries now use Fresh-compatible local storage across the Create Hub, room workspace, thread list/detail, and journal list/detail; end-to-end persistence and remaining page parity still need verification.
- TanStack `/dashboard` now uses a React port of Fresh's `PulseHome` bento dashboard, including its quick journal capture, Fresh-compatible local demo journal persistence, cognitive-weather card, node graph, community pulse strip, and network telemetry. Compare remaining visual/interaction details against Fresh before marking it complete.
- TanStack `/create` now ports Fresh's Create Hub layout, quick seed, journal start, and room/thread creation dialogs with demo localStorage persistence and authenticated API writes. Newly created demo rooms load in the TanStack room workspace, with local artifact, synthesis, and journal-reflection behavior. Compare remaining visual/interaction details against Fresh before marking these flows complete; full Fresh room-customization fidelity and media-upload parity remain unverified. TanStack `/rooms` now has the Fresh-style gallery, filters, room actions, creation modal, demo storage, and browser-local vault gate; compare remaining details and verify registered-account/database behavior before marking it complete.
- TanStack `/settings` now ports Fresh's five tabs, autosave, profile/social-link fields, location and timezone detection, appearance, notification preferences, privacy controls, password change, export, and data management. Partial profile/privacy updates preserve sibling preference fields, and username/email conflicts are reported. Full 2FA setup is not available because the current TanStack endpoint does not persist or enforce a verified secret; registered-account database writes and full parity still need integration verification.
- TanStack `/profile` now ports Fresh's profile overview, achievements, activity, identity details, and settings/logout actions. It loads authenticated API data and merges demo-local rooms, artifacts, threads, and journal entries; verify parity details and registered-account/database behavior before marking it complete.
- TanStack `/threads` and `/journal` now display, open, and delete locally stored demo records as well as API-backed records; their Create Hub demo flows have corresponding local-storage readers. Direct visual and broader interaction comparison against Fresh is still outstanding. TanStack `/actions` now renders the same Create Hub as Fresh's `/actions` alias. Community, discovery, mirror, and AI analysis pages still require direct comparison; do not infer parity from their routes or APIs. Fresh's dynamic `/profile/$userId` page currently displays hardcoded mock statistics and has no data API, so live public-profile parity remains blocked on a real data contract rather than copying fabricated user metrics.
- TanStack `/api/community/circles` now returns Fresh-compatible circle data for demo and registered users and supports transactional circle creation with founder membership. `/connections` reads the response, surfaces loading/errors, and supports create/join actions; its broader Fresh Discover/Network/Collab layout and registered-account behavior still need parity verification.

Matching URL paths do not establish parity for HTTP methods, authorization, persistence, error handling, or page behavior.

TanStack `/api/ai/suggest-emoji` now requires a session and matches Fresh's three-emoji fallback when `GROQ_API_KEY` is absent; when configured, it calls Groq from the server and validates the three-emoji response. TanStack `/api/ai/socratic` now uses the same server-side Groq configuration, passes the user name, recent text, and context items, and surfaces configuration/upstream errors rather than returning a deterministic substitute. Both endpoints share the Groq completion helper; the app deployment configuration exposes the optional secret.

TanStack `/api/synthesis/parse` now matches Fresh's common-domain mock metadata and unknown-URL response shape. TanStack `/api/synthesis/create-artifact` now validates the parsed metadata and room access, then writes to the actual `artifacts` schema (`room_id`, `type`, `source_url`, `unstructured_data`). It requires a room because the current schema does not permit standalone artifacts. The `/create` page now offers link preview, room selection, and artifact saving, while retaining room/journal/thread navigation. Browser verification confirmed preview rendering at 375px and a clear 403 message for demo-mode saves. Fresh's quick-thought seeding and create-room/thread modal behavior still need parity review, and non-demo PostgreSQL artifact creation remains integration-unverified.

TanStack `/api/extract` now also checks Fresh's `twitter:description` and `twitter:image` metadata fallbacks after the existing Open Graph/description tags.

## Done When

- Every Fresh product page and API listed in this plan is reachable in TanStack.
- No route depends on `fresh/` code or Deno imports.
- Build and tests pass.
- HTTP route/API parity checks pass.
- `fresh/` is removed.
- README, Docker, scripts and package configuration describe TanStack only.
