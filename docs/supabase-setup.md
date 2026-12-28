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
3. Run 202612230001_initial_schema.sql, then 202612230002_atomic_product_update_and_months.sql, then 202612230003_remove_legacy_product_update.sql, then 202612230004_archived_sale_edit.sql.
4. Verify all queries complete successfully.
5. In Table Editor, confirm that products and sales exist. Exactly two application tables are created.

The SQL uses narrowly scoped SECURITY DEFINER functions for mutations. This is intentional: ordinary table INSERT/UPDATE/DELETE privileges are revoked so a client cannot edit stock or sales without executing the atomic inventory routines. Every function checks auth.uid(), has a fixed search_path, and is executable only by authenticated users. The tables still have RLS enabled for reads.

## 3. Configure authentication

1. Open Authentication → Sign In / Providers and ensure the Email provider is enabled.
2. Keep public sign-ups disabled. The app has no public registration form; only accounts you create or invite can access the store.
3. Under Authentication → URL Configuration, set the Site URL to the frontend URL. During local development you may temporarily use http://localhost:5173.
4. Add allowed redirect URLs for http://localhost:5173/** and your deployed frontend URL, such as https://your-frontend.vercel.app/**.
5. Create the store owner's login in Authentication → Users using the Dashboard's **Add user → Create new user** flow. Enter the owner's email address and set the password there. Ensure the account's email is confirmed before trying to sign in.
6. For additional store users, use **Add user → Send invitation**. They will receive an email and complete their own account setup.

If an account for the owner email already exists, do not create a duplicate. Use the Supabase Dashboard's user-management controls to update/reset that account's password and confirm its email. Supabase requires confirmed email identities to sign in when email confirmation is enabled.

### Optional Google sign-in

1. In Supabase Authentication → Sign In / Providers, enable Google.
2. Create a Web OAuth client in Google Cloud Console.
3. Add the Supabase callback URL shown in the Google provider settings (normally https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback) to the Google OAuth client's Authorized redirect URIs.
4. Paste the Google Client ID and Client Secret into the Supabase Google provider settings. Never place the Google Client Secret in the frontend or this repository.
5. Set VITE_ENABLE_GOOGLE_AUTH=true in frontend/.env.local and in the frontend Vercel project's environment variables. Rebuild/redeploy the frontend.

## 4. Realtime

The migration adds public.products and public.sales to the supabase_realtime publication (if it exists) and sets replica identity to FULL. In Database → Publications, confirm supabase_realtime includes both tables. Realtime is used for change notifications; the UI then refetches canonical records from FastAPI.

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

Open the React app, enter the owner's email and password, and sign in. The same account can be used on your devices. Additional users can be invited from Supabase Authentication → Users. All authenticated users share the same store data.
