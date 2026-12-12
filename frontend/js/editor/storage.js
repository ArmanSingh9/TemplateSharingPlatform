import { IMAGE_CUSTOM_PROPS } from './uploads.js';

const STORAGE_KEY = 'templatehub_editor_project';
const PROJECT_PREFIX = 'templatehub_project_';

export function generateProjectId() {
    return `proj-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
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
