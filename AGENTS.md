# AGENTS.md

## Status

Plain HTML/CSS/JavaScript site with Vercel serverless functions and Neon PostgreSQL. There is no bundler or frontend framework. `package.json` exists only for the Neon driver and server-side scripts.

## Files

- `index.html` — public site entrypoint
- `enquire.html` — dedicated enquiry page with the embedded enquiry form
- `admin.html` — private administrator dashboard
- `style.css` — all styles including the admin dashboard
- `script.js` — enquiry validation and submission
- `admin.js` — administrator login, enquiry search/filter and status updates
- `api/enquire.js` — validates and stores enquiries in Neon
- `api/admin/login.js` — administrator sign-in and session creation
- `api/admin/logout.js` — administrator sign-out
- `api/admin/session.js` — current session check
- `api/admin/enquiries.js` — authenticated enquiry listing, search, filtering and status updates
- `lib/db.js` — Neon client
- `lib/auth.js` — password hashing, sessions and login throttling
- `lib/http.js` — shared request helpers
- `db/schema.sql` — PostgreSQL tables and indexes
- `scripts/create-admin.js` — one-time administrator provisioning

## Viewing the site

Run `npm install` once, then `vercel dev`.

The enquiry form posts to `/api/enquire`, so database features only work through `vercel dev` or a deployment. Before first use, run `db/schema.sql` in the Neon SQL Editor.

Required Vercel environment variables:

- `DATABASE_URL` — Neon connection string, server-side only
- optionally `RESEND_API_KEY`, `ENQUIRY_TO_EMAIL`, `ENQUIRY_FROM_EMAIL` for email notifications

Create the first administrator locally with `npm run create-admin`, after exporting `DATABASE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` and optionally `ADMIN_NAME` in your shell. `ADMIN_PASSWORD` must be at least 12 characters. There is no public admin registration. The dashboard is at `/admin.html`.

Never expose `DATABASE_URL`, administrator passwords, or service keys to the browser. All database operations must stay in `api/` or `lib/`.

## Project rules

- Never state that a lesson slot is booked or confirmed; the admin confirms.
- Do not invent prices, phone numbers, or course lengths. Write `TBC` instead.
- Mobile-first, responsive CSS.

## Guidance for agents

- Do not add frameworks, bundlers, or build tooling unless explicitly requested.
- Update this file when the structure or workflow changes.
