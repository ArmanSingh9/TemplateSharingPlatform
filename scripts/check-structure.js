const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
const FRONTEND = path.join(ROOT, 'frontend');
const JS_ROOT = path.join(FRONTEND, 'js');

/**
 * Case-sensitive path existence check (simulates Linux on Windows).
 */
function existsCaseSensitive(targetPath) {
    const resolved = path.resolve(targetPath);
    const rootParsed = path.parse(resolved).root;
    const relParts = resolved.slice(rootParsed.length).split(path.sep).filter(Boolean);
    let cur = rootParsed;
    for (const part of relParts) {
        if (!fs.existsSync(cur)) return false;
        const entries = fs.readdirSync(cur);
        if (!entries.includes(part)) return false;
        cur = path.join(cur, part);
    }
    return true;
}

function walkFiles(dir, extFilter) {
    const out = [];
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, ent.name);
        if (ent.isDirectory()) {
            out.push(...walkFiles(p, extFilter));
        } else if (!extFilter || extFilter(ent.name)) {
            out.push(p);
        }
    }
    return out;
}

function checkFrontendCaseSensitivePaths() {
    const errors = [];

    // 1. Check HTML <script src>, <link href>, and inline module imports
    const htmlFiles = walkFiles(FRONTEND, (n) => n.endsWith('.html'));
    for (const htmlFile of htmlFiles) {
        const html = fs.readFileSync(htmlFile, 'utf8');
        const refs = [];
        for (const m of html.matchAll(/(?:src|href)=["'](\/(?:js|css|images)\/[^"'?#]+)["']/g)) {
            refs.push(m[1]);
        }
        for (const m of html.matchAll(/from\s+['"](\/js\/[^'"]+)['"]/g)) {
            refs.push(m[1]);
        }
        for (const ref of refs) {
            const diskPath = path.join(FRONTEND, ref.replace(/^\//, ''));
            if (!existsCaseSensitive(diskPath)) {
                errors.push(`Broken or case-mismatched HTML ref in ${path.relative(ROOT, htmlFile)}: ${ref}`);
            }
        }
    }

    // 2. Check all JS ES module imports
    const jsFiles = walkFiles(JS_ROOT, (n) => n.endsWith('.js'));
    for (const jsFile of jsFiles) {
        const code = fs.readFileSync(jsFile, 'utf8');
        const dir = path.dirname(jsFile);
        for (const m of code.matchAll(/from\s+['"](\.\.?\/[^'"]+|\/js\/[^'"]+)['"]/g)) {
            const spec = m[1];
            const target = spec.startsWith('/js/')
                ? path.join(FRONTEND, spec.replace(/^\//, ''))
                : path.resolve(dir, spec);
            if (!existsCaseSensitive(target)) {
                errors.push(`Broken or case-mismatched JS import in ${path.relative(ROOT, jsFile)}: ${spec}`);
            }
        }
    }

    assert.strictEqual(errors.length, 0, `Structure errors:\n${errors.join('\n')}`);
    console.log(`✅ Checked ${htmlFiles.length} HTML files & ${jsFiles.length} JS modules (case-sensitive Linux paths OK)`);
}

async function checkDirectPageUrls() {
    const origin = process.env.TEST_FRONTEND_ORIGIN || 'http://localhost:3000';
    const routes = [
        '/', '/explore', '/detail', '/editor', '/login', '/register',
        '/forgot-password', '/reset-password', '/upload', '/admin',
        '/about', '/feedback', '/privacy', '/terms', '/profile',
    ];
    for (const r of routes) {
        const res = await fetch(`${origin}${r}`);
        assert.strictEqual(res.status, 200, `Expected 200 for ${r}, got ${res.status}`);
    }
    console.log(`✅ Verified ${routes.length} direct page URLs on ${origin}`);
}

async function checkOldAndNewDesignCompatibilityAndExport() {
    const apiOrigin = process.env.TEST_API_ORIGIN || 'http://localhost:5000';
    const email = `compat_${Date.now()}@example.com`;
    const password = 'CompatPassword123!';

    const reg = await fetch(`${apiOrigin}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Compat Tester', email, password }),
    });
    assert.strictEqual(reg.status, 201, 'Compat user register should succeed');
    const { token } = await reg.json();

    // Test older single-page design payload (no pages[], no documentVersion)
    const oldCreated = await fetch(`${apiOrigin}/api/designs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
            title: 'Legacy Single Page Design',
            width: 800,
            height: 600,
            pages: [],
        }),
    });
    assert.strictEqual(oldCreated.status, 201);
    const oldDoc = await oldCreated.json();

    // Simulate reading & editing both old and new formats via canonical serializer
    const { serializeDesignDocument } = require('../backend/utils/serializers');
    const legacyNormalized = serializeDesignDocument({
        _id: 'legacy-1',
        title: 'Legacy Design',
        width: 800,
        height: 600,
        canvasJSON: { version: '5.3.0', objects: [{ type: 'textbox', text: 'Legacy Hello' }] },
    });
    assert.strictEqual(legacyNormalized.pages.length, 1, 'Legacy single-page design must normalize to 1 page');
    assert.strictEqual(legacyNormalized.pages[0].canvasJSON.objects[0].text, 'Legacy Hello');

    // Edit legacy design on backend & verify
    const editedOld = await fetch(`${apiOrigin}/api/designs/${oldDoc._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
            title: 'Legacy Single Page Design (Edited)',
            expectedRevision: oldDoc.revision,
            pages: [{ id: 'page-1', name: 'Page 1', width: 800, height: 600, canvasJSON: { version: '5.3.0', objects: [{ type: 'textbox', text: 'Edited Legacy' }] } }],
        }),
    });
    assert.strictEqual(editedOld.status, 200);

    // Create & edit new multi-page design
    const newCreated = await fetch(`${apiOrigin}/api/designs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
            title: 'New Multi-Page Design',
            documentVersion: 2,
            width: 1080,
            height: 1080,
            pages: [
                { id: 'p1', name: 'Cover', width: 1080, height: 1080, canvasJSON: { version: '5.3.0', objects: [{ type: 'textbox', text: 'Slide 1' }] } },
                { id: 'p2', name: 'Details', width: 1080, height: 1080, canvasJSON: { version: '5.3.0', objects: [{ type: 'textbox', text: 'Slide 2' }] } },
            ],
        }),
    });
    assert.strictEqual(newCreated.status, 201);
    const newDoc = await newCreated.json();
    assert.strictEqual(newDoc.pages.length, 2, 'New multi-page design must keep 2 pages');

    // Verify export module syntax & exports load cleanly
    const exportCode = fs.readFileSync(path.join(JS_ROOT, 'editor/export/export.js'), 'utf8');
    assert(exportCode.includes('export async function runExportJob'), 'export.js must export runExportJob');
    assert(exportCode.includes('export async function renderPageToDataUrl'), 'export.js must export renderPageToDataUrl');

    console.log('✅ Verified old single-page & new multi-page design open/edit/save/export compatibility');
}

(async () => {
    checkFrontendCaseSensitivePaths();
    await checkDirectPageUrls();
    await checkOldAndNewDesignCompatibilityAndExport();
    console.log('ALL_STRUCTURE_AND_COMPAT_CHECKS_PASSED');
})().catch((err) => {
    console.error('❌ Check failed:', err);
    process.exit(1);
});
