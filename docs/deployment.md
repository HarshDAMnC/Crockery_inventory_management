# Local development and Vercel deployment

## Local development

### Backend

From backend/:

1. Create and activate a Python 3.12+ virtual environment.
2. Install dependencies with pip install -r requirements.txt.
3. Copy .env.example to .env and fill in the Supabase Project URL and Publishable Key.
4. Run uvicorn main:app --reload --port 8000.
5. Check http://localhost:8000/health and http://localhost:8000/docs.

### Frontend

From frontend/:

1. Copy .env.example to .env.local.
2. Install dependencies with npm install.
3. Run npm run dev.
4. Open http://localhost:5173.

## Deploy the backend as Vercel project 1

1. Import this GitHub repository into Vercel.
2. Set the project Root Directory to backend.
3. Use the detected Python / FastAPI framework. The FastAPI instance is exported as app from backend/main.py; current Vercel Python runtime detects this standard entrypoint.
4. Add environment variables:
   - SUPABASE_URL
   - SUPABASE_PUBLISHABLE_KEY
   - ALLOWED_ORIGINS (temporary value can include localhost; add the final frontend origin after deployment)
   - LOW_STOCK_THRESHOLD
   - STORE_TIMEZONE
5. Deploy and verify https://YOUR-BACKEND.vercel.app/health returns JSON.

## Deploy the frontend as Vercel project 2

1. Import the same GitHub repository as a second Vercel project.
2. Set Root Directory to frontend.
3. Framework preset: Vite. Build command: npm run build. Output directory: dist.
4. Add environment variables:
   - VITE_SUPABASE_URL
   - VITE_SUPABASE_PUBLISHABLE_KEY
   - VITE_API_BASE_URL (the backend deployment URL, without a trailing slash)
   - VITE_LOW_STOCK_THRESHOLD (normally the same value as the backend)\n   - VITE_ENABLE_GOOGLE_AUTH (optional; set to true only after configuring Google in Supabase)
5. Deploy.

## Final cross-configuration

1. In the backend Vercel project, update ALLOWED_ORIGINS to the exact frontend production origin (for example https://your-frontend.vercel.app). Include localhost only if local development is still needed.
2. In Supabase Authentication → URL Configuration, set Site URL to the frontend production URL and add its redirect pattern.
3. Redeploy the backend after changing ALLOWED_ORIGINS and redeploy the frontend after changing its API URL.
4. Test login, product creation, sale creation, insufficient stock, sale deletion/restoration, Realtime between two browsers, and printing.

The API remains independently protected by Supabase token validation; CORS is not an authentication mechanism.
