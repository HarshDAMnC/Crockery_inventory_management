# Product pricing and quantity-type upgrade

This change adds default product prices, actual sale prices, customer names, and explicit quantity units.

## Apply the migration

### Existing Supabase project that already ran migrations 001–004

1. Open the project's Supabase Dashboard.
2. Open **SQL Editor** and choose **New query**.
3. Open `supabase/migrations/202612230005_pricing_customer_quantity_types.sql` from this repository.
4. Paste the entire file into the SQL Editor and run it once.
5. Confirm the query completes successfully.
6. In **Table Editor**, verify the columns listed below are present.

Do not rerun migrations 001–004. Migration 005 is additive and preserves existing product and sales rows.

### Brand-new Supabase project

Run all migration files in filename order, 001 through 005.

## Schema additions

**products**
- `price numeric(12,2)`: default selling price per selected quantity type.
- `quantity_type`: one of `pieces`, `bundles`, or `boxes`.

**sales**
- `price numeric(12,2)`: actual selling price per unit at the time the sale was recorded.
- `customer_name`: name of the person the sale was made to (blank allowed for walk-in/unknown buyers).
- `quantity_type`: snapshot of the product's unit type at the time of sale.
- `total_amount`: generated as `quantity × price`.

The original two-table structure remains unchanged: sales still reference products through `product_id`.

## How price works

The product price is a default proposed when recording a new sale. The sale form allows the user to change it to the actual charged price. Every sale preserves its own price snapshot; changing the product's default later does not rewrite historical sales. The generated line total is used for revenue and reporting.

## How quantity types work

A product's stock count is kept in exactly one selected unit: pieces, bundles, or boxes. A sale uses the same unit as its product, and the sale stores a snapshot of that unit.

The application does not assume that one box or bundle equals any particular number of pieces. Those conversions vary by product and have not been specified. Dashboard stock and sales quantities are therefore shown separately by type rather than added into a misleading combined count.

To avoid changing the meaning of old stock and sales, the database blocks changing a product's quantity type after it has sales history. Create a separate product record when the same item must be tracked using a different unit.

## Existing data

- Existing products and sales are preserved.
- Existing quantities are labeled `pieces`, matching the previous UI's displayed unit.
- Existing historical sale prices become ₹0.00 because the previous schema did not store price. This is an unknown historical price, not proof that the item was sold for free.
- Existing customer names are blank because they were not previously collected.

## Before deploying the new frontend/backend

Apply migration 005 first, then deploy the matching frontend and FastAPI versions from this PR together. The new API calls require the new RPC signatures and columns. Do not leave the old app version running against the upgraded schema during rollout.

After deployment, test:
1. Create a product in each of the three quantity types, with a default price.
2. Record a sale and confirm the buyer name, sale price, quantity type and generated total.
3. Check stock deduction and insufficient-stock rejection.
4. Edit and delete the sale; confirm stock is reconciled/restored.
5. Change the product default price; confirm old sale prices stay unchanged.
6. Confirm monthly revenue and separate quantities by pieces, bundles and boxes.
7. Open the app on two devices and confirm Realtime refreshes the records.
