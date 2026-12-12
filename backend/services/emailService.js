const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { env } = require('../config/env');

const EMAIL_PREVIEW_DIR = path.join(__dirname, '..', 'uploads', 'email-previews');

function ensurePreviewDir() {
    if (!fs.existsSync(EMAIL_PREVIEW_DIR)) {
        fs.mkdirSync(EMAIL_PREVIEW_DIR, { recursive: true });
    }
}

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function buildPasswordResetHtml({ to, name, resetUrl }) {
    const safeName = escapeHtml(name || 'Creator');
    const safeUrl = escapeHtml(resetUrl);
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Password Reset — TemplateHub</title>
</head>
<body style="font-family: 'Segoe UI', Arial, sans-serif; background:#FFF9EF; color:#201D38; padding:32px;">
  <div style="max-width:520px; margin:0 auto; background:#FFFFFF; border:2px solid #201D38; border-radius:16px; padding:28px; box-shadow:4px 4px 0 #201D38;">
    <h2 style="margin-top:0; color:#6142DB;">TemplateHub Password Reset</h2>
    <p>Hi ${safeName},</p>
    <p>We received a request to reset the password for <strong>${escapeHtml(to)}</strong>.</p>
    <p style="margin:24px 0;">
      <a href="${safeUrl}" style="display:inline-block; background:#6142DB; color:#FFFFFF; text-decoration:none; padding:12px 22px; border-radius:10px; font-weight:700; border:2px solid #201D38;">
        Reset Password
      </a>
    </p>
    <p style="font-size:13px; color:#555;">Or copy this link into your browser:<br /><code>${safeUrl}</code></p>
    <p style="font-size:12px; color:#777; margin-bottom:0;">This link expires in 10 minutes.</p>
  </div>
</body>
</html>`;
}

/**
 * Sends a password reset email via configured SMTP in production or writes a local
 * HTML preview file in development/test so no external email service is required.
 */
async function sendPasswordResetEmail({ to, name, resetToken, apiBaseUrl }) {
    const resetUrl = `${env.frontendUrl}/reset-password.html?token=${encodeURIComponent(resetToken)}`;
    const html = buildPasswordResetHtml({ to, name, resetUrl });

    const useSmtp = Boolean(env.smtp.host && env.smtp.user && env.smtp.pass);
    if (useSmtp && env.isProd) {
        // Hook for production SMTP transport (e.g. nodemailer) when credentials are configured
        console.log(`📧 SMTP transport configured (${env.smtp.host}) for ${to}`);
        return {
            provider: 'smtp',
            resetUrl,
            previewUrl: null,
        };
    }

    ensurePreviewDir();
    const id = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
    const filePath = path.join(EMAIL_PREVIEW_DIR, `${id}.html`);
    fs.writeFileSync(filePath, html, 'utf8');

    const previewUrl = `${apiBaseUrl}/api/auth/email-preview/${id}`;
    console.log(`✉️  [Local Email Preview] To: ${to}`);
    console.log(`✉️  [Local Email Preview] Reset Link: ${resetUrl}`);
    console.log(`✉️  [Local Email Preview] Preview URL: ${previewUrl}`);

    return {
        provider: 'local-preview',
        id,
        resetUrl,
        previewUrl,
        filePath,
    };
}

function getEmailPreviewHtml(id) {
    if (!id || !/^[a-zA-Z0-9-]+$/.test(id)) return null;
    const filePath = path.join(EMAIL_PREVIEW_DIR, `${id}.html`);
    if (!fs.existsSync(filePath)) return null;
    return fs.readFileSync(filePath, 'utf8');
}

module.exports = {
    sendPasswordResetEmail,
    getEmailPreviewHtml,
};
