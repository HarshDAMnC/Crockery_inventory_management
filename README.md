# Crockery Store Inventory & Sales

A private, multi-device inventory and sales manager built with React + Vite, FastAPI, Supabase PostgreSQL/Auth/Realtime, and Vercel.

## Repository layout

- frontend/ — React application (Vite).
- backend/ — FastAPI API deployed as a Vercel Python Function.
- supabase/migrations/ — SQL schema, RLS, atomic stock functions, and Realtime setup.
- docs/supabase-setup.md — step-by-step Supabase project setup.
- docs/deployment.md — local development and two-project Vercel deployment.

## Quick start

1. Create a Supabase project.
2. Run all SQL files in supabase/migrations/ in filename order (001 through 005) using Supabase SQL Editor. For an existing installation, apply only the new 005 migration.
3. Follow docs/supabase-setup.md to enable email sign-in, disable public sign-ups, invite store users, and check Realtime.
4. Copy frontend/.env.example to frontend/.env.local and backend/.env.example to backend/.env. Fill in the Supabase Project URL and Publishable Key.
5. Backend: create a Python virtual environment, install backend/requirements.txt, then run uvicorn main:app --reload from backend/.
6. Frontend: install dependencies in frontend/ and run npm run dev.
7. Open http://localhost:5173.

The application intentionally has no demo data and no public sign-up screen. Invite users from Supabase Authentication.

## Core inventory guarantees

- Sales creation, editing, and deletion run in PostgreSQL functions inside transactions.
- Product rows are locked during stock changes, so simultaneous sales cannot oversell stock.
- Sale deletion restores stock. Sale editing restores the old line and deducts the replacement atomically.
- Every sale stores a snapshot of its quantity type, actual unit price, customer name, and a generated line total.
- A product price is the default unit price proposed when recording a new sale. Editing it never changes historical sales.
- Product quantity types are pieces, bundles, or boxes. Existing stock and sales are migrated as pieces. These units are tracked separately; the app does not infer or apply a boxes/bundles-to-pieces conversion.
- A product quantity type cannot be changed after it has sales history, preventing historical units and current stock from becoming ambiguous.
- Product detail and stock edits happen in one transaction.
- Products with sales history are archived rather than hard-deleted.
- The browser subscribes to Products and Sales Postgres changes and refetches canonical records through FastAPI.

## Security model

The browser holds only the Supabase Project URL and Publishable Key. It sends the signed-in user's access token to FastAPI. FastAPI validates that token with Supabase Auth and uses the same user token for PostgREST RPC and reads.

The migration grants authenticated users SELECT access under RLS and exposes narrowly scoped SECURITY DEFINER mutation functions. Each function checks auth.uid(), has a fixed search_path, and contains the inventory transaction itself. Direct table writes are revoked from authenticated and anon roles, preventing a client from bypassing stock logic. These functions run with the migration owner's database privileges, so review the SQL before applying it.

No service-role/secret key, database password, or Vercel token is required by the application.

## Data model

Exactly two application tables remain:

- products: name, company, current quantity, quantity type, default unit price, and incoming date.
- sales: product foreign key, quantity, quantity type snapshot, actual unit price, buyer name, sold timestamp, and generated line total.

Product name and company in sales views are read through the foreign-key relationship. The sale preserves the price and unit type that applied at the time of the sale.

## Reporting

Monthly dashboard figures group quantities by pieces, bundles, and boxes rather than summing unlike units. Revenue is calculated from the saved sale line totals in Asia/Kolkata time. Historical sales that predate this migration have ₹0.00 price because the previous schema did not collect price data.

