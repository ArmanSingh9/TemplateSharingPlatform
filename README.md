# FrameRaag — Creative Design & Template Workspace

A full-stack creative studio and template platform for discovering, customizing, and exporting posters, thumbnails, résumés, and social graphics in the browser.

## 🚀 Tech Stack

- **Frontend**: Vanilla HTML, CSS, JavaScript
- **Backend**: Node.js + Express.js
- **Database**: MongoDB (Mongoose)
- **Auth**: JWT + bcrypt

## ✨ Features

- Browse & search 1000+ templates
- Upload templates with preview images
- User authentication (Sign Up / Login / Forgot Password)
- Star ratings & download tracking
- Dark mode toggle
- Mobile responsive with hamburger menu
- Admin dashboard
- Cookie consent & Privacy Policy

## 📦 Quick Start (Local Development)

### 1. Install backend dependencies
```bash
cd backend
npm install
cd ..
```

### 2. Ensure local MongoDB is running
- Default local database: `mongodb://127.0.0.1:27017/templatehub_local`
- Development & test modes automatically reject known production/hosted database hosts (`mongodb+srv://`, `mongodb.net`, etc.).
- Optional environment overrides can be placed in `backend/.env` (see `backend/.env.example`).

### 3. Start both frontend and backend with one command (from repo root)
```bash
npm run dev
```
This launches:
- **Frontend**: `http://localhost:3000`
- **Backend API**: `http://localhost:5000/api`
- **Local Uploads**: Saved in `backend/uploads/` and served at `http://localhost:5000/uploads/...`
- **Local Password Reset Email Preview**: Written to `backend/uploads/email-previews/` and linked in the Forgot Password flow.
- **Google Login**: Automatically hidden unless `GOOGLE_CLIENT_ID` is configured.

### Optional: Docker Compose
```bash
docker compose up --build
```

## 🔐 Default Admin Account
```
Email    : admin@templatehub.com
Password : Admin@1234
```

## 🌐 Deployment

This app is deployed on:
- **Backend + Frontend**: [Railway](https://railway.app)
- **Database**: [MongoDB Atlas](https://mongodb.com/atlas)

## 📁 Project Structure

```
TemplateSharingPlatform/
├── backend/
│   ├── controllers/       # Route logic
│   ├── models/            # MongoDB schemas
│   ├── routes/            # API routes
│   ├── middleware/        # Auth & upload middleware
│   ├── config/            # DB connection
│   ├── uploads/           # Uploaded files (local)
│   └── server.js          # Entry point
└── frontend/
    ├── css/               # Stylesheets
    ├── js/                # JavaScript files
    └── *.html             # All pages
```

## 📄 License

MIT License — Free to use and modify.
