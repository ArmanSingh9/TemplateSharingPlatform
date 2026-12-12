import { CanvasManager } from './canvasManager.js';
import { HistoryManager } from './history.js';
import { LayersPanel } from './layers.js';
import { GuidesManager } from './guides.js';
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

    let history;
    let layers;
    let guides;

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

    guides = new GuidesManager(cm, {
        rulerTop: document.getElementById('rulerTop'),
        rulerLeft: document.getElementById('rulerLeft'),
        guidesOverlay: document.getElementById('guidesOverlay'),
    });

    cm.onZoomChange = () => {
        guides.updateAll();
    };

    const toolbar = new ToolbarController({
        canvasManager: cm,
        history,
        layers,
        guides,
        titleInput,
    });

    bindEditorShortcuts({
        canvasManager: cm,
        history,
        titleInput,
    });

    cm.canvas.on('object:modified', () => {
        history.pushState();
        layers.render();
    });
    cm.canvas.on('selection:created', () => layers.render());
    cm.canvas.on('selection:updated', () => layers.render());
    cm.canvas.on('selection:cleared', () => layers.render());

    const saved = loadProject();
    if (saved && saved.canvasJSON) {
        if (titleInput && saved.title) titleInput.value = saved.title;
        if (saved.width && saved.height) {
            cm.setDimensions(saved.width, saved.height);
        }
        cm.canvas.loadFromJSON(saved.canvasJSON, () => {
            if (!saved.canvasJSON.background) {
                document.getElementById('canvasFrame')?.classList.add('transparent-bg');
            }
            cm.canvas.requestRenderAll();
            history.pushState();
            layers.render();
            toolbar.updateDimsLabel();
            guides.updateAll();
        });
    } else {
        history.pushState();
        layers.render();
        toolbar.updateDimsLabel();
    }

    const initialZoom = cm.fitToScreen();
    if (zoomPctLabel) zoomPctLabel.textContent = `${Math.round(initialZoom * 100)}%`;
    guides.updateAll();

    window.addEventListener('resize', () => {
        const z = cm.fitToScreen();
        if (zoomPctLabel) zoomPctLabel.textContent = `${Math.round(z * 100)}%`;
    });
});
