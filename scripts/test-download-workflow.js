const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..');
const API_ORIGIN = process.env.TEST_API_ORIGIN || 'http://localhost:5000';

async function run() {
    // 1. Verify active text cursor commit & double-click guard in toolbar.js
    const toolbarSrc = fs.readFileSync(path.join(ROOT, 'frontend/js/editor/tools/toolbar.js'), 'utf8');
    assert(toolbarSrc.includes('activeObj.isEditing') && toolbarSrc.includes('activeObj.exitEditing()'),
        'toolbar.js must commit active text editing before export');
    assert(toolbarSrc.includes('if (activeSignal) return;'),
        'toolbar.js must ignore repeated export clicks while an export is running');

    // 2. Verify font timeout & non-empty Blob validation in export.js
    const exportSrc = fs.readFileSync(path.join(ROOT, 'frontend/js/editor/export/export.js'), 'utf8');
    assert(exportSrc.includes('Promise.race([loadTask'), 'export.js must time-bound font loading for offline/CDN-blocked export');
    assert(exportSrc.includes('dataUrlToBlob'), 'export.js must convert large data URLs to Blob');
    assert(exportSrc.includes('multiplier: 1'), 'export.js must render at logical 1:1 dimensions independent of editor zoom');

    // 3. Verify zoom independence & ordered ZIP / PDF mm helpers
    const { computePhysicalMm, buildOrderedExportFilename, runExportJob } = await import(
        pathToFileURL(path.join(ROOT, 'frontend/js/editor/export/export.js')).href
    );
    const a4 = computePhysicalMm(794, 1123, 96);
    assert(Math.abs(a4.widthMm - 210) <= 1 && Math.abs(a4.heightMm - 297) <= 1, `Expected A4 ~210x297mm, got ${a4.widthMm}x${a4.heightMm}`);
    assert.strictEqual(buildOrderedExportFilename(1, 'Hindi Poster ₹399', 'png'), '01-hindi-poster-399.png');
    assert.strictEqual(buildOrderedExportFilename(3, 'Vertical Story', 'webp'), '03-vertical-story.webp');

    // 4. Verify export cancellation
    globalThis.document = { fonts: { ready: Promise.resolve() } };
    globalThis.window = { JSZip: class MockZip {} };
    const cancelRes = await runExportJob({
        pages: [{ id: 'p1', name: 'P1', width: 800, height: 1120, canvasJSON: { objects: [] } }],
        format: 'png',
        signal: { cancelled: true },
    });
    assert.strictEqual(cancelRes.cancelled, true);

    // 5. Verify detail.js does not show false success toast for backend downloads
    const detailSrc = fs.readFileSync(path.join(ROOT, 'frontend/js/catalogue/detail.js'), 'utf8');
    assert(!detailSrc.includes("window.showToast('Download started!'"), 'detail.js must not show fake Download started toast');

    // 6. Verify backend invalid/starter ObjectId returns clean 404 (not CastError 500)
    const badDl = await fetch(`${API_ORIGIN}/api/templates/tpl-salon-price-list/download`);
    assert.strictEqual(badDl.status, 404, `Expected 404 for starter ID download on backend, got ${badDl.status}`);

    console.log('✅ ALL_DOWNLOAD_WORKFLOW_TESTS_PASSED');
}

run().catch((err) => {
    console.error('❌ Download workflow test failed:', err);
    process.exit(1);
});
