# Project Tree OS — Deployment Guide

## Vercel Deployment (Frontend + Backend together)

This project deploys as a **single Vercel project**:

- **Frontend** — Vite/React SPA, built to `frontend/dist/` and served as static files.
- **Backend** — Flask API running as a Vercel Python Serverless Function via `api/index.py`.

### Environment Variables

Set these in the Vercel Dashboard → Settings → Environment Variables:

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | ✅ | Supabase Postgres pooler connection string |
| `JWT_SECRET` | ✅ | A long, random secret for signing auth tokens |

Example `DATABASE_URL`:
```
postgresql://postgres.<project-ref>:<url-encoded-password>@aws-1-ap-southeast-2.pooler.supabase.com:6543/postgres?pgbouncer=true
```

> **Important:** Use the Supabase **pooler** password with URL-encoded special characters. Keep `JWT_SECRET` stable across deployments or existing login sessions will be invalidated.

### Deploy Steps

1. Push to a Git repo connected to Vercel (or use `vercel --prod` CLI).
2. Vercel will:
   - Install Python deps from root `requirements.txt`
   - Run `cd frontend && npm ci` then `cd frontend && npm run build`
   - Serve `frontend/dist/` as static files
   - Route `/api/*` requests to the `api/index.py` Serverless Function
3. Set the environment variables above in the Vercel dashboard.

### How Routing Works

| Path | Destination |
|---|---|
| `/api/*` | `api/index.py` (Flask Serverless Function) |
| Everything else | `frontend/dist/index.html` (SPA client-side routing) |

### File Uploads

File metadata is stored in Supabase Postgres. File binaries use filesystem storage. **On Vercel, serverless filesystem writes go to `/tmp/` which is ephemeral** — files are lost between invocations. For production file persistence, migrate attachment storage to Supabase Storage or another object store (S3, Cloudflare R2, etc.).

---

## Supabase Database

The Supabase database schema includes:

- `users` — authentication accounts with hashed passwords
- `projects` — user-scoped project trees (`projects.user_id`)
- `nodes`, `relationships`, `attachments`, `tags`, `node_types`
- Ownership cascades and indexes

New projects are only visible to the account that created them.

---

## Local Development

### Backend

```bash
cd backend
python -m venv venv
venv\Scripts\activate      # Windows
pip install -r requirements.txt
python app.py
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Vite proxies `/api` to `http://127.0.0.1:5000` during local development.

### Environment Files

- `backend/.env` — local `DATABASE_URL`
- `frontend/.env.production` — `VITE_API_BASE_URL=/api`
