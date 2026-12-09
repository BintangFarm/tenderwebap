# Patch notes for the uploaded OpenTender snapshot

This package is based on the uploaded `opentender.zip` snapshot. It contains the deployment and frontend/database changes documented in `DEPLOYMENT.md`.

Important: the uploaded ZIP did **not** contain some files visible in the user's later terminal history, including `api/index.py`, root-level `requirements.txt`, and `backend/scripts/import_to_supabase.py`. Do not replace a newer working repository with this archive wholesale unless those files have been backed up. When merging into the newer repository, preserve its later ETL importer and any additional source files, and merge the database configuration changes into the latest versions of `backend/app/core/config.py` and `backend/app/core/database.py`.

Changes included:

- Frontend API requests no longer default to `127.0.0.1:8000` in production; they use the configured `VITE_API_BASE_URL` or same-origin `/api/v1`.
- The header now reports `API Unavailable` if the health request fails instead of displaying `Checking API...` indefinitely.
- The empty dataset state now suggests checking that the backend is connected to the same Supabase database where the import ran.
- `APP_ENV=production` requires a PostgreSQL `DATABASE_URL`; SQLite is disabled in production.
- A configured PostgreSQL connection failure now stops backend startup instead of silently falling back to an empty SQLite file.
- Added Vercel SPA rewrite configuration and Vercel ignore rules for backend/Python API files.
- Updated the backend Dockerfile to use the platform-provided `PORT`.
- Added `DEPLOYMENT.md` with the Vercel + Railway + Supabase environment setup.

Validation performed: backend Python syntax compilation passed, and local FastAPI health/overview/import-list routes returned HTTP 200 with SQLite in development. A production-mode check confirmed that missing or SQLite `DATABASE_URL` is rejected. The frontend production build could not be completed in this environment because npm's native Rolldown dependency installation timed out; it should be verified by Vercel's Linux build after `npm ci`.
