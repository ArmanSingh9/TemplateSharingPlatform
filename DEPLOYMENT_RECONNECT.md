# Deployment Configuration Template & Reconnection Guide

This document records the identified deployment resources, masked environment variable names, and the steps to safely disconnect and later reconnect **TemplateSharingPlatform** across GitHub, Vercel, Render, and MongoDB.

> **Important:** Do **not** store real secrets, connection strings, or API keys in this file or anywhere in Git. Store secrets only in your local `.env` (gitignored) or the respective provider's secret/environment manager (Render Environment Variables, Vercel Environment Variables, MongoDB Atlas Database Access).

---

## 1. Identified Resources (Masked)

| Layer | Provider | Identified Resource / Reference | Source in Repo |
| --- | --- | --- | --- |
| Source Control | GitHub | `ArmanSingh9/TemplateSharingPlatform` (`main` branch, no `.github/workflows/`) | `git remote -v` |
| Frontend | Vercel | Static site from `frontend/` (`frontend/vercel.json`) | `frontend/vercel.json` |
| Backend | Render | `https://templatehub-backend-l9yp.onrender.com` (`templatehub-backend-l9yp`) | `frontend/js/api.js` |
| Database | MongoDB | Hosted cluster via `MONGO_URI` (local fallback: `mongodb://127.0.0.1:27017/template-sharing`) | `backend/config/db.js` |

---

## 2. Environment Variable Template (Names Only)

See `backend/.env.example`. Configure these in Render (for production) or `backend/.env` (for local testing):

- `PORT` — Backend listen port (e.g. `5000`)
- `NODE_ENV` — `development` locally, `production` on Render
- `MONGO_URI` — MongoDB connection string (kept in Render secret manager / local `.env` only)
- `JWT_SECRET` — Secret key for signing JWT auth tokens
- `FRONTEND_URL` — Exact origin of the frontend (e.g. `http://localhost:3000` locally, or your Vercel URL in production)
- `GOOGLE_CLIENT_ID` — Google OAuth client ID (if Google Sign-In is enabled)
- `CLOUDINARY_CLOUD_NAME` — Cloudinary cloud name for image uploads
- `CLOUDINARY_API_KEY` — Cloudinary API key
- `CLOUDINARY_API_SECRET` — Cloudinary API secret

---

## 3. Future Reconnection Steps (When Ready to Relaunch)

### A. MongoDB Atlas
1. Confirm your production cluster, database, and collections are intact.
2. If you rotated or revoked the `TemplateSharingPlatform`-exclusive database user, create a dedicated least-privilege database user (`readWrite` on the app database only) in **Database Access**.
3. Verify **Network Access** allows connections from Render (or your chosen hosting).
4. Copy the new `MONGO_URI` directly into Render's Environment Variables (never commit to Git).

### B. Render (Backend: `templatehub-backend-l9yp`)
1. In Render Dashboard → `templatehub-backend-l9yp` → **Environment**:
   - Restore `MONGO_URI`, `JWT_SECRET`, `FRONTEND_URL` (pointing to your Vercel URL), `NODE_ENV=production`, and any `CLOUDINARY_*` / `GOOGLE_CLIENT_ID` secrets.
2. In **Settings**:
   - Resume the suspended service.
   - Re-enable **Auto-Deploy** on `ArmanSingh9/TemplateSharingPlatform` (`main` branch) if desired, and recreate any needed Deploy Hooks.
3. Verify `GET https://templatehub-backend-l9yp.onrender.com/api` returns `{"status":"ok","message":"TemplateHub API is running","env":"production"}`.

### C. Vercel (Frontend)
1. Ensure `frontend/js/api.js` points to the active backend API URL (`https://templatehub-backend-l9yp.onrender.com/api` or local fallback when on `localhost`).
2. In Vercel Dashboard → your `TemplateSharingPlatform` project → **Settings → Git**:
   - Reconnect `ArmanSingh9/TemplateSharingPlatform` (Root Directory: `frontend`).
3. Remove temporary **Deployment Protection** / password protection if you want the site publicly accessible, or verify custom domains.
4. Trigger a fresh production deployment from `main` and test login, template listing, upload, and editor export end-to-end.
