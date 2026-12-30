-- =============================================================================
-- PharmAply — Diagnostic & Repair Script for Account Conflict
-- Target accounts:
--   • techchris1991@gmail.com  -> role: 'patient'
--   • erinekhleo@gmail.com     -> role: 'freelance_pharmacist' (Consultation)
--
-- Instructions:
--   1. Run supabase/security_rls.sql first (or make sure prevent_role_escalation
--      allows auth.uid() IS NULL when executed from the SQL Editor).
--   2. Copy and run this script in the Supabase SQL Editor.
--   3. Review the diagnostic SELECT outputs before and after the repair block.
-- =============================================================================

-- 1. DIAGNOSTIC BEFORE REPAIR
SELECT 'auth.users' AS source,
       id::text AS uid,
       email,
       email_confirmed_at,
       created_at
FROM auth.users
WHERE lower(email) IN ('techchris1991@gmail.com', 'erinekhleo@gmail.com')
ORDER BY email;

SELECT 'public.users' AS source,
       id,
       data->>'uid' AS doc_uid,
       data->>'email' AS email,
       data->>'role' AS role,
       data->>'name' AS name,
       data->>'status' AS status
FROM public.users
WHERE lower(COALESCE(data->>'email', '')) IN ('techchris1991@gmail.com', 'erinekhleo@gmail.com')
   OR id IN (
     SELECT id::text
     FROM auth.users
     WHERE lower(email) IN ('techchris1991@gmail.com', 'erinekhleo@gmail.com')
   )
ORDER BY email, id;

-- 2. IDEMPOTENT REPAIR
DO $$
DECLARE
  v_patient_email    CONSTANT TEXT := 'techchris1991@gmail.com';
  v_pharmacist_email CONSTANT TEXT := 'erinekhleo@gmail.com';
  v_patient_uid      TEXT;
  v_pharmacist_uid   TEXT;
  v_existing_data    JSONB;
  v_deleted_orphans  INTEGER := 0;
