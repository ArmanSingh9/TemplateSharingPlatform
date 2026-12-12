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
    const stageEl = document.getElementById('canvasStage');
    const titleInput = document.getElementById('designTitleInput');
    const undoBtn = document.getElementById('undoBtn');
    const redoBtn = document.getElementById('redoBtn');
    const zoomPctLabel = document.getElementById('zoomPctLabel');
    const saveStatusText = document.getElementById('saveStatusText');
    const conflictModal = document.getElementById('conflictModal');

    const actionButtonIds = ['saveToCloudBtn', 'saveBtn', 'checkDesignBtn', 'downloadBtn'];
    const setEditorActionsEnabled = (enabled) => {
        actionButtonIds.forEach((id) => {
            const btn = document.getElementById(id);
            if (btn) btn.disabled = !enabled;
        });
    };

    const setSaveStatus = (text, isError = false) => {
        if (!saveStatusText) return;
        saveStatusText.textContent = text;
        saveStatusText.style.color = isError ? 'var(--color-coral)' : 'var(--text-muted)';
    };

    const showLoadError = (message) => {
        setEditorActionsEnabled(false);
        setSaveStatus('Load failed', true);
        if (stageEl) {
            stageEl.innerHTML = `
                <div role="alert" style="max-width:440px;margin:auto;padding:24px;background:var(--bg-surface,#fff);color:var(--text-primary,#20242B);border:2.5px solid var(--border-ink,#20242B);border-radius:16px;box-shadow:6px 6px 0 var(--border-ink,#20242B);text-align:center;">
                  <h2 style="font-family:var(--font-display);font-size:1.2rem;font-weight:800;margin:0 0 8px;">Editor could not load</h2>
                  <p style="font-size:0.9rem;color:var(--text-secondary,#434954);margin:0 0 18px;">${message}</p>
                  <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
                    <button type="button" id="editorRetryBtn" class="ed-btn ed-btn-primary">Retry</button>
                    <a href="/explore.html" class="ed-btn">Back to templates</a>
                  </div>
                </div>
            `;
            document.getElementById('editorRetryBtn')?.addEventListener('click', () => window.location.reload());
        }
        window.showToast?.(message, 'error');
    };

    setEditorActionsEnabled(false);
    setSaveStatus('Loading...');

    if (!window.fabric) {
        showLoadError('Canvas library failed to load. Please retry or return to templates.');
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

    let history;
    let layers;
    let guides;
    let pageManager;
    let toolbar;
    let currentRevision = null;
    let autosaveTimer = null;
    let editorReady = false;

    const performSave = async ({ forceOverwrite = false } = {}) => {
        if (!editorReady) {
            return false;
        }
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
        if (!editorReady) return;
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
        if (!editorReady) return;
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
            editorReady = true;
            setEditorActionsEnabled(true);
            setSaveStatus('Saved on this device');
            // Load web fonts without blocking initial canvas render (works offline/CDN-blocked)
            Promise.race([
                ensureFontsReadyForCanvas(cm.canvas),
                new Promise((r) => setTimeout(r, 2000)),
            ]).then(() => cm.canvas.requestRenderAll());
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
                try {
                    cm.canvas.requestRenderAll();
                    pageManager.syncCurrentPageSnapshot(true);
                    pageManager.renderStrip();
                    history.pushState();
                    layers.render();
                    toolbar.updateDimsLabel();
                    const z = cm.fitToScreen();
                    if (zoomPctLabel) zoomPctLabel.textContent = `${Math.round(z * 100)}%`;
                    guides.updateAll();
                    editorReady = true;
                    setEditorActionsEnabled(true);
                    await performSave({ forceOverwrite: true });
                    Promise.race([
                        ensureFontsReadyForCanvas(cm.canvas),
                        new Promise((r) => setTimeout(r, 2000)),
                    ]).then(() => cm.canvas.requestRenderAll());
                } catch (err) {
                    console.error('EDITOR_TPL_INIT_ERR:', (err && err.stack) || err);
                    showLoadError(`Could not finish loading template: ${err.message}`);
                }
            });
        } else {
            showLoadError(`Template "${templateId}" could not be found. It may have been moved or removed.`);
            return;
        }
    } else {
        pageManager.renderStrip();
        history.pushState();
        layers.render();
        toolbar.updateDimsLabel();
        editorReady = true;
        setEditorActionsEnabled(true);
        setSaveStatus('Unsaved draft');
    }

    window.__thEditor = { cm, pageManager, history, layers, isReady: () => editorReady };

    const initialZoom = cm.fitToScreen();
    if (zoomPctLabel) zoomPctLabel.textContent = `${Math.round(initialZoom * 100)}%`;
    guides.updateAll();

    window.addEventListener('resize', () => {
        const z = cm.fitToScreen();
        if (zoomPctLabel) zoomPctLabel.textContent = `${Math.round(z * 100)}%`;
    });
});
