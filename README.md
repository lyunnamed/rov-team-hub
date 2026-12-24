# ROV Team Hub

A mission-control web app for a school ROV team: projects, task
tracking, calendar, parts purchasing, equipment loans and dive logs.
Full-stack, single repo, no external services required to run locally.

The UI is bilingual (Traditional Chinese / English — switch with the
language button, top right). The wall display board at `/display` is
English-only.

## Features

| Page | What it does |
|---|---|
| Home | Competition countdown, active / overdue / due-this-week stats, my tasks, upcoming events |
| Calendar | Month view showing task deadlines and events (meetings / water tests / competitions); click a date for details; leaders can add events |
| Projects | Members propose projects (date range + collaborators) → leader or teacher approval → active; tasks can belong to projects; staff see per-member project stats and completion |
| Parts Purchasing | Request → **teacher approval** → ordered → arrived, with estimated / actual spend stats |
| Inventory | Search where anything is stored (e.g. `M3` → `4-A-14`), room map with the cabinet/bin highlighted, one-tap "low" / "empty" reports, items kept in several places are flagged, "Request restock" pre-fills a Parts request, printable QR labels that open the item page |
| Equipment | Loan register (who took it, due back, overdue turns red), maintenance status |
| Dive Logs | What was tested, issues found, fixes applied, items to re-verify — one click to convert into a tracked task |
| Admin (leader or teacher) | Team name, competition date, member accounts / password resets, notifications, iCal subscription |
| Display board | Full-screen wall dashboard (`/display`) — dark HUD style, live clock, cycle progress, month calendar |

### Project approval

A leader or teacher can approve or reject a member proposal, including
older proposals waiting for teacher review. Staff proposals are approved
immediately. Rejected proposals can be edited and resubmitted by the proposer.

### Claimable cycles

Leaders can post a cycle as **open for members to claim** (toggle in the
proposal form). Claimable cycles appear in a "Claimable cycles" section for
members, who can claim one with a single click — it then appears under their
name and the leader gets a push notification. Leaders can choose whether a
posted cycle counts toward their own cycle statistics.

### How teacher approval works (parts purchasing)

A leader or teacher can copy the approval link from Parts. The recipient
must sign in with a teacher account and reopen the link. The link expires
after 72 hours and only works while the request is pending. Teachers can
also review requests directly on the Parts page.

### Notifications

- **Microsoft Teams dashboards** (Admin → paste webhook URLs): cycle approvals,
  parts requests, claims and member changes are pushed to Teams channels
- **Discord webhook** (optional, Admin): task assignments and teacher
  approval results pushed to a Discord channel
- **Push notifications**: cycles, approvals and claims send web push to
  team members' devices (works with the iPad app)
- **iCal calendar subscription** (Admin → copy link): members subscribe in
  their phone / desktop calendar app; meetings, water tests and task
  deadlines sync automatically — no need to open the site

## Display board account

A dedicated kiosk account for the wall display PC:

| Account | Password | Notes |
|---|---|---|
| `dashboard` | `123` | Logging in redirects straight to the dark English display board |

Change the password on the Account page if the PC is in a shared space.

## Quick start

```bash
npm install   # first time only
npm run dev   # dev mode, opens on http://localhost:3000
```

Production:

```bash
npm run build
npm start     # serves on http://localhost:3000
```

## Default accounts

| Account | Password | Role |
|---|---|---|
| `leader` | `rov2026` | Leader |
| `teacher` | `rov2026` | Teacher (including purchasing decisions) |
| `member` | `rov2026` | Member (demo) |
| `dashboard` | `123` | Wall display — login redirects to the board |

> ⚠️ Change these passwords immediately after first login (Accounts page),
> create real member accounts in Admin, and set the real competition date.
> The demo tasks, parts and equipment can be deleted.

## Permissions

Roles come from the signed-in user's database record. The Google email
lists set the initial role on account creation. For existing accounts,
change the role under Admin → Members.

| Action | Teacher | Leader | Member |
|---|---|---|---|
| Create tasks and comment | Yes | Yes | Yes |
| Edit, complete, reorder or delete tasks and manage checklists | Yes | Yes | No |
| Approve projects or delete other people's projects | Yes | Yes | No |
| Manage events, delete equipment or delete dive logs | Yes | Yes | No |
| Manage subteams, members, settings and leader roles | Yes | Yes | No |
| Grant teacher access or reset teacher passwords | Yes | No | No |
| Edit purchase request details | Yes | Pending only | Own pending only |
| Change purchase status, decisions, order details or actual price | Yes | No | No |
| Delete purchase requests | Yes | Yes | Own pending only |

Run the permission checks with `node --test tests/permissions.test.mjs`.
They use simulated sessions and database responses.

## Data & backup (live: Supabase)

- **All data lives in Supabase Postgres** (not on Vercel, not in the browser,
  not in the repo)
- Backup options (any of):
  1. **Daily automatic backups**: Supabase console → Project → Database →
     Backups (daily once enabled; verify weekly)
  2. **Manual**: console → Database → Download backup
  3. **CLI**: `pg_dump "$DATABASE_URL" > backup_$(date +%F).sql`
