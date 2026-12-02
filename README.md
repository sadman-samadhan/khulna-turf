# Khulna Turf

Online booking site and admin panel for **Khulna Turf** (40-41, M A Bari Road, Gollamari Link Road, Khulna) — football turf, badminton court and swimming pool.

Built with Next.js 16 (App Router), React 19, Tailwind CSS v4 and Supabase.

## Setup

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env.local` and fill in:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - `NEXT_PUBLIC_APP_URL` — the public URL (used for the bKash callback)
   - `CRON_SECRET` — any long random string (protects the daily slot job; optional, the upkeep also runs in the background)
   - bKash merchant credentials (optional here — they can also be saved in Admin → Settings)
3. Database:
   - New project: run `supabase_schema.sql` in the Supabase SQL editor.
   - Existing project: run `supabase/migrations/20261008_security_and_slots.sql` once.
4. Admin account: create the user in **Supabase → Authentication → Users** (email + password). The email in `SUPERADMIN_EMAIL` becomes superadmin automatically on first login; other admins are added in **Admin → Admin Users** and then need a Supabase Auth account with the same email.
5. `npm run dev` and open http://localhost:3000. The admin panel is at `/admin`.

Without Supabase credentials the site runs in a read-only demo mode with sample arenas.

## How slots work (fully automatic)

- Every arena runs **non-stop, 24 hours a day, in 1.5-hour slots starting at 12:00 AM** (16 slots per day). Customers can book **up to 90 days ahead** (today + 89 days). Both are fixed in `utils/slotGenerator.ts`; only prices and peak windows are set per arena.
- The schedule for any date is computed on the fly, so every bookable date always has slots. Database rows in `slots` are only *overrides*: booked slots, blocked/maintenance slots and admin custom prices.
- When a customer books, the server re-checks availability, computes the price itself and claims the slot atomically, so two people can't book the same slot.
- Unpaid bKash gateway checkouts hold their slots for 15 minutes, then are cancelled and the slots released.
- Slot upkeep runs by itself and is not shown in the admin panel: a daily job (`/api/cron/slots`, scheduled in `vercel.json`, protected by `CRON_SECRET`) and a throttled background run after slot lookups keep slot rows written for the 90-day window, remove leftover open rows that don't fit the schedule, and clean up abandoned holds.

## Payments

- **bKash online (tokenized checkout)** — only offered when merchant credentials are configured.
- **bKash Send Money** — the customer enters their number + TrxID; the booking stays *pending verification* until an admin verifies it in Admin → Bookings.
- **Cash at the venue** — can be switched off in Settings.

Customers pay only the advance online; the remainder is collected at the counter (Admin → Bookings → "Collect remaining").
