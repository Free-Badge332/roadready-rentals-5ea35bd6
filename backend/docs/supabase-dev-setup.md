# FaydaRent — Supabase DEV Integration & Role Setup Guide

This document defines the audited, security-hardened procedure to provision and audit the least-privilege PostgreSQL database configuration for the NestJS backend in an isolated Supabase Development (`DEV`) environment.

---

## 1. Required Credentials & Location Inventory

| Environment Variable | Description | Supabase Dashboard Location | Security Constraint |
| :--- | :--- | :--- | :--- |
| `SUPABASE_URL` | Base API URL (e.g. `https://<ref>.supabase.co`) | **Project Settings** -> **API** -> `Project URL` | Safe for client/server |
| `SUPABASE_PROJECT_ID` | Project Reference ID (e.g. `<ref>`) | **Project Settings** -> **General** -> `Reference ID` | Safe for client/server |
| `SUPABASE_ANON_KEY` | Public anon key | **Project Settings** -> **API** -> `Project API keys` -> `anon public` | Public |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret service role key | **Project Settings** -> **API** -> `Project API keys` -> `service_role secret` | **CRITICAL SECRET:** Server-only. Never expose or commit. |
| `DATABASE_URL` | PostgreSQL Direct Connection String (port `5432`) | **Project Settings** -> **Database** -> `Connection string` -> `URI` | **CRITICAL SECRET:** Strictly for running migrations as `postgres`. |
| `DATABASE_APP_ROLE_URL` | Application Pooler Connection String (port `6543`) | Pooler URI, authenticated as `faydarent_app` | **CRITICAL SECRET:** Used by NestJS. Restricted permissions, no superuser, no bypassrls. |

---

## 2. Pre-Execution Security & Audit Checklists

Before executing any provisioning SQL in the Supabase DEV SQL Editor, execute the following audit queries as the administrative `postgres` user.

### [ ] Checklist Gate 1: Object Ownership & Authority Inspection
In PostgreSQL, only the owner of an object or a superuser can alter permissions or grant/revoke privileges on that object. Verify object ownership across the `public` schema:

```sql
SELECT 
  'table' AS object_type, 
  tablename AS object_name, 
  tableowner AS owner 
FROM pg_tables 
WHERE schemaname = 'public'
UNION ALL
SELECT 
  'sequence' AS object_type, 
  sequencename AS object_name, 
  sequenceowner AS owner 
FROM pg_sequences 
WHERE schemaname = 'public'
ORDER BY object_type, object_name;
```
**Verification Requirement:** Verify that all application tables and sequences are owned by `postgres`. If any object is owned by another role (e.g., `supabase_admin`), grants or revocations on that object must be executed under that specific owner role.

---

### [ ] Checklist Gate 2: Table Inventory & RLS Verification
Inspect all tables in the `public` schema, distinguishing application domain tables from internal metadata or migration tables:

```sql
SELECT 
  tablename, 
  rowsecurity AS rls_enabled,
  CASE 
    WHEN tablename IN (
      'profiles', 'user_roles', 'categories', 'listings', 'bookings',
      'agreements', 'payments', 'reviews', 'favorites', 'reports',
      'subscriptions', 'platform_settings', 'audit_logs', 'notifications'
    ) THEN 'APPLICATION_DOMAIN_TABLE'
    ELSE 'INTERNAL_OR_METADATA_TABLE'
  END AS table_classification
FROM pg_tables 
WHERE schemaname = 'public' 
ORDER BY table_classification, tablename;
```
**Verification Requirements:**
1. All 14 application domain tables must have `rls_enabled = true`.
2. Any internal metadata tables (e.g. `_journal`, `__drizzle_migrations`) must **never** receive application or anonymous grants.

---

### [ ] Checklist Gate 3: RLS Policy Alignment Against Historical Migration `0000_renta_core.sql`
Verify that RLS policies on the application tables exactly match the audited migration definitions:

```sql
SELECT 
  tablename, 
  policyname, 
  roles, 
  cmd, 
  qual,
  with_check
FROM pg_policies 
WHERE schemaname = 'public' 
ORDER BY tablename, policyname;
```