- Restore: console Restore; or `psql "$DATABASE_URL" < backup.sql`
- ⚠️ Supabase Free projects **pause after 7 days of inactivity**; after 90
  days paused the Restore button stops working. Before long holidays set up a
  keep-alive ping (any Vercel Cron hitting the site counts as activity)
- Handover: at least two people should hold the Supabase credentials
- **Security**: the app connects only via `DATABASE_URL` (the `postgres` role,
  which bypasses RLS). The Supabase Data API roles (`anon`, `authenticated`)
  get no access: every public table has RLS on with no policies, and their
  grants are revoked. After adding a table, run
  `node --env-file=.env.local scripts/migrate-lock-down.mjs` and check
  Supabase → Advisors → Security (only "RLS Enabled No Policy" INFO is expected)

## Platform limits & ops (production)

| Limit | Impact & mitigation |
|---|---|
| Vercel Hobby function timeout **10s** | Current CRUD is far below this; **load-test before adding file uploads / image processing / bulk exports** or requests will be killed at 504 |
| Vercel Hobby cron **1 run per day** | Hourly-granularity deadline reminders need Pro or an external cron hitting a webhook |
| Supabase Free **pauses after 7 days idle**; past 90 days paused, Restore stops working | Before holidays create a keep-alive (daily Vercel Cron hitting `/api/ical?token=...`); first line of handover doc: "site down → check Supabase console for paused → Restore" |
| Cloudflare currently DNS only (grey cloud, no CDN/WAF) | Vercel already provides TLS; if the approval links are ever abused, switch on the orange cloud proxy with rules |

## Security notes (implemented & verified)

- Login rate limiting: 5 failed attempts per account+IP locks 15 minutes
  (`login_attempts` table)
- First login / password reset → **forced password change** before use
  (server-side intercept + redirect to the Account page)
- Changing a password invalidates all other sessions immediately
- Approval links: 128-bit random token, 72-hour expiry, single-use
  (flagged at the database level)
- Audit log: critical operations (deletes, approvals, password changes,
  resets, settings changes) written to `audit_log`, viewable by leader /
  teacher at `/api/admin/audit-log`
- Optimistic locking on tasks (`version`): concurrent editors get a 409 and
  are asked to refresh
- Password hashing: scrypt (Node defaults N=16384, r=8, p=1) + per-user
  16-byte salt
- Static checks passed: no `dangerouslySetInnerHTML` (XSS escaped by React),
  all SQL parameterised, Google Client Secret and webhook URLs never appear
  in the client bundle or non-staff API responses

## Deployment architecture (current live: 2026-09-07)

```
Members / teachers ──> https://iengineer.cc.cd (Cloudflare DNS, direct)
                  │
                  ▼
              Vercel (Next.js serverless, Hobby free tier)
                  │
                  ▼
   Supabase (PostgreSQL, Singapore ap-southeast-1, Free plan)
```

- Code: `github.com/lyunnamed/rov-team-hub` (private) → push auto-deploys
- Environment variable (Vercel Project Settings → Environment Variables):
  `DATABASE_URL` using Supabase's **Transaction pooler**
  (`...pooler.supabase.com:6543`, requires `prepare: false`, see
  `src/lib/pg.ts`)
- Data & backup: everything in Supabase (Free plan pauses after a week of
  inactivity — Restore in the console brings it back); `data/rov.db` is a
  pre-migration leftover and can be deleted
- The Mac no longer hosts the site; the `com.rov.next` / `com.rov.tunnel`
  LaunchAgents and the Cloudflare Tunnel `rov-hub` have been removed

### Fresh setup steps (for future reference)

Supabase: create a Free project (Singapore) → `npm run migrate` to create
tables and move data (needs `DATABASE_URL` locally). Vercel: import the repo
from GitHub → set `DATABASE_URL` → Deploy → add a Cloudflare CNAME
`rov → <vercel-dns-xxx>.vercel-dns.com` (DNS only, no orange-cloud proxy).

### Phase 1: school / team-only (simplest, do this first)

1. Find a computer that can stay on 24/7 (old laptop, club room PC,
   Raspberry Pi)
2. Install [Node.js LTS](https://nodejs.org)
3. Copy the whole `rov-team-hub` folder over, open a terminal in it and run:
   ```bash
   npm install
   npm run build
   npx pm2 start "npm start" --name rov-hub   # pm2 keeps it in the background
   ```
   (pm2 needs `npm install -g pm2` first)
4. Find the machine's LAN IP (macOS: System Settings → Wi-Fi → Details;
   Windows: `ipconfig`)
5. Teammates open `http://<that-ip>:3000`
- Note: school Wi-Fi may block device-to-device traffic (AP isolation) — test
  with a teammate's phone; if blocked use a phone hotspot or ask IT

### Phase 2: access from outside school (tunnel tool)

To reach the school PC from home, use Cloudflare Tunnel (free, no public IP
needed):

```bash
brew install cloudflared          # or the Windows build from the site
cloudflared tunnel --url http://localhost:3000
```

