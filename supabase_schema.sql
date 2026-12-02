-- ==============================================================================
-- KHULNA TURF DATABASE SCHEMA (SUPABASE POSTGRESQL)
-- ==============================================================================

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ------------------------------------------------------------------------------
-- 1. FIELDS TABLE (Football, Badminton, Swimming, etc.)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fields (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    sport_type TEXT NOT NULL DEFAULT 'football', -- 'football', 'badminton', 'swimming', 'cricket', 'other'
    description TEXT,
    size TEXT, -- e.g. '140ft x 85ft (7-a-side)' or 'BWF Standard 44ft x 20ft'
    hourly_rate NUMERIC(10, 2) NOT NULL DEFAULT 1500.00,
    status TEXT NOT NULL DEFAULT 'active', -- 'active', 'inactive', 'maintenance'
    cover_image_url TEXT,
    images TEXT[] DEFAULT ARRAY[]::TEXT[],
    amenities TEXT[] DEFAULT ARRAY['FIFA Quality Turf', 'LED Floodlights', 'Changing Room', 'Washroom', 'Lounge Seating', 'Free RO Water']::TEXT[],
    display_order INT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- ------------------------------------------------------------------------------
-- 2. SLOTS TABLE (Specific time slots per field per date)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.slots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    field_id UUID NOT NULL REFERENCES public.fields(id) ON DELETE CASCADE,
    slot_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    price NUMERIC(10, 2) NOT NULL,
    status TEXT NOT NULL DEFAULT 'available', -- 'available', 'booked', 'blocked', 'maintenance'
    created_at TIMESTAMPTZ DEFAULT now(),
    CONSTRAINT unique_field_slot UNIQUE(field_id, slot_date, start_time)
);

CREATE INDEX IF NOT EXISTS idx_slots_field_date ON public.slots(field_id, slot_date);
CREATE INDEX IF NOT EXISTS idx_slots_status ON public.slots(status);

-- ------------------------------------------------------------------------------
-- 3. BOOKINGS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bookings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slot_id UUID REFERENCES public.slots(id) ON DELETE SET NULL,
    field_id UUID NOT NULL REFERENCES public.fields(id) ON DELETE CASCADE,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    customer_email TEXT,
    booking_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    total_price NUMERIC(10, 2) NOT NULL,
    payment_method TEXT NOT NULL DEFAULT 'BKASH', -- 'BKASH', 'BKASH_PERSONAL', 'CASH'
    payment_status TEXT NOT NULL DEFAULT 'Pending', -- 'Pending', 'Paid', 'Failed', 'Pending Verification', 'Refunded'
    status TEXT NOT NULL DEFAULT 'confirmed', -- 'pending', 'confirmed', 'cancelled', 'completed', 'no_show'
    payment_details JSONB DEFAULT '{}'::jsonb,
    admin_notes TEXT,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bookings_date ON public.bookings(booking_date);
CREATE INDEX IF NOT EXISTS idx_bookings_phone ON public.bookings(customer_phone);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON public.bookings(status);

-- ------------------------------------------------------------------------------
-- 4. PAYMENTS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
    payment_method TEXT NOT NULL,
    amount NUMERIC(10, 2) NOT NULL,
    trx_id TEXT,
    payment_id TEXT,
    status TEXT NOT NULL DEFAULT 'pending', -- 'pending', 'completed', 'failed', 'refunded'
    bkash_payload JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- ------------------------------------------------------------------------------
-- 5. SETTINGS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.settings (
    id INT PRIMARY KEY DEFAULT 1,
    site_name TEXT DEFAULT 'Khulna Turf',
    site_tagline TEXT DEFAULT 'Premier Sports & Recreation Turf in Khulna',
    phone TEXT DEFAULT '01407-505404',
    whatsapp TEXT DEFAULT '01407-505404',
    address TEXT DEFAULT '40-41, M A Bari Road, Gollamari Link Road, Khulna 9100',
    google_maps_url TEXT DEFAULT 'https://www.google.com/maps/place/Khulna+Turf/@22.8105524,89.5407334,17z/data=!3m1!4b1!4m6!3m5!1s0x39ff9b006082217f:0x89cc6eb21b6df27d!8m2!3d22.8105524!4d89.5407334!16s%2Fg%2F11z7309vkr',
    facebook_url TEXT DEFAULT 'https://www.facebook.com/p/Khulna-Turf-61588933015299/',
    operating_hours TEXT DEFAULT 'Open 24 Hours / 7 Days',
    slot_duration_minutes INT DEFAULT 90,
    advance_booking_days INT DEFAULT 90,
    bkash_enabled BOOLEAN DEFAULT true,
    bkash_api_url TEXT DEFAULT 'https://tokenized.sandbox.bka.sh/v1.2.0-beta',
    bkash_app_key TEXT DEFAULT '',
    bkash_app_secret TEXT DEFAULT '',
    bkash_username TEXT DEFAULT '',
    bkash_password TEXT DEFAULT '',
    bkash_personal_enabled BOOLEAN DEFAULT true,
    bkash_personal_number TEXT DEFAULT '01407505404',
    bkash_personal_name TEXT DEFAULT 'Khulna Turf',
    bkash_personal_qr_url TEXT DEFAULT '',
    cash_on_arrival_enabled BOOLEAN DEFAULT true,
    banner_alert TEXT DEFAULT '',
    updated_at TIMESTAMPTZ DEFAULT now(),
    CONSTRAINT single_row_settings CHECK (id = 1)
);