BEGIN
  SELECT id::text INTO v_patient_uid
  FROM auth.users
  WHERE lower(email) = v_patient_email
  ORDER BY created_at ASC
  LIMIT 1;

  SELECT id::text INTO v_pharmacist_uid
  FROM auth.users
  WHERE lower(email) = v_pharmacist_email
  ORDER BY created_at ASC
  LIMIT 1;

  RAISE NOTICE 'Resolved auth UID for %: %', v_patient_email, COALESCE(v_patient_uid, 'NOT FOUND');
  RAISE NOTICE 'Resolved auth UID for %: %', v_pharmacist_email, COALESCE(v_pharmacist_uid, 'NOT FOUND');

  IF v_patient_uid IS NOT NULL AND v_pharmacist_uid IS NOT NULL AND v_patient_uid = v_pharmacist_uid THEN
    RAISE EXCEPTION 'Both emails resolve to the same auth UID (%). Inspect auth.users manually.', v_patient_uid;
  END IF;

  -- A. Repair client account: techchris1991@gmail.com -> patient
  IF v_patient_uid IS NOT NULL THEN
    -- Remove duplicate/orphan rows in public.users referencing this email under a wrong id
    DELETE FROM public.users
    WHERE lower(COALESCE(data->>'email', '')) = v_patient_email
      AND id <> v_patient_uid;
    GET DIAGNOSTICS v_deleted_orphans = ROW_COUNT;
    IF v_deleted_orphans > 0 THEN
      RAISE NOTICE 'Removed % orphan public.users row(s) for %', v_deleted_orphans, v_patient_email;
    END IF;

    SELECT data INTO v_existing_data FROM public.users WHERE id = v_patient_uid;

    -- Strip pharmacist-only fields if they were accidentally merged onto the patient profile
    v_existing_data := COALESCE(v_existing_data, '{}'::jsonb)
      - 'isOnline'
      - 'availabilityStatus'
      - 'supportsMessage'
      - 'supportsAudio'
      - 'supportsVideo'
      - 'messageFee'
      - 'callFee'
      - 'videoFee'
      - 'consultationFee'
      - 'specialty'
      - 'experienceYears'
      - 'orderLicenseNumber'
      - 'diplomaUrl';

    INSERT INTO public.users (id, data)
    VALUES (
      v_patient_uid,
      v_existing_data || jsonb_build_object(
        'uid', v_patient_uid,
        'email', v_patient_email,
        'role', 'patient',
        'name', COALESCE(NULLIF(v_existing_data->>'name', ''), split_part(v_patient_email, '@', 1)),
        'status', COALESCE(NULLIF(v_existing_data->>'status', ''), 'active'),
        'updatedAt', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
      )
    )
    ON CONFLICT (id) DO UPDATE
    SET data = EXCLUDED.data;

    RAISE NOTICE 'Restored % (%) as patient.', v_patient_email, v_patient_uid;
  ELSE
    RAISE NOTICE 'Skipped % because no matching row was found in auth.users.', v_patient_email;
  END IF;

  -- B. Repair pharmacist account: erinekhleo@gmail.com -> freelance_pharmacist
  IF v_pharmacist_uid IS NOT NULL THEN
    -- Remove duplicate/orphan rows in public.users referencing this email under a wrong id
    DELETE FROM public.users
    WHERE lower(COALESCE(data->>'email', '')) = v_pharmacist_email
      AND id <> v_pharmacist_uid;
    GET DIAGNOSTICS v_deleted_orphans = ROW_COUNT;
    IF v_deleted_orphans > 0 THEN
      RAISE NOTICE 'Removed % orphan public.users row(s) for %', v_deleted_orphans, v_pharmacist_email;
    END IF;

    SELECT data INTO v_existing_data FROM public.users WHERE id = v_pharmacist_uid;
    v_existing_data := COALESCE(v_existing_data, '{}'::jsonb);

    INSERT INTO public.users (id, data)
    VALUES (
      v_pharmacist_uid,
      v_existing_data || jsonb_build_object(
        'uid', v_pharmacist_uid,
        'email', v_pharmacist_email,
        'role', 'freelance_pharmacist',
        'name', COALESCE(NULLIF(v_existing_data->>'name', ''), split_part(v_pharmacist_email, '@', 1)),
        'status', 'active',
        'isOnline', COALESCE((v_existing_data->>'isOnline')::boolean, true),
        'availabilityStatus', COALESCE(NULLIF(v_existing_data->>'availabilityStatus', ''), 'available'),
        'supportsMessage', COALESCE((v_existing_data->>'supportsMessage')::boolean, true),
        'supportsAudio', COALESCE((v_existing_data->>'supportsAudio')::boolean, true),
        'supportsVideo', COALESCE((v_existing_data->>'supportsVideo')::boolean, true),
        'updatedAt', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
      )
    )
    ON CONFLICT (id) DO UPDATE
    SET data = EXCLUDED.data;

    RAISE NOTICE 'Restored % (%) as freelance_pharmacist.', v_pharmacist_email, v_pharmacist_uid;
  ELSE
    RAISE NOTICE 'Skipped % because no matching row was found in auth.users. Re-create it with a fresh signup after signing out.', v_pharmacist_email;
  END IF;

  -- Note: If either user has email_confirmed_at IS NULL and you want to verify them manually,
  -- uncomment the line below ONLY after confirming the account belongs to the real owner:
  -- UPDATE auth.users SET email_confirmed_at = COALESCE(email_confirmed_at, now())
  -- WHERE lower(email) IN ('techchris1991@gmail.com', 'erinekhleo@gmail.com');
END $$;

-- 3. DIAGNOSTIC AFTER REPAIR
SELECT id,
       data->>'uid' AS doc_uid,
       data->>'email' AS email,
       data->>'role' AS role,
       data->>'name' AS name,
       data->>'status' AS status,
       data->>'isOnline' AS is_online
FROM public.users
WHERE lower(COALESCE(data->>'email', '')) IN ('techchris1991@gmail.com', 'erinekhleo@gmail.com')
   OR id IN (
     SELECT id::text
     FROM auth.users
     WHERE lower(email) IN ('techchris1991@gmail.com', 'erinekhleo@gmail.com')
   )
ORDER BY email, id;
