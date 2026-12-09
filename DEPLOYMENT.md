# Deployment: Vercel + Railway + Supabase

This project should use three separate services for production:

- **Vercel** serves the React/Vite frontend.
- **Railway** runs the FastAPI backend as a long-lived service.
- **Supabase PostgreSQL** stores the tender, award, buyer, supplier, import-job, quality, and anomaly tables.

Do not rely on SQLite or uploaded CSV files inside Vercel Functions for production data. Serverless function filesystems are not a persistent database, and the ETL importer starts a background worker that requires a running backend process.

## 1. Deploy the backend to Railway

Create a Railway service from this GitHub repository and set its **Root Directory** to `/backend`. Select the included `Dockerfile` (or allow Railway to detect it). The Dockerfile listens on Railway's `$PORT`.

Set these variables in the Railway backend service:

```env
APP_ENV=production
APP_NAME=OpenTender Analytics Platform
API_V1_PREFIX=/api/v1
DATABASE_URL=postgresql+psycopg://postgres.PROJECT_REF:YOUR_DB_PASSWORD@aws-1-ap-southeast-2.pooler.supabase.com:5432/postgres?sslmode=require
CORS_ORIGINS=https://tenderwebapp.vercel.app,http://localhost:5173,http://127.0.0.1:5173
DATA_DIR=/tmp/opentender-data
ETL_CHUNK_SIZE=50000
MAX_UPLOAD_SIZE_MB=2048
ADMIN_API_KEY=SET_A_LONG_RANDOM_SECRET
```

Replace `PROJECT_REF`, `YOUR_DB_PASSWORD`, and the Vercel domain with your actual values. Store the database URL only in Railway's Variables panel. Do not put it in React/Vite variables or commit it to GitHub. Use the Supabase **Session pooler** connection string for the long-running backend and retain `sslmode=require`.

The backend creates the PostgreSQL tables/indexes on startup. Check the Railway deployment logs: when connected, `GET /api/v1/health` must report `engine: postgresql`. If it reports SQLite, the service is not using the expected production configuration. With `APP_ENV=production`, a missing or SQLite `DATABASE_URL` is now a startup error rather than silently creating an empty SQLite database.

## 2. Deploy the frontend to Vercel

Import the same repository into Vercel. Set the **Root Directory** to the repository root (not `/backend`). Use these settings:

- Framework preset: Vite
- Build command: `npm run build`
- Output directory: `dist`
- Install command: `npm ci`

Add this Vercel Environment Variable for Production (and Preview if needed):

```env
VITE_API_BASE_URL=https://YOUR-RAILWAY-SERVICE.up.railway.app
```

Use the public Railway service domain and do not add `/api/v1` at the end. The frontend adds `/api/v1` itself. After changing this variable, redeploy the frontend because Vite embeds it during the build. The included `vercel.json` handles client-side routes such as `/data-management` when a page is refreshed.

## 3. Confirm the data is in the same Supabase database

Open the Railway backend health endpoint:

```text
https://YOUR-RAILWAY-SERVICE.up.railway.app/api/v1/health
```

Expected response fields include:

```json
{
  "engine": "postgresql",
  "dataset_status": "ready",
  "total_tenders": 123
}
```

The values above are only an example. The real tender count should be greater than zero after import. If `engine` is `postgresql` but `dataset_status` is `not_loaded`, the backend is connected to PostgreSQL but the tender tables in that exact database are empty. Run the import script using the same Supabase `DATABASE_URL` used by Railway.

## 4. Local development

For local Vite development, leave `VITE_API_BASE_URL` blank. `vite.config.ts` proxies `/api` to `http://127.0.0.1:8000`. Start FastAPI in one terminal and Vite in another. Local development continues to use SQLite unless you set a PostgreSQL `DATABASE_URL`.

## Security

- Never commit `.env`, passwords, Supabase connection strings, service-role keys, or `ADMIN_API_KEY`.
- If a database password has been pasted into chat, terminal screenshots, or Git, rotate it in Supabase before deploying.
- `VITE_*` variables are public in the browser bundle. Never put database credentials in a `VITE_*` variable.