-- Seed default settings row if not present
INSERT INTO public.settings (id, site_name, site_tagline, phone, whatsapp, address, operating_hours)
VALUES (
    1,
    'Khulna Turf',
    'Premier Sports & Recreation Turf in Khulna',
    '01407-505404',
    '01407-505404',
    '40-41, M A Bari Road, Gollamari Link Road, Khulna 9100',
    'Open 24 Hours / 7 Days'
)
ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 6. SEED INITIAL FIELDS (Football, Badminton, Swimming Pool)
-- ------------------------------------------------------------------------------
INSERT INTO public.fields (name, sport_type, description, size, hourly_rate, status, amenities, display_order)
VALUES 
(
    'Main Football Arena (Turf 1)',
    'football',
    'Professional grade 50mm artificial turf equipped with stadium-standard high-lux LED floodlights. Suitable for 5-a-side to 7-a-side football matches, corporate tournaments, and night games.',
    '140ft x 85ft (7-a-side)',
    1600.00,
    'active',
    ARRAY['50mm FIFA Standard Grass', 'Stadium High-Lux Floodlights', 'Air-Conditioned Changing Room', 'Player Dugouts', 'Spectator Gallery', 'Free Chilled Drinking Water', 'Official Match Footballs Provided'],
    1
),
(
    'Championship Badminton Court',
    'badminton',
    'Indoor standard synthetic wooden-sprung court with international tournament-grade anti-glare vertical LED lighting and anti-skid surface.',
    'BWF Standard (44ft x 20ft)',
    800.00,
    'active',
    ARRAY['BWF Standard Mat', 'Anti-Glare Lighting', 'High Ceiling (30ft+)', 'Racket & Shuttle Rentals', 'Locker Room Access'],
    2
),
(
    'Aqua Turf Swimming Zone',
    'swimming',
    'Crystal clear, temperature-monitored swimming pool with certified lifeguard supervision and dedicated shower facilities.',
    '45ft x 20ft (Depth: 4ft - 6ft)',
    1000.00,
    'active',
    ARRAY['Continuous Filtration & Chlorination', 'Certified Lifeguard on Duty', 'Clean Shower & Changing Cabins', 'Lounge Deck Chairs'],
    3
)
ON CONFLICT DO NOTHING;

-- ------------------------------------------------------------------------------
-- 7. ROW LEVEL SECURITY (RLS) POLICIES
-- ------------------------------------------------------------------------------
ALTER TABLE public.fields ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

-- Fields: Public can read active fields, Admin can do all
CREATE POLICY "Public can view active fields" 
ON public.fields FOR SELECT 
USING (true);

CREATE POLICY "Admin full access on fields" 
ON public.fields FOR ALL 
TO authenticated 
USING (true) 
WITH CHECK (true);

-- Slots: Public can view available and booked slots (for calendar display), Admin full access
CREATE POLICY "Public can view slots" 
ON public.slots FOR SELECT 
USING (true);

CREATE POLICY "Admin full access on slots" 
ON public.slots FOR ALL 
TO authenticated 
USING (true) 
WITH CHECK (true);

-- Bookings: Anyone can insert booking, Public can read booking by ID/Phone, Admin full access
CREATE POLICY "Public can insert booking" 
ON public.bookings FOR INSERT 
WITH CHECK (true);

CREATE POLICY "Public can view own booking" 
ON public.bookings FOR SELECT 
USING (true);

CREATE POLICY "Admin full access on bookings" 
ON public.bookings FOR ALL 
TO authenticated 
USING (true) 
WITH CHECK (true);

-- Payments: Anyone can insert payment record, Admin full access
CREATE POLICY "Public can insert payment" 
ON public.payments FOR INSERT 
WITH CHECK (true);

CREATE POLICY "Public can view payment" 
ON public.payments FOR SELECT 
USING (true);

CREATE POLICY "Admin full access on payments" 
ON public.payments FOR ALL 
TO authenticated 
USING (true) 
WITH CHECK (true);

