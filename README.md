# Muse Collective 3.0

**Muse** is a knowledge workspace built to transform captured signals into personal and collective intelligence. The application runs on TanStack Start and Node.js, with a Python AI engine, PostgreSQL, and a modular blockchain/security service.

## What’s in this repository

- repository root — TanStack Start + React application
- `fresh/` — original Deno Fresh implementation, retained as migration reference
- `ai-engine/` — Python AI and NLP engine, analysis pipeline, scraper modules
- `blockchain-security/` — Rust smart-contract and blockchain security tooling
- `database/` — SQL schema and database initialization scripts

## Core product flows

Muse centers on an integrated flow across Rooms, Threads, Journal, Streaks, Mirror, Profile, Settings, and Community.

1. **Rooms**
   - Capture artifacts and source material in themed knowledge rooms.
   - Rooms are the entry point for organizing raw signals and collecting context.

2. **Threads**
   - Connect artifacts and journal reflections into synthesis threads.
   - Threads become living documents that preserve the relationships between ideas.

3. **Journal**
   - Record private reflections, synthesis notes, and daily entries.
   - Journal entries feed streak tracking and mirror analytics.

4. **Streaks & Momentum**
   - Track ongoing writing, capture momentum, and surface streak-based progress.
   - Streaks are part of the personal growth loop and influence mirror analytics.

5. **Mirror**
   - Reflect user engagement, resonance, activity history, and profile metrics.
   - The Mirror dashboard aggregates Rooms, Threads, Journal, and community signals.

6. **Profile & Settings**
   - Manage your public profile, privacy settings, appearance, and notifications.
   - Solo Mode can be toggled to shift the experience toward personal reflection.

7. **Community**
   - Connect with circles, collaborators, and shared themes.
   - Community features are surfaced through `ConnectionsHub` and the collective activity stream.

## Key features implemented

- Root-level TanStack routes, Node server handlers, authentication, sessions, and PostgreSQL helpers
- Muse landing experience and theme preferences ported to React
- Initial authenticated dashboard and PostgreSQL-backed room list/create/detail/update/delete APIs
- Fresh behavior has been ported into TanStack; preserve `fresh/` until the remaining browser, deployment, and parity sign-off is complete

## Architecture overview

### Frontend

The application entry point is the root-level TanStack Start project and runs on Node.js.

- `src/routes/`, `src/server/`, and `src/components/` contain the root TanStack application
- `fresh/` contains the original Fresh pages, API handlers, islands, signals, and Deno configuration; it is a migration reference, not the active application runtime
- The TanStack implementation is the active runtime; retain the Fresh reference until the migration checklist is signed off
- `ai-engine/`, `database/`, and `blockchain-security/` remain service/data boundaries; the TanStack application must be wired to them and preserve their existing behavior

### AI engine

The `ai-engine/` folder contains the NLP and synthesis engine architecture used for analysis, scraper routing, and data enrichment. It includes:

- `main.py` — entry point and API server behavior
- `synthesizer.py` — synthesis orchestration
- `pipeline.py` / pipeline logic for multi-stage document analysis
- `database.py` — local metadata storage
- `scrapers/` — content scrapers for web, social, documents, and YouTube

### Blockchain/security

The `blockchain-security/` workspace contains Rust tooling and contract projects for blockchain proof and security experimentation.

## Current system status

- TanStack is the active application runtime; migration is in progress
- Landing, authentication, dashboard, creation, rooms, journal, threads, community, account, and insights flows are present in TanStack
- API groups have passed registered-account checks against an isolated PostgreSQL database using synthetic data; external AI and health providers were not contacted
- Full browser/regression and deployment-configuration sign-off remain open before the Fresh reference is removed

## Tech stack

- Current application runtime: TanStack Start, React, Node.js
- UI: vanilla CSS with Tailwind-style utility classes
- AI engine: Python 3 with custom NLP and scraper modules
- Blockchain tooling: Rust + Cargo
- Data: SQL schema in `database/schema.sql`

## Getting started

### Frontend

```bash
npm install
npm run dev
```

Copy `.env.example` to `.env.local` and set `DATABASE_URL` before using database-backed features. For Supabase, use the pooled connection URL for runtime access and set `DIRECT_DATABASE_URL` to the direct connection URL for schema migrations. The migration script loads `.env.local` (then `.env`) and prefers the direct URL. Room synthesis also requires `DATABASE_URL` and `OPENAI_API_KEY` on the AI Engine service.
Server-side AI, password-reset email, and 2FA require `GROQ_API_KEY`, `RESEND_API_KEY`, and `MUSE_TOTP_ENCRYPTION_KEY` respectively when those features are enabled. Keep these values in server/container environment configuration, not client code.

Open `http://localhost:3000`.

### AI engine

```bash
cd ai-engine
python main.py
```

> If your environment uses a virtual environment, activate it before starting the Python service.

## Developer quickstart

### Muse application quickstart

```bash
npm install
npm run dev
```

The TanStack app is the active runtime. Product routes and API groups are migrated and their registered-account database flows have been checked with synthetic data. Keep the original `fresh/` implementation until the remaining browser, deployment, and overall parity checks are complete.

### AI engine quickstart

```bash
cd ai-engine
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python main.py
```

### Docker quickstart

```bash
docker compose up --build muse-app
```

### Database quickstart

`database/schema.sql` is the single Supabase setup file. It contains the application tables, indexes, idempotent additive upgrades from the former SQL migrations, RLS configuration, and the private Storage bucket. It is safe to re-run and is Supabase-specific because it provisions `storage.buckets`.

```bash
npm run db:migrate
```

Application tables have RLS enabled without Supabase client-role policies because authorization remains in Muse's server-side sessions; the server's database role must own these tables or have `BYPASSRLS`. The bucket `muse-private-media` is private, allows up to 50 MiB per object, and restricts MIME types. Apply the same file from the Supabase SQL Editor with **Run** if you prefer the dashboard.

Storage inventory:
- Avatars: `users.avatar_url` → `<user-id>/avatars/…`
- Room covers: `rooms.cover_image` → `<user-id>/room-covers/…`
- Thread covers: `threads.cover_image` → `<user-id>/thread-covers/…`
- Journal attachments: `journal_entries.synthesized_context.attachments[].url` → `<user-id>/journal-attachments/…`
- Original documents sent to the AI extraction service are not retained, so they do not currently need bucket storage.

The app authorizes uploads through Muse sessions, uses signed upload URLs, and only returns expiring signed read URLs from authorized app responses. SQL setup does not move existing data. After existing Muse records are present in the configured database, `npm run db:migrate-media` performs a read-only dry run for data-URL media; add `-- --apply` only after verifying the database and bucket. This command migrates media references, not the rest of the database. Older journal attachments stored only as browser-local `blob:` URLs have no server-side file bytes to migrate.

The single schema file requires Supabase's managed `storage` schema and is not intended for vanilla PostgreSQL.

## Important reference docs

- `ai-engine/NLP_ENGINE_ARCHITECTURE.md`
- `ai-engine/SCRAPERS_ARCHITECTURE.md`

## Notes

This repository is built as a connected knowledge workflow with a strong focus on reactive frontend state, adaptive personalization, and pattern-driven intelligence. The current README reflects the implemented system flow and the actual structure of the repository.
