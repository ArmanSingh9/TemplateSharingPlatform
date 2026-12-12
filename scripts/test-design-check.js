const assert = require('assert');
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..');

async function run() {
    const { checkPagesForProblems, applyDesignFix } = await import(
        pathToFileURL(path.join(ROOT, 'frontend/js/editor/tools/designCheck.js')).href
    );

    const availableFonts = new Set(['Plus Jakarta Sans', 'Inter', 'Noto Sans Devanagari']);

    // 1. Problem poster: clipped Hindi heading + low-res photo + phone outside safe margin
    let problemPage = {
        id: 'p-problem',
        name: 'Promo Poster',
        width: 800,
        height: 1120,
        canvasJSON: {
            version: '5.3.1',
            background: '#F7F1E7',
            objects: [
                {
                    type: 'textbox',
                    layerName: 'Hindi Heading',
                    text: 'हमारी दुकान पर आज विशेष छूट — लैपटॉप और पीसी रिपेयर ₹399 से शुरू!',
                    fontFamily: 'Noto Sans Devanagari',
                    fontSize: 42,
                    lineHeight: 1.3,
                    left: 60,
                    top: 60,
                    width: 320,
                    height: 45,
                    fixedHeight: true,
                    fill: '#20242B',
                },
                {
                    type: 'image',
                    layerName: 'Product Photo',
                    src: '/uploads/lowres.png',
                    originalWidth: 80,
                    originalHeight: 80,
                    left: 100,
                    top: 260,
                    width: 600,
                    height: 600,
                    scaleX: 1,
                    scaleY: 1,
                },
                {
                    type: 'textbox',
                    layerName: 'Shop Phone',
                    text: 'Call: +91 98765 00112',
                    fontFamily: 'Inter',
                    fontSize: 24,
                    left: 60,
                    top: 1090,
                    width: 500,
                    height: 36,
                    fill: '#20242B',
                },
            ],
        },
    };

    const findings1 = checkPagesForProblems([problemPage], { availableFonts });
    const types1 = findings1.map((f) => `${f.layerName}:${f.type}`);
    assert(findings1.some((f) => f.layerName === 'Hindi Heading' && f.type === 'clipped-text'), `Expected clipped-text on Hindi Heading, got ${types1}`);
    assert(findings1.some((f) => f.layerName === 'Product Photo' && f.type === 'low-res-photo'), `Expected low-res-photo on Product Photo, got ${types1}`);
    assert(findings1.some((f) => f.layerName === 'Shop Phone' && f.type === 'outside-safe-margin'), `Expected outside-safe-margin on Shop Phone, got ${types1}`);

    // Fix 1: Fit Hindi heading into box (and verify undo snapshot exists)
    const clippedFinding = findings1.find((f) => f.layerName === 'Hindi Heading' && f.type === 'clipped-text');
    const fixHindi = applyDesignFix(problemPage, clippedFinding);
    assert.strictEqual(fixHindi.applied, true);
    assert(fixHindi.undoPageSnapshot.canvasJSON.objects[0].fixedHeight === true, 'Undo snapshot must preserve pre-fix state');
    problemPage = fixHindi.nextPage;

    // Fix 2: Move phone inside safe margin
    const findingsAfterHindi = checkPagesForProblems([problemPage], { availableFonts });
    assert(!findingsAfterHindi.some((f) => f.layerName === 'Hindi Heading' && f.type === 'clipped-text'), 'Clipped Hindi heading finding must clear after fix');
    const phoneFinding = findingsAfterHindi.find((f) => f.layerName === 'Shop Phone' && f.type === 'outside-safe-margin');
    const fixPhone = applyDesignFix(problemPage, phoneFinding);
    assert.strictEqual(fixPhone.applied, true);
    problemPage = fixPhone.nextPage;

    const findingsAfterPhone = checkPagesForProblems([problemPage], { availableFonts });
    assert(!findingsAfterPhone.some((f) => f.layerName === 'Shop Phone' && f.type === 'outside-safe-margin'), 'Safe-margin finding must clear after fix');
    console.log('✅ Problem poster verified: detected Hindi clipped heading, low-res photo, and outside-margin phone; cleared fixed findings');

    // 2. Valid poster (0 findings)
    const validPage = {
        id: 'p-valid',
        name: 'Valid Poster',
        width: 800,
        height: 1120,
        canvasJSON: {
            version: '5.3.1',
            background: '#FFFFFF',
            objects: [
                {
                    type: 'textbox',
                    layerName: 'Title',
                    text: 'SUMMER SALE',
                    fontFamily: 'Plus Jakarta Sans',
                    fontSize: 40,
                    left: 60,
                    top: 60,
                    width: 680,
                    height: 60,
                    fill: '#20242B',
                },
                {
                    type: 'image',
                    layerName: 'Hero Photo',
                    src: '/uploads/hires.png',
                    originalWidth: 1600,
                    originalHeight: 1200,
                    left: 80,
                    top: 180,
                    width: 640,
                    height: 480,
                },
            ],
        },
    };
    const validFindings = checkPagesForProblems([validPage], { availableFonts });
    assert.strictEqual(validFindings.length, 0, `Expected 0 findings on valid poster, got ${JSON.stringify(validFindings)}`);
    console.log('✅ Valid poster verified: 0 findings');

    // 3. Intentional full-bleed photo marked isBleed: true (no safe-margin finding)
    const bleedPage = {
        id: 'p-bleed',
        name: 'Bleed Poster',
        width: 800,
        height: 1120,
        canvasJSON: {
            version: '5.3.1',
            background: '#FFFFFF',
            objects: [
                {
                    type: 'image',
                    layerName: 'Full Bleed Photo',
                    src: '/uploads/fullbleed.png',
                    originalWidth: 2400,
                    originalHeight: 3360,
                    left: 0,
                    top: 0,
                    width: 800,
                    height: 1120,
                    isBleed: true,
                },
            ],
        },
    };
    const bleedFindings = checkPagesForProblems([bleedPage], { availableFonts });
    assert.strictEqual(bleedFindings.length, 0, `Expected 0 findings on intentional bleed photo, got ${JSON.stringify(bleedFindings)}`);
    console.log('✅ Intentional full-bleed photo verified: 0 findings');
}

run().catch((err) => {
    console.error('❌ Design check test failed:', err);
    process.exit(1);
});
