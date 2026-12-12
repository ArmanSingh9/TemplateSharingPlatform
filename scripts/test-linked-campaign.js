const assert = require('assert');
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..');
const API_ORIGIN = process.env.TEST_API_ORIGIN || 'http://localhost:5000';

async function loadEsm(relPath) {
    return import(pathToFileURL(path.join(ROOT, relPath)).href);
}

async function run() {
    globalThis.localStorage = {
        _s: new Map(),
        getItem(k) { return this._s.has(k) ? this._s.get(k) : null; },
        setItem(k, v) { this._s.set(k, String(v)); },
        removeItem(k) { this._s.delete(k); },
    };

    const { getStarterTemplateById } = await loadEsm('frontend/js/templates/starterTemplates.js');
    const {
        CAMPAIGN_FORMAT_VERSION,
        createCampaignFromPage,
        previewCampaignUpdate,
        applyCampaignFieldUpdate,
        setVariantFieldOverride,
        undoCampaignUpdate,
        savePendingCampaignTx,
        getPendingCampaignTx,
        clearPendingCampaignTx,
    } = await loadEsm('frontend/js/editor/tools/campaignSync.js');
    const { buildOrderedExportFilename } = await loadEsm('frontend/js/editor/export/export.js');

    // 1. Create 3-format campaign (Poster 800x1120, Square 1080x1080, Vertical Story 1080x1920)
    const posterTpl = getStarterTemplateById('tpl-pc-repair-poster');
    assert(posterTpl, 'tpl-pc-repair-poster must exist');
    const sourcePage = {
        id: 'poster-page-1',
        name: 'Poster',
        width: posterTpl.width,
        height: posterTpl.height,
        canvasJSON: JSON.parse(JSON.stringify(posterTpl.canvasJSON)),
    };
    // Ensure a price object with ₹499 exists for the test
    const priceLayer = sourcePage.canvasJSON.objects.find((o) => /price|₹/i.test(`${o.layerName || ''} ${o.text || ''}`));
    if (priceLayer) priceLayer.text = '₹499';

    let { campaign, pages } = createCampaignFromPage(sourcePage, 'Shop ₹499 Offer');
    assert.strictEqual(campaign.formatVersion, CAMPAIGN_FORMAT_VERSION);
    assert.strictEqual(pages.length, 3);
    assert.deepStrictEqual(
        pages.map((p) => `${p.width}x${p.height}`),
        [`${posterTpl.width}x${posterTpl.height}`, '1080x1080', '1080x1920']
    );

    // Record layout/text-size differences across formats
    const posterPriceObj = pages[0].canvasJSON.objects.find((o) => o.campaignField === 'price');
    const storyPriceObj = pages[2].canvasJSON.objects.find((o) => o.campaignField === 'price');
    assert(posterPriceObj && storyPriceObj, 'Price field must be linked on Poster and Story');
    const posterFontBefore = posterPriceObj.fontSize;
    const storyFontBefore = storyPriceObj.fontSize;
    const storyLeftBefore = storyPriceObj.left;

    // 2. Override Story headline (unlink headline on Story only)
    const storyPageId = pages[2].id;
    const overrideRes = setVariantFieldOverride(
        campaign,
        pages,
        storyPageId,
        'headline',
        true,
        'STORY EXCLUSIVE: SAME-DAY FIX!'
    );
    campaign = overrideRes.campaign;
    pages = overrideRes.pages;
    assert.strictEqual(campaign.variants[2].overrides.headline, true);

    // 3. Preview shared price change ₹499 -> ₹399 across all 3 formats
    const preview = previewCampaignUpdate(campaign, pages, 'price', '₹399');
    assert.strictEqual(preview.length, 3);
    assert(preview.every((p) => p.willUpdate === true && p.nextValue === '₹399'), 'All 3 formats should preview ₹399');

    // 4. Simulate interrupted save recovery transaction
    const tempProjectId = 'proj-campaign-test';
    savePendingCampaignTx(tempProjectId, { field: 'price', nextValue: '₹399', campaign, pages });
    const recoveredTx = getPendingCampaignTx(tempProjectId);
    assert(recoveredTx && recoveredTx.nextValue === '₹399', 'Interrupted campaign tx must be recoverable');

    // 5. Apply shared price update ₹499 -> ₹399
    const applied = applyCampaignFieldUpdate(campaign, pages, 'price', '₹399');
    campaign = applied.campaign;
    pages = applied.pages;
    assert.strictEqual(applied.updatedCount, 3, 'All 3 formats must update price');

    // Verify layout, crop & fontSize preserved on Story, and Story headline override stayed independent
    const storyPriceAfter = pages[2].canvasJSON.objects.find((o) => o.campaignField === 'price');
    const storyHeadlineAfter = pages[2].canvasJSON.objects.find((o) => o.campaignField === 'headline');
    const posterHeadlineAfter = pages[0].canvasJSON.objects.find((o) => o.campaignField === 'headline');
    assert.strictEqual(storyPriceAfter.text, '₹399');
    assert.strictEqual(storyPriceAfter.fontSize, storyFontBefore, 'Story fontSize must stay preserved');
    assert.strictEqual(storyPriceAfter.left, storyLeftBefore, 'Story layout position must stay preserved');
    assert.strictEqual(pages[0].canvasJSON.objects.find((o) => o.campaignField === 'price').fontSize, posterFontBefore);
    assert.strictEqual(storyHeadlineAfter.text, 'STORY EXCLUSIVE: SAME-DAY FIX!', 'Story headline override must stay independent');
    assert.notStrictEqual(posterHeadlineAfter.text, 'STORY EXCLUSIVE: SAME-DAY FIX!');

    // 6. Undo campaign-wide update in one action, then re-apply
    const undone = undoCampaignUpdate(applied.undoSnapshot);
    assert.strictEqual(undone.pages[0].canvasJSON.objects.find((o) => o.campaignField === 'price').text, '₹499');
    assert.strictEqual(undone.pages[2].canvasJSON.objects.find((o) => o.campaignField === 'price').text, '₹499');

    // Re-apply ₹399 and save to local backend
    const finalApplied = applyCampaignFieldUpdate(undone.campaign, undone.pages, 'price', '₹399');
    campaign = finalApplied.campaign;
    pages = finalApplied.pages;

    const email = `camp_${Date.now()}@example.com`;
    const reg = await fetch(`${API_ORIGIN}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Shop Owner', email, password: 'Password123!' }),
    });
    assert.strictEqual(reg.status, 201);
    const { token } = await reg.json();

    const saved = await (await fetch(`${API_ORIGIN}/api/designs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
            title: 'PC Shop ₹399 Campaign',
            documentVersion: 3,
            width: pages[0].width,
            height: pages[0].height,
            pages,
            campaign,
        }),
    })).json();
    clearPendingCampaignTx(tempProjectId);
    assert.strictEqual(getPendingCampaignTx(tempProjectId), null);

    // 7. Reopen and verify all 3 formats + export filenames
    const reopened = await (await fetch(`${API_ORIGIN}/api/designs/${saved._id}`, {
        headers: { Authorization: `Bearer ${token}` },
    })).json();
    assert.strictEqual(reopened.documentVersion, 3);
    assert.strictEqual(reopened.campaign.formatVersion, 1);
    assert.strictEqual(reopened.pages.length, 3);
    for (const p of reopened.pages) {
        const pObj = p.canvasJSON.objects.find((o) => o.campaignField === 'price');
        assert.strictEqual(pObj.text, '₹399', `Reopened ${p.name} must have ₹399`);
    }
    assert.strictEqual(
        reopened.pages[2].canvasJSON.objects.find((o) => o.campaignField === 'headline').text,
        'STORY EXCLUSIVE: SAME-DAY FIX!'
    );

    const exportNames = reopened.pages.map((p, i) => buildOrderedExportFilename(i + 1, p.name, 'png'));
    assert.strictEqual(exportNames.length, 3);

    // 8. Verify standalone v1 project still opens cleanly
    const standalone = await (await fetch(`${API_ORIGIN}/api/designs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ title: 'Standalone v1', width: 800, height: 600, pages: [] }),
    })).json();
    const reopenedStandalone = await (await fetch(`${API_ORIGIN}/api/designs/${standalone._id}`, {
        headers: { Authorization: `Bearer ${token}` },
    })).json();
    assert.strictEqual(reopenedStandalone.campaign, null);

    console.log('✅ ALL_LINKED_CAMPAIGN_TESTS_PASSED', JSON.stringify({ exportNames }));
}

run().catch((err) => {
    console.error('❌ Linked campaign test failed:', err);
    process.exit(1);
});
