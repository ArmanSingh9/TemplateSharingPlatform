const express = require('express');
const cors = require('cors');
const path = require('path');
const { env, getPublicRuntimeConfig } = require('./config/env');
const connectDB = require('./config/db');

// Connect to database
connectDB();

const app = express();

// ─── CORS ───────────────────────────────────────────────────────────────────
const allowedOrigins = Array.from(new Set([
    'http://localhost:5000',
    'http://localhost:3000',
    'http://127.0.0.1:5000',
    'http://127.0.0.1:3000',
    env.frontendUrl,
    ...env.extraCorsOrigins,
].filter(Boolean)));

app.use(cors({
    origin: function (origin, callback) {
        // Allow requests with no origin (Postman, curl, mobile apps)
        if (!origin) return callback(null, true);

        const isProdHostedOrigin = env.isProd && (
            origin.endsWith('.netlify.app') ||
            origin.endsWith('.vercel.app')
        );
        const isAllowed = isProdHostedOrigin || allowedOrigins.includes(origin);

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

// Health check & public runtime config (no secrets)
app.get('/api', (req, res) => {
    res.json({
        status:  'ok',
        message: 'TemplateHub API is running',
        env:     env.nodeEnv,
    });
});

app.get('/api/config', (req, res) => {
    res.json(getPublicRuntimeConfig());
});

// ─── Global Error Handler ────────────────────────────────────────────────────
app.use((err, req, res, next) => {
    console.error('Server Error:', err.message);
    const status = res.statusCode && res.statusCode !== 200 ? res.statusCode : 500;
    res.status(status).json({ message: err.message });
});

// ─── Start Server ────────────────────────────────────────────────────────────
const PORT = env.port;
app.listen(PORT, () => {
    console.log(`\n🚀 Server running on port ${PORT} (${env.nodeEnv})`);
    console.log(`🔌 API at http://localhost:${PORT}/api`);
    console.log(`🌍 CORS allowed origins: ${allowedOrigins.join(', ')}\n`);
});
