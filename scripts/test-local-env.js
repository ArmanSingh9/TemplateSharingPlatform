const assert = require('assert');
const fs = require('fs');
const path = require('path');

const API_ORIGIN = process.env.TEST_API_ORIGIN || 'http://localhost:5000';
const FRONTEND_ORIGIN = process.env.TEST_FRONTEND_ORIGIN || 'http://localhost:3000';
const API_URL = `${API_ORIGIN}/api`;

async function requestJson(url, options = {}) {
    const res = await fetch(url, options);
    const text = await res.text();
    let data = null;
    try {
        data = text ? JSON.parse(text) : null;
    } catch {
        data = text;
    }
    return { status: res.status, ok: res.ok, data };
}

async function runPhase1() {
    console.log('1. Checking /api/config...');
    const cfg = await requestJson(`${API_URL}/config`);
    assert.strictEqual(cfg.status, 200, 'GET /api/config should return 200');
    assert.strictEqual(cfg.data.googleLoginEnabled, false, 'Google login should be disabled by default');
    assert.strictEqual(cfg.data.storageProvider, 'local', 'Storage should default to local');
    assert.strictEqual(cfg.data.emailProvider, 'local-preview', 'Email should default to local-preview');

    console.log('2. Checking frontend pages served on localhost:3000...');
    const loginHtml = await (await fetch(`${FRONTEND_ORIGIN}/login.html`)).text();
    assert(!loginHtml.includes('accounts.google.com/gsi/client'), 'login.html must not hardcode Google GSI script');
    assert(!loginHtml.includes('4251349550-'), 'login.html must not hardcode Google Client ID');

    const footerHtml = await (await fetch(`${FRONTEND_ORIGIN}/footer.html`)).text();
    assert(footerHtml.includes('window.TemplateHubConfig'), 'footer.html should use centralized config');

    console.log('3. Checking Google OAuth gate on backend...');
    const gRes = await requestJson(`${API_URL}/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential: 'fake-token' }),
    });
    assert.strictEqual(gRes.status, 503, 'POST /api/auth/google should return 503 when unconfigured');

    const email = `localtest_${Date.now()}@example.com`;
    const password = 'TestPassword123!';
    console.log(`4. Registering test user (${email})...`);
    const reg = await requestJson(`${API_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Local Test User', email, password }),
    });
    assert.strictEqual(reg.status, 201, `Register failed: ${JSON.stringify(reg.data)}`);
    assert(reg.data.token, 'Register should return JWT token');

    console.log('5. Logging in...');
    const login = await requestJson(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
    });
    assert.strictEqual(login.status, 200, 'Login should succeed');
    const token = login.data.token;

    console.log('6. Testing local password reset email preview...');
    const forgot = await requestJson(`${API_URL}/auth/forgotpassword`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
    });
    assert.strictEqual(forgot.status, 200, 'Forgot password should succeed');
    assert(forgot.data.previewUrl && forgot.data.previewUrl.startsWith(`${API_ORIGIN}/api/auth/email-preview/`), 'Should return local email preview URL');
    const previewHtml = await (await fetch(forgot.data.previewUrl)).text();
    assert(previewHtml.includes('reset-password.html?token='), 'Email preview HTML should include reset link');

    console.log('7. Uploading photo to local disk adapter...');
    const pngBytes = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAADklEQVQI12P4z8DAwMAAAxABAv8AAfEAAAAASUVORK5CYII=',
        'base64'
    );
    const fd = new FormData();
    fd.append('image', new Blob([pngBytes], { type: 'image/png' }), 'test-photo.png');
    const uploadRes = await fetch(`${API_URL}/designs/assets`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
    });
    assert.strictEqual(uploadRes.status, 201, 'Asset upload should return 201');
    const uploadData = await uploadRes.json();
    assert(uploadData.url.startsWith('/uploads/'), `Expected local /uploads/ path, got ${uploadData.url}`);

    const uploadedAssetFetch = await fetch(`${API_ORIGIN}${uploadData.url}`);
    assert.strictEqual(uploadedAssetFetch.status, 200, 'Uploaded asset should be served from local backend');

    console.log('8. Creating and editing design...');
    const created = await requestJson(`${API_URL}/designs`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
            title: 'Local Test Poster',
            width: 1080,
            height: 1080,
            pages: [{ id: 'page-1', name: 'Page 1', width: 1080, height: 1080, canvasJSON: { version: '5.3.0', objects: [{ type: 'textbox', text: 'Initial' }] } }],
            assets: [{ url: uploadData.url, name: 'test-photo.png' }],
        }),
    });
    assert.strictEqual(created.status, 201, 'Create design should return 201');
    const designId = created.data._id;

    const updated = await requestJson(`${API_URL}/designs/${designId}`, {
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
            title: 'Local Test Poster (Edited)',
            expectedRevision: created.data.revision,
            pages: [{ id: 'page-1', name: 'Page 1', width: 1080, height: 1080, canvasJSON: { version: '5.3.0', objects: [{ type: 'textbox', text: 'Edited Value' }] } }],
        }),
    });
    assert.strictEqual(updated.status, 200, 'Update design should return 200');

    const stateFile = path.join(__dirname, '.last-test-state.json');
    fs.writeFileSync(stateFile, JSON.stringify({ token, designId, assetUrl: uploadData.url, email }, null, 2));
    console.log('PHASE_1_PASSED', JSON.stringify({ designId, assetUrl: uploadData.url }));
}

async function runPhase2VerifyAfterRestart() {
    const stateFile = path.join(__dirname, '.last-test-state.json');
    assert(fs.existsSync(stateFile), 'Missing .last-test-state.json from phase 1');
    const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));

    console.log('Verifying saved design & uploaded photo after server restart...');
    const fetched = await requestJson(`${API_URL}/designs/${state.designId}`, {
        headers: { Authorization: `Bearer ${state.token}` },
    });
    assert.strictEqual(fetched.status, 200, 'Should fetch saved design after restart');
    assert.strictEqual(fetched.data.title, 'Local Test Poster (Edited)', 'Edited title should persist');
    assert.strictEqual(fetched.data.pages[0].canvasJSON.objects[0].text, 'Edited Value', 'Edited text should persist');

    const assetFetch = await fetch(`${API_ORIGIN}${state.assetUrl}`);
    assert.strictEqual(assetFetch.status, 200, 'Uploaded photo should still be served after restart');

    fs.unlinkSync(stateFile);
    console.log('PHASE_2_RESTART_PERSISTENCE_PASSED');
}

const mode = process.argv[2] || 'phase1';
if (mode === 'phase2') {
    runPhase2VerifyAfterRestart().catch((err) => {
        console.error('TEST_FAILED:', err);
        process.exit(1);
    });
} else {
    runPhase1().catch((err) => {
        console.error('TEST_FAILED:', err);
        process.exit(1);
    });
}