**Policy Alignment Specification (from `0000_renta_core.sql`):**

| Table | Policy Name | Target Roles | Command | Using Expression (`qual`) | With Check Expression |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `listings` | `"public approved"` | `anon`, `authenticated` | `SELECT` | `status = 'approved' OR owner_id = auth.uid() OR public.has_role(auth.uid(),'admin')` | — |
| `listings` | `"owner insert"` | `authenticated` | `INSERT` | — | `owner_id = auth.uid() AND (public.has_role(auth.uid(),'owner') OR public.has_role(auth.uid(),'admin'))` |
| `listings` | `"owner or admin update"` | `authenticated` | `UPDATE` | `owner_id = auth.uid() OR public.has_role(auth.uid(),'admin')` | — |
| `listings` | `"owner or admin delete"` | `authenticated` | `DELETE` | `owner_id = auth.uid() OR public.has_role(auth.uid(),'admin')` | — |
| `reviews` | `"reviews public read"` | `anon`, `authenticated` | `SELECT` | `NOT hidden OR reviewer_id = auth.uid() OR public.has_role(auth.uid(),'admin')` | — |
| `reviews` | `"renter writes review"` | `authenticated` | `INSERT` | — | `reviewer_id = auth.uid()` |
| `reviews` | `"admin moderates review"`| `authenticated` | `UPDATE` | `public.has_role(auth.uid(),'admin')` | — |
| `categories` | `"categories read"` | `anon`, `authenticated` | `SELECT` | `active OR public.has_role(auth.uid(),'admin')` | — |
| `categories` | `"categories admin insert"`| `authenticated` | `INSERT` | — | `public.has_role(auth.uid(),'admin')` |
| `categories` | `"categories admin update"`| `authenticated` | `UPDATE` | `public.has_role(auth.uid(),'admin')` | — |
| `categories` | `"categories admin delete"`| `authenticated` | `DELETE` | `public.has_role(auth.uid(),'admin')` | — |
| `platform_settings` | `"settings read"` | `anon`, `authenticated` | `SELECT` | `true` | — |
| `platform_settings` | `"settings admin update"`| `authenticated` | `UPDATE` | `public.has_role(auth.uid(),'admin')` | `public.has_role(auth.uid(),'admin')` |
| `profiles` | `"own or admin read profile"` | `authenticated` | `SELECT` | `id = auth.uid() OR public.has_role(auth.uid(),'admin')` | — |
| `profiles` | `"own update profile"` | `authenticated` | `UPDATE` | `id = auth.uid() OR public.has_role(auth.uid(),'admin')` | — |
| `profiles` | `"own insert profile"` | `authenticated` | `INSERT` | — | `id = auth.uid()` |
| `user_roles` | `"own or admin read roles"` | `authenticated` | `SELECT` | `user_id = auth.uid() OR public.has_role(auth.uid(),'admin')` | — |
| `bookings` | `"parties read"` | `authenticated` | `SELECT` | `renter_id = auth.uid() OR owner_id = auth.uid() OR public.has_role(auth.uid(),'admin')` | — |
| `bookings` | `"renter create"` | `authenticated` | `INSERT` | — | `renter_id = auth.uid()` |
| `bookings` | `"parties update"` | `authenticated` | `UPDATE` | `renter_id = auth.uid() OR owner_id = auth.uid() OR public.has_role(auth.uid(),'admin')` | — |
| `agreements` | `"agreement parties read"` | `authenticated` | `SELECT` | `owner_id = auth.uid() OR (renter_id = auth.uid() AND status <> 'draft') OR public.has_role(auth.uid(),'admin')` | — |
| `agreements` | `"owner creates agreement"` | `authenticated` | `INSERT` | — | `owner_id = auth.uid()` |
| `agreements` | `"parties update agreement"`| `authenticated` | `UPDATE` | `owner_id = auth.uid() OR renter_id = auth.uid() OR public.has_role(auth.uid(),'admin')` | — |
| `payments` | `"payment parties read"` | `authenticated` | `SELECT` | `owner_id = auth.uid() OR renter_id = auth.uid() OR public.has_role(auth.uid(),'admin')` | — |
| `payments` | `"owner or admin records payment"`| `authenticated` | `INSERT` | — | `owner_id = auth.uid() OR public.has_role(auth.uid(),'admin')` |
| `reports` | `"reporter or admin read"` | `authenticated` | `SELECT` | `reporter_id = auth.uid() OR public.has_role(auth.uid(),'admin')` | — |
| `reports` | `"user files report"` | `authenticated` | `INSERT` | — | `reporter_id = auth.uid()` |
| `reports` | `"admin handles report"` | `authenticated` | `UPDATE` | `public.has_role(auth.uid(),'admin')` | — |
| `audit_logs` | `"admin read audit"` | `authenticated` | `SELECT` | `public.has_role(auth.uid(),'admin')` | — |
| `notifications`| `"own notifications read"`| `authenticated` | `SELECT` | `user_id = auth.uid()` | — |
| `notifications`| `"own notifications update"`| `authenticated`| `UPDATE` | `user_id = auth.uid()` | `user_id = auth.uid()` |
| `notifications`| `"own notifications delete"`| `authenticated`| `DELETE` | `user_id = auth.uid()` | — |
| `subscriptions`| `"own or admin read subs"` | `authenticated` | `SELECT` | `owner_id = auth.uid() OR public.has_role(auth.uid(),'admin')` | — |
| `subscriptions`| `"admin insert subs"` | `authenticated` | `INSERT` | — | `public.has_role(auth.uid(),'admin')` |
| `subscriptions`| `"admin update subs"` | `authenticated` | `UPDATE` | `public.has_role(auth.uid(),'admin')` | — |
| `favorites` | `"own favorites read"` | `authenticated` | `SELECT` | `user_id = auth.uid()` | — |
| `favorites` | `"own favorites insert"` | `authenticated` | `INSERT` | — | `user_id = auth.uid()` |
| `favorites` | `"own favorites delete"` | `authenticated` | `DELETE` | `user_id = auth.uid()` | — |