You get a `https://xxxx.trycloudflare.com` URL to share. Downside: the URL
changes on every restart. For a fixed URL you need a domain (~US$10/year) +
a named tunnel.

### Phase 3: proper hosting (when needed)

Rent a cloud VM (DigitalOcean / Hetzner / AWS Lightsail, ~US$4–6/month) +
domain + HTTPS. The code needs no changes — it is the same commands on a
machine that is always on.

### Production checklist (long-running)

- [x] Default passwords changed (system forces a change on first login;
      admin resets force it too)
- [x] Every member on their own account (Google login auto-provisions; or
      created manually in Admin)
- [x] Microsoft Teams dashboards configured and tested (Admin → Notifications)
- [x] iCal subscription link sent to members (rotate anytime via Admin →
      "Regenerate")
- [x] Display board account (`dashboard`) for the wall PC
- [ ] Supabase credentials known by at least two people (handover)
- [ ] Supabase "Backups" enabled; download a backup to cloud storage monthly
- [ ] Keep-alive: daily Vercel Cron hitting a health endpoint
      (e.g. `/api/ical?token=...`)

## Tech stack

Next.js 16 (App Router) · React 19 · Tailwind CSS 4 ·
Supabase Postgres (postgres.js) · Web Push ·
cookie session (no external auth dependency) · Vercel

## API reference (for a future native app)

Everything is a JSON REST API (`/api/...`) called with the cookie session
(iOS URLSession / WKWebView attach cookies automatically):

| Endpoint | Methods | Purpose |
|---|---|---|
| `/api/auth/login` `/logout` `/me` `/password` | POST/GET | Login, logout, current user, change password |
| `/api/auth/google/start` `/auth/google/callback` `/google/status` | GET | Google (OAuth) sign-in + configured flag |
| `/api/tasks` `/api/tasks/[id]` `/api/tasks/[id]/items` `/api/items/[id]` | CRUD | Tasks and subtasks (optional `mission_id`, `cycle_id`) |
| `/api/events` `/api/events/[id]` | CRUD | Calendar events |
| `/api/cycles` `/api/cycles/[id]` | CRUD | Projects (`action: approve/reject/complete/resubmit/claim`) |
| `/api/parts` `/api/parts/[id]` | CRUD | Parts purchasing |
| `/api/approve/[token]` | GET/POST | Signed-in teacher approval |
| `/api/inventory` `/api/inventory/[id]` `/api/inventory/[id]/report` | CRUD / POST | Inventory items + locations; report `in_stock` / `low` / `empty` (tables auto-created on first call, or `node scripts/migrate-inventory.mjs`) |
| `/api/equipment` `/api/equipment/[id]` | CRUD | Equipment loans (`action: borrow/return/maintenance`) |
| `/api/divelogs` `/api/divelogs/[id]` | CRUD | Dive logs |
| `/api/members` `/api/settings` `/api/ical?token=` `/api/display?token=` | GET | Members, settings, calendar feed, display board data |
| `/api/push/...` | — | Web push subscriptions |

### Inventory locations

Location codes are `<cabinet>-<slot>`, counted the same way as the labels in the room:

| Cabinet | Type | Codes |
|---|---|---|
| 1, 6 | 3 shelves (top → bottom) | `1-1` … `1-3` |
| 2, 3 | 4 shelves | `2-1` … `2-4` |
| 5 | 5 shelves | `5-1` … `5-5` |
| 7 | L-shaped drawers: left leg 1–3 top → bottom, bottom run 4–18 left → right | `7-1` … `7-18` |
| 8 | single space | `8-1` |
| 4 | bins, 5 wide × 20 tall | `4-A-1` … `4-E-20` (column A–E left → right, row 1 = top) |
| 9, 11 | bins, 4 × 4 | `9-A-1` … `9-D-4` |
| 10 | bins, 2 × 4 | `10-A-1` … `10-B-4` |

The layout lives in `src/lib/inventory.ts` (`CABINETS`) and the floor plan in
`src/components/inventory/RoomMap.tsx`.

### Sign-in methods

- **Google account (primary)**: configured in Admin → "Google login"
  (Client ID / Secret / allowed domains / staff email list; copy the callback
  URL into Google Cloud Console OAuth settings). Only whitelisted domains
  (e.g. `stu.ssc.edu.hk`) can sign in; accounts are auto-provisioned on
  first login with the role derived from the email list. The unverified-app
  warning screen: Advanced → Continue.
- **Username + password (fallback)**: accounts created by the leader,
  scrypt-hashed passwords

## iPad / wall display app

`ios/` contains a SwiftUI + WKWebView shell that loads the site full-screen
(landscape-locked, pull-to-refresh, persistent login) plus TestFlight
instructions — see `ios/README.md`.

## Ideas for later

1. Automatic deadline reminders (needs a scheduler, e.g. Vercel Cron hitting
   an API)
2. File attachments (wiring diagrams, 3D print files)
3. Multi-team / multi-season data switch
4. Native iOS / iPadOS app (consuming the API above)
