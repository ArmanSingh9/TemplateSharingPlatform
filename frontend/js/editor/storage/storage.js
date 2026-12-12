import { IMAGE_CUSTOM_PROPS } from './uploads.js';
import { saveDraftSafe, getDraftById, getCurrentOwnerKey } from './idbStorage.js';

const STORAGE_KEY = 'templatehub_editor_project';
const PROJECT_PREFIX = 'templatehub_project_';

export function generateProjectId() {
    return `proj-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export async function saveProjectToDevice(canvasManager, title, projectId, pageManager, opts = {}) {
    const id = projectId || generateProjectId();
    const multi = pageManager ? pageManager.getSerializableState() : null;
    const activeThumb = multi?.pages?.[multi.activePageIndex]?.thumb || '';

    const campaign = opts.campaign ?? pageManager?.campaign ?? null;
    const payload = {
        id,
        ownerKey: getCurrentOwnerKey(),
        documentVersion: campaign ? 3 : (multi?.pages?.length > 1 ? 2 : 1),
        title: (title || 'Untitled Design').trim() || 'Untitled Design',
        width: canvasManager.logicalWidth,
        height: canvasManager.logicalHeight,
        thumb: activeThumb,
        updatedAt: new Date().toISOString(),
        canvasJSON: canvasManager.canvas.toJSON(IMAGE_CUSTOM_PROPS),
        ...(multi ? { pages: multi.pages, activePageIndex: multi.activePageIndex } : {}),
        ...(campaign ? { campaign } : {}),
    };

    const savedRecord = await saveDraftSafe(payload, opts);
    try {
        const serialized = JSON.stringify(savedRecord);
        localStorage.setItem(`${PROJECT_PREFIX}${id}`, serialized);
        localStorage.setItem(STORAGE_KEY, serialized);
    } catch {
        // localStorage quota exceeded is fine; IndexedDB succeeded
    }
    return savedRecord;
}

export async function loadProjectFromDevice(projectId = null) {
    if (projectId) {
        try {
            const idbRec = await getDraftById(projectId);
            if (idbRec) return idbRec;
        } catch {
            // fallback to localStorage
        }
    }
    return loadProject(projectId);
}

export function saveProject(canvasManager, title, projectId = null, pageManager = null) {
    const multi = pageManager ? pageManager.getSerializableState() : null;
    const payload = {
        id: projectId || null,
        title: (title || 'Untitled Design').trim() || 'Untitled Design',
        width: canvasManager.logicalWidth,
        height: canvasManager.logicalHeight,
        updatedAt: new Date().toISOString(),
        canvasJSON: canvasManager.canvas.toJSON(IMAGE_CUSTOM_PROPS),
        ...(multi ? { pages: multi.pages, activePageIndex: multi.activePageIndex } : {}),
    };
    const serialized = JSON.stringify(payload);
    if (projectId) {
        localStorage.setItem(`${PROJECT_PREFIX}${projectId}`, serialized);
    }
    localStorage.setItem(STORAGE_KEY, serialized);
    return payload;
}

export function saveProjectPayload({ id = null, title = 'Untitled Design', width = 1200, height = 800, canvasJSON, pages = null, activePageIndex = 0 }) {
    const payload = {
        id,
        title: (title || 'Untitled Design').trim() || 'Untitled Design',
        width,
        height,
        updatedAt: new Date().toISOString(),
        canvasJSON,
        ...(Array.isArray(pages) ? { pages, activePageIndex } : {}),
    };
    const serialized = JSON.stringify(payload);
    if (id) {
        localStorage.setItem(`${PROJECT_PREFIX}${id}`, serialized);
    }
    localStorage.setItem(STORAGE_KEY, serialized);
    return payload;
}

export function loadProject(projectId = null) {
    try {
        const key = projectId ? `${PROJECT_PREFIX}${projectId}` : STORAGE_KEY;
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        return JSON.parse(raw);
    } catch {
        return null;
    }
}

export function clearSavedProject(projectId = null) {
    if (projectId) {
        localStorage.removeItem(`${PROJECT_PREFIX}${projectId}`);
    }
    localStorage.removeItem(STORAGE_KEY);
}
