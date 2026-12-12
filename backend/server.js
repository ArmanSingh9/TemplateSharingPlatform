const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');
const path = require('path');
const connectDB = require('./config/db');

// Load env vars
dotenv.config();

// Connect to database
connectDB();

const app = express();

// ─── CORS ───────────────────────────────────────────────────────────────────
// Allow Netlify, Vercel, and local development
const allowedOrigins = [
    'http://localhost:5000',
    'http://localhost:3000',
    'http://127.0.0.1:5000',
];

// Add frontend URL from environment variable (set this in Render → FRONTEND_URL)
if (process.env.FRONTEND_URL) {
    allowedOrigins.push(process.env.FRONTEND_URL);
}

app.use(cors({
    origin: function (origin, callback) {
        // Allow requests with no origin (Postman, curl, mobile apps)
        if (!origin) return callback(null, true);

        // Allow Netlify, Vercel, and custom domains
        const isAllowed =
            origin.endsWith('.netlify.app') ||
            origin.endsWith('.vercel.app') ||
            allowedOrigins.includes(origin);

        if (isAllowed) return callback(null, true);

        console.warn('CORS blocked:', origin);
        callback(new Error(`CORS: origin ${origin} not allowed`));
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
}));

// ─── Middleware ──────────────────────────────────────────────────────────────
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

// ─── Static uploads (local dev only — on Render use Cloudinary) ─────────────
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ─── API Routes ──────────────────────────────────────────────────────────────
app.use('/api/auth',      require('./routes/authRoutes'));
app.use('/api/templates', require('./routes/templateRoutes'));
app.use('/api/designs',   require('./routes/designRoutes'));

// Health check — useful for Render uptime monitoring
app.get('/api', (req, res) => {
    res.json({
        status:  'ok',
        message: 'TemplateHub API is running',
        env:     process.env.NODE_ENV || 'development',
    });
});

// ─── Global Error Handler ────────────────────────────────────────────────────
app.use((err, req, res, next) => {
    console.error('Server Error:', err.message);
    const status = res.statusCode && res.statusCode !== 200 ? res.statusCode : 500;
    res.status(status).json({ message: err.message });
});

// ─── Start Server ────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`\n🚀 Server running on port ${PORT}`);
    console.log(`🔌 API at http://localhost:${PORT}/api`);
    console.log(`🌍 CORS allowed origins: ${allowedOrigins.join(', ')} + *.netlify.app\n`);
});
