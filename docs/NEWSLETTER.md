# Newsletter Operations

Double opt-in email updates handled by `server/newsletter.ts` and backed by Cloudflare **D1** (`migrations/0004_newsletter.sql`: `newsletter_subscribers` and `newsletter_state`).

## Flow

1. Visitor submits email on `/blog` or the corner widget → `POST /api/newsletter/subscribe` writes a `pending` row (enforcing honeypot, 15-minute per-email resend cooldown, and 500 pending cap) and sends a confirmation link via SMTP (`worker-mailer`).
2. `GET /api/newsletter/confirm?token=...` renders a confirmation button (safe against email link scanners); `POST` marks the subscriber `confirmed`.
3. `GET/POST /api/newsletter/unsubscribe?token=...` supports RFC 8058 One-Click unsubscribe and deletes the subscriber row.

## Sending an Issue (Manual)

Issues are sent manually so no unattended mailer can fail silently:

```sh
npm run newsletter:send -- --dry-run
npm run newsletter:send
npm run newsletter:send -- --since=2026-10-01
```

Required env vars: `NEWSLETTER_SECRET`, `NEWSLETTER_SMTP_HOST`, `NEWSLETTER_SMTP_PORT` (default `587`), `NEWSLETTER_SMTP_USER`, `NEWSLETTER_SMTP_PASS`, `NEWSLETTER_FROM`.

## Migrating Legacy GitHub Gist Subscribers to D1

Before retiring the old `NEWSLETTER_GIST_ID` / `NEWSLETTER_STORE_KEY` secrets:

```sh
npx wrangler d1 migrations apply retroportingtoolkit-access --remote
NEWSLETTER_GIST_ID=... GITHUB_TOKEN=... NEWSLETTER_STORE_KEY=... npm run newsletter:migrate -- --dry-run
NEWSLETTER_GIST_ID=... GITHUB_TOKEN=... NEWSLETTER_STORE_KEY=... npm run newsletter:migrate
```
