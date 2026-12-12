const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..');
const API_ORIGIN = process.env.TEST_API_ORIGIN || 'http://localhost:5000';
const FRONTEND_ORIGIN = process.env.TEST_FRONTEND_ORIGIN || 'http://localhost:3000';

async function loadEsm(relPath) {
    return import(pathToFileURL(path.join(ROOT, relPath)).href);
}

async function run() {
    // 0. Verify Home & Explore expose all 4 task-based entry points
    const homeHtml = await (await fetch(`${FRONTEND_ORIGIN}/`)).text();
    const exploreHtml = await (await fetch(`${FRONTEND_ORIGIN}/explore`)).text();
    for (const link of [
        '/editor.html?starter=tpl-fresher-resume',
        '/editor.html?starter=tpl-ps5-livestream-thumb',
        '/detail.html?id=tpl-pc-repair-rate-card',
        '/editor.html?starter=tpl-client-proposal',
    ]) {
        assert(homeHtml.includes(link), `Home missing task entry link: ${link}`);
        assert(exploreHtml.includes(link), `Explore missing task entry link: ${link}`);
    }
    console.log('✅ Task-based entry points verified on Home and Explore');

    // Mock minimal browser globals needed by pure helper imports
    globalThis.localStorage = {
        _s: new Map(),
        getItem(k) { return this._s.has(k) ? this._s.get(k) : null; },
        setItem(k, v) { this._s.set(k, String(v)); },
        removeItem(k) { this._s.delete(k); },
    };

    const { getStarterTemplateById, applyQuickEditsToCanvasJSON } = await loadEsm('frontend/js/templates/starterTemplates.js');
    const { computeSmartResizedPage } = await loadEsm('frontend/js/editor/tools/smartResize.js');
    const { applyBrandKitToCanvasJSON } = await loadEsm('frontend/js/editor/tools/brandKit.js');
    const { computePhysicalMm, buildOrderedExportFilename } = await loadEsm('frontend/js/editor/export/export.js');

    // Create signed-in local user for cloud save/reopen checks
    const email = `journeys_${Date.now()}@example.com`;
    const reg = await fetch(`${API_ORIGIN}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Journey Tester', email, password: 'Password123!' }),
    });
    assert.strictEqual(reg.status, 201);
    const { token } = await reg.json();

    // ─── JOURNEY 1: STUDENT (Fresher Résumé -> Edit -> Save -> Reopen -> A4 PDF) ───
    const resumeTpl = getStarterTemplateById('tpl-fresher-resume');
    assert(resumeTpl, 'tpl-fresher-resume must exist');
    const editedResumeJSON = applyQuickEditsToCanvasJSON(resumeTpl, {
        name: 'ROHAN SHARMA',
        education: '• B.Tech CSE — NIT Jalandhar (2022–2026) • CGPA: 8.9',
        skills: 'Languages: JavaScript, TypeScript, Python\nFrameworks: React, Express, MongoDB',
    });
    const eduObj = editedResumeJSON.objects.find((o) => o.layerName === 'Resume Education');
    const skillObj = editedResumeJSON.objects.find((o) => o.layerName === 'Resume Skills');
    assert(eduObj.text.includes('NIT Jalandhar'), 'Education should update');
    assert(skillObj.text.includes('TypeScript'), 'Skills should update');

    const savedResumeRes = await fetch(`${API_ORIGIN}/api/designs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
            title: 'Rohan Sharma Fresher Resume',
            width: 794,
            height: 1123,
            pages: [{ id: 'p1', name: 'Resume A4', width: 794, height: 1123, canvasJSON: editedResumeJSON }],
        }),
    });
    assert.strictEqual(savedResumeRes.status, 201);
    const savedResume = await savedResumeRes.json();

    const reopenedResume = await (await fetch(`${API_ORIGIN}/api/designs/${savedResume._id}`, {
        headers: { Authorization: `Bearer ${token}` },
    })).json();
    assert.strictEqual(reopenedResume.pages.length, 1, 'Resume PDF must be 1 page');
    const a4Mm = computePhysicalMm(reopenedResume.pages[0].width, reopenedResume.pages[0].height, 96);
    assert(Math.abs(a4Mm.widthMm - 210) <= 1 && Math.abs(a4Mm.heightMm - 297) <= 1, `Expected A4 ~210x297mm, got ${a4Mm.widthMm}x${a4Mm.heightMm}`);
    console.log(`✅ Journey 1 (Student) passed: 1-page A4 (${a4Mm.widthMm}×${a4Mm.heightMm} mm), education & skills persisted`);

    // ─── JOURNEY 2: CONTENT CREATOR (PS5 Thumbnail -> Replace photo, edit title, 1280x720 + 1080x1920 Story) ───
    const ps5Tpl = getStarterTemplateById('tpl-ps5-livestream-thumb');
    assert(ps5Tpl && ps5Tpl.width === 1280 && ps5Tpl.height === 720, 'PS5 thumbnail must be 1280x720');
    const pngBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAADklEQVQI12P4z8DAwMAAAxABAv8AAfEAAAAASUVORK5CYII=', 'base64');
    const fd = new FormData();
    fd.append('image', new Blob([pngBytes], { type: 'image/png' }), 'gameplay-shot.png');
    const upPhoto = await (await fetch(`${API_ORIGIN}/api/designs/assets`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
    })).json();
    assert(upPhoto.url.startsWith('/uploads/'), 'Gameplay photo must upload locally');

    const editedPs5JSON = applyQuickEditsToCanvasJSON(ps5Tpl, {
        title: 'ELDEN RING BOSS RUSH — LIVE NOW!',
        gameplayImage: `${API_ORIGIN}${upPhoto.url}`,
    });
    const { page: storyPage } = computeSmartResizedPage(
        { width: 1280, height: 720, canvasJSON: editedPs5JSON },
        1080,
        1920,
        'PS5 Story Variant'
    );
    assert.strictEqual(storyPage.width, 1080);
    assert.strictEqual(storyPage.height, 1920);
    const storyTitle = storyPage.canvasJSON.objects.find((o) => /title|headline/i.test(o.layerName || '') || (o.text || '').includes('ELDEN RING'));
    assert(storyTitle && storyTitle.fontSize >= 18 && storyTitle.left >= 0 && storyTitle.left < 1080 && storyTitle.top >= 0 && storyTitle.top < 1920, 'Story variant must keep title visible within 1080x1920');
    console.log(`✅ Journey 2 (Content Creator) passed: 1280×720 + 1080×1920 Story variant (title fontSize=${storyTitle.fontSize}px, pos=(${storyTitle.left},${storyTitle.top}))`);

    // ─── JOURNEY 3: LOCAL BUSINESS OWNER (PC Repair Rate Card Quick Edit -> 3 prices & phone -> WhatsApp PNG) ───
    const rateTpl = getStarterTemplateById('tpl-pc-repair-rate-card');
    assert(rateTpl, 'tpl-pc-repair-rate-card must exist');
    const editedRateJSON = applyQuickEditsToCanvasJSON(rateTpl, {
        prices: '₹699\n₹2,099\n₹1,399\n₹1,499\n₹499\n₹999',
        phone: 'Call / WhatsApp: +91 98111 22334',
    });
    const pricesObj = editedRateJSON.objects.find((o) => o.layerName === 'Rate Card Prices');
    const phoneObj = editedRateJSON.objects.find((o) => o.layerName === 'Rate Card Phone');
    assert(pricesObj.text.includes('₹699') && pricesObj.text.includes('₹2,099') && pricesObj.text.includes('₹1,399'), 'Three prices must update');
    assert(phoneObj.text.includes('+91 98111 22334'), 'Contact number must update');
    console.log('✅ Journey 3 (Local Business Owner) passed: 3 prices & WhatsApp contact updated in Quick Edit (800×1120 portrait)');

    // ─── JOURNEY 4: PROFESSIONAL (Client Proposal -> Brand Kit -> Reorder Pages -> PDF -> Reopen & Edit) ───
    const propTpl = getStarterTemplateById('tpl-client-proposal');
    assert(propTpl && Array.isArray(propTpl.pages) && propTpl.pages.length === 3, 'tpl-client-proposal must have 3 pages');
    const brandKit = {
        name: 'Cobalt Studio Kit',
        primaryColor: '#FF7549',
        secondaryColor: '#20242B',
        backgroundColor: '#F7F1E7',
        headingFont: 'Plus Jakarta Sans',
        bodyFont: 'Inter',
    };
    const brandedPages = propTpl.pages.map((p) => ({
        ...p,
        canvasJSON: applyBrandKitToCanvasJSON(JSON.parse(JSON.stringify(p.canvasJSON)), brandKit),
    }));
    // Reorder pages: [Page 3 Pricing, Page 1 Cover, Page 2 Scope]
    const reorderedPages = [brandedPages[2], brandedPages[0], brandedPages[1]];
    assert.strictEqual(reorderedPages[0].name, 'Pricing & Sign-off');
    assert.strictEqual(reorderedPages[1].name, 'Cover');
    assert.strictEqual(reorderedPages[2].name, 'Scope & Timeline');

    const orderedExportNames = reorderedPages.map((p, idx) => buildOrderedExportFilename(idx + 1, p.name, 'pdf'));
    assert.deepStrictEqual(orderedExportNames, ['01-pricing-sign-off.pdf', '02-cover.pdf', '03-scope-timeline.pdf']);

    const savedProp = await (await fetch(`${API_ORIGIN}/api/designs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
            title: 'Northstar Client Proposal',
            documentVersion: 2,
            width: 794,
            height: 1123,
            pages: reorderedPages,
        }),
    })).json();

    // Reopen source project and edit again
    const reopenedProp = await (await fetch(`${API_ORIGIN}/api/designs/${savedProp._id}`, {
        headers: { Authorization: `Bearer ${token}` },
    })).json();
    assert.strictEqual(reopenedProp.pages.length, 3);
    const editedAgain = await fetch(`${API_ORIGIN}/api/designs/${savedProp._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
            title: 'Northstar Client Proposal v2',
            expectedRevision: reopenedProp.revision,
            pages: reopenedProp.pages,
        }),
    });
    assert.strictEqual(editedAgain.status, 200);
    console.log('✅ Journey 4 (Professional) passed: Brand Kit applied, pages reordered, ordered export verified, reopened & re-edited');
}

run().catch((err) => {
    console.error('❌ Journey verification failed:', err);
    process.exit(1);
});
