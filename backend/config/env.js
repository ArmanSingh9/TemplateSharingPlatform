const path = require('path');
const dotenv = require('dotenv');

// Load backend/.env if present (never override explicit process env vars)
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const nodeEnv = (process.env.NODE_ENV || 'development').trim().toLowerCase();
const isProd = nodeEnv === 'production';
const isTest = nodeEnv === 'test';
const isDev = !isProd && !isTest;

const LOCAL_MONGO_HOSTS = new Set(['localhost', '127.0.0.1', '::1', 'mongo', 'mongodb']);
const KNOWN_PROD_DB_PATTERNS = [
    /mongodb\.net/i,
    /atlas/i,
    /onrender\.com/i,
    /mlab\.com/i,
    /documentdb/i,
    /cosmos\.azure\.com/i,
];

function extractMongoHosts(uri) {
    if (!uri || typeof uri !== 'string') return [];
    const stripped = uri.replace(/^mongodb(\+srv)?:\/\//i, '');
    const withoutAuth = stripped.includes('@') ? stripped.split('@').slice(1).join('@') : stripped;
    const authority = withoutAuth.split('/')[0].split('?')[0];
    return authority
        .split(',')
        .map((part) => part.trim().replace(/^\[|\]$/g, '').split(':')[0].toLowerCase())
        .filter(Boolean);
}

function assertSafeLocalDatabase(uri, currentEnv = nodeEnv) {
    if (currentEnv === 'production') return;

    if (!uri || typeof uri !== 'string') {
        throw new Error('MONGO_URI is required.');
    }

    if (/^mongodb\+srv:\/\//i.test(uri)) {
        throw new Error(
            `Refusing to connect to SRV/hosted MongoDB URI in "${currentEnv}" mode. Use a local mongodb://127.0.0.1:27017/... database instead.`
        );
    }

    for (const pattern of KNOWN_PROD_DB_PATTERNS) {
        if (pattern.test(uri)) {
            throw new Error(
                `Refusing to connect to known production/hosted database pattern (${pattern}) in "${currentEnv}" mode.`
            );
        }
    }

    const hosts = extractMongoHosts(uri);
    const nonLocalHosts = hosts.filter((h) => !LOCAL_MONGO_HOSTS.has(h));
    if (nonLocalHosts.length > 0) {
        throw new Error(
            `Refusing to connect to non-local MongoDB host(s) [${nonLocalHosts.join(', ')}] in "${currentEnv}" mode.`
        );
    }
}

const defaultMongoUri = isTest
    ? 'mongodb://127.0.0.1:27017/templatehub_test'
    : 'mongodb://127.0.0.1:27017/templatehub_local';

const mongoUri = (process.env.MONGO_URI || '').trim() || defaultMongoUri;
assertSafeLocalDatabase(mongoUri, nodeEnv);

const jwtSecret =
    (process.env.JWT_SECRET || '').trim() ||
    (isProd ? '' : 'local-dev-only-jwt-secret-change-in-production');

if (!jwtSecret) {
    throw new Error('JWT_SECRET must be configured in production.');
}

const extraCorsOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').trim().replace(/\/+$/, '');
const port = Number(process.env.PORT) || 5000;
const googleClientId = (process.env.GOOGLE_CLIENT_ID || '').trim();

const cloudinary = {
    cloudName: (process.env.CLOUDINARY_CLOUD_NAME || '').trim(),
    apiKey: (process.env.CLOUDINARY_API_KEY || '').trim(),
    apiSecret: (process.env.CLOUDINARY_API_SECRET || '').trim(),
};

const smtp = {
    host: (process.env.SMTP_HOST || '').trim(),
    port: Number(process.env.SMTP_PORT) || 587,
    user: (process.env.SMTP_USER || '').trim(),
    pass: (process.env.SMTP_PASS || '').trim(),
    from: (process.env.EMAIL_FROM || 'no-reply@templatehub.local').trim(),
};

const env = {
    nodeEnv,
    isProd,
    isDev,
    isTest,
    port,
    mongoUri,
    jwtSecret,
    frontendUrl,
    extraCorsOrigins,
    googleClientId,
    cloudinary,
    smtp,
};

function getPublicRuntimeConfig() {
    const useCloudinary = Boolean(cloudinary.cloudName && cloudinary.apiKey && cloudinary.apiSecret);
    const useSmtp = Boolean(smtp.host && smtp.user && smtp.pass);
    return {
        env: nodeEnv,
        googleLoginEnabled: Boolean(googleClientId),
        googleClientId: googleClientId || null,
        storageProvider: useCloudinary ? 'cloudinary' : 'local',
        emailProvider: useSmtp ? 'smtp' : 'local-preview',
    };
}

module.exports = {
    env,
    assertSafeLocalDatabase,
    getPublicRuntimeConfig,
};
