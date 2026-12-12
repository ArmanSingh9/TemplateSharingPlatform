# TemplateSharingPlatform — Future Production Launch Checklist

> **Status:** Production activation is **held** until an explicit launch request. Keep old Vercel/Render auto-deploys disconnected until you are ready to run this checklist.

## 1. Frontend (Vercel)
- **Root Directory:** `frontend`
- **Framework Preset:** Other / Static HTML-CSS-JS (no build step required; `frontend/vercel.json` configures `cleanUrls: true` and asset cache headers)
- **Output Directory:** `.` (relative to `frontend`)
- **API Endpoint Configuration:** Set `window.__TEMPLATEHUB_CONFIG__.apiOrigin` or update `frontend/js/shared/config.js` to point to the live Render backend origin.
- **Verification:** Open `/`, `/explore`, `/editor`, `/login`, `/detail?id=tpl-pc-repair-rate-card` at `360px` and `1440px` and confirm zero console or CORS errors.

## 2. Backend (Render)
- **Root Directory:** `backend`
- **Build Command:** `npm install`
- **Start Command:** `npm start` (`node server.js`)
- **Required Environment Variables (set in Render Secret Manager, never in Git):**
  - `NODE_ENV=production`
  - `PORT=5000` (or Render-assigned port)
  - `MONGO_URI=<production Atlas connection string>`
  - `JWT_SECRET=<strong random secret>`
  - `FRONTEND_URL=https://<your-vercel-domain>`
  - `CORS_ORIGINS=https://<your-custom-domain>` (optional comma-separated)
- **Optional Integrations (leave blank to disable):**
  - **Storage (`backend/storage/mediaStorage.js`):** `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (required on ephemeral Render containers so uploaded images persist across restarts).
  - **Google Sign-In:** `GOOGLE_CLIENT_ID` (add your Vercel & custom domain to Authorized JavaScript Origins in Google Cloud Console; backend verifies ID tokens at `POST /api/auth/google`).
  - **Email (`backend/services/emailService.js`):** `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`.

## 3. Health Checks & Smoke Verification
- `GET https://<render-service>/api` → `200 OK` (`{"status":"ok","env":"production"}`)
- `GET https://<render-service>/api/config` → confirms `googleLoginEnabled`, `storageProvider: "cloudinary"`, `emailProvider`
- `GET https://<render-service>/api/templates` → `200 OK`
- End-to-end smoke test: Register/Login → Upload photo → Edit & Save design → Reopen → Export PNG/PDF.

## 4. Rollback Steps
1. In **Vercel → Settings → Deployment Protection**, re-enable Vercel Authentication / Password Protection (or revert to the previous ready deployment).
2. In **Render → `templatehub-backend-l9yp`**, click **Suspend Service** (or roll back to the previous deploy in Events) and verify `MONGO_URI` integrity before restoring traffic.
3. Restore MongoDB collections from the pre-launch Atlas snapshot if schema/data rollback is required.
