# Database setup

`schema.sql` is the single Supabase SQL setup file. It includes the application
tables, indexes, idempotent additive upgrades from the previous migration set,
RLS configuration, and the private `muse-private-media` Storage bucket.
Re-running it is safe.

Run it with the repository command, which prefers `DIRECT_DATABASE_URL` and
falls back to `DATABASE_URL`:

```bash
npm run db:migrate
```

The file can also be run in the Supabase SQL Editor. It uses Supabase's
managed `storage` schema and is not intended for vanilla PostgreSQL.

Schema setup does not move existing data-URL media into the bucket. Once
records are present in the configured database, use `npm run db:migrate-media`
for a read-only inventory; only pass `-- --apply` after verifying the target.
Browser-local `blob:` attachment URLs have no server-side bytes to migrate.

Two-factor authentication also requires `MUSE_TOTP_ENCRYPTION_KEY` to be set
in the server environment. It must be a private, base64-encoded 32-byte key
and backed up securely.
