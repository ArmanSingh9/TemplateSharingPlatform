import { CanvasManager } from './canvas/canvasManager.js';
import { HistoryManager } from './document/history.js';
import { LayersPanel, applyObjectLockState } from './canvas/layers.js';
import { GuidesManager } from './canvas/guides.js';
import { PageManager, normalizePagesFromSaved } from './document/pages.js';
import { ToolbarController } from './tools/toolbar.js';
import { saveProjectToDevice, loadProjectFromDevice, generateProjectId } from './storage/storage.js';
import { bindEditorShortcuts } from './tools/shortcuts.js';
import { getStarterTemplateById } from '../templates/starterTemplates.js';
import { ensureFontsReadyForCanvas } from './tools/fonts.js';
import { applyAdjustmentsToImage } from './tools/adjustments.js';
import { syncLocalDraftToCloud, isSignedIn } from './storage/cloudSync.js';
import api from '../shared/api.js';

document.addEventListener('DOMContentLoaded', async () => {
    if (!window.fabric) {
        window.showToast?.('Canvas library failed to load. Check your connection.', 'error');
        return;
    }

    const urlParams = new URLSearchParams(window.location.search);
    const templateId = urlParams.get('template') || urlParams.get('starter');
    const cloudIdParam = urlParams.get('cloudId');
    let projectId = urlParams.get('project');

    if (!projectId) {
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
    const saveStatusText = document.getElementById('saveStatusText');
    const conflictModal = document.getElementById('conflictModal');

    let history;
    let layers;
    let guides;
    let pageManager;
    let toolbar;
    let currentRevision = null;
    let autosaveTimer = null;

    const setSaveStatus = (text, isError = false) => {
        if (!saveStatusText) return;
        saveStatusText.textContent = text;
        saveStatusText.style.color = isError ? 'var(--color-coral)' : 'var(--text-muted)';
    };

    const performSave = async ({ forceOverwrite = false } = {}) => {
        setSaveStatus('Saving...');
        try {
            const rec = await saveProjectToDevice(cm, titleInput?.value, projectId, pageManager, {
                expectedRevision: currentRevision,
                forceOverwrite,
            });
            currentRevision = rec.revision;
            pageManager?.renderStrip();
            setSaveStatus('Saved on this device');
            return true;
        } catch (err) {
            if (err && err.conflict) {
                setSaveStatus('Sync conflict detected', true);
                conflictModal?.classList.add('open');
                return false;
            }
            setSaveStatus('Save failed — previous save kept', true);
            window.showToast?.('Save failed. Your previous saved version is still safe.', 'error');
            return false;
        }
    };

    const scheduleAutosave = () => {
        clearTimeout(autosaveTimer);
        autosaveTimer = setTimeout(() => {
            performSave();
        }, 1200);
    };

    document.getElementById('conflictSaveCopyBtn')?.addEventListener('click', async () => {
        projectId = generateProjectId();
        currentRevision = null;
        const url = new URL(window.location.href);
        url.searchParams.set('project', projectId);
        window.history.replaceState({}, '', url);
        if (toolbar) toolbar.projectId = projectId;
        if (titleInput) titleInput.value = `${titleInput.value} (Copy)`;
        conflictModal?.classList.remove('open');
        await performSave({ forceOverwrite: true });
        window.showToast?.('Saved as a separate copy!', 'success');
    });

    document.getElementById('conflictReloadBtn')?.addEventListener('click', () => {
        window.location.reload();
    });

    document.getElementById('conflictOverwriteBtn')?.addEventListener('click', async () => {
        conflictModal?.classList.remove('open');
        await performSave({ forceOverwrite: true });
        window.showToast?.('Overwrote with your current version', 'success');
    });

    const cm = new CanvasManager('editorCanvas', stageEl, () => {
        history?.pushState();
        layers?.render();
        scheduleAutosave();
    });

    history = new HistoryManager(cm.canvas, ({ canUndo, canRedo }) => {
        if (undoBtn) undoBtn.disabled = !canUndo;
        if (redoBtn) redoBtn.disabled = !canRedo;
    });

    layers = new LayersPanel(document.getElementById('layersList'), cm.canvas, () => {
        history.pushState();
        scheduleAutosave();
    });

    guides = new GuidesManager(cm, {
        rulerTop: document.getElementById('rulerTop'),
        rulerLeft: document.getElementById('rulerLeft'),
        guidesOverlay: document.getElementById('guidesOverlay'),
    });

    pageManager = new PageManager({
        stripEl: document.getElementById('pageStrip'),
        canvasManager: cm,
        layers,
        guides,
        onPageLoaded: () => {
            toolbar?.updateDimsLabel();
            const z = cm.fitToScreen();
            if (zoomPctLabel) zoomPctLabel.textContent = `${Math.round(z * 100)}%`;
        },
        onHistoryPush: () => {
            history.pushState();
            scheduleAutosave();
        },
    });
    history.setPageManager(pageManager);

    cm.onZoomChange = () => {
        guides.updateAll();
    };

    toolbar = new ToolbarController({
        canvasManager: cm,
        history,
        layers,
        guides,
        pageManager,
        titleInput,
        projectId,
        onSaveRequested: () => performSave(),
    });

    bindEditorShortcuts({
        canvasManager: cm,
        history,
        titleInput,
        getProjectId: () => projectId,
        getPageManager: () => pageManager,
    });

    cm.canvas.on('object:modified', () => {
        history.pushState();
        layers.render();
        scheduleAutosave();
    });
    cm.canvas.on('selection:created', () => layers.render());
    cm.canvas.on('selection:updated', () => layers.render());
    cm.canvas.on('selection:cleared', () => layers.render());
    titleInput?.addEventListener('change', scheduleAutosave);

    let saved = await loadProjectFromDevice(projectId);

    if (!saved && cloudIdParam && isSignedIn()) {
        try {
            const cloudDoc = await api.getDesignById(cloudIdParam);
            saved = {
                id: projectId,
                cloudId: cloudDoc._id,
                cloudRevision: cloudDoc.revision,
                title: cloudDoc.title,
                width: cloudDoc.width,
                height: cloudDoc.height,
                thumb: cloudDoc.thumb,
                pages: cloudDoc.pages,
                activePageIndex: cloudDoc.activePageIndex,
            };
        } catch (err) {
            window.showToast?.(err.message || 'Could not load cloud design', 'error');
        }
    }

    document.getElementById('saveToCloudBtn')?.addEventListener('click', async () => {
        if (!isSignedIn()) {
            window.showToast?.('Sign in to save this draft to your account', 'error');
            return;
        }
        setSaveStatus('Syncing to account...');
        try {
            const localRec = await saveProjectToDevice(cm, titleInput?.value, projectId, pageManager, { forceOverwrite: true });
            const { cloudDesign } = await syncLocalDraftToCloud(localRec);
            const url = new URL(window.location.href);
            url.searchParams.set('cloudId', cloudDesign._id);
            window.history.replaceState({}, '', url);
            setSaveStatus('Saved to account');
            window.showToast?.('Design & assets saved to your account!', 'success');
        } catch (err) {
            if (err.status === 409) {
                setSaveStatus('Cloud conflict — local draft kept', true);
                conflictModal?.classList.add('open');
                return;
            }
            setSaveStatus('Sync failed — local draft kept', true);
            window.showToast?.('Offline or sync failed. Local draft is safe on this device.', 'error');
        }
    });

    if (saved && (saved.canvasJSON || Array.isArray(saved.pages))) {
        currentRevision = saved.revision ?? null;
        if (titleInput && saved.title) titleInput.value = saved.title;
        const { pages, activePageIndex } = normalizePagesFromSaved(saved);
        pageManager.initFromPages(pages, activePageIndex);
        const activePage = pages[activePageIndex];

        cm.setDimensions(activePage.width, activePage.height);
        cm.canvas.loadFromJSON(activePage.canvasJSON, async () => {
            if (!activePage.canvasJSON?.background) {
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
            pageManager.syncCurrentPageSnapshot(true);
            pageManager.renderStrip();
            history.pushState();
            layers.render();
            toolbar.updateDimsLabel();
            const z = cm.fitToScreen();
            if (zoomPctLabel) zoomPctLabel.textContent = `${Math.round(z * 100)}%`;
            guides.updateAll();
            setSaveStatus('Saved on this device');
        });
    } else if (templateId) {
        const tpl = getStarterTemplateById(templateId);
        if (tpl) {
            if (titleInput) titleInput.value = tpl.title;
            const { pages, activePageIndex } = normalizePagesFromSaved({
                width: tpl.width,
                height: tpl.height,
                canvasJSON: JSON.parse(JSON.stringify(tpl.canvasJSON)),
                ...(Array.isArray(tpl.pages) ? { pages: JSON.parse(JSON.stringify(tpl.pages)), activePageIndex: 0 } : {}),
            });
            pageManager.initFromPages(pages, activePageIndex);
            cm.setDimensions(tpl.width, tpl.height);
            cm.canvas.loadFromJSON(pages[0].canvasJSON, async () => {
                await ensureFontsReadyForCanvas(cm.canvas);
                cm.canvas.requestRenderAll();
                pageManager.syncCurrentPageSnapshot(true);
                pageManager.renderStrip();
                await performSave({ forceOverwrite: true });
                history.pushState();
                layers.render();
                toolbar.updateDimsLabel();
                const z = cm.fitToScreen();
                if (zoomPctLabel) zoomPctLabel.textContent = `${Math.round(z * 100)}%`;
                guides.updateAll();
            });
        }
    } else {
        pageManager.renderStrip();
        history.pushState();
        layers.render();
        toolbar.updateDimsLabel();
        setSaveStatus('Unsaved draft');
    }

    const initialZoom = cm.fitToScreen();
    if (zoomPctLabel) zoomPctLabel.textContent = `${Math.round(initialZoom * 100)}%`;
    guides.updateAll();

    window.addEventListener('resize', () => {
        const z = cm.fitToScreen();
        if (zoomPctLabel) zoomPctLabel.textContent = `${Math.round(z * 100)}%`;
    });
});
