# Sassya Delivery Platform 🛵

Last-mile delivery management for Bengaluru — starting with **Sassya Harvests**,
later other businesses + public booking. Built in stages so the ₹1 lakh budget
is spent only after the first client pays.

**Stack:** Next.js (App Router, TypeScript) · Three.js hero · Supabase
(Auth + Postgres + RLS + Storage) · Google Maps links (no key required) ·
GitHub · Vercel free tier.

## Portals (one app, mobile-first PWA-friendly)
- **Admin:** dashboard, live status board, clients, orders create/assign,
  riders add/verify, payments, daily/weekly/monthly reports, profit & loss, rate card
- **Company (Sassya Harvests):** single + bulk CSV orders, progress, proof of
  delivery, monthly invoice CSV, history, complaints
- **Rider:** assigned orders, accept/reject, pickup/customer address, tap-to-call,
  Google Maps directions, confirm pickup, OTP or proof-photo delivery, earnings
- **Public:** pickup/drop/parcel, distance quote in ₹, request rider, track by code

## Demo mode vs real mode (important)
- **No Supabase env vars → DEMO mode.** Clearly labelled in the UI. Data is
  seeded demo data saved only in the browser (`localStorage`). No real orders.
- **Env vars set → REAL mode.** Data loads/saves to your Supabase tables under
  Row Level Security. Starts empty; tap **Add Sassya Harvests** once.
- The app never fakes a live connection.

## Run locally
```bash
npm install
npm run dev        # http://localhost:3000  (demo mode)
npm run build && npm start
npm run typecheck
```

## Go live — exact steps

### 1. GitHub
1. Create an empty **private** repo named `sassya-delivery-platform`
   (no README/.gitignore — this project already has them).
2. Push this folder to it (`main` branch). `node_modules/` and `.next/` are
   gitignored — never commit them or `.env*` files with real keys.

### 2. Supabase (free tier)
1. supabase.com → New project. Region: **ap-south-1 (Mumbai)** if available
   (closest to Bengaluru). Save the database password in a password manager.
2. SQL Editor → paste `supabase/migrations/202612130001_init.sql` → Run.
   This creates tables, RLS policies, indexes and the `proof-photos` bucket.
3. Authentication → enable Email provider. Create users:
   - you (admin), Sassya contact (company), each rider.
   Each user signs up once at `/auth`, then in Table Editor → `profiles`
   set their `role` (`admin` / `company` / `rider`) and link `client_id`
   (company) or `rider_id` (rider) to the matching row id.
   ⚠️ First admin: after your own sign-up, set your profile role to `admin`
   directly in the Table Editor (you are the project owner).
4. Project Settings → API: copy **Project URL** and **anon public** key.

### 3. Vercel (free Hobby tier)
1. vercel.com → Add New → Project → import the GitHub repo.
2. Environment Variables:
   - `NEXT_PUBLIC_SUPABASE_URL` = Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = anon public key
   - `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` = optional, leave blank to start
3. Deploy. Every push to `main` redeploys automatically.

### 4. Test checklist (before showing Sassya)
- [ ] Site opens, badge says **LIVE MODE — Supabase connected**
- [ ] Sign in as admin at `/auth`; role shows `admin`
- [ ] Add Sassya Harvests, add + verify a rider
- [ ] Company order → admin assigns rider → rider accepts → pickup →
      customer OTP → delivered; earnings + profit update
- [ ] Bulk CSV creates orders; invoice CSV downloads
- [ ] Public booking creates a code; tracking finds it (signed-in)
- [ ] Proof photo uploads and company can view it
- [ ] Company login cannot see another client's orders (RLS)

## Costs / free tiers
- Vercel Hobby + Supabase Free + GitHub private repo: **₹0** to start.
- Free Supabase projects pause after inactivity and have storage/DB limits;
  upgrade only when real order volume needs it.
- Google Maps directions/search **links** are free and need no API key.
  Only add a Maps API key later for embedded maps/autocomplete (billing account
  required by Google; set quota caps).

## Security notes
- **Never** put the Supabase **service-role key** in the browser, in
  `NEXT_PUBLIC_*` vars, or in Git. It bypasses RLS. Only the anon key is public,
  and RLS policies are what protect the data.
- OTP is shared with the customer only; riders never see it in advance in a
  real deployment (Stage 2: move OTP check to a server function so the rider
  client cannot read `orders.otp` — see Limitations).
- Proof bucket is public-read for Stage 1 simplicity; move to signed URLs
  before handling sensitive photos at scale.
- Verify rider documents (licence, vehicle, ID) offline before marking verified.

## Limitations / Stage 2 roadmap
- Stage-1 sync is snapshot upsert (create/update; no hard deletes in UI).
  Next: granular mutations + Supabase Realtime for the live board.
- Public tracking currently needs the order row readable; anonymous users can
  insert public bookings but cannot list orders. Add a `track_order(code)`
  security-definer RPC for anonymous tracking.
- OTP verification is client-side in Stage 1 (see Security). Move server-side.
- Browser location tracking only works while the rider app is open.
  Reliable background GPS needs a native Android rider app — later stage.
- Payments are calculated (client bills, rider payable, P&L); collecting money
  (UPI/Razorpay) and GST invoices are a later stage.
