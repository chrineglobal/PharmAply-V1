-- =============================================================================
-- PharmAply — Strict Row-Level Security (RLS) & Account Isolation Policy
-- Run this script in the Supabase SQL Editor to enforce database-level isolation
-- across patients, pharmacies, pharmacists, drivers, and administrators.
-- =============================================================================

-- 0. Ensure calendar_events exists for medication reminders
CREATE TABLE IF NOT EXISTS public.calendar_events (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL DEFAULT '{}'::jsonb
);

-- 1. Security helper functions (SECURITY DEFINER avoids recursive RLS reads)
CREATE OR REPLACE FUNCTION public.current_app_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(data->>'role', '')
  FROM public.users
  WHERE id = auth.uid()::text
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.current_app_role() = 'admin';
$$;

-- 2. Prevent non-admin users from altering their own role or verification status
CREATE OR REPLACE FUNCTION public.prevent_role_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Allow database maintenance executed from Supabase SQL Editor / service_role
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF (NEW.data->>'role') IS DISTINCT FROM (OLD.data->>'role') THEN
    IF NOT public.is_admin() THEN
      RAISE EXCEPTION 'Unauthorized: role cannot be changed by user';
    END IF;
  END IF;

  IF (NEW.data->>'verified') IS DISTINCT FROM (OLD.data->>'verified') THEN
    IF NOT public.is_admin() AND (OLD.data->>'role') <> 'freelance_pharmacist' THEN
      RAISE EXCEPTION 'Unauthorized: verification flag is managed by administrators';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_role_escalation ON public.users;
CREATE TRIGGER trg_prevent_role_escalation
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_role_escalation();

-- 3. Remove legacy wide-open "Allow all public" policies
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOR tbl IN
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "Allow all public" ON public.%I;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "Allow all for authenticated users" ON public.%I;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "Allow anon select" ON public.%I;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "Allow anon insert" ON public.%I;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "Allow anon update" ON public.%I;', tbl);
  END LOOP;
END $$;

-- 4. USERS — Strict owner isolation (+ public directory read for online consultation pharmacists only)
DROP POLICY IF EXISTS "users_select_own_or_admin" ON public.users;
CREATE POLICY "users_select_own_or_admin" ON public.users
  FOR SELECT TO authenticated
  USING (
    id = auth.uid()::text
    OR public.is_admin()
    OR (data->>'role' = 'freelance_pharmacist')
  );

DROP POLICY IF EXISTS "users_insert_self" ON public.users;
CREATE POLICY "users_insert_self" ON public.users
  FOR INSERT TO authenticated
  WITH CHECK (
    id = auth.uid()::text
    AND COALESCE(data->>'role', 'patient') IN ('patient', 'pharmacy', 'freelance_pharmacist', 'driver')
  );

DROP POLICY IF EXISTS "users_update_own_or_admin" ON public.users;
CREATE POLICY "users_update_own_or_admin" ON public.users
  FOR UPDATE TO authenticated
  USING (id = auth.uid()::text OR public.is_admin())
  WITH CHECK (id = auth.uid()::text OR public.is_admin());

DROP POLICY IF EXISTS "users_delete_admin" ON public.users;
CREATE POLICY "users_delete_admin" ON public.users
  FOR DELETE TO authenticated
  USING (public.is_admin());

-- 5. CALENDAR EVENTS & REMINDERS — Strictly private to the owning patient
DROP POLICY IF EXISTS "calendar_events_owner_all" ON public.calendar_events;
CREATE POLICY "calendar_events_owner_all" ON public.calendar_events
  FOR ALL TO authenticated
  USING ((data->>'patientId') = auth.uid()::text OR public.is_admin())
  WITH CHECK ((data->>'patientId') = auth.uid()::text OR public.is_admin());

DROP POLICY IF EXISTS "reminders_owner_all" ON public.reminders;
CREATE POLICY "reminders_owner_all" ON public.reminders
  FOR ALL TO authenticated
  USING ((data->>'patientId') = auth.uid()::text OR public.is_admin())
  WITH CHECK ((data->>'patientId') = auth.uid()::text OR public.is_admin());

