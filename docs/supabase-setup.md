# Supabase setup

## 1. Create the project

1. Open https://supabase.com/dashboard and create a project in a region suitable for your store.
2. Keep the database password private. The application does not need it.
3. Open Project Settings → API Keys (or the API settings page).
4. Copy the Project URL and the Publishable key (the newer key format starts with sb_publishable_).

Do not copy a Secret key (sb_secret_...) or legacy service_role key into the frontend or this repository.

## 2. Create the database schema

1. Open SQL Editor in the Supabase Dashboard.
2. Create a new query for each SQL file in supabase/migrations, in filename order.
3. Run every migration in `supabase/migrations/` in filename order: 001, 002, 003, 004, 005, then 006. Migration 006 converts product and sale quantities to `NUMERIC(12,2)` and adds the atomic multi-item sales RPC. Do not skip an earlier migration.
4. Verify all queries complete successfully.
5. In Table Editor, confirm that products and sales exist. Exactly two application tables are created.

The SQL uses narrowly scoped SECURITY DEFINER functions for mutations. This is intentional: ordinary table INSERT/UPDATE/DELETE privileges are revoked so a client cannot edit stock or sales without executing the atomic inventory routines. Every function checks auth.uid(), has a fixed search_path, and is executable only by authenticated users. The tables still have RLS enabled for reads.

## 3. Configure authentication

1. Open Authentication → Sign In / Providers.
2. Ensure Email provider is enabled.
3. Under Authentication → Settings, disable public sign-ups (invite-only access).
4. Under Authentication → URL Configuration, set the Site URL to the frontend URL. During local development you may temporarily use http://localhost:5173.
5. Add allowed redirect URLs for http://localhost:5173/** and your deployed frontend URL, such as https://your-frontend.vercel.app/**.
6. Open Authentication → Users and invite/add each person who should use the store application. There is no public registration screen.

If email confirmation is enabled, users must confirm their invited account before signing in. Configure SMTP if you need reliable production invitation and password-reset emails.

### Optional Google sign-in

1. In Supabase Authentication → Sign In / Providers, enable Google.
2. Create a Web OAuth client in Google Cloud Console.
3. Add the Supabase callback URL shown in the Google provider settings (normally https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback) to the Google OAuth client's Authorized redirect URIs.
4. Paste the Google Client ID and Client Secret into the Supabase Google provider settings. Never place the Google Client Secret in the frontend or this repository.
5. Set VITE_ENABLE_GOOGLE_AUTH=true in frontend/.env.local and in the frontend Vercel project's environment variables. Rebuild/redeploy the frontend.

## 4. Decimal quantities and bulk sales

Migration `202612300001_decimal_quantities_and_atomic_bulk_sales.sql` assumes migration 005 (pricing, customer name and quantity type columns) has already been applied. Before applying it to an existing production project, make a database backup and verify that migration 005 is present. The migration preserves existing integer quantities exactly when converting them to `NUMERIC(12,2)`, rebuilds the generated `total_amount` column, replaces integer RPC signatures with decimal signatures, and adds `create_sales_batch`. Run it once in the Supabase SQL Editor; it is not automatically applied by a GitHub push or Vercel deployment.

The bulk sales RPC locks affected products in UUID order, sums duplicate product lines before checking stock, and writes all sale rows plus stock deductions in one database transaction. If any line fails validation or has insufficient stock, the whole RPC call rolls back.

## 5. Realtime

The migration adds public.products and public.sales to the supabase_realtime publication (if it exists) and sets replica identity to FULL. In Database → Publications, confirm supabase_realtime includes both tables. Realtime is used for change notifications; the UI then refetches canonical records from FastAPI.

## 6. Configure local environment files

Copy frontend/.env.example to frontend/.env.local:

- VITE_SUPABASE_URL = Project URL.
- VITE_SUPABASE_PUBLISHABLE_KEY = Publishable key.
- VITE_API_BASE_URL = http://localhost:8000.
- VITE_LOW_STOCK_THRESHOLD = 50.
- VITE_STORE_NAME = store display name.

Copy backend/.env.example to backend/.env:

- SUPABASE_URL = same Project URL.
- SUPABASE_PUBLISHABLE_KEY = same Publishable key.
- ALLOWED_ORIGINS = http://localhost:5173.
- LOW_STOCK_THRESHOLD = 50.
- STORE_TIMEZONE = Asia/Kolkata.

Never commit the populated .env or .env.local files.

## 7. First login

Invite the owner account from Authentication → Users, then sign in on the React application using that account. Repeat the invite process for additional store users/devices. All authenticated invited users share the same store data.