**Security Findings from Migration Audit:**
- Private tables have **zero** policies for `anon`.
- On `reviews`, unauthenticated access evaluates strictly to `NOT hidden` (since `auth.uid()` is null and `has_role` returns false).
- On `agreements`, renters cannot read draft agreements (`status <> 'draft'`).
- On `profiles` and `user_roles`, users cannot delete records directly via RLS.

---

### [ ] Checklist Gate 4: Function & Routine Signature Audit
Inspect all functions in `public` to verify exact signatures, security-definer status, and effective execution privileges:

```sql
SELECT 
  p.proname AS function_name,
  pg_get_function_identity_arguments(p.oid) AS argument_types,
  p.prosecdef AS is_security_definer,
  has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_can_execute
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
ORDER BY p.proname;
```

**Function Privilege Analysis:**

| Function Signature | Language / Context | Security Definer | Intended Callers | Required EXECUTE Privileges |
| :--- | :--- | :---: | :--- | :--- |
| `has_role(_user_id uuid, _role app_role)` | SQL STABLE | **YES** | RLS Policies across 13 tables | **GRANT to `authenticated`, `anon`** |
| `admin_set_role(_user_id uuid, _role app_role)` | PL/pgSQL | **YES** | Admin role assignment | **GRANT to `authenticated` only** (Internal guard restricts to admin) |
| `log_audit(_action text, _entity text, _entity_id text, _details jsonb)` | SQL | **YES** | Triggers (`listing_guard`, `booking_notify`, etc.) | **REVOKE from ALL (`PUBLIC, anon, authenticated`)** |
| `notify(_user uuid, _title text, _body text, _link text)` | PL/pgSQL | **YES** | Triggers (`booking_notify`, `agreement_notify`, etc.) | **REVOKE from ALL (`PUBLIC, anon, authenticated`)** |
| Trigger guards (`listing_guard`, `booking_guard`, etc.) | PL/pgSQL | **YES** | Invoked strictly by PostgreSQL trigger subsystem | **REVOKE direct invocation from `PUBLIC, anon`** |

---

### [ ] Checklist Gate 5: Sequence Inventory Audit
Inspect sequences in schema `public`:

