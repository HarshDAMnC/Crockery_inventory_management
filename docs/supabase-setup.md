# Supabase setup

## 1. Create the project

1. Open https://supabase.com/dashboard and create a project in a region suitable for your store.
2. Keep the database password private. The application does not need it.
3. Open Project Settings → API Keys (or the API settings page).
4. Copy the Project URL and the Publishable key (the newer key format starts with sb_publishable_).

Do not copy a Secret key (sb_secret_) or legacy service_role key into the frontend or this repository.

## 2. Create or upgrade the database schema

### New Supabase project

Run every SQL file in supabase/migrations in filename order, 001 through 005, using Supabase SQL Editor.

### Existing project that already ran migrations 001–004

Run only:

- supabase/migrations/202612230005_pricing_customer_quantity_types.sql

Do not rerun migrations 001–004 on an existing database. Migration 005 is additive and preserves existing products and sales.

After applying, verify that public.products contains price and quantity_type, and public.sales contains price, customer_name, quantity_type, and total_amount.

Migration behavior:
- Existing products and sales are retained.
- Existing quantities are classified as pieces to match the original app's displayed unit.
- Existing historical sale prices are set to ₹0.00 because the previous schema did not store price data. Do not interpret those rows as actual free sales; their historical selling price is unknown.
- New product prices are the default per-unit price suggested for future sales.
- Each sale stores the actual per-unit price at the time of sale. The generated total_amount is quantity × price.
- Sales preserve a snapshot of the product quantity type. Changing a product's unit type after any sale is blocked so the stock ledger cannot mix units.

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

## 4. Realtime

The migrations add public.products and public.sales to the supabase_realtime publication (if it exists) and set replica identity to FULL. In Database → Publications, confirm supabase_realtime includes both tables. Realtime is used for change notifications; the UI then refetches canonical records from FastAPI.

## 5. Configure local environment files

Copy frontend/.env.example to frontend/.env.local:

- VITE_SUPABASE_URL = Project URL.
- VITE_SUPABASE_PUBLISHABLE_KEY = Publishable key.
- VITE_API_BASE_URL = http://localhost:8000.
- VITE_LOW_STOCK_THRESHOLD = 5.
- VITE_STORE_NAME = store display name.

Copy backend/.env.example to backend/.env:

- SUPABASE_URL = same Project URL.
- SUPABASE_PUBLISHABLE_KEY = same Publishable key.
- ALLOWED_ORIGINS = http://localhost:5173.
- LOW_STOCK_THRESHOLD = 5.
- STORE_TIMEZONE = Asia/Kolkata.

Never commit the populated .env or .env.local files.

## 6. First login

Invite the owner account from Authentication → Users, then sign in on the React application using that account. Repeat the invite process for additional store users/devices. All authenticated invited users share the same store data.
