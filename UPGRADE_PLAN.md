# TemplateSharingPlatform (TemplateHub) — Architecture Analysis & Upgrade Plan

> **Goal:** Upgrade the existing `TemplateSharingPlatform` project into a professional, responsive online graphic design and editing platform inspired by Canva, Picsart, and Adobe Express—while preserving existing Git history, database data, and working functionality.

---

## 1. Existing Project Structure

### Backend (`backend/`)
- `backend/server.js`: Express 5 entry point, CORS configuration, JSON/urlencoded body parsers, static `/uploads` serving, `/api/auth` and `/api/templates` route mounting, `/api` health check, and global error handler.
- `backend/config/db.js`: Mongoose connection helper (`MONGO_URI` with local fallback `mongodb://127.0.0.1:27017/template-sharing`).
- `backend/models/`:
  - `User.js`: User account schema + async `pre('save')` bcrypt hashing hook.
  - `Template.js`: Template metadata, file/preview URLs, creator reference, download/rating counters.
  - `Rating.js`: Per-user, per-template 1–5 star rating with compound unique index.
- `backend/controllers/`:
  - `authController.js`: Registration, login, profile, admin user list, forgot/reset password, Google OAuth, and Apple Sign-In stub.
  - `templateController.js`: Listing/search/sort, single template fetch, upload, download counter + file streaming, rating calculation, deletion, user's own templates, and platform stats aggregation.
- `backend/middleware/`:
  - `authMiddleware.js`: `protect` (Bearer JWT verification) and `admin` (role check).
  - `uploadMiddleware.js`: Multer setup with `SmartStorage` routing `image` uploads to Cloudinary (when configured) and `file` uploads to local `backend/uploads/`.
- `backend/routes/`:
  - `authRoutes.js`: Auth and user endpoints.
  - `templateRoutes.js`: Template CRUD, download, rating, and stats endpoints.
- `backend/.env.example`: Documents `PORT`, `MONGO_URI`, `JWT_SECRET`.

### Frontend (`frontend/`)
- **Pages (`frontend/*.html`)**:
  - Core discovery & upload: `index.html`, `explore.html`, `detail.html`, `upload.html`
  - Auth & account: `login.html`, `register.html`, `forgot-password.html`, `reset-password.html`, `admin.html` (serves as user/creator dashboard), `profile.html` (legacy static mockup)
  - Informational & utility: `about.html`, `feedback.html`, `privacy.html`, `terms.html`, `404.html`, `footer.html` (shared footer partial)
- **Scripts (`frontend/js/`)**:
  - `api.js`: ES module wrapping `fetch` calls to `https://templatehub-backend-l9yp.onrender.com/api`.
  - `main.js`: Global toast system, auth navbar state (`checkAuth`, `logout`), `createTemplateCard`, mobile hamburger drawer, back-to-top button, cookie consent banner, password visibility toggles, and dark mode toggle.
  - `home.js`, `explore.js`, `detail.js`, `upload.js`, `admin.js`, `auth.js`: Page-specific ES modules.
  - `footer-loader.js`: Fetches `/footer.html`, injects it into `<body>`, and binds footer newsletter/stats.
- **Styles & Assets**:
  - `frontend/css/style.css` (1,697 lines): Global CSS variables, light/dark theme rules, layout, cards, auth, detail, dashboard, and media queries.
  - `frontend/images/previews/`: 9 static PNG preview assets.
  - `frontend/vercel.json`: Static hosting config (`cleanUrls`, cache headers).

---

## 2. Database Schemas & API Routes

### Existing Schemas
1. **`User` (`backend/models/User.js`)**
   - Fields: `name` (String, required), `email` (String, required, unique), `password` (String, required), `role` (`'user' | 'admin'`, default `'user'`), `resetPasswordToken` (String), `resetPasswordExpire` (Date), `timestamps`.
2. **`Template` (`backend/models/Template.js`)**
   - Fields: `title`, `description`, `category` (required), `subject` (optional), `fileUrl` (required), `previewImage`, `originalFileName`, `uploadedBy` (ObjectId ref `User`, required), `downloads` (Number, default 0), `averageRating` (Number, default 0), `ratingsCount` (Number, default 0), `timestamps`.
3. **`Rating` (`backend/models/Rating.js`)**
   - Fields: `user` (ObjectId ref `User`), `template` (ObjectId ref `Template`), `rating` (Number, 1–5), `timestamps`.
   - Index: `{ user: 1, template: 1 }` (`unique: true`).