```sql
SELECT sequencename, sequenceowner 
FROM pg_sequences 
WHERE schemaname = 'public';
```
**Audit Finding from `0000_renta_core.sql`:**
All 14 application tables use UUIDs generated via `gen_random_uuid()`, text natural keys (`categories`), or single-row constant integers (`platform_settings`). There are **zero application sequences** defined in the baseline schema. Therefore, blanket sequence grants must be avoided, and future sequence permissions must be granted strictly on a named basis per migration.

---

### [ ] Checklist Gate 6: Global & Schema-Specific Default Privileges (`pg_default_acl`)
In PostgreSQL, default privileges exist at two distinct scopes:
1. **Global default privileges:** `defaclnamespace = 0`. Apply across all schemas to objects created by `defaclrole`.
2. **Schema-specific default privileges:** `defaclnamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')`.

> [!WARNING]
> A schema-specific `ALTER DEFAULT PRIVILEGES IN SCHEMA public ...` does NOT cancel privileges granted through global default privileges (`ALTER DEFAULT PRIVILEGES ...` without `IN SCHEMA`). Both scopes must be audited.

Inspect existing default ACLs:
```sql
SELECT 
  r.rolname AS object_creator_role,
  COALESCE(n.nspname, 'GLOBAL (ALL SCHEMAS)') AS default_scope,
  CASE a.defaclobjtype
    WHEN 'r' THEN 'TABLES'
    WHEN 'S' THEN 'SEQUENCES'
    WHEN 'f' THEN 'FUNCTIONS'
    WHEN 'T' THEN 'TYPES'
    WHEN 's' THEN 'SCHEMAS'
  END AS object_type,
  a.defaclacl AS privilege_access_list
FROM pg_default_acl a
JOIN pg_roles r ON r.oid = a.defaclrole
LEFT JOIN pg_namespace n ON n.oid = a.defaclnamespace;
```

---

## 3. Revised Complete SQL Provisioning Procedure

Run this script in the Supabase DEV **SQL Editor** as the administrative `postgres` user.

```sql
-- ============================================================================
-- PHASE 1: PRE-MIGRATION — Safe Application Role & Schema Provisioning
-- Execute this block BEFORE running Drizzle schema migrations.
-- ============================================================================

-- STEP 1: Safe Application Role Creation
-- Do NOT silently ignore an existing role. If faydarent_app exists, abort
-- and instruct the operator to inspect attributes and use the ALTER ROLE block.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'faydarent_app') THEN
    RAISE EXCEPTION 
      'Role faydarent_app already exists. Inspect its configuration using: '
      'SELECT rolname, rolsuper, rolinherit, rolcreaterole, rolcreatedb, rolbypassrls '
      'FROM pg_roles WHERE rolname = ''faydarent_app''; '
      'If hardening an existing role, execute the dedicated ALTER ROLE block below.';
  ELSE
    CREATE ROLE faydarent_app
    WITH LOGIN
    PASSWORD 'YOUR_DEV_PASSWORD' -- Replace with a secure development password
    NOSUPERUSER
    NOCREATEDB
    NOCREATEROLE
    NOINHERIT
    NOBYPASSRLS;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- DEDICATED HARDENING BLOCK (Use ONLY if faydarent_app already existed):
-- ALTER ROLE faydarent_app WITH
--   NOSUPERUSER
--   NOCREATEDB
--   NOCREATEROLE
--   NOINHERIT
--   NOBYPASSRLS;
-- ----------------------------------------------------------------------------

-- STEP 2: Schema Permissions & Safe PUBLIC Handling
-- 2a. Revoke CREATE on public schema from PUBLIC to prevent unprivileged table creation.
-- CRITICAL NOTE: We DO NOT execute 'REVOKE ALL ON SCHEMA public FROM PUBLIC;'
-- because revoking USAGE from PUBLIC breaks managed Supabase platform services
-- (authenticator, service_role, PostgREST, and Auth admin workers).
REVOKE CREATE ON SCHEMA public FROM PUBLIC;

-- 2b. Explicitly grant USAGE on public schema to application query execution roles
GRANT USAGE ON SCHEMA public TO faydarent_app;
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA public TO anon;

-- STEP 3: Grant Role Membership to faydarent_app
-- NOINHERIT ensures faydarent_app does not automatically inherit privileges.
-- It must explicitly execute 'SET LOCAL ROLE authenticated' or 'SET LOCAL ROLE anon'
-- within user-scoped transactions to assume those privileges.
GRANT authenticated TO faydarent_app;
GRANT anon TO faydarent_app;
-- Reason for granting anon:
-- Public browsing endpoints (e.g. browsing approved listings) run via
-- ScopedDatabaseService.withAnonContext() using 'SET LOCAL ROLE anon'
-- to ensure public queries strictly run under anon RLS policies.
```

