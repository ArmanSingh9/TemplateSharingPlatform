const DB_NAME = 'templatehub_studio_db';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_ASSETS = 'assets';

export function getCurrentOwnerKey() {
    try {
        const token = localStorage.getItem('token');
        const user = JSON.parse(localStorage.getItem('user') || 'null');
        if (token && user && (user._id || user.id || user.email)) {
            return `user:${user._id || user.id || user.email}`;
        }
    } catch {
        // ignore parse error
    }
    return 'guest';
}

export function openStudioDB() {
    return new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') {
            reject(new Error('IndexedDB is not available in this environment.'));
            return;
        }
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
                const ps = db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
                ps.createIndex('ownerKey', 'ownerKey', { unique: false });
            }
            if (!db.objectStoreNames.contains(STORE_ASSETS)) {
                const as = db.createObjectStore(STORE_ASSETS, { keyPath: 'id' });
                as.createIndex('projectId', 'projectId', { unique: false });
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB.'));
    });
}

export async function getDraftById(id) {
    if (!id) return null;
    const db = await openStudioDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_PROJECTS, 'readonly');
        const req = tx.objectStore(STORE_PROJECTS).get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
    });
}

export async function saveDraftSafe(record, { expectedRevision = null, forceOverwrite = false } = {}) {
    const db = await openStudioDB();
    const ownerKey = record.ownerKey || getCurrentOwnerKey();

    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_PROJECTS, 'readwrite');
        const store = tx.objectStore(STORE_PROJECTS);
        const getReq = store.get(record.id);

        getReq.onsuccess = () => {
            const existing = getReq.result;
            if (
                existing &&
                !forceOverwrite &&
                expectedRevision !== null &&
                typeof existing.revision === 'number' &&
                existing.revision > expectedRevision
            ) {
                tx.abort();
                reject({ conflict: true, latestRecord: existing });
                return;
            }

            const nextRevision = (existing?.revision || 0) + 1;
            const nextRecord = {
                ...record,
                ownerKey,
                revision: nextRevision,
                updatedAt: new Date().toISOString(),
                trashedAt: record.trashedAt ?? existing?.trashedAt ?? null,
            };

            const putReq = store.put(nextRecord);
            putReq.onsuccess = () => resolve(nextRecord);
            putReq.onerror = () => reject(putReq.error || new Error('Write failed'));
        };

        getReq.onerror = () => reject(getReq.error || new Error('Read failed'));
        tx.onerror = () => {
            // Transaction aborted -> previous committed record in IndexedDB remains intact!
            reject(tx.error || new Error('Save transaction failed; previous save preserved.'));
        };
    });
}

export async function listDrafts({ includeTrashed = false, ownerKey = null } = {}) {
    const owner = ownerKey || getCurrentOwnerKey();
    const db = await openStudioDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_PROJECTS, 'readonly');
        const idx = tx.objectStore(STORE_PROJECTS).index('ownerKey');
        const req = idx.getAll(owner);
        req.onsuccess = () => {
            const all = req.result || [];
            const filtered = all.filter((p) => (includeTrashed ? Boolean(p.trashedAt) : !p.trashedAt));
            filtered.sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
            resolve(filtered);
        };
        req.onerror = () => reject(req.error);
    });
}

export async function trashDraft(id, restore = false) {
    const existing = await getDraftById(id);
    if (!existing) return null;
    return saveDraftSafe({ ...existing, trashedAt: restore ? null : new Date().toISOString() }, { forceOverwrite: true });
}

export async function deleteDraftPermanently(id) {
    const db = await openStudioDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_PROJECTS, 'readwrite');
        tx.objectStore(STORE_PROJECTS).delete(id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
    });
}

export async function saveAssetToIDB(asset, projectId) {
    const db = await openStudioDB();
    const record = {
        ...asset,
        projectId: projectId || 'default',
        ownerKey: getCurrentOwnerKey(),
        createdAt: new Date().toISOString(),
    };
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_ASSETS, 'readwrite');
        tx.objectStore(STORE_ASSETS).put(record);
        tx.oncomplete = () => resolve(record);
        tx.onerror = () => reject(tx.error);
    });
}

export async function listAssetsFromIDB(projectId) {
    const db = await openStudioDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_ASSETS, 'readonly');
        const idx = tx.objectStore(STORE_ASSETS).index('projectId');
        const req = idx.getAll(projectId || 'default');
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
    });
}
