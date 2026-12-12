import { saveProject } from '../storage/storage.js';

export function bindEditorShortcuts({ canvasManager, history, titleInput, getProjectId, getPageManager }) {
    const panBtn = document.getElementById('panModeBtn');

    const isEditingText = () => {
        const activeTag = document.activeElement?.tagName?.toLowerCase();
        if (activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select') return true;
        const activeObj = canvasManager.canvas.getActiveObject();
        return Boolean(activeObj && activeObj.isEditing);
    };

    document.addEventListener('keydown', (e) => {
        if (isEditingText()) return;

        const mod = e.ctrlKey || e.metaKey;
        const key = e.key.toLowerCase();

        if (mod && key === 'z' && !e.shiftKey) {
            e.preventDefault();
            history.undo();
        } else if ((mod && key === 'y') || (mod && e.shiftKey && key === 'z')) {
            e.preventDefault();
            history.redo();
        } else if (mod && key === 'c') {
            if (canvasManager.copyActive()) {
                e.preventDefault();
                window.showToast?.('Copied selection', 'success');
            }
        } else if (mod && key === 'v') {
            e.preventDefault();
            canvasManager.pasteClipboard();
        } else if (mod && key === 'd') {
            e.preventDefault();
            canvasManager.duplicateActive();
        } else if (mod && key === 's') {
            e.preventDefault();
            saveProject(canvasManager, titleInput?.value, getProjectId?.(), getPageManager?.());
            window.showToast?.('Design saved locally!', 'success');
        } else if (e.key === 'Delete' || e.key === 'Backspace') {
            e.preventDefault();
            canvasManager.deleteActive();
        } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
            const active = canvasManager.canvas.getActiveObject();
            if (!active || active.locked) return;
            e.preventDefault();
            const step = e.shiftKey ? 10 : 1;
            if (e.key === 'ArrowLeft') active.set('left', (active.left || 0) - step);
            if (e.key === 'ArrowRight') active.set('left', (active.left || 0) + step);
            if (e.key === 'ArrowUp') active.set('top', (active.top || 0) - step);
            if (e.key === 'ArrowDown') active.set('top', (active.top || 0) + step);
            active.setCoords();
            canvasManager.canvas.requestRenderAll();
            history.pushState();
        } else if (e.code === 'Space' && !canvasManager.panMode) {
            e.preventDefault();
            canvasManager.setPanMode(true);
            panBtn?.setAttribute('aria-pressed', 'true');
        }
    });

    document.addEventListener('keyup', (e) => {
        if (e.code === 'Space' && canvasManager.panMode && !isEditingText()) {
            canvasManager.setPanMode(false);
            panBtn?.setAttribute('aria-pressed', 'false');
        }
    });
}