---

### [ ] Phase 2: Schema Migration Execution (Terminal)

Execute the Drizzle migration chain against the DEV database using the administrative `postgres` direct connection (`DATABASE_URL`):

```bash
DATABASE_URL="postgresql://postgres:[PASSWORD]@db.vxuyvctvgaqxmtrmldeq.supabase.co:5432/postgres" npx drizzle-kit migrate
```

This creates the baseline tables, triggers, and functions (`0000_renta_core.sql` through `0003_add_verification_token.sql`).

---

### [ ] Phase 3: Post-Migration Hardening & Table Privilege Grants

Once migrations have created all tables, execute this script in the Supabase DEV **SQL Editor** as `postgres` to lock down functions and grant least-privilege table permissions:

```sql
-- ============================================================================
-- PHASE 3: POST-MIGRATION — Table Privileges & Default ACL Hardening
-- Execute this block strictly AFTER Drizzle schema migrations have completed.
-- ============================================================================

-- STEP 4: Comprehensive Privilege Revocation on Existing Objects
-- 4a. Revoke table privileges from anon and PUBLIC across schema public
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, PUBLIC;

-- 4b. Revoke sequence privileges from anon and PUBLIC across schema public
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, PUBLIC;

-- 4c. Revoke routine/function execution privileges from anon and PUBLIC across schema public
REVOKE ALL ON ALL ROUTINES IN SCHEMA public FROM anon, PUBLIC;

-- STEP 5: Explicit Function Grants & Revocations
-- 5a. has_role: Required by authenticated and anon for evaluating RLS policy rules
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, anon;

-- 5b. admin_set_role: Executable by authenticated (internal guard restricts to admin)
GRANT EXECUTE ON FUNCTION public.admin_set_role(uuid, public.app_role) TO authenticated;

-- 5c. Ensure internal audit and notification helpers remain strictly revoked
REVOKE EXECUTE ON FUNCTION public.log_audit(text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify(uuid, text, text, text) FROM PUBLIC, anon, authenticated;

-- STEP 6: Explicit Grants on the 14 Application Domain Tables
-- DO NOT use blanket 'ON ALL TABLES IN SCHEMA public'. Grant CRUD strictly to the
-- 14 application domain tables (protected by active RLS):
GRANT SELECT, INSERT, UPDATE, DELETE ON 
  public.profiles,
  public.user_roles,
  public.categories,
  public.listings,
  public.bookings,
  public.agreements,
  public.payments,
  public.reviews,
  public.favorites,
  public.reports,
  public.subscriptions,
  public.platform_settings,
  public.audit_logs,
  public.notifications
TO authenticated;

-- STEP 7: Restricted Anonymous Allowlist (Four Public Tables Only)
-- Grant SELECT to anon ONLY on the four tables intended for public unauthenticated access:
GRANT SELECT ON public.listings TO anon;
GRANT SELECT ON public.categories TO anon;
GRANT SELECT ON public.platform_settings TO anon;
GRANT SELECT ON public.reviews TO anon;

-- Private tables receive ZERO permissions for anon:
-- profiles, user_roles, bookings, agreements, payments, reports,
-- audit_logs, notifications, subscriptions, favorites.

-- STEP 8: Global and Schema-Specific Default Privileges
-- Mandatory Security Invariant: FUTURE TABLES AND SEQUENCES ARE PRIVATE BY DEFAULT.
-- Zero automatic privileges are granted to 'anon' OR 'authenticated'.
-- Every future table or sequence must receive explicit, reviewed grants in its forward migration,
-- strictly AFTER RLS is enabled and policies are defined.

-- 8a. Global Scope (defaclnamespace = 0): Revoke default privileges from anon, authenticated, and PUBLIC
ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  REVOKE ALL ON TABLES FROM anon, authenticated, PUBLIC;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  REVOKE ALL ON SEQUENCES FROM anon, authenticated, PUBLIC;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  REVOKE ALL ON ROUTINES FROM anon, authenticated, PUBLIC;

-- 8b. Schema Scope (public schema): Revoke default privileges from anon, authenticated, and PUBLIC
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated, PUBLIC;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon, authenticated, PUBLIC;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON ROUTINES FROM anon, authenticated, PUBLIC;
```

