-- ==============================================================================
-- KHULNA TURF — MIGRATION 2026-10-08: SECURITY HARDENING & AUTOMATIC SLOTS
-- Run once in the Supabase SQL editor (safe to re-run).
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Slot price overrides
--    Lets an admin set a custom price on one slot without it being overwritten by
--    the arena's peak-pricing rules.
-- ------------------------------------------------------------------------------
ALTER TABLE public.slots ADD COLUMN IF NOT EXISTS price_override BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_slots_date ON public.slots(slot_date);
CREATE INDEX IF NOT EXISTS idx_bookings_created_at ON public.bookings(created_at);
CREATE INDEX IF NOT EXISTS idx_payments_trx_id ON public.payments(trx_id);

-- ------------------------------------------------------------------------------
-- 2. Row Level Security
--    The website talks to the database only through its server (service role key),
--    which bypasses RLS. The public anon key ships to every browser, so it must not be
--    able to read settings (bKash secrets), bookings, customers or payments, and a
--    random Supabase sign-up must not be treated as an admin.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admin_users
    WHERE lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      AND is_active = true
  );
$$;

-- Fields
DROP POLICY IF EXISTS "Public can view active fields" ON public.fields;
DROP POLICY IF EXISTS "Admin full access on fields" ON public.fields;
CREATE POLICY "Public can view active fields" ON public.fields FOR SELECT USING (status <> 'inactive');
CREATE POLICY "Admin full access on fields" ON public.fields FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Slots (availability is public; changes are admin only)
DROP POLICY IF EXISTS "Public can view slots" ON public.slots;
DROP POLICY IF EXISTS "Admin full access on slots" ON public.slots;
CREATE POLICY "Public can view slots" ON public.slots FOR SELECT USING (true);
CREATE POLICY "Admin full access on slots" ON public.slots FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Bookings (no direct public access — bookings are created through the website's server)
DROP POLICY IF EXISTS "Public can insert booking" ON public.bookings;
DROP POLICY IF EXISTS "Public can view own booking" ON public.bookings;
DROP POLICY IF EXISTS "Admin full access on bookings" ON public.bookings;
CREATE POLICY "Admin full access on bookings" ON public.bookings FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Payments
DROP POLICY IF EXISTS "Public can insert payment" ON public.payments;
DROP POLICY IF EXISTS "Public can view payment" ON public.payments;
DROP POLICY IF EXISTS "Admin full access on payments" ON public.payments;
CREATE POLICY "Admin full access on payments" ON public.payments FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Settings (contains bKash merchant credentials — server only)
DROP POLICY IF EXISTS "Public can read settings" ON public.settings;
DROP POLICY IF EXISTS "Admin full access on settings" ON public.settings;
CREATE POLICY "Admin full access on settings" ON public.settings FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Admin users
DROP POLICY IF EXISTS "Admin can read admin_users" ON public.admin_users;
DROP POLICY IF EXISTS "Superadmin full access on admin_users" ON public.admin_users;
CREATE POLICY "Admin can read admin_users" ON public.admin_users FOR SELECT TO authenticated USING (public.is_admin());

-- Customers (personal data)
DROP POLICY IF EXISTS "Public can read own customer" ON public.customers;
DROP POLICY IF EXISTS "Public can insert customer" ON public.customers;
DROP POLICY IF EXISTS "Admin full access on customers" ON public.customers;
CREATE POLICY "Admin full access on customers" ON public.customers FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Coupons (validated server-side; listing codes publicly would leak every promo)
DROP POLICY IF EXISTS "Public can read active coupons" ON public.coupons;
DROP POLICY IF EXISTS "Admin full access on coupons" ON public.coupons;
CREATE POLICY "Admin full access on coupons" ON public.coupons FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Combo offers
DROP POLICY IF EXISTS "Public can read active combos" ON public.combo_offers;
DROP POLICY IF EXISTS "Admin full access on combos" ON public.combo_offers;
CREATE POLICY "Public can read active combos" ON public.combo_offers FOR SELECT USING (is_active = true);
CREATE POLICY "Admin full access on combos" ON public.combo_offers FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ------------------------------------------------------------------------------
-- 3. Slot status trigger now understands multi-slot bookings (slot_ids)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_booking_slot_status()
RETURNS TRIGGER AS $$
DECLARE
    held UUID[];
BEGIN
    held := array_remove(array_append(coalesce(NEW.slot_ids, ARRAY[]::UUID[]), NEW.slot_id), NULL);
    IF array_length(held, 1) IS NULL THEN
        RETURN NEW;
    END IF;

    IF (TG_OP = 'INSERT' AND NEW.status <> 'cancelled') THEN
        UPDATE public.slots SET status = 'booked' WHERE id = ANY(held);
    ELSIF (TG_OP = 'UPDATE') THEN
        IF (NEW.status = 'cancelled' AND OLD.status <> 'cancelled') THEN
            UPDATE public.slots SET status = 'available' WHERE id = ANY(held) AND status = 'booked';
        ELSIF (NEW.status <> 'cancelled' AND OLD.status = 'cancelled') THEN
            UPDATE public.slots SET status = 'booked' WHERE id = ANY(held);
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ------------------------------------------------------------------------------
-- 4. One-off repair: free slots left "booked" by bookings that were cancelled or
--    whose payment failed under the old code.
-- ------------------------------------------------------------------------------
UPDATE public.slots s
SET status = 'available'
WHERE s.status = 'booked'
  AND NOT EXISTS (
    SELECT 1 FROM public.bookings b
    WHERE b.status <> 'cancelled'
      AND (b.slot_id = s.id OR s.id = ANY(coalesce(b.slot_ids, ARRAY[]::UUID[])))
  )
  AND NOT EXISTS (
    SELECT 1 FROM public.bookings b
    WHERE b.status <> 'cancelled'
      AND b.field_id = s.field_id
      AND b.booking_date = s.slot_date
      AND b.start_time < s.end_time
      AND s.start_time < b.end_time
  );

-- Normalise stored phone numbers to 01XXXXXXXXX so returning-player lookup works
UPDATE public.bookings
SET customer_phone = regexp_replace(regexp_replace(customer_phone, '\D', '', 'g'), '^880?', '0')
WHERE customer_phone ~ '\D' OR customer_phone LIKE '880%';
