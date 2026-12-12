import { CanvasManager } from './canvasManager.js';
import { HistoryManager } from './history.js';
import { LayersPanel, applyObjectLockState } from './layers.js';
import { GuidesManager } from './guides.js';
import { ToolbarController } from './toolbar.js';
import { loadProject, saveProject, generateProjectId } from './storage.js';
import { bindEditorShortcuts } from './shortcuts.js';
import { getStarterTemplateById } from './starterTemplates.js';
import { ensureFontsReadyForCanvas } from './fonts.js';
import { applyAdjustmentsToImage } from './adjustments.js';

document.addEventListener('DOMContentLoaded', async () => {
    if (!window.fabric) {
        window.showToast?.('Canvas library failed to load. Check your connection.', 'error');
        return;
    }

    const urlParams = new URLSearchParams(window.location.search);
    const templateId = urlParams.get('template');
    let projectId = urlParams.get('project');

    if (templateId && !projectId) {
        projectId = generateProjectId();
        const url = new URL(window.location.href);
        url.searchParams.set('project', projectId);
        window.history.replaceState({}, '', url);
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
        projectId,
    });

    bindEditorShortcuts({
        canvasManager: cm,
        history,
        titleInput,
        getProjectId: () => projectId,
    });

    cm.canvas.on('object:modified', () => {
        history.pushState();
        layers.render();
    });
    cm.canvas.on('selection:created', () => layers.render());
    cm.canvas.on('selection:updated', () => layers.render());
    cm.canvas.on('selection:cleared', () => layers.render());

    // Priority: 1) Existing saved project by projectId, 2) Fresh copy of starter template, 3) Latest default project
    const saved = projectId ? loadProject(projectId) : (!templateId ? loadProject() : null);

    if (saved && saved.canvasJSON) {
        if (titleInput && saved.title) titleInput.value = saved.title;
        if (saved.width && saved.height) {
            cm.setDimensions(saved.width, saved.height);
        }
        cm.canvas.loadFromJSON(saved.canvasJSON, async () => {
            if (!saved.canvasJSON.background) {
                document.getElementById('canvasFrame')?.classList.add('transparent-bg');
            }
            await ensureFontsReadyForCanvas(cm.canvas);
            cm.canvas.getObjects().forEach((obj) => {
                if (obj.locked) applyObjectLockState(obj, true);
                if (obj.type === 'image' && obj.photoAdjustments) {
                    applyAdjustmentsToImage(obj);
                }
            });
            cm.canvas.requestRenderAll();
            history.pushState();
            layers.render();
            toolbar.updateDimsLabel();
            const z = cm.fitToScreen();
            if (zoomPctLabel) zoomPctLabel.textContent = `${Math.round(z * 100)}%`;
            guides.updateAll();
        });
    } else if (templateId) {
        const tpl = getStarterTemplateById(templateId);
        if (tpl) {
            if (titleInput) titleInput.value = tpl.title;
            cm.setDimensions(tpl.width, tpl.height);
            const clonedJSON = JSON.parse(JSON.stringify(tpl.canvasJSON));
            cm.canvas.loadFromJSON(clonedJSON, async () => {
                await ensureFontsReadyForCanvas(cm.canvas);
                cm.canvas.requestRenderAll();
                saveProject(cm, tpl.title, projectId);
                history.pushState();
                layers.render();
                toolbar.updateDimsLabel();
                const z = cm.fitToScreen();
                if (zoomPctLabel) zoomPctLabel.textContent = `${Math.round(z * 100)}%`;
                guides.updateAll();
            });
        }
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
