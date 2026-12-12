import { CanvasManager } from './canvasManager.js';
import { HistoryManager } from './history.js';
import { LayersPanel } from './layers.js';
import { ToolbarController } from './toolbar.js';
import { loadProject } from './storage.js';
import { bindEditorShortcuts } from './shortcuts.js';

document.addEventListener('DOMContentLoaded', () => {
    if (!window.fabric) {
        window.showToast?.('Canvas library failed to load. Check your connection.', 'error');
        return;
    }

    const stageEl = document.getElementById('canvasStage');
    const titleInput = document.getElementById('designTitleInput');
    const undoBtn = document.getElementById('undoBtn');
    const redoBtn = document.getElementById('redoBtn');
    const zoomPctLabel = document.getElementById('zoomPctLabel');
    const dimsSelect = document.getElementById('canvasDimsSelect');

    let history;
    let layers;

    const cm = new CanvasManager('editorCanvas', stageEl, () => {
        history?.pushState();
        layers?.render();
    });

    history = new HistoryManager(cm.canvas, ({ canUndo, canRedo }) => {
        if (undoBtn) undoBtn.disabled = !canUndo;
        if (redoBtn) redoBtn.disabled = !canRedo;
    });

    layers = new LayersPanel(document.getElementById('layersList'), cm.canvas, () => {
        history.pushState();
    });

    new ToolbarController({
        canvasManager: cm,
        history,
        layers,
        titleInput,
    });

    bindEditorShortcuts({
        canvasManager: cm,
        history,
        titleInput,
    });

    // Track object modifications from direct canvas dragging/resizing/rotating
    cm.canvas.on('object:modified', () => {
        history.pushState();
        layers.render();
    });
    cm.canvas.on('selection:created', () => layers.render());
    cm.canvas.on('selection:updated', () => layers.render());
    cm.canvas.on('selection:cleared', () => layers.render());

    // Restore saved project if available
    const saved = loadProject();
    if (saved && saved.canvasJSON) {
        if (titleInput && saved.title) titleInput.value = saved.title;
        if (saved.width && saved.height) {
            cm.setDimensions(saved.width, saved.height);
            if (dimsSelect) {
                const key = `${saved.width}x${saved.height}`;
                if ([...dimsSelect.options].some((o) => o.value === key)) dimsSelect.value = key;
            }
        }
        cm.canvas.loadFromJSON(saved.canvasJSON, () => {
            cm.canvas.requestRenderAll();
            history.pushState();
            layers.render();
        });
    } else {
        history.pushState();
        layers.render();
    }

    // Fit canvas cleanly to viewport on initial load
    const initialZoom = cm.fitToScreen();
    if (zoomPctLabel) zoomPctLabel.textContent = `${Math.round(initialZoom * 100)}%`;

    window.addEventListener('resize', () => {
        const z = cm.fitToScreen();
        if (zoomPctLabel) zoomPctLabel.textContent = `${Math.round(z * 100)}%`;
    });
});