### Existing API Routes
- **Auth (`/api/auth`)**:
  - `POST /register` — Register user, returns user + 30d JWT.
  - `POST /login` — Authenticate user, returns user + 30d JWT.
  - `POST /forgotpassword` — Generates reset token (10 min expiry).
  - `PUT /resetpassword/:resettoken` — Resets password using token.
  - `POST /google` — Verifies Google ID token and issues JWT.
  - `POST /apple` — Stub endpoint.
  - `GET /profile` (`protect`) — Returns current user without password.
  - `GET /users` (`protect`, `admin`) — Returns all users without passwords.
- **Templates (`/api/templates`)**:
  - `GET /` — Query params: `search`, `category`, `subject`, `sort` (`popular`, `rating`, default newest).
  - `POST /` (`protect`) — Multipart upload (`file` + optional `image`).
  - `GET /my/templates` (`protect`) — Current user's uploaded templates.
  - `GET /stats` — Returns `{ templates, downloads, creators }`.
  - `GET /:id` — Single template details.
  - `DELETE /:id` (`protect`) — Deletes template (owner or admin).
  - `GET /:id/download` — Increments download count and streams file.
  - `POST /:id/rate` (`protect`) — Creates/updates 1–5 rating and recalculates average.

---

## 3. Authentication & File Upload Analysis

### Authentication
- **JWT + bcryptjs**: Stateless Bearer token (`30d` expiration) stored in `localStorage` alongside a serialized `user` object.
- **Google OAuth**: Uses `google-auth-library` (`OAuth2Client.verifyIdToken`) on the backend and Google Identity Services (`gsi/client`) on `login.html` / `register.html`. Auto-provisions new users with a random 32-byte password.
- **Password Reset**: Stores SHA-256 hashed token with 10-minute expiry. No SMTP provider is configured yet.

### File Uploads
- **Multer (`uploadMiddleware.js`)**: 50 MB file size limit; blocks `.exe`, `.sh`, `.bat`, `.cmd`, `.msi`, `.src`.
- **Hybrid `SmartStorage`**:
  - When `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` are set, `image` (`previewImage`) is uploaded to Cloudinary (`templatehub/previews`, max 1200×800, `quality: 'auto'`).
  - Template `file` is **always** written to local disk (`backend/uploads/`) regardless of whether Cloudinary is enabled.

---

## 4. Bugs, Performance Issues & Unnecessary Code

### Backend Issues
1. **`protect` middleware null-user bug (`backend/middleware/authMiddleware.js`)**: If a valid JWT belongs to a deleted user, `User.findById(decoded.id)` returns `null` and `next()` is still called, causing downstream `req.user._id` accesses to throw 500 errors. Also `admin` returns `401` instead of `403`.
2. **Password reset token leak (`backend/controllers/authController.js`)**: `forgotPassword` returns `resetToken` directly in the JSON response (`resetToken // ONLY for dev, REMOVE in production`).
3. **Hardcoded Google Client ID fallback (`backend/controllers/authController.js`)**: Falls back to a hardcoded `GOOGLE_CLIENT_ID` string if the env var is missing.
4. **Email case sensitivity & missing validation**: `registerUser` and `loginUser` do not normalize email (`.toLowerCase().trim()`) or validate required fields/password strength on the server.
5. **Redundant password hashing**: `authController.js` hashes passwords manually with `bcrypt.hash` while `User.js` also has a `pre('save')` hashing hook that skips `$2a$`/`$2b$`.
6. **Ephemeral template file storage (`backend/controllers/templateController.js`)**: `uploadTemplate` stores `fileUrl` on local disk (`/uploads/...`), which is lost on Render/ephemeral container restarts.
7. **Orphaned preview images on delete**: `deleteTemplate` unlinks `template.fileUrl` from disk, but never deletes `previewImage` from Cloudinary or local disk.
8. **Download counter incremented before file check**: `downloadTemplate` saves `template.downloads += 1` before checking `fs.existsSync(filePath)`, inflating counts on missing files.
9. **Unpaginated queries & unescaped regex (`getTemplates`)**: `GET /api/templates` ignores `limit`/`page` (even though `home.js` passes `limit: 8`) and passes raw `search` into `$regex` without escaping regex metacharacters.
10. **PII exposure (`getTemplateById`)**: Populates `uploadedBy` with `'name email'`, exposing creator email addresses publicly.
11. **Overly broad CORS (`backend/server.js`)**: Allows any `*.netlify.app` or `*.vercel.app` origin instead of specific configured frontend origins.
12. **Dead/stub code**: `appleSignIn` is a non-functional stub returning HTTP 200.

