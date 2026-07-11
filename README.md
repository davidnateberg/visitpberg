# Family Visit Scheduler — visitpamberg.com

A small, private web page for scheduling one-hour visiting slots (noon–5pm EST,
up to 2 visitors per slot). Access is gated by a shared code. Static site on
GitHub Pages; bookings stored in Supabase (free).

> **Repo is public — no secrets live here.** The only Supabase values in the code
> are the project URL and the *anon* public key, which are designed to be public.
> The access code is checked on Supabase's servers and is never committed.

---

## One-time setup

### 1. Create the Supabase backend
1. Go to <https://supabase.com> → sign up (any email — no personal Gmail needed) → **New project**.
   Pick a name, a strong database password (you won't need it again), and a region.
2. When it's ready, open **SQL Editor → New query**, paste the entire contents of
   [`supabase/schema.sql`](supabase/schema.sql), and click **Run**.
3. **Set your access code:** in that SQL, change `'change-me-to-a-strong-code'`
   to the code you'll share with family (e.g. `berg-family-2026`) *before* running,
   or re-run just the `insert ... app_config ...` statement after editing it.
4. Get your keys: **Project Settings → API** (or **Data API**). Copy the
   **Project URL** and the **anon / public** API key.

### 2. Point the site at Supabase
Edit [`website/assets/js/config.js`](website/assets/js/config.js):
- `SUPABASE_URL` → your Project URL
- `SUPABASE_ANON_KEY` → your anon public key
- `SCHEDULE` → the real visiting dates (replace the placeholder week)
- `SLOTS`, `CAPACITY`, `TZ_LABEL` → adjust if ever needed

### 3. Publish on GitHub Pages
1. Create a GitHub repo named `visitpberg`, then from this folder:
   ```bash
   git add -A && git commit -m "Initial scheduler" && git branch -M main
   git remote add origin https://github.com/davidnateberg/visitpberg.git
   git push -u origin main
   ```
2. In the repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
   The included workflow (`.github/workflows/deploy.yml`) publishes the `website/`
   folder on every push to `main`.
3. After it deploys, turn on **Settings → Pages → Enforce HTTPS**.

### 4. Connect the domain (Porkbun)
In Porkbun → your `visitpamberg.com` domain → **DNS**:
- Add four **A** records for the root/apex (Host left blank or `@`):
  - `185.199.108.153`
  - `185.199.109.153`
  - `185.199.110.153`
  - `185.199.111.153`
- Add one **CNAME**: Host `www` → Answer `davidnateberg.github.io`
- Remove any conflicting default parking/ALIAS records on `@`/`www`.

Then in GitHub **Settings → Pages → Custom domain**, confirm `visitpamberg.com`
(the `website/CNAME` file already sets it). DNS can take up to a few hours; the
green "HTTPS" lock appears once a certificate is issued.

---

## Everyday use
- **Share:** the link `https://visitpamberg.com` + the access code, privately.
- **Change a date/slot:** edit `website/assets/js/config.js`, commit, push.
- **Change the access code:** re-run the `insert ... app_config ...` line in the
  Supabase SQL editor with the new code.
- **See raw bookings:** Supabase Dashboard → **Table Editor → bookings**.

## Test locally
```bash
cd website && python3 -m http.server 8000
# open http://localhost:8000
```
(Requires the Supabase setup above so the code check and bookings work.)

## How it fits together
```
Browser (static JS)  ──fetch RPC──►  Supabase functions (check code)  ──►  bookings table
GitHub Pages serves the files.       Row Level Security keeps the table private.
```