-- Settings: Public can read settings, Admin can update
CREATE POLICY "Public can read settings" 
ON public.settings FOR SELECT 
USING (true);

CREATE POLICY "Admin full access on settings" 
ON public.settings FOR ALL 
TO authenticated 
USING (true) 
WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 8. HELPER FUNCTION: AUTO-UPDATE SLOT STATUS ON BOOKING
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_booking_slot_status()
RETURNS TRIGGER AS $$
BEGIN
    IF (TG_OP = 'INSERT' AND NEW.status != 'cancelled') THEN
        IF (NEW.slot_id IS NOT NULL) THEN
            UPDATE public.slots 
            SET status = 'booked' 
            WHERE id = NEW.slot_id;
        END IF;
    ELSIF (TG_OP = 'UPDATE') THEN
        IF (NEW.status = 'cancelled' AND OLD.status != 'cancelled' AND NEW.slot_id IS NOT NULL) THEN
            UPDATE public.slots 
            SET status = 'available' 
            WHERE id = NEW.slot_id;
        ELSIF (NEW.status != 'cancelled' AND OLD.status = 'cancelled' AND NEW.slot_id IS NOT NULL) THEN
            UPDATE public.slots 
            SET status = 'booked' 
            WHERE id = NEW.slot_id;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trigger_handle_booking_slot_status ON public.bookings;
CREATE TRIGGER trigger_handle_booking_slot_status
AFTER INSERT OR UPDATE ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.handle_booking_slot_status();

-- ------------------------------------------------------------------------------
-- 9. ADMIN USERS TABLE (Role-Based Access Control)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID UNIQUE,                     -- links to Supabase auth.users.id
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT 'admin',            -- 'superadmin' | 'admin' | 'staff'
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin can read admin_users" ON public.admin_users FOR SELECT TO authenticated USING (true);
CREATE POLICY "Superadmin full access on admin_users" ON public.admin_users FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Seed initial superadmin
INSERT INTO public.admin_users (email, name, role)
VALUES ('sadman.sakib0008@gmail.com', 'Sadman Sakib', 'superadmin')
ON CONFLICT (email) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 10. CUSTOMERS TABLE (Phone-Based Profiles & Autofill)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    phone TEXT NOT NULL UNIQUE,
    email TEXT,
    total_bookings INT DEFAULT 0,
    total_spent NUMERIC(10,2) DEFAULT 0,
    last_booking_date DATE,
    notes TEXT,
    tags TEXT[] DEFAULT ARRAY[]::TEXT[],
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_customers_phone ON public.customers(phone);

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can read own customer" ON public.customers FOR SELECT USING (true);
CREATE POLICY "Public can insert customer" ON public.customers FOR INSERT WITH CHECK (true);
CREATE POLICY "Admin full access on customers" ON public.customers FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 11. COUPONS TABLE (Code-only Discounts)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.coupons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT NOT NULL UNIQUE,
    description TEXT,
    discount_type TEXT NOT NULL DEFAULT 'fixed',  -- 'fixed' | 'percentage'
    discount_value NUMERIC(10,2) NOT NULL,
    min_order_amount NUMERIC(10,2) DEFAULT 0,
    max_discount NUMERIC(10,2),
    applicable_fields UUID[] DEFAULT ARRAY[]::UUID[],
    applicable_sports TEXT[] DEFAULT ARRAY[]::TEXT[],
    usage_limit INT DEFAULT 0,                    -- 0 = unlimited
    used_count INT DEFAULT 0,
    valid_from TIMESTAMPTZ DEFAULT now(),
    valid_until TIMESTAMPTZ,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can read active coupons" ON public.coupons FOR SELECT USING (is_active = true);
CREATE POLICY "Admin full access on coupons" ON public.coupons FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 12. COMBO OFFERS TABLE (Multi-Activity Packages with Per-Slot Durations)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.combo_offers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    description TEXT,
    slots JSONB NOT NULL DEFAULT '[]',
    -- Each slot: {"field_id": "uuid", "duration_minutes": 90, "label": "Football Match"}
    combo_price NUMERIC(10,2) NOT NULL,
    original_price NUMERIC(10,2) NOT NULL,
    advance_fee NUMERIC(10,2) DEFAULT 500.00,
    is_active BOOLEAN DEFAULT true,
    display_order INT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.combo_offers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can read active combos" ON public.combo_offers FOR SELECT USING (is_active = true);
CREATE POLICY "Admin full access on combos" ON public.combo_offers FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 13. SCHEMA ALTERATIONS FOR EXISTING TABLES
-- ------------------------------------------------------------------------------