### Frontend Issues
1. **Broken password reset pages (`forgot-password.html`, `reset-password.html`)**: Inline scripts `fetch('/api/auth/...')` using relative URLs, which 404 when hosted separately on Vercel.
2. **Hardcoded production API URL (`frontend/js/api.js`, `frontend/footer.html`)**: `https://templatehub-backend-l9yp.onrender.com/api` is hardcoded with no automatic `localhost` detection for local development.
3. **Legacy/mismatched `profile.html`**: Contains hardcoded demo data (`Demo User`, `1289` downloads), references `floating-nav` and `Fredoka` font, and loads `admin.js` whose DOM IDs (`#myTemplatesContainer`, `#authGate`) do not exist in `profile.html`.
4. **Fake/placeholder UI elements**:
   - `footer.html` newsletter form shows a success toast without persisting or calling any backend endpoint.
   - `footer.html` displays static `1,000+`, `50K+`, `12K+` fallback numbers if stats fail, and `index.html` hardcodes `1,000+ Templates & Growing`.
5. **Client-side-only pagination (`explore.html`)**: Fetches all templates at once and slices 8 at a time in the browser.
6. **Missing file validation in `upload.js`**: Does not guard against empty `fileInput.files` before constructing `FormData` if drag-and-drop or form submission bypasses native `required`.

---

## 5. Dependencies Audit

### Backend (`backend/package.json`)
| Package | Version | Notes |
|---|---|---|
| `express` | `^5.2.1` | Current major version (Express 5). |
| `mongoose` | `^9.4.1` | Current major version. |
| `bcryptjs` | `^3.0.3` | Pure JS password hashing. |
| `jsonwebtoken` | `^9.0.3` | JWT signing/verification. |
| `google-auth-library` | `^10.6.2` | Google ID token verification. |
| `multer` | `^2.1.1` | Multipart file upload handling. |
| `cloudinary` | `^1.41.3` | v1 SDK (v2 is current, works with `multer-storage-cloudinary`). |
| `multer-storage-cloudinary` | `^4.0.0` | Older wrapper; works with `cloudinary` v1. |
| `cors` | `^2.8.6` | CORS middleware. |
| `dotenv` | `^17.4.2` | Environment variable loading. |
| `nodemon` (dev) | `^3.1.14` | Local dev watcher. |

**Recommended free, open-source additions (when needed):**
- `helmet`, `express-rate-limit`, `compression`, `zod` (or `express-validator`) for security, rate-limiting, and request validation.
- No `test` script is currently configured (`vitest` or `node --test` + `supertest` recommended).

### Frontend
- Zero build-tool dependencies (pure HTML/CSS/ES Modules).
- External CDNs: Google Fonts (`Inter`, `Plus Jakarta Sans`), `@phosphor-icons/web`, Google Identity Services (`gsi/client`).
- **Recommended open-source editor libraries (Phase 4+):** `fabric` (Fabric.js) or `konva` (Konva.js) via ES module/CDN or lightweight Vite bundle for the interactive 2D canvas editor, plus `jspdf` / native Canvas `toBlob` for PNG/JPEG/SVG/PDF export.

---

## 6. Mobile Responsiveness Audit

- **Breakpoints in `frontend/css/style.css`**: `1100px` (3-col grid), `960px`, `768px` (2-col grid, single-col detail/dashboard/features, hamburger drawer), `560px`, `480px` (1-col grid).
- **Gaps identified**:
  - `main.js` injects `#hamburgerBtn` and `#mobileDrawer` dynamically, which works for navigation, but the mobile drawer does not dynamically reflect logged-in user state (e.g., Sign Out / My Projects) or include the dark mode toggle inside the drawer.
  - No `@media (prefers-reduced-motion: reduce)` rules exist yet for animations/transitions.
  - Keyboard focus-visible styles and ARIA attributes on interactive cards/drawers/modals need standardization.
  - Future 2D graphic editor will require dedicated mobile/tablet touch-gesture support (pinch-to-zoom, pan, collapsible bottom toolbars).

---

## 7. Deployment Configuration Analysis

- **Frontend (`frontend/vercel.json`)**: Configured for Vercel static hosting with `cleanUrls: true` and `Cache-Control` headers (`/images/*` 1 year immutable, `/css/*` 1 day, `/js/*` `must-revalidate`).
- **Backend (`backend/server.js`)**: Configured for Render (comments reference `FRONTEND_URL` on Render and `/api` healthcheck for Render uptime monitoring), while `README.md` mentions Railway.
- **Gap**: Frontend (`vercel.json`) and backend (`server.js`) are decoupled across Vercel + Render, but `forgot-password.html` and `reset-password.html` assume same-origin `/api`, and local disk uploads in `backend/uploads/` do not persist across Render deploys.

---

## 8. Functionality Needing Improvement

