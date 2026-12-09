-- =============================================================================
-- Single-Statement Atomic Migration: Single-Admin -> Multi-Tenant RLS
-- Safe for existing data: NEVER drops or deletes rows.
-- Automatically backfills existing rows to your first user in auth.users.
-- Paste this entire script into the Supabase SQL Editor and click Run.
-- =============================================================================

DO $migration$
DECLARE
  v_owner_id UUID;
BEGIN
  -- 1. Find your existing user in auth.users
  SELECT id INTO v_owner_id
  FROM auth.users
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_owner_id IS NULL THEN
    RAISE EXCEPTION 'No user found in auth.users. Create at least one user in Supabase Authentication -> Users first.';
  END IF;

  -- 2. Add user_id column to all 5 tables (nullable first for safe backfill)
  ALTER TABLE public.rooms     ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
  ALTER TABLE public.tenants   ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
  ALTER TABLE public.contracts ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
  ALTER TABLE public.invoices  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
  ALTER TABLE public.payments  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

  -- 3. Backfill all existing rows with your existing user ID
  UPDATE public.rooms     SET user_id = v_owner_id WHERE user_id IS NULL;
  UPDATE public.tenants   SET user_id = v_owner_id WHERE user_id IS NULL;
  UPDATE public.contracts SET user_id = v_owner_id WHERE user_id IS NULL;
  UPDATE public.invoices  SET user_id = v_owner_id WHERE user_id IS NULL;
  UPDATE public.payments  SET user_id = v_owner_id WHERE user_id IS NULL;

  -- 4. Set DEFAULT auth.uid() and NOT NULL on all 5 tables
  ALTER TABLE public.rooms     ALTER COLUMN user_id SET DEFAULT auth.uid(), ALTER COLUMN user_id SET NOT NULL;
  ALTER TABLE public.tenants   ALTER COLUMN user_id SET DEFAULT auth.uid(), ALTER COLUMN user_id SET NOT NULL;
  ALTER TABLE public.contracts ALTER COLUMN user_id SET DEFAULT auth.uid(), ALTER COLUMN user_id SET NOT NULL;
  ALTER TABLE public.invoices  ALTER COLUMN user_id SET DEFAULT auth.uid(), ALTER COLUMN user_id SET NOT NULL;
  ALTER TABLE public.payments  ALTER COLUMN user_id SET DEFAULT auth.uid(), ALTER COLUMN user_id SET NOT NULL;

  -- 5. Replace global UNIQUE(room_number) with per-user UNIQUE(user_id, room_number)
  ALTER TABLE public.rooms DROP CONSTRAINT IF EXISTS rooms_room_number_key;
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'uq_rooms_user_room_number'
      AND conrelid = 'public.rooms'::regclass
  ) THEN
    ALTER TABLE public.rooms
      ADD CONSTRAINT uq_rooms_user_room_number UNIQUE (user_id, room_number);
  END IF;

  -- 6. Add user_id indexes on all 5 tables
  CREATE INDEX IF NOT EXISTS idx_rooms_user_id     ON public.rooms (user_id);
  CREATE INDEX IF NOT EXISTS idx_tenants_user_id   ON public.tenants (user_id);
  CREATE INDEX IF NOT EXISTS idx_contracts_user_id ON public.contracts (user_id);
  CREATE INDEX IF NOT EXISTS idx_invoices_user_id  ON public.invoices (user_id);
  CREATE INDEX IF NOT EXISTS idx_payments_user_id  ON public.payments (user_id);

  -- 7. Cross-tenant isolation triggers (contracts, invoices, payments)
  CREATE OR REPLACE FUNCTION public.enforce_contract_tenant_isolation()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  AS $fn$
  DECLARE
    v_room_owner UUID;
    v_tenant_owner UUID;
  BEGIN
    SELECT user_id INTO v_room_owner FROM public.rooms WHERE id = NEW.room_id;
    SELECT user_id INTO v_tenant_owner FROM public.tenants WHERE id = NEW.tenant_id;

    IF v_room_owner IS NULL OR v_tenant_owner IS NULL THEN
      RAISE EXCEPTION 'Referenced room or tenant does not exist';
    END IF;

    IF NEW.user_id IS NULL THEN
      NEW.user_id := v_room_owner;
    END IF;

    IF v_room_owner <> NEW.user_id OR v_tenant_owner <> NEW.user_id THEN
      RAISE EXCEPTION 'Cross-tenant contract reference is not allowed';
    END IF;

    RETURN NEW;
  END;
  $fn$;

  DROP TRIGGER IF EXISTS trg_contracts_enforce_isolation ON public.contracts;
  CREATE TRIGGER trg_contracts_enforce_isolation
    BEFORE INSERT OR UPDATE OF user_id, room_id, tenant_id
    ON public.contracts
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_contract_tenant_isolation();

  CREATE OR REPLACE FUNCTION public.enforce_invoice_tenant_isolation()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  AS $fn$
  DECLARE
    v_contract_owner UUID;
  BEGIN
    SELECT user_id INTO v_contract_owner FROM public.contracts WHERE id = NEW.contract_id;

    IF v_contract_owner IS NULL THEN
      RAISE EXCEPTION 'Referenced contract does not exist';
    END IF;

    IF NEW.user_id IS NULL THEN
      NEW.user_id := v_contract_owner;
    END IF;

    IF v_contract_owner <> NEW.user_id THEN
      RAISE EXCEPTION 'Cross-tenant invoice reference is not allowed';
    END IF;

    RETURN NEW;
  END;
  $fn$;

  DROP TRIGGER IF EXISTS trg_invoices_enforce_isolation ON public.invoices;
  CREATE TRIGGER trg_invoices_enforce_isolation
    BEFORE INSERT OR UPDATE OF user_id, contract_id
    ON public.invoices
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_invoice_tenant_isolation();

  CREATE OR REPLACE FUNCTION public.enforce_payment_tenant_isolation()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  AS $fn$
  DECLARE
    v_invoice_owner UUID;
  BEGIN
    SELECT user_id INTO v_invoice_owner FROM public.invoices WHERE id = NEW.invoice_id;

    IF v_invoice_owner IS NULL THEN
      RAISE EXCEPTION 'Referenced invoice does not exist';
    END IF;

    IF NEW.user_id IS NULL THEN
      NEW.user_id := v_invoice_owner;
    END IF;

    IF v_invoice_owner <> NEW.user_id THEN
      RAISE EXCEPTION 'Cross-tenant payment reference is not allowed';
    END IF;

    RETURN NEW;
  END;
  $fn$;

  DROP TRIGGER IF EXISTS trg_payments_enforce_isolation ON public.payments;
  CREATE TRIGGER trg_payments_enforce_isolation
    BEFORE INSERT OR UPDATE OF user_id, invoice_id
    ON public.payments
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_payment_tenant_isolation();

  -- 8. Update v_invoice_balances view to include user_id (dropping view does not touch table data)
  DROP VIEW IF EXISTS public.v_invoice_balances;
  CREATE VIEW public.v_invoice_balances
  WITH (security_invoker = true) AS
  SELECT
    i.id AS invoice_id,
    i.user_id,
    i.contract_id,
    i.billing_month,
    i.due_date,
    i.rent_amount,
    i.extra_fees,
    i.total_due,
    i.created_at,
    COALESCE(SUM(p.amount_paid), 0)::NUMERIC(10, 2) AS total_paid,
    GREATEST(i.total_due - COALESCE(SUM(p.amount_paid), 0), 0)::NUMERIC(10, 2) AS balance_due,
    CASE
      WHEN COALESCE(SUM(p.amount_paid), 0) >= i.total_due THEN 'paid'
      WHEN i.due_date < CURRENT_DATE THEN 'overdue'
      WHEN COALESCE(SUM(p.amount_paid), 0) > 0 THEN 'partial'
      ELSE 'unpaid'
    END AS payment_status
  FROM public.invoices i
  LEFT JOIN public.payments p ON p.invoice_id = i.id AND p.user_id = i.user_id
  GROUP BY
    i.id,
    i.user_id,
    i.contract_id,
    i.billing_month,
    i.due_date,
    i.rent_amount,
    i.extra_fees,
    i.total_due,
    i.created_at;

  -- 9. Table, sequence, and view grants
  GRANT USAGE ON SCHEMA public TO service_role, authenticated;
  GRANT ALL ON TABLE public.rooms, public.tenants, public.contracts, public.invoices, public.payments TO service_role, authenticated;
  GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role, authenticated;
  GRANT SELECT ON public.v_invoice_balances TO authenticated, service_role;

  -- 10. Enable RLS and replace legacy single-admin policies with strict auth.uid() = user_id policies
  ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.contracts ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

  DROP POLICY IF EXISTS "Authenticated full access on rooms" ON public.rooms;
  DROP POLICY IF EXISTS "Authenticated full access on tenants" ON public.tenants;
  DROP POLICY IF EXISTS "Authenticated full access on contracts" ON public.contracts;
  DROP POLICY IF EXISTS "Authenticated full access on invoices" ON public.invoices;
  DROP POLICY IF EXISTS "Authenticated full access on payments" ON public.payments;

  -- ROOMS RLS
  DROP POLICY IF EXISTS "rooms_select_own" ON public.rooms;
  CREATE POLICY "rooms_select_own" ON public.rooms FOR SELECT TO authenticated USING (auth.uid() = user_id);
  DROP POLICY IF EXISTS "rooms_insert_own" ON public.rooms;
  CREATE POLICY "rooms_insert_own" ON public.rooms FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
  DROP POLICY IF EXISTS "rooms_update_own" ON public.rooms;
  CREATE POLICY "rooms_update_own" ON public.rooms FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  DROP POLICY IF EXISTS "rooms_delete_own" ON public.rooms;
  CREATE POLICY "rooms_delete_own" ON public.rooms FOR DELETE TO authenticated USING (auth.uid() = user_id);

  -- TENANTS RLS
  DROP POLICY IF EXISTS "tenants_select_own" ON public.tenants;
  CREATE POLICY "tenants_select_own" ON public.tenants FOR SELECT TO authenticated USING (auth.uid() = user_id);
  DROP POLICY IF EXISTS "tenants_insert_own" ON public.tenants;
  CREATE POLICY "tenants_insert_own" ON public.tenants FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
  DROP POLICY IF EXISTS "tenants_update_own" ON public.tenants;
  CREATE POLICY "tenants_update_own" ON public.tenants FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  DROP POLICY IF EXISTS "tenants_delete_own" ON public.tenants;
  CREATE POLICY "tenants_delete_own" ON public.tenants FOR DELETE TO authenticated USING (auth.uid() = user_id);

  -- CONTRACTS RLS
  DROP POLICY IF EXISTS "contracts_select_own" ON public.contracts;
  CREATE POLICY "contracts_select_own" ON public.contracts FOR SELECT TO authenticated USING (auth.uid() = user_id);
  DROP POLICY IF EXISTS "contracts_insert_own" ON public.contracts;
  CREATE POLICY "contracts_insert_own" ON public.contracts FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
  DROP POLICY IF EXISTS "contracts_update_own" ON public.contracts;
  CREATE POLICY "contracts_update_own" ON public.contracts FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  DROP POLICY IF EXISTS "contracts_delete_own" ON public.contracts;
  CREATE POLICY "contracts_delete_own" ON public.contracts FOR DELETE TO authenticated USING (auth.uid() = user_id);

  -- INVOICES RLS
  DROP POLICY IF EXISTS "invoices_select_own" ON public.invoices;
  CREATE POLICY "invoices_select_own" ON public.invoices FOR SELECT TO authenticated USING (auth.uid() = user_id);
  DROP POLICY IF EXISTS "invoices_insert_own" ON public.invoices;
  CREATE POLICY "invoices_insert_own" ON public.invoices FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
  DROP POLICY IF EXISTS "invoices_update_own" ON public.invoices;
  CREATE POLICY "invoices_update_own" ON public.invoices FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  DROP POLICY IF EXISTS "invoices_delete_own" ON public.invoices;
  CREATE POLICY "invoices_delete_own" ON public.invoices FOR DELETE TO authenticated USING (auth.uid() = user_id);

  -- PAYMENTS RLS
  DROP POLICY IF EXISTS "payments_select_own" ON public.payments;
  CREATE POLICY "payments_select_own" ON public.payments FOR SELECT TO authenticated USING (auth.uid() = user_id);
  DROP POLICY IF EXISTS "payments_insert_own" ON public.payments;
  CREATE POLICY "payments_insert_own" ON public.payments FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
  DROP POLICY IF EXISTS "payments_update_own" ON public.payments;
  CREATE POLICY "payments_update_own" ON public.payments FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  DROP POLICY IF EXISTS "payments_delete_own" ON public.payments;
  CREATE POLICY "payments_delete_own" ON public.payments FOR DELETE TO authenticated USING (auth.uid() = user_id);

  -- 11. Storage RLS policies for private bucket 'tenant-ids' (per-user folder)
  DROP POLICY IF EXISTS "Authenticated users can view tenant IDs" ON storage.objects;
  CREATE POLICY "Authenticated users can view tenant IDs"
    ON storage.objects FOR SELECT TO authenticated
    USING (bucket_id = 'tenant-ids' AND (storage.foldername(name))[1] = auth.uid()::text);

  DROP POLICY IF EXISTS "Authenticated users can upload tenant IDs" ON storage.objects;
  CREATE POLICY "Authenticated users can upload tenant IDs"
    ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'tenant-ids' AND (storage.foldername(name))[1] = auth.uid()::text);

  DROP POLICY IF EXISTS "Authenticated users can update tenant IDs" ON storage.objects;
  CREATE POLICY "Authenticated users can update tenant IDs"
    ON storage.objects FOR UPDATE TO authenticated
    USING (bucket_id = 'tenant-ids' AND (storage.foldername(name))[1] = auth.uid()::text)
    WITH CHECK (bucket_id = 'tenant-ids' AND (storage.foldername(name))[1] = auth.uid()::text);

  DROP POLICY IF EXISTS "Authenticated users can delete tenant IDs" ON storage.objects;
  CREATE POLICY "Authenticated users can delete tenant IDs"
    ON storage.objects FOR DELETE TO authenticated
    USING (bucket_id = 'tenant-ids' AND (storage.foldername(name))[1] = auth.uid()::text);

  RAISE NOTICE 'Multi-tenant migration complete. Existing data assigned to user_id: %', v_owner_id;
END
$migration$;