-- Settings alterations
ALTER TABLE public.settings
  ADD COLUMN IF NOT EXISTS advance_booking_fee_label TEXT DEFAULT 'Booking Advance Fee (bKash)',
  ADD COLUMN IF NOT EXISTS max_advance_booking_days INT DEFAULT 90,
  ADD COLUMN IF NOT EXISTS custom_slot_durations INT[] DEFAULT ARRAY[90],
  ADD COLUMN IF NOT EXISTS combo_offers_enabled BOOLEAN DEFAULT true,
  ADD COLUMN IF NOT EXISTS field_rules TEXT DEFAULT '';

-- Fields alterations (per-field advance fee, arena rules, dimensions)
ALTER TABLE public.fields
  ADD COLUMN IF NOT EXISTS advance_fee NUMERIC(10,2) DEFAULT 500.00,
  ADD COLUMN IF NOT EXISTS rules TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS dimensions JSONB DEFAULT '{"length":"140","width":"85","unit":"ft","format":"7-a-side"}';

-- Bookings alterations (split payment, multi-slot, customer link, coupon, combo)
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS advance_fee NUMERIC(10,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS advance_paid BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS remaining_amount NUMERIC(10,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS remaining_payment_method TEXT DEFAULT 'CASH',
  ADD COLUMN IF NOT EXISTS remaining_payment_status TEXT DEFAULT 'Pending',
  ADD COLUMN IF NOT EXISTS coupon_id UUID REFERENCES public.coupons(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS coupon_code TEXT,
  ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(10,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS combo_offer_id UUID REFERENCES public.combo_offers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS slot_ids UUID[] DEFAULT ARRAY[]::UUID[],
  ADD COLUMN IF NOT EXISTS customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS is_admin_booking BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'online';

-- ------------------------------------------------------------------------------
-- 14. TRIGGER: AUTO-UPSERT CUSTOMER PROFILE ON BOOKING
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_customer_upsert()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.customers (name, phone, email, total_bookings, total_spent, last_booking_date)
    VALUES (NEW.customer_name, NEW.customer_phone, NEW.customer_email, 1, NEW.total_price, NEW.booking_date)
    ON CONFLICT (phone) DO UPDATE SET
        name = EXCLUDED.name,
        email = COALESCE(EXCLUDED.email, public.customers.email),
        total_bookings = public.customers.total_bookings + 1,
        total_spent = public.customers.total_spent + EXCLUDED.total_spent,
        last_booking_date = GREATEST(EXCLUDED.last_booking_date, public.customers.last_booking_date),
        updated_at = now();

    UPDATE public.bookings
    SET customer_id = (SELECT id FROM public.customers WHERE phone = NEW.customer_phone)
    WHERE id = NEW.id;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trigger_customer_upsert ON public.bookings;
CREATE TRIGGER trigger_customer_upsert
AFTER INSERT ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.handle_customer_upsert();

-- ------------------------------------------------------------------------------
-- 15. SLOT DURATION & PEAK PRICING (OFF-PEAK, ON-PEAK, SUPER-PEAK)
-- ------------------------------------------------------------------------------
ALTER TABLE public.fields
  ADD COLUMN IF NOT EXISTS slot_duration_minutes INT DEFAULT 90,
  ADD COLUMN IF NOT EXISTS opening_time TIME DEFAULT '00:00:00',
  ADD COLUMN IF NOT EXISTS closing_time TIME DEFAULT '24:00:00',
  ADD COLUMN IF NOT EXISTS off_peak_price NUMERIC(10,2) DEFAULT 1200.00,
  ADD COLUMN IF NOT EXISTS on_peak_price NUMERIC(10,2) DEFAULT 1600.00,
  ADD COLUMN IF NOT EXISTS super_peak_price NUMERIC(10,2) DEFAULT 2000.00,
  ADD COLUMN IF NOT EXISTS tier_settings JSONB DEFAULT '{"off_peak":{"start_time":"06:00","end_time":"16:00"},"on_peak":{"start_time":"16:00","end_time":"24:00"},"super_peak":{"weekend_days":[5,6],"start_time":"16:00","end_time":"24:00"}}'::jsonb;

-- Ensure slots table has tier column
ALTER TABLE public.slots
  ADD COLUMN IF NOT EXISTS tier TEXT DEFAULT 'on_peak';

-- Update football arena defaults to 90 minutes (1.5 hours)
UPDATE public.fields
SET 
  slot_duration_minutes = 90,
  opening_time = '00:00:00',
  closing_time = '24:00:00',
  off_peak_price = 1200.00,
  on_peak_price = 1600.00,
  super_peak_price = 2000.00
WHERE sport_type = 'football';


-- ------------------------------------------------------------------------------
-- 16. SECURITY HARDENING & AUTOMATIC SLOTS (same as supabase/migrations/20261008_security_and_slots.sql)
-- ------------------------------------------------------------------------------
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
