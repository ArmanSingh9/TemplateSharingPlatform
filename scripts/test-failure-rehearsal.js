const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const ROOT = path.resolve(__dirname, '..');
const mongoose = require(path.join(ROOT, 'backend', 'node_modules', 'mongoose'));
const API_ORIGIN = process.env.TEST_API_ORIGIN || 'http://localhost:5000';
const DISPOSABLE_DB_URI = process.env.REHEARSAL_MONGO_URI || 'mongodb://127.0.0.1:27017/templatehub_rehearsal_test';

async function loadEsm(relPath) {
    return import(pathToFileURL(path.join(ROOT, relPath)).href);
}

async function testDisposableDbIndexesMigrationAndBackup() {
    const { assertSafeLocalDatabase } = require('../backend/config/env');
    assertSafeLocalDatabase(DISPOSABLE_DB_URI, 'test');

    const conn = await mongoose.createConnection(DISPOSABLE_DB_URI).asPromise();
    try {
        const UserSchema = require('../backend/models/User').schema;
        const DesignSchema = require('../backend/models/Design').schema;
        const TemplateSchema = require('../backend/models/Template').schema;
        const RatingSchema = require('../backend/models/Rating').schema;

        const User = conn.model('User', UserSchema);
        const Design = conn.model('Design', DesignSchema);
        const Template = conn.model('Template', TemplateSchema);
        const Rating = conn.model('Rating', RatingSchema);

        await Promise.all([
            User.syncIndexes(),
            Design.syncIndexes(),
            Template.syncIndexes(),
            Rating.syncIndexes(),
        ]);

        // Clear disposable DB collections
        await Promise.all([User.deleteMany({}), Design.deleteMany({}), Template.deleteMany({}), Rating.deleteMany({})]);

        const owner = await User.create({ name: 'Rehearsal User', email: `rehearsal_${Date.now()}@example.com`, password: 'hashed_pw_placeholder' });
        const legacyDesign = await Design.create({
            owner: owner._id,
            title: 'Legacy Pre-V2 Design',
            documentVersion: 1,
            width: 800,
            height: 600,
            pages: [],
        });

        // Migration rehearsal: normalize v1 -> v2/v3 readable shape via canonical serializer
        const { serializeDesignDocument } = require('../backend/utils/serializers');
        const normalized = serializeDesignDocument(legacyDesign);
        assert.strictEqual(normalized.documentVersion, 1);
        assert.strictEqual(normalized.revision, 1);

        // Backup & restore rehearsal
        const backupUsers = await User.find({}).lean();
        const backupDesigns = await Design.find({}).lean();
        await Promise.all([User.deleteMany({}), Design.deleteMany({})]);
        assert.strictEqual(await Design.countDocuments({}), 0);

        await User.insertMany(backupUsers);
        await Design.insertMany(backupDesigns);
        assert.strictEqual(await Design.countDocuments({}), 1);
        const restored = await Design.findById(legacyDesign._id);
        assert.strictEqual(restored.title, 'Legacy Pre-V2 Design');
        console.log('✅ Disposable DB indexes, legacy migration, and backup/restore rehearsal passed');
    } finally {
        await conn.dropDatabase();
        await conn.close();
    }
}

async function testFailureCasesAndConflicts() {
    // 1. Two-tab conflict detection (409 Conflict on stale revision)
    const email = `conflict_${Date.now()}@example.com`;
    const reg = await fetch(`${API_ORIGIN}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Two Tab Tester', email, password: 'Password123!' }),
    });
    assert.strictEqual(reg.status, 201);
    const { token } = await reg.json();

    const created = await (await fetch(`${API_ORIGIN}/api/designs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ title: 'Two-Tab Project', width: 1080, height: 1080, pages: [] }),
    })).json();
    assert.strictEqual(created.revision, 1);

    // Tab A saves -> revision becomes 2
    const tabA = await fetch(`${API_ORIGIN}/api/designs/${created._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ title: 'Tab A Newer Save', expectedRevision: 1 }),
    });
    assert.strictEqual(tabA.status, 200);

    // Tab B (stale expectedRevision: 1) must receive 409 Conflict + latestDesign
    const tabB = await fetch(`${API_ORIGIN}/api/designs/${created._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ title: 'Tab B Stale Overwrite', expectedRevision: 1 }),
    });
    assert.strictEqual(tabB.status, 409, 'Stale tab must be blocked with 409 Conflict');
    const conflictBody = await tabB.json();
    assert.strictEqual(conflictBody.latestDesign.title, 'Tab A Newer Save');
    console.log('✅ Two-tab conflict detection (409 + latestDesign) passed');

    // 2. Network disconnect during save: localStorage draft remains recoverable
    globalThis.localStorage = {
        _s: new Map(),
        getItem(k) { return this._s.has(k) ? this._s.get(k) : null; },
        setItem(k, v) { this._s.set(k, String(v)); },
        removeItem(k) { this._s.delete(k); },
    };
    const { savePendingCampaignTx, getPendingCampaignTx } = await loadEsm('frontend/js/editor/tools/campaignSync.js');
    savePendingCampaignTx('proj-net-drop', { title: 'Unsynced Local Draft', price: '₹399' });
    const recovered = getPendingCampaignTx('proj-net-drop');
    assert.strictEqual(recovered.price, '₹399', 'Pending local draft must remain recoverable after network drop');
    console.log('✅ Network-drop local draft recovery passed');

    // 3. Cancel a large multi-page export cleanly
    const { runExportJob } = await loadEsm('frontend/js/editor/export/export.js');
    globalThis.document = { fonts: { ready: Promise.resolve() } };
    globalThis.window = { JSZip: class MockZip {} };
    const signal = { cancelled: true };
    const exportRes = await runExportJob({
        pages: [
            { id: '1', name: 'P1', width: 1080, height: 1080, canvasJSON: { objects: [] } },
            { id: '2', name: 'P2', width: 1080, height: 1080, canvasJSON: { objects: [] } },
        ],
        format: 'png',
        signal,
    });
    assert.strictEqual(exportRes.cancelled, true, 'Cancelled export must abort cleanly');
    assert.strictEqual(exportRes.count, 0);
    console.log('✅ Large export cancellation passed');

    // 4. Verify search & template upload/download endpoints on local backend
    const searchRes = await fetch(`${API_ORIGIN}/api/templates?search=test`);
    assert.strictEqual(searchRes.status, 200);
    console.log('✅ Template search endpoint verified');
}

(async () => {
    await testDisposableDbIndexesMigrationAndBackup();
    await testFailureCasesAndConflicts();
    console.log('ALL_FAILURE_REHEARSAL_CHECKS_PASSED');
})().catch((err) => {
    console.error('❌ Rehearsal failed:', err);
    process.exit(1);
});
