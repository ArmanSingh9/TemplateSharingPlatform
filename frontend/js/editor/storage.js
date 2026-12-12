const STORAGE_KEY = 'templatehub_editor_project';

export function saveProject(canvasManager, title) {
    const payload = {
        title: (title || 'Untitled Design').trim() || 'Untitled Design',
        width: canvasManager.logicalWidth,
        height: canvasManager.logicalHeight,
        updatedAt: new Date().toISOString(),
        canvasJSON: canvasManager.canvas.toJSON(),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return payload;
}

export function loadProject() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        return JSON.parse(raw);
    } catch {
        return null;
    }
}

export function clearSavedProject() {
    localStorage.removeItem(STORAGE_KEY);
}