---

## 4. Post-Execution Privilege Audit Query

After executing the script, verify effective permissions across all tables and functions:

```sql
-- 1. Table Privilege Audit
SELECT 
  t.table_name,
  has_table_privilege('anon', 'public.' || quote_ident(t.table_name), 'SELECT') AS anon_can_select,
  has_table_privilege('anon', 'public.' || quote_ident(t.table_name), 'INSERT') AS anon_can_insert,
  has_table_privilege('anon', 'public.' || quote_ident(t.table_name), 'UPDATE') AS anon_can_update,
  has_table_privilege('anon', 'public.' || quote_ident(t.table_name), 'DELETE') AS anon_can_delete,
  has_table_privilege('authenticated', 'public.' || quote_ident(t.table_name), 'SELECT') AS auth_can_select,
  has_table_privilege('authenticated', 'public.' || quote_ident(t.table_name), 'INSERT') AS auth_can_insert
FROM information_schema.tables t
WHERE t.table_schema = 'public'
ORDER BY t.table_name;

-- 2. Function Privilege Audit
SELECT 
  p.proname,
  has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_can_execute
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
ORDER BY p.proname;
```

### Expected Audit Results:
- **`anon_can_select` is `true` ONLY for:** `categories`, `listings`, `platform_settings`, `reviews`.
- **`anon_can_select` is `false` for:** `agreements`, `audit_logs`, `bookings`, `favorites`, `notifications`, `payments`, `profiles`, `reports`, `subscriptions`, `user_roles`.
- **`anon_can_insert`, `anon_can_update`, `anon_can_delete` are `false` across ALL tables.**
- **`anon_can_execute` is `true` ONLY for:** `has_role`.
- **`auth_can_execute` is `true` for:** `has_role`, `admin_set_role`.

---

## 5. Supabase Compatibility Risks & Limitations

1. **Migration Owner Role:**
   `ALTER DEFAULT PRIVILEGES FOR ROLE postgres` applies exclusively to objects created by the `postgres` role. If migrations are run through a different role (e.g. `supabase_admin`), default privileges must be set for that role as well.
2. **Supabase Auth Schema Boundary:**
   `faydarent_app` and `authenticated` roles do not have direct table grants on `auth.users` in the private `auth` schema. User profile and role lookups must query `public.profiles` and `public.user_roles`, which is the exact pattern implemented in `auth.guard.ts`.
3. **Transaction Pooler (Supavisor) Compatibility:**
   When connecting to port `6543` (transaction mode), session-level state is cleared upon transaction termination. Because our implementation strictly uses `SET LOCAL ROLE` and `set_config('request.jwt.claims', ..., true)` within explicit transaction boundaries (`ScopedDatabaseService.withUserContext`), it is fully compatible with transaction-mode pooling.
4. **Mandatory Future Migration Rule:**
   Because default privileges on future tables have been completely removed, any new table created in future migrations (e.g., `0004_...sql`) must explicitly include its own `GRANT ... TO authenticated` and enable RLS within that migration script.

---

## 6. Setting Up Local Backend `.env`

Copy `.env.example` to `.env`:
```powershell
copy .env.example .env
```
Populate the values using your Supabase DEV credentials. Verify that `.gitignore` contains `.env` (confirmed) to prevent accidental commits.