1. **Real Pagination & Filtering**: Server-side `page`, `limit`, `total`, `totalPages`, `hasMore` on `GET /api/templates`, plus tag/format/audience filters (Students, Creators, Businesses, Festivals).
2. **Cloud Storage for All Assets**: Store both preview images and editable/downloadable template files in cloud/object storage (e.g., Cloudinary raw/image or S3-compatible storage) so files never disappear on redeploy.
3. **Design Projects & Recent Activity**: Add a `Project` (user design) schema to save editable canvas JSON, thumbnails, dimensions, and recently viewed designs per user.
4. **Profile & Account Management**: Unify `profile.html` and `admin.html` into clean user profile/projects vs. admin moderation views, with editable profile details.
5. **Honest Data & Empty States**: Remove fabricated stats/newsletters; show real database counts or hide unimplemented features until backed by real endpoints.

---

## 9. Modular Architecture for the Advanced 2D Editor

To evolve TemplateHub into a Canva/Picsart/Adobe Express-class platform without rewriting the existing app, the editor will be built as a self-contained modular subsystem (`frontend/js/editor/` + `frontend/editor.html`) backed by new `/api/projects` routes:

```text
frontend/
├── css/
│   ├── tokens.css          # Centralized CSS variables (palette, typography, shadows, dark mode)
│   ├── components.css      # Neo-brutalist + 2D paper-cut UI primitives, toasts, skeletons
│   ├── animations.css      # Micro-interactions & prefers-reduced-motion support
│   └── editor.css          # Responsive studio layout (desktop sidebars + mobile bottom sheet)
├── js/
│   ├── config.js           # Environment-aware API_URL (localhost vs production)
│   ├── api.js              # Unified API client (auth, templates, projects, assets)
│   ├── core/               # Shared auth, theme, toast, router/transition helpers
│   └── editor/
│       ├── CanvasEngine.js     # Wrapper over Fabric.js/Konva.js (zoom, pan, snap guides, DPI)
│       ├── HistoryManager.js   # Undo/redo command stack
│       ├── LayerManager.js     # Z-order, lock, visibility, grouping
│       ├── TextTool.js         # Fonts, alignment, curve/shadow/outline styles
│       ├── ShapeTool.js        # Vector shapes, stickers, SVG illustrations
│       ├── ImageTool.js        # Upload, crop, brightness/contrast/blur/duotone filters
│       ├── TemplateLoader.js   # Hydrates editable template JSON onto canvas
│       └── ExportEngine.js     # PNG, JPG, SVG, PDF export + thumbnail generation
```

**Backend Extensions (Additive & Non-Breaking):**
- `backend/models/Project.js`: `{ title, owner, sourceTemplate, width, height, canvasJson, thumbnailUrl, isPublic, timestamps }`
- `backend/models/Activity.js` (or user `recentlyViewed` array): Tracks real views/trending activity.
- `backend/routes/projectRoutes.js`: `GET /api/projects`, `POST /api/projects`, `GET/PUT/DELETE /api/projects/:id`.

---

## 10. Development Roadmap

- **Phase 1 — Stabilization, Security & Bug Fixes**:
  - Fix `protect` null-user check & `admin` 403 status; normalize emails; remove `resetToken` from `forgotPassword` response; remove hardcoded `GOOGLE_CLIENT_ID`; fix `downloadTemplate` atomic increment & file check; add pagination + regex escaping to `getTemplates`; hide `uploadedBy.email`; fix `api.js` local/prod URL detection and `forgot-password.html`/`reset-password.html` API calls.
- **Phase 2 — Centralized Design System & 2D Animated Visual Redesign**:
  - Implement CSS variable design system (`#6142DB`, `#FFD35A`, `#75E2BF`, `#FF806E`, `#83D5FF`, `#FFB8D9`, `#FFF9EF`, `#201D38`, `#FFFFFF`), typography (`Plus Jakarta Sans`, `Poppins`, `Inter`), neo-brutalist outlines & offset shadows, dark mode, skeleton loaders, toasts, keyboard accessibility, and `prefers-reduced-motion`.
- **Phase 3 — Homepage & Discovery Experience**:
  - Redesign `index.html` with interactive 2D animated hero illustrations, real DB-backed sections (popular categories, recent, trending, audience collections, FAQ, footer), and responsive mobile drawer.
- **Phase 4 — Core 2D Canvas Editor (`editor.html`)**:
  - Build `CanvasEngine`, `HistoryManager`, `LayerManager`, `TextTool`, `ShapeTool`, and `Project` persistence (`My Projects`).
- **Phase 5 — Photo Editing, Templates-to-Editor & Multi-Format Export**:
  - Add image filters, background/crop tools, "Customize in Editor" flow from `detail.html`, and PNG/JPG/SVG/PDF export.
- **Phase 6 — Performance, Testing & Production Hardening**:
  - Add backend automated tests, image lazy-loading/CDN optimization, Lighthouse & cross-device responsive QA.
