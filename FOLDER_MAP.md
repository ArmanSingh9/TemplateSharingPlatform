# TemplateSharingPlatform — Folder Map

Top-level applications are split into `frontend/` (static HTML/CSS/ES modules) and `backend/` (Node.js/Express/MongoDB API), orchestrated in local development by `scripts/dev.js`.

## Root
- `package.json` — Root scripts (`npm run dev`, `npm run test:local`, `npm run check:structure`).
- `scripts/dev.js` — Single-command local dev launcher (frontend `:3000` + backend `:5000`).
- `scripts/check-structure.js` — Verifies Linux case-sensitive imports, direct page URLs, and old/new design compatibility.
- `scripts/test-local-env.js` — End-to-end local API, storage, email preview, and restart persistence tests.
- `docker-compose.yml` — Optional local `mongo` + `backend` + `frontend` containers.
- `DEPLOYMENT_RECONNECT.md` — Masked deployment variable template and Vercel/Render/MongoDB reconnection steps.

## Frontend (`frontend/`)
- `frontend/*.html` — Page entry points (`index.html`, `explore.html`, `detail.html`, `editor.html`, `admin.html`, `upload.html`, `login.html`, `register.html`, `forgot-password.html`, `reset-password.html`, etc.).
- `frontend/css/` — Global design system (`style.css`) and editor workspace styles (`editor.css`).
- `frontend/images/previews/` — Static preview thumbnails for templates.
- `frontend/js/shared/` — Centralized environment config (`config.js`), canonical API client (`api.js`), global UI/toast/navbar (`main.js`), and footer loader (`footer-loader.js`).
- `frontend/js/auth/` — Login/register form handlers and gated Google OAuth loader (`auth.js`).
- `frontend/js/catalogue/` — Template discovery and publishing (`home.js`, `explore.js`, `detail.js`, `upload.js`).
- `frontend/js/projects/` — User drafts, cloud sync UI, and creator dashboard (`admin.js`).
- `frontend/js/templates/` — Starter template manifest (`starterTemplates.js`), procedural template batches (`batches/batchA.js`–`batchH.js`), and `ASSET_LICENSES.md`.
- `frontend/js/editor/` — Browser canvas editor:
  - `editor.js` — Editor bootstrap and orchestration.
  - `document/` — Document state, undo/redo history, multi-page manager, page sizing (`history.js`, `pages.js`, `pageSize.js`).
  - `canvas/` — Fabric.js canvas lifecycle, layers, guides, alignment (`canvasManager.js`, `layers.js`, `guides.js`, `align.js`).
  - `tools/` — Toolbar, shortcuts, typography, fonts, colors, elements, photo adjustments, cutout, smart resize, brand kits, bulk create.
  - `storage/` — Local/IndexedDB drafts, image uploads, cloud sync (`storage.js`, `idbStorage.js`, `cloudSync.js`, `uploads.js`).
  - `export/` — PNG/JPEG/WebP/PDF/ZIP rendering pipeline (`export.js`).

## Backend (`backend/`)
- `backend/server.js` — Express entry point, CORS, `/api` health, `/api/config`, and route mounting.
- `backend/config/` — Centralized environment & production-DB host guard (`env.js`) and MongoDB connection (`db.js`).
- `backend/models/` — Mongoose schemas (`User.js`, `Template.js`, `Design.js`, `Rating.js`).
- `backend/routes/` — Express routers (`authRoutes.js`, `templateRoutes.js`, `designRoutes.js`).
- `backend/controllers/` — Route handlers (`authController.js`, `templateController.js`, `designController.js`).
- `backend/middleware/` — Auth JWT guard (`authMiddleware.js`) and Multer upload validation (`uploadMiddleware.js`).
- `backend/storage/` — Media storage adapter (`mediaStorage.js`: local disk `/uploads` vs Cloudinary).
- `backend/services/` — Email adapter (`emailService.js`: local HTML preview vs SMTP).
- `backend/utils/` — Canonical document & auth serializers (`serializers.js`).