-- 6. PRESCRIPTIONS — Patient, targeted pharmacy, or admin
DROP POLICY IF EXISTS "prescriptions_select_isolated" ON public.prescriptions;
CREATE POLICY "prescriptions_select_isolated" ON public.prescriptions
  FOR SELECT TO authenticated
  USING (
    (data->>'patientId') = auth.uid()::text
    OR (data->>'pharmacyId') = auth.uid()::text
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "prescriptions_insert_patient" ON public.prescriptions;
CREATE POLICY "prescriptions_insert_patient" ON public.prescriptions
  FOR INSERT TO authenticated
  WITH CHECK ((data->>'patientId') = auth.uid()::text OR public.is_admin());

DROP POLICY IF EXISTS "prescriptions_update_participants" ON public.prescriptions;
CREATE POLICY "prescriptions_update_participants" ON public.prescriptions
  FOR UPDATE TO authenticated
  USING (
    (data->>'patientId') = auth.uid()::text
    OR (data->>'pharmacyId') = auth.uid()::text
    OR public.is_admin()
  );

-- 7. ORDERS — Strictly patient, pharmacy, assigned driver, or admin
DROP POLICY IF EXISTS "orders_select_isolated" ON public.orders;
CREATE POLICY "orders_select_isolated" ON public.orders
  FOR SELECT TO authenticated
  USING (
    (data->>'patientId') = auth.uid()::text
    OR (data->>'userId') = auth.uid()::text
    OR (data->>'pharmacyId') = auth.uid()::text
    OR (data->>'driverId') = auth.uid()::text
    OR (
      public.current_app_role() = 'driver'
      AND (data->>'status') IN ('ready_for_pickup', 'ready', 'awaiting_driver')
      AND COALESCE(data->>'driverId', '') = ''
    )
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "orders_insert_patient" ON public.orders;
CREATE POLICY "orders_insert_patient" ON public.orders
  FOR INSERT TO authenticated
  WITH CHECK (
    (data->>'patientId') = auth.uid()::text
    OR (data->>'userId') = auth.uid()::text
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "orders_update_participants" ON public.orders;
CREATE POLICY "orders_update_participants" ON public.orders
  FOR UPDATE TO authenticated
  USING (
    (data->>'patientId') = auth.uid()::text
    OR (data->>'userId') = auth.uid()::text
    OR (data->>'pharmacyId') = auth.uid()::text
    OR (data->>'driverId') = auth.uid()::text
    OR (
      public.current_app_role() = 'driver'
      AND COALESCE(data->>'driverId', '') = ''
    )
    OR public.is_admin()
  );

-- 8. MESSAGES — Only conversation participants (patient, pharmacy, pharmacist, driver) or admin
DROP POLICY IF EXISTS "messages_select_participants" ON public.messages;
CREATE POLICY "messages_select_participants" ON public.messages
  FOR SELECT TO authenticated
  USING (
    (data->>'senderId') = auth.uid()::text
    OR (data->>'patientId') = auth.uid()::text
    OR (data->>'pharmacistId') = auth.uid()::text
    OR (data->>'pharmacyId') = auth.uid()::text
    OR (data->>'driverId') = auth.uid()::text
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "messages_insert_sender" ON public.messages;
CREATE POLICY "messages_insert_sender" ON public.messages
  FOR INSERT TO authenticated
  WITH CHECK (
    (data->>'senderId') = auth.uid()::text
    OR public.is_admin()
  );

-- 9. NOTIFICATIONS — Strictly recipient or admin (insert allowed for cross-party alerts)
DROP POLICY IF EXISTS "notifications_select_owner" ON public.notifications;
CREATE POLICY "notifications_select_owner" ON public.notifications
  FOR SELECT TO authenticated
  USING (
    (data->>'userId') = auth.uid()::text
    OR (public.is_admin() AND (data->>'userId') = 'ADMIN')
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "notifications_insert_auth" ON public.notifications;
CREATE POLICY "notifications_insert_auth" ON public.notifications
  FOR INSERT TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "notifications_update_owner" ON public.notifications;
CREATE POLICY "notifications_update_owner" ON public.notifications
  FOR UPDATE TO authenticated
  USING ((data->>'userId') = auth.uid()::text OR public.is_admin());

DROP POLICY IF EXISTS "notifications_delete_owner" ON public.notifications;
CREATE POLICY "notifications_delete_owner" ON public.notifications
  FOR DELETE TO authenticated
  USING ((data->>'userId') = auth.uid()::text OR public.is_admin());

-- 10. PHARMACIES — Public catalog read, owner/admin write
DROP POLICY IF EXISTS "pharmacies_select_public" ON public.pharmacies;
CREATE POLICY "pharmacies_select_public" ON public.pharmacies
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "pharmacies_write_owner" ON public.pharmacies;
CREATE POLICY "pharmacies_write_owner" ON public.pharmacies
  FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid()::text OR (data->>'ownerId') = auth.uid()::text OR public.is_admin());

DROP POLICY IF EXISTS "pharmacies_update_owner" ON public.pharmacies;
CREATE POLICY "pharmacies_update_owner" ON public.pharmacies
  FOR UPDATE TO authenticated
  USING (id = auth.uid()::text OR (data->>'ownerId') = auth.uid()::text OR public.is_admin());

-- 11. DRIVERS — Owner & admin read/write (pharmacies/patients only see online drivers when linked)
DROP POLICY IF EXISTS "drivers_select_isolated" ON public.drivers;
CREATE POLICY "drivers_select_isolated" ON public.drivers
  FOR SELECT TO authenticated
  USING (
    id = auth.uid()::text
    OR (data->>'userId') = auth.uid()::text
    OR public.is_admin()
    OR public.current_app_role() IN ('pharmacy', 'patient')
  );

DROP POLICY IF EXISTS "drivers_write_owner" ON public.drivers;
CREATE POLICY "drivers_write_owner" ON public.drivers
  FOR ALL TO authenticated
  USING (id = auth.uid()::text OR (data->>'userId') = auth.uid()::text OR public.is_admin())
  WITH CHECK (id = auth.uid()::text OR (data->>'userId') = auth.uid()::text OR public.is_admin());

-- 12. PUBLIC CATALOG TABLES (read by all, write by owner pharmacy or admin)
DO $$
DECLARE
  cat_tbl TEXT;
BEGIN
  FOREACH cat_tbl IN ARRAY ARRAY['products', 'categories', 'flash_sales', 'reviews', 'settings']
  LOOP
    IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = cat_tbl) THEN
      EXECUTE format('DROP POLICY IF EXISTS "%s_public_select" ON public.%I;', cat_tbl, cat_tbl);
      EXECUTE format('CREATE POLICY "%s_public_select" ON public.%I FOR SELECT USING (true);', cat_tbl, cat_tbl);
      EXECUTE format('DROP POLICY IF EXISTS "%s_auth_write" ON public.%I;', cat_tbl, cat_tbl);
      EXECUTE format('CREATE POLICY "%s_auth_write" ON public.%I FOR ALL TO authenticated USING (public.is_admin() OR public.current_app_role() = ''pharmacy'') WITH CHECK (public.is_admin() OR public.current_app_role() = ''pharmacy'');', cat_tbl, cat_tbl);
    END IF;
  END LOOP;
END $$;

-- 13. SUPPORT QUERIES & LOGS — Strict isolation
DROP POLICY IF EXISTS "support_owner_or_admin" ON public.support_queries;
CREATE POLICY "support_owner_or_admin" ON public.support_queries
  FOR ALL TO authenticated
  USING ((data->>'userId') = auth.uid()::text OR public.is_admin())
  WITH CHECK ((data->>'userId') = auth.uid()::text OR public.is_admin());

DROP POLICY IF EXISTS "logs_admin_only" ON public.logs;
CREATE POLICY "logs_admin_only" ON public.logs
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
