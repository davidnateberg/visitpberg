# Visit Scheduler — Project Context for Claude

## What this is
A private **family visit scheduler** for David's mother's ICU stay. Relatives and
friends enter a shared **access code**, then sign up for one-hour visiting slots
(noon–5pm EST, up to **2 people per slot**) across a fixed set of dates. Think a
stripped-down, gentle Calendly.

- Live at: **visitpamberg.com**
- GitHub repo: **github.com/davidnateberg/visitpberg** (public)
- Hosted via: **GitHub Pages** (GitHub Actions deploys the `website/` folder)
- Data: **Supabase** (free hosted Postgres)
- DNS: **Porkbun**

Sibling reference project `../brotherr` — same static-site + GitHub Pages pattern.

## Architecture
Static files on GitHub Pages; the browser JS calls Supabase RPC functions via
plain `fetch` (no libraries). Bookings live in a Postgres table that is **locked
by Row Level Security** — the only way in is through `SECURITY DEFINER` functions
that verify the access code first.

```
Browser JS ──fetch POST /rest/v1/rpc/<fn>──► Supabase RPC (checks code) ──► bookings table
```

**Security (repo is public):** only the Supabase project URL + anon public key are
committed — both are safe to expose. The access code is stored only as a bcrypt
hash in the `app_config` table and checked server-side. No secret is in the repo.

## Repo structure
```
visitpberg/
├── .github/workflows/deploy.yml   # deploys website/ to GitHub Pages on push to main
├── website/
│   ├── index.html                 # code gate + schedule grid
│   ├── info.html                  # hospital info (placeholder content)
│   ├── CNAME                      # visitpamberg.com
│   ├── robots.txt                 # Disallow: / (private)
│   └── assets/
│       ├── css/main.css           # calm light theme (palette from brotherr)
│       └── js/
│           ├── config.js          # EDIT ME: Supabase keys, SCHEDULE dates, SLOTS, CAPACITY
│           ├── api.js             # fetch wrappers for the 3 RPCs
│           └── app.js             # gate, render grid, book & cancel, 20s poll
├── supabase/schema.sql            # run once in Supabase SQL editor
├── README.md                      # full setup steps (Supabase, Pages, Porkbun DNS)
└── CLAUDE.md                      # this file
```

## Common edits
- **Visiting dates / hours / capacity:** `website/assets/js/config.js` → commit → push.
- **Hospital info:** fill in the `[bracketed placeholders]` in `website/info.html`.
- **Access code:** re-run the `insert ... app_config ...` statement in `supabase/schema.sql`
  (in Supabase SQL editor) with the new code.
- **Look & feel:** design tokens are the CSS variables at the top of `main.css`.

## Data model (Supabase)
- `bookings(id, slot_date, slot_hour, visitor_name, note, created_at)` — RLS on, no anon policies.
- `app_config(id=1, code_hash)` — stores the bcrypt hash of the access code.
- RPCs (anon may execute): `get_bookings(p_code)`, `book_slot(p_code,p_date,p_hour,p_name,p_note)`,
  `cancel_slot(p_code,p_id)`. Internal helper `check_code(p_code)` is not granted to anon.

## Deployment
Every push to `main` → GitHub Actions → publishes `website/`. That's it.
