# Rentt

**Rentt** is a full-stack, multi-tenant apartment rent, lease, and payment management web app built for independent landlords managing properties with **staggered monthly due dates** (days 1–31) and **partial payment installments**.

Each registered user gets a strictly isolated private workspace enforced at the database layer via Supabase PostgreSQL Row Level Security (RLS), complete with real-time KPI tracking, lease renewal & holdover alerts, a private tenant ID vault, and filtered CSV reporting.

---

## Live Demo

- **Production App:** [https://rentt-app.vercel.app](https://rentt-app.vercel.app)

No account creation is required to explore — click **"Try Demo Workspace (No Sign Up)"** on the sign-in page to jump straight into a pre-populated apartment building with overdue balances, partial installments, expiring leases, holdover alerts, and vacant rooms.

---

## Screenshots

### Multi-Room Dashboard & KPI Overview
![Rentt Dashboard](public/screenshots/dashboard.png)

### Room Ledger & Partial Payment History
![Rentt Room Ledger](public/screenshots/ledger.png)

---

## Key Features

- **Room & Tenant Management:** Create and edit rooms, occupancy statuses (`Occupied`, `Vacant`, `Maintenance`), tenant profiles, and store Passport/National ID scans in a private per-user Supabase Storage bucket viewed via 60-second signed URLs.
- **Staggered Rent Due Dates:** Supports independent due days (`1–31`) per lease with automatic month-end clamping (e.g., day 31 clamped cleanly to Feb 28/29 or Apr 30) and an automated daily billing endpoint (`/api/cron/daily-check`).
- **Partial Payment Ledgers:** Log any number of partial installments per monthly invoice, edit or delete logged payments inline, adjust current balances, settle rent in a single click (**Mark Paid**), or apply manual status overrides.
- **Expiring & Holdover Contract Alerts:** Supports 6-month and 12-month leases with PostgreSQL-computed end dates, automatic warnings when contracts expire within 30 days, **Expired - Holdover** red urgency badges, and one-click lease renewal / move-out flows.
- **Status Filtering & Filtered CSV Export:** Filter rooms by `All`, `Overdue`, `Partial`, `Expiring / Holdover`, or `Vacant`, and export the currently visible filtered view to a properly RFC 4180–escaped `rentt-report-YYYY-MM.csv` report.
- **Customizable Per-User Workspace Names:** Landlords can rename their building directly from the navbar, persisted via Supabase Auth `user_metadata` with zero extra tables.
- **Cross-Device Password Recovery:** Forgot Password flow using implicit recovery tokens so reset links requested on a laptop work seamlessly when opened on a phone — with built-in protection preventing changes to the public demo account.
- **Mobile-Responsive Polish:** Optimized for 375px+ screens with a two-tier mobile navbar, wrapping filter pills, horizontally scrollable ledger tables, route loading skeletons, and inline **Retry** error recovery.

---

## Tech Stack & Architecture

| Layer | Technology | Role |
| --- | --- | --- |
| **Framework** | Next.js (App Router, TypeScript) | Server Components, Server Actions, Route Handlers, and Auth Middleware |
| **Styling & UI** | Tailwind CSS, Lucide React | Clean light-mode dashboard with semantic Red / Amber / Emerald urgency states |
| **Database & Auth** | Supabase (PostgreSQL, Auth, Private Storage) | Per-user `user_id` isolation via strict `auth.uid() = user_id` RLS policies, cross-tenant ownership triggers, and private ID storage |
| **Deployment & Ops** | Vercel CI/CD | Automatic production deployments, scheduled daily billing cron (`vercel.json`), and an uncached `/api/health` keep-alive endpoint |

### Security & Multi-Tenancy Highlights
- **Database-Enforced Isolation:** Every table (`rooms`, `tenants`, `contracts`, `invoices`, `payments`) enforces `SELECT`, `INSERT`, `UPDATE`, and `DELETE` RLS policies checking `auth.uid() = user_id`, backed by `BEFORE INSERT OR UPDATE` PostgreSQL triggers preventing cross-tenant foreign-key references.
- **Keep-Alive Health Endpoint:** `GET /api/health` uses `export const dynamic = "force-dynamic"` and the standard anon key to execute a minimal query against PostgreSQL without exposing any user or room data.

---

## Local Setup

### Prerequisites
- Node.js 20+ and npm
- A [Supabase](https://supabase.com) project

### 1. Install Dependencies
```bash
git clone <your-repo-url>
cd <project-directory>
npm install
```

### 2. Configure Environment Variables
Copy the example environment file and fill in your Supabase project credentials from **Supabase Dashboard → Project Settings → API**:

```bash
cp .env.local.example .env.local
```

Required public keys in `.env.local`:
```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
```

*(See `.env.local.example` for optional server-only keys such as `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET` if you plan to run the daily billing cron or terminal seed script.)*

### 3. Initialize Supabase Schema & Storage
1. Open **Supabase Dashboard → SQL Editor** and run `supabase/schema.sql` to create all tables, triggers, indexes, and multi-tenant RLS policies.
2. In **Supabase Dashboard → Storage**, create a **private** bucket named `tenant-ids` (keep **Public bucket** turned OFF).
3. In **Supabase Dashboard → Authentication → URL Configuration**, add `http://localhost:3000/reset-password` to **Redirect URLs** to test password recovery locally.

### 4. Start the Development Server
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to sign up, create your first room (or initialize starter rooms `101–114`), and manage your building.
