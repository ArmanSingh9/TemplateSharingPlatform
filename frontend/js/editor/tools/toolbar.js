import { saveProject, saveProjectToDevice, clearSavedProject } from '../storage/storage.js';
import { saveAssetToIDB, listAssetsFromIDB } from '../storage/idbStorage.js';
import { runExportJob, computePhysicalMm, renderPageToDataUrl } from '../export/export.js';
import { SMART_RESIZE_PRESETS, computeSmartResizedPage } from './smartResize.js';
import {
    getSavedBrandKits, saveBrandKit, detectLegacyColors,
    applyBrandKitToCanvasJSON, ensureBrandKitFontsLoaded,
} from './brandKit.js';
import { getStarterTemplates, applyQuickEditsToCanvasJSON } from '../../templates/starterTemplates.js';
import { parseCsv, validateBulkRows, runBulkExportJob } from './bulkCreate.js';
import { PAGE_PRESETS, toPixels, fromPixels, validateDimensions, resizeExistingCanvas } from '../document/pageSize.js';
import {
    getAllFonts, getFavoriteFonts, toggleFavoriteFont,
    getRecentFonts, recordRecentFont, loadFont, registerCustomFontFile,
} from './fonts.js';
import {
    TEXT_COMBINATIONS, LANGUAGE_SAMPLES, isTextObject,
    addEditableText, addTextCombination, applyTextEffect,
    toggleListFormat, autoFitText, extractTextStyle, applyExtractedTextStyle,
} from './typography.js';
import {
    DEFAULT_PALETTES, GRADIENT_PRESETS, clamp, rgbToHex, hexToRgb, rgbaToCss,
    rgbToHsl, hslToRgb, getContrastRatio, getComplementary, getAnalogous,
    getMonochromatic, getRecentColors, recordRecentColor, getFavoriteColors,
    toggleFavoriteColor, getBrandPalettes, saveBrandPalette, extractDocumentColors,
    extractPaletteFromImage, buildFabricGradient, applyColorToObject, replaceColorInCanvas,
} from './colors.js';
import {
    IMAGE_CUSTOM_PROPS, validateAndDecodeImageFile, loadProjectAssets, saveProjectAsset,
    applyImageCropAndFrame, replacePhotoPreservingFrame,
} from '../storage/uploads.js';
import {
    DEFAULT_ADJUSTMENTS, ADJUSTMENT_SPECS, cloneAdjustments, applyAdjustmentsToImage,
} from './adjustments.js';
import { floodFillMask, composeCutoutImage } from './cutout.js';
import { alignActiveObjects, distributeActiveObjects } from '../canvas/align.js';
import { ELEMENT_CATEGORIES, ELEMENTS_CATALOG } from './elements.js';
import { checkPagesForProblems, applyDesignFix } from './designCheck.js';

function toHexColor(val, fallback = '#6142DB') {
    if (!val || typeof val !== 'string') return fallback;
    if (/^#[0-9a-f]{6}$/i.test(val)) return val;
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) return fallback;
    ctx.fillStyle = val;
    return /^#[0-9a-f]{6}$/i.test(ctx.fillStyle) ? ctx.fillStyle : fallback;
}

export class ToolbarController {
    constructor({ canvasManager, history, layers, guides, pageManager, titleInput, projectId, onSaveRequested }) {
        this.cm = canvasManager;
        this.history = history;
        this.layers = layers;
        this.guides = guides;
        this.pageManager = pageManager || null;
        this.titleInput = titleInput;
        this.projectId = projectId || null;
        this.onSaveRequested = onSaveRequested || null;
        this.canvas = canvasManager.canvas;
        this.saveStatusText = document.getElementById('saveStatusText');
        this.zoomPctLabel = document.getElementById('zoomPctLabel');
        this.dimsLabel = document.getElementById('canvasDimsLabel');

        this._bindLeftSidebar();
        this._bindTopToolbar();
        this._bindRightPanel();
        this._bindAdjustPhotoControls();
        this._bindCutoutTool();
        this._bindAlignAndGroupControls();
        this._bindElementsAndPen();
        this._bindExportPanel();
        this._bindDesignCheckPanel();
        this._bindSmartResizeModal();
        this._bindBrandKits();
        this._bindBulkCreateModal();
        this._bindTypographyControls();
        this._bindBottomToolbar();
        this._bindGuidesPanel();
        this._bindPageSizeModal();
        this._bindColorStudio();
    }

    _markSaved(text = 'Saved locally') {
        if (this.saveStatusText) this.saveStatusText.textContent = text;
    }

    _updateZoomLabel(zoom) {
        if (this.zoomPctLabel) this.zoomPctLabel.textContent = `${Math.round(zoom * 100)}%`;
    }

    _bindLeftSidebar() {
        const leftPanel = document.getElementById('leftToolPanel');
        const collapseBtn = document.getElementById('collapseToolPanelBtn');
        const togglePagesBtn = document.getElementById('togglePagesBtn');
        const refit = () => requestAnimationFrame(() => {
            const z = this.cm.fitToScreen();
            this._updateZoomLabel(z);
        });

        collapseBtn?.addEventListener('click', () => {
            leftPanel?.classList.add('is-collapsed');
            refit();
        });

        togglePagesBtn?.addEventListener('click', () => {
            const strip = document.getElementById('pageStrip');
            if (!strip) return;
            const collapsed = strip.classList.toggle('is-collapsed');
            if (this.pageManager) this.pageManager.userToggledStrip = true;
            togglePagesBtn.setAttribute('aria-expanded', String(!collapsed));
            refit();
        });

        document.querySelectorAll('.ed-rail-tab').forEach((tab) => {
            tab.addEventListener('click', () => {
                const target = tab.getAttribute('data-tab');
                const wasActive = tab.classList.contains('active');
                if (wasActive && leftPanel && !leftPanel.classList.contains('is-collapsed')) {
                    leftPanel.classList.add('is-collapsed');
                    refit();
                    return;
                }
                leftPanel?.classList.remove('is-collapsed');
                document.querySelectorAll('.ed-rail-tab').forEach((t) => {
                    const active = t === tab;
                    t.classList.toggle('active', active);
                    t.setAttribute('aria-selected', String(active));
                });
                document.querySelectorAll('.ed-tab-pane').forEach((pane) => {
                    pane.classList.toggle('active', pane.getAttribute('data-pane') === target);
                });
                if (target === 'layers') this.layers.render();
                refit();
            });
        });

        [leftPanel, document.getElementById('rightPropsPanel')].forEach((panel) => {
            panel?.addEventListener('focusin', (e) => {
                if (window.innerWidth <= 768 && e.target?.scrollIntoView) {
                    setTimeout(() => e.target.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 150);
                }
            });
        });

        document.querySelectorAll('[data-add-text]').forEach((btn) => {
            btn.addEventListener('click', () => {
                addEditableText(this.cm, btn.getAttribute('data-add-text'));
            });
        });

        document.querySelectorAll('[data-add-lang]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const lang = LANGUAGE_SAMPLES[btn.getAttribute('data-add-lang')];
                if (lang) {
                    addEditableText(this.cm, 'custom', {
                        text: lang.text,
                        fontFamily: lang.font,
                        fontSize: 38,
                    });
                }
            });
        });

        const combosList = document.getElementById('textCombosList');
        if (combosList) {
            combosList.innerHTML = TEXT_COMBINATIONS.map((c) => `
                <button type="button" class="ed-tool-block" data-combo-id="${c.id}">
                    <strong style="font-size:0.88rem;">${c.name}</strong>
                    <span>${c.preview}</span>
                </button>
            `).join('');
            combosList.querySelectorAll('[data-combo-id]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    addTextCombination(this.cm, btn.getAttribute('data-combo-id'));
                });
            });
        }

        document.querySelectorAll('[data-add-shape]').forEach((btn) => {
            btn.addEventListener('click', () => {
                this.cm.addShape(btn.getAttribute('data-add-shape'));
            });
        });

        const uploadInput = document.getElementById('imageUploadInput');
        const uploadDrop = document.getElementById('editorUploadDrop');
        const thumbsGrid = document.getElementById('uploadedThumbsGrid');
        const canvasStage = document.getElementById('canvasStage');

        const renderAssetThumbs = async () => {
            if (!thumbsGrid) return;
            let assets = loadProjectAssets(this.projectId);
            try {
                const idbAssets = await listAssetsFromIDB(this.projectId);
                if (idbAssets.length > 0) {
                    const seen = new Set(idbAssets.map((a) => a.dataUrl));
                    assets = [...idbAssets, ...assets.filter((a) => !seen.has(a.dataUrl))];
                }
            } catch {
                // fallback to localStorage assets
            }
            thumbsGrid.innerHTML = assets.map((a) => `
                <button type="button" class="ed-uploaded-thumb" title="${a.name || 'Asset'} (${a.width}×${a.height})">
                    <img src="${a.dataUrl}" alt="${a.name || 'Uploaded asset'}">
                </button>
            `).join('');
            thumbsGrid.querySelectorAll('.ed-uploaded-thumb').forEach((btn, idx) => {
                btn.addEventListener('click', () => {
                    const asset = assets[idx];
                    if (asset) this.cm.addImageFromDataUrl(asset.dataUrl, asset);
                });
            });
        };

        const handleImageFiles = async (fileList) => {
            const files = Array.from(fileList || []);
            for (const file of files) {
                try {
                    const decoded = await validateAndDecodeImageFile(file);
                    saveProjectAsset(decoded, this.projectId);
                    saveAssetToIDB(decoded, this.projectId).catch(() => {});
                    await renderAssetThumbs();
                    this.cm.addImageFromDataUrl(decoded.dataUrl, decoded);
                    window.showToast?.(`Added ${decoded.name} (${decoded.width}×${decoded.height})`, 'success');
                } catch (err) {
                    window.showToast?.(err.message || 'Could not open image.', 'error');
                }
            }
        };

        uploadInput?.addEventListener('change', (e) => {
            if (e.target.files?.length) handleImageFiles(e.target.files);
            uploadInput.value = '';
        });

        [uploadDrop, canvasStage].forEach((zone) => {
            if (!zone) return;
            zone.addEventListener('dragover', (e) => e.preventDefault());
            zone.addEventListener('drop', (e) => {
                if (e.dataTransfer?.files?.length) {
                    e.preventDefault();
                    handleImageFiles(e.dataTransfer.files);
                }
            });
        });

        window.addEventListener('paste', (e) => {
            const tag = document.activeElement?.tagName?.toLowerCase();
            if (tag === 'input' || tag === 'textarea') return;
            const items = Array.from(e.clipboardData?.items || []);
            const imgItem = items.find((it) => it.type.startsWith('image/'));
            if (imgItem) {
                const file = imgItem.getAsFile();
                if (file) {
                    e.preventDefault();
                    handleImageFiles([file]);
                }
            }
        });

        renderAssetThumbs();

        document.querySelectorAll('.ed-bg-swatch').forEach((swatch) => {
            swatch.addEventListener('click', () => {
                this.cm.setBackgroundColor(swatch.getAttribute('data-bg'));
            });
        });

        const customBg = document.getElementById('customBgColor');
        customBg?.addEventListener('input', () => {
            this.cm.setBackgroundColor(customBg.value);
        });

        document.getElementById('transparentBgBtn')?.addEventListener('click', () => {
            this.cm.setBackgroundColor(null);
            window.showToast?.('Transparent background enabled', 'success');
        });
    }

    _bindTopToolbar() {
        const fileBtn = document.getElementById('fileMenuBtn');
        const fileMenu = document.getElementById('fileMenuDropdown');

        fileBtn?.addEventListener('click', (e) => {
            e.stopPropagation();
            const open = fileMenu.classList.toggle('open');
            fileBtn.setAttribute('aria-expanded', String(open));
        });
        document.addEventListener('click', () => {
            fileMenu?.classList.remove('open');
            fileBtn?.setAttribute('aria-expanded', 'false');
        });

        document.getElementById('fileNewBtn')?.addEventListener('click', () => {
            this.openPageSizeModal?.();
        });

        const doSave = async () => {
            if (this.onSaveRequested) {
                await this.onSaveRequested();
                return;
            }
            try {
                await saveProjectToDevice(this.cm, this.titleInput?.value, this.projectId, this.pageManager);
                this.pageManager?.renderStrip();
                this._markSaved('Saved on this device');
                window.showToast?.('Saved on this device!', 'success');
            } catch {
                saveProject(this.cm, this.titleInput?.value, this.projectId, this.pageManager);
                this._markSaved('Save failed — previous save kept');
                window.showToast?.('Save failed', 'error');
            }
        };

        const doDownload = () => {
            this.openExportModal?.();
        };

        document.getElementById('saveBtn')?.addEventListener('click', doSave);
        document.getElementById('fileSaveBtn')?.addEventListener('click', doSave);
        document.getElementById('downloadBtn')?.addEventListener('click', doDownload);
        document.getElementById('checkDesignBtn')?.addEventListener('click', () => this.openDesignCheckModal?.());
        document.getElementById('fileExportPngBtn')?.addEventListener('click', doDownload);

        document.getElementById('undoBtn')?.addEventListener('click', () => this.history.undo());
        document.getElementById('redoBtn')?.addEventListener('click', () => this.history.redo());

        const panBtn = document.getElementById('panModeBtn');
        panBtn?.addEventListener('click', () => {
            const next = !this.cm.panMode;
            this.cm.setPanMode(next);
            panBtn.setAttribute('aria-pressed', String(next));
        });
    }

    _bindRightPanel() {
        const noSel = document.getElementById('noSelectionState');
        const form = document.getElementById('propsForm');
        const propX = document.getElementById('propX');
        const propY = document.getElementById('propY');
        const propW = document.getElementById('propW');
        const propH = document.getElementById('propH');
        const propAngle = document.getElementById('propAngle');
        const propOpacity = document.getElementById('propOpacity');
        const propOpacityVal = document.getElementById('propOpacityVal');
        const propFill = document.getElementById('propFill');
        const propStroke = document.getElementById('propStroke');

        const syncPropsFromSelection = () => {
            const obj = this.canvas.getActiveObject();
            const rightPanel = document.getElementById('rightPropsPanel');
            if (rightPanel) {
                const prevCollapsed = rightPanel.classList.contains('is-collapsed');
                rightPanel.classList.toggle('is-collapsed', !obj);
                if (prevCollapsed !== !obj) {
                    requestAnimationFrame(() => {
                        const z = this.cm.fitToScreen();
                        this._updateZoomLabel(z);
                    });
                }
            }
            if (!obj) {
                if (noSel) noSel.style.display = '';
                if (form) form.style.display = 'none';
                return;
            }
            if (noSel) noSel.style.display = 'none';
            if (form) form.style.display = 'flex';

            propX.value = Math.round(obj.left || 0);
            propY.value = Math.round(obj.top || 0);
            propW.value = Math.round(obj.getScaledWidth());
            propH.value = Math.round(obj.getScaledHeight());
            propAngle.value = Math.round(obj.angle || 0);
            const op = Math.round((obj.opacity ?? 1) * 100);
            propOpacity.value = op;
            propOpacityVal.textContent = `${op}%`;
            propFill.value = toHexColor(obj.fill, '#6142DB');
            propStroke.value = toHexColor(obj.stroke, '#201D38');
            const swIn = document.getElementById('propStrokeWidth');
            if (swIn) swIn.value = Math.round(obj.strokeWidth || 0);
            const ancSel = document.getElementById('propLayoutAnchor');
            if (ancSel) ancSel.value = obj.layoutAnchor || 'center';
            const sclSel = document.getElementById('propScaleMode');
            if (sclSel) sclSel.value = obj.layoutScaleMode || 'auto';
            const roleSel = document.getElementById('propBrandRole');
            if (roleSel) roleSel.value = obj.brandRole || '';
            const multiAlignSec = document.getElementById('multiAlignSection');
            if (multiAlignSec) multiAlignSec.style.display = obj.type === 'activeSelection' ? 'flex' : 'none';
            const repWrap = document.getElementById('replaceImageWrap');
            if (repWrap) repWrap.style.display = obj.type === 'image' ? 'flex' : 'none';
            if (obj.type === 'image') {
                const frame = obj.frameShape || 'rect';
                document.getElementById('frameRectBtn')?.classList.toggle('active', frame === 'rect');
                document.getElementById('frameRoundedBtn')?.classList.toggle('active', frame === 'rounded');
                document.getElementById('frameCircleBtn')?.classList.toggle('active', frame === 'circle');
                const cropSel = document.getElementById('cropAspectSelect');
                if (cropSel) cropSel.value = obj.cropAspect || 'free';
                const zoomRng = document.getElementById('cropZoomRange');
                if (zoomRng) zoomRng.value = obj.cropZoom || 1;
                const panXIn = document.getElementById('cropPanX');
                if (panXIn) panXIn.value = obj.panX ?? 0.5;
                const panYIn = document.getElementById('cropPanY');
                if (panYIn) panYIn.value = obj.panY ?? 0.5;
            }
            this._syncAdjustProps?.(obj);
            this._syncTextProps?.(obj);
        };

        this.canvas.on('selection:created', syncPropsFromSelection);
        this.canvas.on('selection:updated', syncPropsFromSelection);
        this.canvas.on('selection:cleared', syncPropsFromSelection);
        this.canvas.on('object:modified', syncPropsFromSelection);
        this.canvas.on('object:moving', syncPropsFromSelection);
        this.canvas.on('object:scaling', syncPropsFromSelection);
        this.canvas.on('object:rotating', syncPropsFromSelection);

        const mobileTextDoneBar = document.getElementById('mobileTextDoneBar');
        const mobileTextDoneBtn = document.getElementById('mobileTextDoneBtn');
        this.canvas.on('text:editing:entered', (opt) => {
            if (window.innerWidth <= 768 && mobileTextDoneBar) {
                document.getElementById('leftToolPanel')?.classList.add('is-collapsed');
                document.getElementById('rightPropsPanel')?.classList.add('is-collapsed');
                mobileTextDoneBar.style.display = 'flex';
                requestAnimationFrame(() => this.cm.fitToScreen());
            }
            if (opt?.target?.hiddenTextarea) {
                opt.target.hiddenTextarea.scrollIntoView?.({ block: 'nearest' });
            }
        });
        this.canvas.on('text:editing:exited', () => {
            if (mobileTextDoneBar) mobileTextDoneBar.style.display = 'none';
            syncPropsFromSelection();
        });
        mobileTextDoneBtn?.addEventListener('click', () => {
            const active = this.canvas.getActiveObject();
            if (active?.isEditing) {
                active.exitEditing();
                this.canvas.requestRenderAll();
                this.history.pushState();
            }
            if (mobileTextDoneBar) mobileTextDoneBar.style.display = 'none';
        });

        const updateObj = (fn) => {
            const obj = this.canvas.getActiveObject();
            if (!obj) return;
            fn(obj);
            obj.setCoords();
            this.canvas.requestRenderAll();
            this.history.pushState();
        };

        propX?.addEventListener('change', () => updateObj((o) => o.set('left', Number(propX.value))));
        propY?.addEventListener('change', () => updateObj((o) => o.set('top', Number(propY.value))));
        propW?.addEventListener('change', () => updateObj((o) => {
            const targetW = Math.max(1, Number(propW.value));
            if (o.width) o.set('scaleX', targetW / o.width);
        }));
        propH?.addEventListener('change', () => updateObj((o) => {
            const targetH = Math.max(1, Number(propH.value));
            if (o.height) o.set('scaleY', targetH / o.height);
        }));
        propAngle?.addEventListener('change', () => updateObj((o) => o.set('angle', Number(propAngle.value))));
        propOpacity?.addEventListener('input', () => {
            const val = Number(propOpacity.value);
            propOpacityVal.textContent = `${val}%`;
            const obj = this.canvas.getActiveObject();
            if (obj) {
                obj.set('opacity', val / 100);
                this.canvas.requestRenderAll();
            }
        });
        propOpacity?.addEventListener('change', () => this.history.pushState());
        propFill?.addEventListener('input', () => {
            const obj = this.canvas.getActiveObject();
            if (obj) {
                obj.set('fill', propFill.value);
                this.canvas.requestRenderAll();
            }
        });
        propFill?.addEventListener('change', () => this.history.pushState());
        propStroke?.addEventListener('input', () => {
            const obj = this.canvas.getActiveObject();
            if (obj) {
                obj.set('stroke', propStroke.value);
                if (!obj.strokeWidth) obj.set('strokeWidth', 2);
                this.canvas.requestRenderAll();
            }
        });
        propStroke?.addEventListener('change', () => this.history.pushState());

        const propStrokeWidth = document.getElementById('propStrokeWidth');
        propStrokeWidth?.addEventListener('change', () => updateObj((o) => {
            o.set('strokeWidth', Math.max(0, Number(propStrokeWidth.value) || 0));
        }));

        document.getElementById('duplicateObjBtn')?.addEventListener('click', () => this.cm.duplicateActive());
        document.getElementById('deleteObjBtn')?.addEventListener('click', () => this.cm.deleteActive());

        const mutatePhoto = (opts) => {
            const active = this.canvas.getActiveObject();
            if (!active || active.type !== 'image') return;
            applyImageCropAndFrame(active, opts);
            this.canvas.requestRenderAll();
            syncPropsFromSelection();
            this.history.pushState();
        };

        document.getElementById('frameRectBtn')?.addEventListener('click', () => mutatePhoto({ frameShape: 'rect' }));
        document.getElementById('frameRoundedBtn')?.addEventListener('click', () => mutatePhoto({ frameShape: 'rounded' }));
        document.getElementById('frameCircleBtn')?.addEventListener('click', () => mutatePhoto({ frameShape: 'circle' }));
        document.getElementById('cropAspectSelect')?.addEventListener('change', (e) => mutatePhoto({ aspect: e.target.value }));
        document.getElementById('cropZoomRange')?.addEventListener('input', (e) => mutatePhoto({ zoom: Number(e.target.value) }));
        document.getElementById('cropPanX')?.addEventListener('input', (e) => mutatePhoto({ panX: Number(e.target.value) }));
        document.getElementById('cropPanY')?.addEventListener('input', (e) => mutatePhoto({ panY: Number(e.target.value) }));

        document.getElementById('flipHBtn')?.addEventListener('click', () => {
            const active = this.canvas.getActiveObject();
            if (!active || active.type !== 'image') return;
            active.set('flipX', !active.flipX);
            this.canvas.requestRenderAll();
            this.history.pushState();
        });
        document.getElementById('flipVBtn')?.addEventListener('click', () => {
            const active = this.canvas.getActiveObject();
            if (!active || active.type !== 'image') return;
            active.set('flipY', !active.flipY);
            this.canvas.requestRenderAll();
            this.history.pushState();
        });

        document.getElementById('replaceImageInput')?.addEventListener('change', async (e) => {
            const file = e.target.files?.[0];
            const active = this.canvas.getActiveObject();
            if (!file || !active || active.type !== 'image') return;
            try {
                const decoded = await validateAndDecodeImageFile(file);
                saveProjectAsset(decoded, this.projectId);
                replacePhotoPreservingFrame(active, decoded, () => {
                    this.canvas.requestRenderAll();
                    syncPropsFromSelection();
                    this.history.pushState();
                    window.showToast?.('Photo replaced while preserving frame!', 'success');
                });
            } catch (err) {
                window.showToast?.(err.message || 'Could not replace photo.', 'error');
            }
            e.target.value = '';
        });
    }

    _bindAdjustPhotoControls() {
        const listEl = document.getElementById('adjustSlidersList');
        const resetAllBtn = document.getElementById('adjResetAllBtn');
        const beforeAfterBtn = document.getElementById('adjBeforeAfterBtn');
        if (!listEl) return;

        listEl.innerHTML = ADJUSTMENT_SPECS.map((spec) => `
            <div class="ed-adj-row">
                <div class="ed-adj-head">
                    <label for="adj_${spec.key}">${spec.label}</label>
                    <span>
                        <span id="adjVal_${spec.key}">${spec.defaultVal}</span>
                        <button type="button" class="ed-adj-reset" data-adj-reset="${spec.key}" title="Reset ${spec.label}" aria-label="Reset ${spec.label}">&#8634;</button>
                    </span>
                </div>
                <input type="range" id="adj_${spec.key}" min="${spec.min}" max="${spec.max}" step="${spec.step}" value="${spec.defaultVal}" data-adj-key="${spec.key}">
            </div>
        `).join('');

        this._syncAdjustProps = (obj) => {
            if (!obj || obj.type !== 'image') return;
            const adj = cloneAdjustments(obj.photoAdjustments);
            ADJUSTMENT_SPECS.forEach((spec) => {
                const input = document.getElementById(`adj_${spec.key}`);
                const valEl = document.getElementById(`adjVal_${spec.key}`);
                if (input) input.value = adj[spec.key];
                if (valEl) valEl.textContent = String(adj[spec.key]);
            });
        };

        let rafId = null;
        const scheduleFilterApply = (active, adj) => {
            if (rafId) cancelAnimationFrame(rafId);
            rafId = requestAnimationFrame(() => {
                applyAdjustmentsToImage(active, adj);
                this.canvas.requestRenderAll();
            });
        };

        listEl.querySelectorAll('input[data-adj-key]').forEach((input) => {
            input.addEventListener('input', () => {
                const key = input.getAttribute('data-adj-key');
                const val = Number(input.value);
                const valEl = document.getElementById(`adjVal_${key}`);
                if (valEl) valEl.textContent = String(val);

                const active = this.canvas.getActiveObject();
                if (!active || active.type !== 'image') return;
                const next = cloneAdjustments(active.photoAdjustments);
                next[key] = val;
                scheduleFilterApply(active, next);
            });

            input.addEventListener('change', () => {
                const active = this.canvas.getActiveObject();
                if (!active || active.type !== 'image') return;
                this.history.pushState();
            });
        });

        listEl.querySelectorAll('[data-adj-reset]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const key = btn.getAttribute('data-adj-reset');
                const active = this.canvas.getActiveObject();
                if (!active || active.type !== 'image') return;
                const next = cloneAdjustments(active.photoAdjustments);
                next[key] = 0;
                applyAdjustmentsToImage(active, next);
                this.canvas.requestRenderAll();
                this._syncAdjustProps(active);
                this.history.pushState();
            });
        });

        resetAllBtn?.addEventListener('click', () => {
            const active = this.canvas.getActiveObject();
            if (!active || active.type !== 'image') return;
            applyAdjustmentsToImage(active, { ...DEFAULT_ADJUSTMENTS });
            this.canvas.requestRenderAll();
            this._syncAdjustProps(active);
            this.history.pushState();
            window.showToast?.('Photo adjustments reset', 'success');
        });

        if (beforeAfterBtn) {
            const showBefore = () => {
                const active = this.canvas.getActiveObject();
                if (!active || active.type !== 'image') return;
                active.filters = [];
                active.applyFilters();
                this.canvas.requestRenderAll();
            };
            const showAfter = () => {
                const active = this.canvas.getActiveObject();
                if (!active || active.type !== 'image') return;
                applyAdjustmentsToImage(active);
                this.canvas.requestRenderAll();
            };
            beforeAfterBtn.addEventListener('mousedown', showBefore);
            beforeAfterBtn.addEventListener('touchstart', showBefore, { passive: true });
            beforeAfterBtn.addEventListener('mouseup', showAfter);
            beforeAfterBtn.addEventListener('mouseleave', showAfter);
            beforeAfterBtn.addEventListener('touchend', showAfter);
        }
    }

    _bindTypographyControls() {
        const textSection = document.getElementById('textPropsSection');
        const fontBtn = document.getElementById('fontPickerBtn');
        const fontLabel = document.getElementById('fontPickerLabel');
        const fontPop = document.getElementById('fontPickerPopover');
        const fontSearch = document.getElementById('fontSearchInput');
        const fontListEl = document.getElementById('fontListContainer');
        const customFontInput = document.getElementById('customFontUploadInput');

        const propFontSize = document.getElementById('propFontSize');
        const propFontWeight = document.getElementById('propFontWeight');
        const propLineHeight = document.getElementById('propLineHeight');
        const propCharSpacing = document.getElementById('propCharSpacing');
        const propTextEffect = document.getElementById('propTextEffect');
        const propEffectIntensity = document.getElementById('propEffectIntensity');

        const btnBold = document.getElementById('btnBold');
        const btnItalic = document.getElementById('btnItalic');
        const btnUnderline = document.getElementById('btnUnderline');
        const btnStrike = document.getElementById('btnStrike');
        const btnUpper = document.getElementById('btnUpper');
        const btnLower = document.getElementById('btnLower');

        let activeFontTab = 'all';
        let copiedStyle = null;

        this._syncTextProps = (obj) => {
            if (!textSection) return;
            if (!isTextObject(obj)) {
                textSection.style.display = 'none';
                fontPop?.classList.remove('open');
                return;
            }
            textSection.style.display = 'flex';
            if (fontLabel) fontLabel.textContent = obj.fontFamily || 'Inter';
            if (propFontSize) propFontSize.value = Math.round(obj.fontSize || 32);
            if (propFontWeight) propFontWeight.value = String(obj.fontWeight === 'bold' ? 700 : (obj.fontWeight || 400));
            if (propLineHeight) propLineHeight.value = Number(obj.lineHeight || 1.2).toFixed(2);
            if (propCharSpacing) propCharSpacing.value = Math.round(obj.charSpacing || 0);
            if (propTextEffect) propTextEffect.value = obj.textEffect || 'none';

            btnBold?.classList.toggle('active', obj.fontWeight === 'bold' || Number(obj.fontWeight) >= 700);
            btnItalic?.classList.toggle('active', obj.fontStyle === 'italic');
            btnUnderline?.classList.toggle('active', Boolean(obj.underline));
            btnStrike?.classList.toggle('active', Boolean(obj.linethrough));
        };

        const renderFontList = () => {
            if (!fontListEl) return;
            const q = (fontSearch?.value || '').trim().toLowerCase();
            const favs = getFavoriteFonts();
            const recents = getRecentFonts();
            const activeObj = this.canvas.getActiveObject();
            const currentFam = activeObj?.fontFamily || '';

            const fonts = getAllFonts().filter((f) => {
                if (q && !f.family.toLowerCase().includes(q)) return false;
                if (activeFontTab === 'fav') return favs.includes(f.family);
                if (activeFontTab === 'recent') return recents.includes(f.family);
                if (activeFontTab !== 'all') return f.category === activeFontTab;
                return true;
            });

            fontListEl.innerHTML = fonts.slice(0, 60).map((f) => {
                const isFav = favs.includes(f.family);
                return `
                    <div class="ed-font-item ${f.family === currentFam ? 'active' : ''}" data-font="${f.family}">
                        <span style="font-family:'${f.family}', sans-serif; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${f.family}</span>
                        <button type="button" class="ed-font-fav-btn ${isFav ? 'saved' : ''}" data-fav-font="${f.family}" aria-label="Toggle favourite font">
                            <i class="${isFav ? 'ph-fill' : 'ph-bold'} ph-star"></i>
                        </button>
                    </div>
                `;
            }).join('') || `<p style="font-size:0.78rem; color:var(--text-muted); padding:8px;">No matching fonts</p>`;

            // Lazy-load visible font previews
            fonts.slice(0, 12).forEach((f) => loadFont(f.family));

            fontListEl.querySelectorAll('.ed-font-item').forEach((row) => {
                row.addEventListener('click', async (e) => {
                    if (e.target.closest('[data-fav-font]')) return;
                    const family = row.getAttribute('data-font');
                    const obj = this.canvas.getActiveObject();
                    if (!isTextObject(obj)) return;
                    await loadFont(family);
                    obj.set('fontFamily', family);
                    recordRecentFont(family);
                    if (fontLabel) fontLabel.textContent = family;
                    this.canvas.requestRenderAll();
                    this.history.pushState();
                    fontPop?.classList.remove('open');
                });
            });

            fontListEl.querySelectorAll('[data-fav-font]').forEach((btn) => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    toggleFavoriteFont(btn.getAttribute('data-fav-font'));
                    renderFontList();
                });
            });
        };

        fontBtn?.addEventListener('click', (e) => {
            e.stopPropagation();
            const open = fontPop.classList.toggle('open');
            if (open) renderFontList();
        });
        fontPop?.addEventListener('click', (e) => e.stopPropagation());
        document.addEventListener('click', () => fontPop?.classList.remove('open'));
        fontSearch?.addEventListener('input', renderFontList);

        document.querySelectorAll('#fontFilterTabs button').forEach((tab) => {
            tab.addEventListener('click', () => {
                activeFontTab = tab.getAttribute('data-ftab');
                document.querySelectorAll('#fontFilterTabs button').forEach((b) => b.classList.toggle('active', b === tab));
                renderFontList();
            });
        });

        customFontInput?.addEventListener('change', async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
                const fam = await registerCustomFontFile(file);
                const obj = this.canvas.getActiveObject();
                if (isTextObject(obj)) {
                    obj.set('fontFamily', fam);
                    if (fontLabel) fontLabel.textContent = fam;
                    this.canvas.requestRenderAll();
                    this.history.pushState();
                }
                renderFontList();
                window.showToast?.(`Loaded custom font: ${fam}`, 'success');
            } catch {
                window.showToast?.('Failed to load font file', 'error');
            }
            customFontInput.value = '';
        });

        const mutateText = (fn) => {
            const obj = this.canvas.getActiveObject();
            if (!isTextObject(obj)) return;
            fn(obj);
            obj.setCoords();
            this.canvas.requestRenderAll();
            this._syncTextProps(obj);
            this.history.pushState();
        };

        propFontSize?.addEventListener('change', () => mutateText((o) => o.set('fontSize', Math.max(8, Number(propFontSize.value) || 24))));
        propFontWeight?.addEventListener('change', () => mutateText((o) => o.set('fontWeight', propFontWeight.value)));
        propLineHeight?.addEventListener('change', () => mutateText((o) => o.set('lineHeight', Math.max(0.6, Number(propLineHeight.value) || 1.2))));
        propCharSpacing?.addEventListener('change', () => mutateText((o) => o.set('charSpacing', Number(propCharSpacing.value) || 0)));

        btnBold?.addEventListener('click', () => mutateText((o) => o.set('fontWeight', Number(o.fontWeight) >= 700 || o.fontWeight === 'bold' ? '400' : '700')));
        btnItalic?.addEventListener('click', () => mutateText((o) => o.set('fontStyle', o.fontStyle === 'italic' ? 'normal' : 'italic')));
        btnUnderline?.addEventListener('click', () => mutateText((o) => o.set('underline', !o.underline)));
        btnStrike?.addEventListener('click', () => mutateText((o) => o.set('linethrough', !o.linethrough)));
        btnUpper?.addEventListener('click', () => mutateText((o) => o.set('text', (o.text || '').toUpperCase())));
        btnLower?.addEventListener('click', () => mutateText((o) => o.set('text', (o.text || '').toLowerCase())));

        document.getElementById('btnAlignLeft')?.addEventListener('click', () => mutateText((o) => o.set('textAlign', 'left')));
        document.getElementById('btnAlignCenter')?.addEventListener('click', () => mutateText((o) => o.set('textAlign', 'center')));
        document.getElementById('btnAlignRight')?.addEventListener('click', () => mutateText((o) => o.set('textAlign', 'right')));
        document.getElementById('btnAlignJustify')?.addEventListener('click', () => mutateText((o) => o.set('textAlign', 'justify')));

        document.getElementById('btnBulletList')?.addEventListener('click', () => mutateText((o) => toggleListFormat(o, 'bullet')));
        document.getElementById('btnNumberList')?.addEventListener('click', () => mutateText((o) => toggleListFormat(o, 'number')));
        document.getElementById('btnParaSpacing')?.addEventListener('click', () => mutateText((o) => o.set('lineHeight', Number(((o.lineHeight || 1.2) + 0.25).toFixed(2)))));
        document.getElementById('btnAutoFit')?.addEventListener('click', () => mutateText((o) => autoFitText(o)));

        const applyEffectFromControls = () => mutateText((o) => {
            applyTextEffect(o, propTextEffect?.value || 'none', Number(propEffectIntensity?.value) || 1);
        });
        propTextEffect?.addEventListener('change', applyEffectFromControls);
        propEffectIntensity?.addEventListener('change', applyEffectFromControls);

        document.getElementById('btnCopyTextStyle')?.addEventListener('click', () => {
            const obj = this.canvas.getActiveObject();
            copiedStyle = extractTextStyle(obj);
            if (copiedStyle) window.showToast?.('Text style copied!', 'success');
        });
        document.getElementById('btnPasteTextStyle')?.addEventListener('click', async () => {
            const obj = this.canvas.getActiveObject();
            if (!copiedStyle || !isTextObject(obj)) return;
            await applyExtractedTextStyle(obj, copiedStyle);
            this.canvas.requestRenderAll();
            this._syncTextProps(obj);
            this.history.pushState();
            window.showToast?.('Text style pasted!', 'success');
        });
    }

    _bindBottomToolbar() {
        document.getElementById('zoomInBtn')?.addEventListener('click', () => {
            const z = this.cm.setZoom(Number((this.cm.zoom + 0.1).toFixed(2)));
            this._updateZoomLabel(z);
        });
        document.getElementById('zoomOutBtn')?.addEventListener('click', () => {
            const z = this.cm.setZoom(Number((this.cm.zoom - 0.1).toFixed(2)));
            this._updateZoomLabel(z);
        });
        document.getElementById('fitScreenBtn')?.addEventListener('click', () => {
            const z = this.cm.fitToScreen();
            this._updateZoomLabel(z);
        });
        document.getElementById('actualSizeBtn')?.addEventListener('click', () => {
            const z = this.cm.setZoom(1);
            this._updateZoomLabel(z);
        });

        document.getElementById('openPageSizeBtn')?.addEventListener('click', () => {
            this.openPageSizeModal?.();
        });
    }

    updateDimsLabel() {
        if (this.dimsLabel) {
            this.dimsLabel.textContent = `${this.cm.logicalWidth} × ${this.cm.logicalHeight} px`;
        }
    }

    _bindGuidesPanel() {
        if (!this.guides) return;
        const bindCheck = (id, key) => {
            const el = document.getElementById(id);
            el?.addEventListener('change', () => {
                this.guides.state[key] = el.checked;
                this.guides.updateAll();
            });
        };
        const bindNum = (id, key) => {
            const el = document.getElementById(id);
            el?.addEventListener('input', () => {
                this.guides.state[key] = Math.max(4, Number(el.value) || 20);
                this.guides.updateAll();
            });
        };

        bindCheck('toggleRulers', 'showRulers');
        bindCheck('toggleGrid', 'showGrid');
        bindCheck('toggleSnapGrid', 'snapToGrid');
        bindCheck('toggleSmartAlign', 'smartAlign');
        bindCheck('toggleMargins', 'showMargins');
        bindCheck('toggleBleed', 'showBleed');
        bindCheck('toggleSafeArea', 'showSafeArea');
        bindNum('marginSizeInput', 'marginSize');
        bindNum('bleedSizeInput', 'bleedSize');
        bindNum('safeAreaSizeInput', 'safeAreaSize');

        document.getElementById('addHGuideBtn')?.addEventListener('click', () => this.guides.addGuide('h'));
        document.getElementById('addVGuideBtn')?.addEventListener('click', () => this.guides.addGuide('v'));
        document.getElementById('clearGuidesBtn')?.addEventListener('click', () => this.guides.clearGuides());
    }

    _bindPageSizeModal() {
        const modal = document.getElementById('createDesignModal');
        const closeBtn = document.getElementById('closePageSizeModal');
        const presetGrid = document.getElementById('presetGridPane');
        const customPane = document.getElementById('customSizePane');
        const widthInput = document.getElementById('customWidthInput');
        const heightInput = document.getElementById('customHeightInput');
        const unitSelect = document.getElementById('customUnitSelect');
        const dpiSelect = document.getElementById('customDpiSelect');
        const aspectBtn = document.getElementById('aspectLockBtn');
        const orientBtn = document.getElementById('orientationToggleBtn');
        const swapBtn = document.getElementById('swapDimsBtn');
        const pixelPreview = document.getElementById('customPixelPreview');
        const dimWarning = document.getElementById('customDimWarning');

        let activeTab = 'social';
        let selectedWidthPx = this.cm.logicalWidth;
        let selectedHeightPx = this.cm.logicalHeight;
        let aspectLocked = false;
        let lockedRatio = selectedWidthPx / selectedHeightPx;
        let currentUnit = 'px';

        const updatePreviewAndValidation = () => {
            const dpi = Number(dpiSelect?.value) || 96;
            const rawW = toPixels(widthInput?.value, currentUnit, dpi);
            const rawH = toPixels(heightInput?.value, currentUnit, dpi);
            const res = validateDimensions(rawW, rawH);

            selectedWidthPx = res.widthPx;
            selectedHeightPx = res.heightPx;

            if (pixelPreview) {
                pixelPreview.textContent = `Output: ${res.widthPx} × ${res.heightPx} px (${dpi} DPI)`;
            }
            if (dimWarning) {
                if (res.warning) {
                    dimWarning.style.display = 'block';
                    dimWarning.textContent = res.warning;
                } else {
                    dimWarning.style.display = 'none';
                }
            }
            if (orientBtn) {
                const isPortrait = res.heightPx > res.widthPx;
                orientBtn.innerHTML = `<i class="ph-bold ph-device-mobile"></i> ${isPortrait ? 'Portrait' : 'Landscape'}`;
            }
        };

        const renderPresets = (catKey) => {
            if (!presetGrid) return;
            const list = PAGE_PRESETS[catKey] || [];
            presetGrid.innerHTML = list.map((p) => {
                const pxW = toPixels(p.width, p.unit, p.dpi);
                const pxH = toPixels(p.height, p.unit, p.dpi);
                const v = validateDimensions(pxW, pxH);
                const sub = p.unit === 'px'
                    ? `${p.width} × ${p.height} px`
                    : `${p.width} × ${p.height} ${p.unit} (${v.widthPx}×${v.heightPx} px)`;
                return `
                    <button type="button" class="ed-preset-card" data-pw="${v.widthPx}" data-ph="${v.heightPx}" data-name="${p.name}">
                        <strong>${p.name}</strong>
                        <span>${sub}</span>
                    </button>
                `;
            }).join('');

            presetGrid.querySelectorAll('.ed-preset-card').forEach((card) => {
                card.addEventListener('click', () => {
                    presetGrid.querySelectorAll('.ed-preset-card').forEach((c) => c.classList.remove('selected'));
                    card.classList.add('selected');
                    selectedWidthPx = Number(card.getAttribute('data-pw'));
                    selectedHeightPx = Number(card.getAttribute('data-ph'));
                    if (widthInput) widthInput.value = fromPixels(selectedWidthPx, currentUnit, Number(dpiSelect?.value) || 96);
                    if (heightInput) heightInput.value = fromPixels(selectedHeightPx, currentUnit, Number(dpiSelect?.value) || 96);
                    lockedRatio = selectedWidthPx / selectedHeightPx;
                    updatePreviewAndValidation();
                });
            });
        };

        document.querySelectorAll('.ed-size-tab').forEach((tab) => {
            tab.addEventListener('click', () => {
                activeTab = tab.getAttribute('data-size-tab');
                document.querySelectorAll('.ed-size-tab').forEach((t) => t.classList.toggle('active', t === tab));
                if (activeTab === 'custom') {
                    if (presetGrid) presetGrid.style.display = 'none';
                    if (customPane) customPane.style.display = 'block';
                    updatePreviewAndValidation();
                } else {
                    if (presetGrid) presetGrid.style.display = 'grid';
                    if (customPane) customPane.style.display = 'none';
                    renderPresets(activeTab);
                }
            });
        });

        widthInput?.addEventListener('input', () => {
            if (aspectLocked && lockedRatio > 0 && heightInput) {
                heightInput.value = Number(((Number(widthInput.value) || 0) / lockedRatio).toFixed(2));
            }
            updatePreviewAndValidation();
        });
        heightInput?.addEventListener('input', () => {
            if (aspectLocked && lockedRatio > 0 && widthInput) {
                widthInput.value = Number(((Number(heightInput.value) || 0) * lockedRatio).toFixed(2));
            }
            updatePreviewAndValidation();
        });

        unitSelect?.addEventListener('change', () => {
            const dpi = Number(dpiSelect?.value) || 96;
            const prevPxW = selectedWidthPx;
            const prevPxH = selectedHeightPx;
            currentUnit = unitSelect.value;
            if (widthInput) widthInput.value = fromPixels(prevPxW, currentUnit, dpi);
            if (heightInput) heightInput.value = fromPixels(prevPxH, currentUnit, dpi);
            updatePreviewAndValidation();
        });
        dpiSelect?.addEventListener('change', updatePreviewAndValidation);

        aspectBtn?.addEventListener('click', () => {
            aspectLocked = !aspectLocked;
            const w = Number(widthInput?.value) || 1;
            const h = Number(heightInput?.value) || 1;
            lockedRatio = w / h;
            aspectBtn.setAttribute('aria-pressed', String(aspectLocked));
            aspectBtn.innerHTML = `<i class="ph-bold ${aspectLocked ? 'ph-lock' : 'ph-lock-open'}"></i> ${aspectLocked ? 'Ratio Locked' : 'Lock Ratio'}`;
        });

        const swapDimensions = () => {
            if (!widthInput || !heightInput) return;
            const tmp = widthInput.value;
            widthInput.value = heightInput.value;
            heightInput.value = tmp;
            if (aspectLocked && lockedRatio > 0) lockedRatio = 1 / lockedRatio;
            updatePreviewAndValidation();
        };

        swapBtn?.addEventListener('click', swapDimensions);
        orientBtn?.addEventListener('click', swapDimensions);

        const closeModal = () => modal?.classList.remove('open');
        this.openPageSizeModal = () => {
            selectedWidthPx = this.cm.logicalWidth;
            selectedHeightPx = this.cm.logicalHeight;
            const dpi = Number(dpiSelect?.value) || 96;
            if (widthInput) widthInput.value = fromPixels(selectedWidthPx, currentUnit, dpi);
            if (heightInput) heightInput.value = fromPixels(selectedHeightPx, currentUnit, dpi);
            renderPresets(activeTab === 'custom' ? 'social' : activeTab);
            updatePreviewAndValidation();
            modal?.classList.add('open');
        };

        closeBtn?.addEventListener('click', closeModal);
        modal?.addEventListener('click', (e) => {
            if (e.target === modal) closeModal();
        });

        document.getElementById('applyNewDesignBtn')?.addEventListener('click', () => {
            this.canvas.clear();
            this.cm.setBackgroundColor('#FFFFFF');
            this.cm.setDimensions(selectedWidthPx, selectedHeightPx);
            const z = this.cm.fitToScreen();
            this._updateZoomLabel(z);
            this.updateDimsLabel();
            clearSavedProject();
            if (this.titleInput) this.titleInput.value = 'Untitled Design';
            this.history.pushState();
            this.layers.render();
            this._markSaved('New canvas');
            closeModal();
        });

        document.getElementById('resizeCropBtn')?.addEventListener('click', () => {
            resizeExistingCanvas(this.cm, selectedWidthPx, selectedHeightPx, false);
            const z = this.cm.fitToScreen();
            this._updateZoomLabel(z);
            this.updateDimsLabel();
            this.history.pushState();
            closeModal();
            window.showToast?.(`Canvas resized to ${selectedWidthPx} × ${selectedHeightPx} px`, 'success');
        });

        document.getElementById('resizeScaleBtn')?.addEventListener('click', () => {
            resizeExistingCanvas(this.cm, selectedWidthPx, selectedHeightPx, true);
            const z = this.cm.fitToScreen();
            this._updateZoomLabel(z);
            this.updateDimsLabel();
            this.history.pushState();
            closeModal();
            window.showToast?.(`Canvas & content scaled to ${selectedWidthPx} × ${selectedHeightPx} px`, 'success');
        });
    }

    _bindColorStudio() {
        const targetSelect = document.getElementById('csTargetSelect');
        const picker = document.getElementById('csNativePicker');
        const hexInput = document.getElementById('csHexInput');
        const rIn = document.getElementById('csR');
        const gIn = document.getElementById('csG');
        const bIn = document.getElementById('csB');
        const hIn = document.getElementById('csH');
        const sIn = document.getElementById('csS');
        const lIn = document.getElementById('csL');
        const alphaIn = document.getElementById('csAlpha');
        const alphaVal = document.getElementById('csAlphaVal');
        const contrastBadge = document.getElementById('csContrastBadge');

        let curHex = '#6142DB';
        let curAlpha = 1;
        let gradType = 'linear';
        let gradAngle = 135;
        let gradStops = [
            { offset: 0, color: '#6142DB', alpha: 1 },
            { offset: 1, color: '#75E2BF', alpha: 1 },
        ];

        const renderSwatchRow = (elId, list, onPick) => {
            const el = document.getElementById(elId);
            if (!el) return;
            el.innerHTML = list.map((c) => `
                <button type="button" class="ed-mini-swatch" data-swatch="${c}" style="background:${c};" title="${c}" aria-label="Colour ${c}"></button>
            `).join('');
            el.querySelectorAll('[data-swatch]').forEach((btn) => {
                btn.addEventListener('click', () => onPick(btn.getAttribute('data-swatch')));
            });
        };

        const refreshAllLists = () => {
            renderSwatchRow('docColorsRow', extractDocumentColors(this.canvas), (c) => setFromHex(c, true));
            renderSwatchRow('recentColorsRow', getRecentColors(), (c) => setFromHex(c, true));
            renderSwatchRow('favColorsRow', getFavoriteColors(), (c) => setFromHex(c, true));

            const harmBox = document.getElementById('harmoniesBox');
            if (harmBox) {
                const groups = [
                    ['Comp', getComplementary(curHex)],
                    ['Analog', getAnalogous(curHex)],
                    ['Mono', getMonochromatic(curHex)],
                ];
                harmBox.innerHTML = groups.map(([lbl, cols]) => `
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
                        <span style="font-size:0.7rem; font-weight:800; color:var(--text-muted);">${lbl}</span>
                        <div class="ed-swatch-row">${cols.map((c) => `<button type="button" class="ed-mini-swatch" data-swatch="${c}" style="background:${c};" title="${c}"></button>`).join('')}</div>
                    </div>
                `).join('');
                harmBox.querySelectorAll('[data-swatch]').forEach((b) => {
                    b.addEventListener('click', () => setFromHex(b.getAttribute('data-swatch'), true));
                });
            }

            const palBox = document.getElementById('palettesContainer');
            if (palBox) {
                const allPalettes = [...getBrandPalettes(), ...DEFAULT_PALETTES];
                palBox.innerHTML = allPalettes.map((p, idx) => `
                    <div class="ed-palette-card">
                        <div class="ed-palette-head">
                            <span>${p.name}</span>
                            <button type="button" class="ed-btn" data-theme-idx="${idx}" style="padding:2px 6px; font-size:0.66rem;">Apply Theme</button>
                        </div>
                        <div class="ed-swatch-row">${p.colors.map((c) => `<button type="button" class="ed-mini-swatch" data-swatch="${c}" style="background:${c};" title="${c}"></button>`).join('')}</div>
                    </div>
                `).join('');
                palBox.querySelectorAll('[data-swatch]').forEach((b) => {
                    b.addEventListener('click', () => setFromHex(b.getAttribute('data-swatch'), true));
                });
                palBox.querySelectorAll('[data-theme-idx]').forEach((btn) => {
                    btn.addEventListener('click', () => {
                        const pal = allPalettes[Number(btn.getAttribute('data-theme-idx'))];
                        if (!pal || !pal.colors.length) return;
                        this.cm.setBackgroundColor(pal.colors[pal.colors.length - 1]);
                        this.canvas.getObjects().forEach((obj, i) => {
                            const c = pal.colors[i % pal.colors.length];
                            applyColorToObject(obj, 'fill', c);
                        });
                        this.canvas.requestRenderAll();
                        this.history.pushState();
                        refreshAllLists();
                        window.showToast?.(`Applied "${pal.name}" theme`, 'success');
                    });
                });
            }
        };

        const applyCurrentColor = () => {
            const { r, g, b } = hexToRgb(curHex);
            const css = rgbaToCss(r, g, b, curAlpha);
            const target = targetSelect?.value || 'fill';

            if (target === 'background') {
                this.cm.setBackgroundColor(css);
            } else {
                const active = this.canvas.getActiveObject();
                if (active) {
                    if (active.type === 'activeSelection') {
                        active.forEachObject((o) => applyColorToObject(o, target, css));
                    } else {
                        applyColorToObject(active, target, css);
                    }
                    this.canvas.requestRenderAll();
                    this.history.pushState();
                }
            }
            recordRecentColor(curHex);
            refreshAllLists();
        };

        const syncInputs = () => {
            const { r, g, b } = hexToRgb(curHex);
            const { h, s, l } = rgbToHsl(r, g, b);
            if (picker) picker.value = curHex;
            if (hexInput) hexInput.value = curHex;
            if (rIn) rIn.value = r;
            if (gIn) gIn.value = g;
            if (bIn) bIn.value = b;
            if (hIn) hIn.value = h;
            if (sIn) sIn.value = s;
            if (lIn) lIn.value = l;
            if (alphaIn) alphaIn.value = Math.round(curAlpha * 100);
            if (alphaVal) alphaVal.textContent = `${Math.round(curAlpha * 100)}%`;

            if (contrastBadge) {
                const bg = typeof this.canvas.backgroundColor === 'string' ? this.canvas.backgroundColor : '#FFFFFF';
                const c = getContrastRatio(curHex, bg);
                const level = c.aaaNormal ? 'AAA' : (c.aaNormal ? 'AA' : (c.aaLarge ? 'AA Large' : 'Low'));
                contrastBadge.textContent = `Contrast vs BG: ${c.ratio}:1 (${level})`;
            }
        };

        const setFromHex = (hex, apply = false) => {
            const clean = String(hex || '').trim();
            if (!/^#?[0-9a-f]{6}$/i.test(clean)) return;
            curHex = (clean.startsWith('#') ? clean : `#${clean}`).toUpperCase();
            syncInputs();
            if (apply) applyCurrentColor();
        };

        picker?.addEventListener('input', () => setFromHex(picker.value, true));
        hexInput?.addEventListener('change', () => setFromHex(hexInput.value, true));

        [rIn, gIn, bIn].forEach((el) => el?.addEventListener('change', () => {
            setFromHex(rgbToHex(rIn.value, gIn.value, bIn.value), true);
        }));
        [hIn, sIn, lIn].forEach((el) => el?.addEventListener('change', () => {
            const { r, g, b } = hslToRgb(Number(hIn.value), Number(sIn.value), Number(lIn.value));
            setFromHex(rgbToHex(r, g, b), true);
        }));
        alphaIn?.addEventListener('input', () => {
            curAlpha = clamp(Number(alphaIn.value) / 100, 0, 1);
            if (alphaVal) alphaVal.textContent = `${Math.round(curAlpha * 100)}%`;
            applyCurrentColor();
        });

        document.getElementById('csSaveFavBtn')?.addEventListener('click', () => {
            const saved = toggleFavoriteColor(curHex);
            refreshAllLists();
            window.showToast?.(saved ? `Saved ${curHex} to favourites` : `Removed ${curHex} from favourites`, 'success');
        });

        document.getElementById('csEyedropperBtn')?.addEventListener('click', async () => {
            if (window.EyeDropper) {
                try {
                    const res = await new window.EyeDropper().open();
                    setFromHex(res.sRGBHex, true);
                    return;
                } catch {
                    return;
                }
            }
            window.showToast?.('Click anywhere on the canvas to pick a colour', 'success');
            const pickOnce = (opt) => {
                const p = this.canvas.getPointer(opt.e, true);
                const ctx = this.canvas.getContext('2d');
                const px = ctx.getImageData(Math.round(p.x), Math.round(p.y), 1, 1).data;
                setFromHex(rgbToHex(px[0], px[1], px[2]), true);
                this.canvas.off('mouse:down', pickOnce);
            };
            this.canvas.on('mouse:down', pickOnce);
        });

        // Gradient Studio
        const gradPreview = document.getElementById('gradPreviewBar');
        const gradStopsList = document.getElementById('gradStopsList');
        const gradTypeSel = document.getElementById('gradTypeSelect');
        const gradAngleIn = document.getElementById('gradAngleInput');

        const renderGradientUI = () => {
            if (gradPreview) {
                const stopsCss = gradStops.map((s) => `${s.color} ${Math.round(s.offset * 100)}%`).join(', ');
                gradPreview.style.background = gradType === 'radial'
                    ? `radial-gradient(circle, ${stopsCss})`
                    : `linear-gradient(${gradAngle}deg, ${stopsCss})`;
            }
            if (gradStopsList) {
                gradStopsList.innerHTML = gradStops.map((s, idx) => `
                    <div class="ed-grad-stop-row">
                        <input type="color" value="${s.color}" data-gstop-col="${idx}" aria-label="Stop colour">
                        <input type="number" value="${Math.round(s.offset * 100)}" min="0" max="100" data-gstop-off="${idx}" aria-label="Stop offset %">
                        <input type="number" value="${Math.round((s.alpha ?? 1) * 100)}" min="0" max="100" data-gstop-alp="${idx}" aria-label="Stop alpha %">
                        ${gradStops.length > 2 ? `<button type="button" class="ed-icon-btn" style="width:24px;height:24px;" data-gstop-del="${idx}" aria-label="Remove stop">&times;</button>` : ''}
                    </div>
                `).join('');

                gradStopsList.querySelectorAll('[data-gstop-col]').forEach((el) => el.addEventListener('input', () => {
                    gradStops[Number(el.getAttribute('data-gstop-col'))].color = el.value.toUpperCase();
                    renderGradientUI();
                }));
                gradStopsList.querySelectorAll('[data-gstop-off]').forEach((el) => el.addEventListener('change', () => {
                    gradStops[Number(el.getAttribute('data-gstop-off'))].offset = clamp(Number(el.value) / 100, 0, 1);
                    renderGradientUI();
                }));
                gradStopsList.querySelectorAll('[data-gstop-alp]').forEach((el) => el.addEventListener('change', () => {
                    gradStops[Number(el.getAttribute('data-gstop-alp'))].alpha = clamp(Number(el.value) / 100, 0, 1);
                    renderGradientUI();
                }));
                gradStopsList.querySelectorAll('[data-gstop-del]').forEach((el) => el.addEventListener('click', () => {
                    gradStops.splice(Number(el.getAttribute('data-gstop-del')), 1);
                    renderGradientUI();
                }));
            }
        };

        gradTypeSel?.addEventListener('change', () => { gradType = gradTypeSel.value; renderGradientUI(); });
        gradAngleIn?.addEventListener('input', () => { gradAngle = Number(gradAngleIn.value) || 0; renderGradientUI(); });
        document.getElementById('addGradStopBtn')?.addEventListener('click', () => {
            gradStops.push({ offset: 0.5, color: curHex, alpha: 1 });
            gradStops.sort((a, b) => a.offset - b.offset);
            renderGradientUI();
        });
        document.getElementById('applyGradBtn')?.addEventListener('click', () => {
            const obj = this.canvas.getActiveObject();
            if (!obj) {
                window.showToast?.('Select an object first to apply gradient', 'error');
                return;
            }
            const grad = buildFabricGradient(obj, { type: gradType, angle: gradAngle, stops: gradStops });
            obj.set('fill', grad);
            this.canvas.requestRenderAll();
            this.history.pushState();
            refreshAllLists();
        });

        const gradPresetsEl = document.getElementById('gradPresetsList');
        if (gradPresetsEl) {
            gradPresetsEl.innerHTML = GRADIENT_PRESETS.map((gp, i) => `
                <button type="button" class="ed-mini-swatch" data-gpreset="${i}" title="${gp.name}" style="background:linear-gradient(${gp.angle}deg, ${gp.stops.map((s) => s.color).join(',')});"></button>
            `).join('');
            gradPresetsEl.querySelectorAll('[data-gpreset]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const gp = GRADIENT_PRESETS[Number(btn.getAttribute('data-gpreset'))];
                    gradType = gp.type;
                    gradAngle = gp.angle;
                    gradStops = gp.stops.map((s) => ({ ...s }));
                    if (gradTypeSel) gradTypeSel.value = gradType;
                    if (gradAngleIn) gradAngleIn.value = gradAngle;
                    renderGradientUI();
                });
            });
        }

        document.getElementById('saveBrandPaletteBtn')?.addEventListener('click', () => {
            const cols = extractDocumentColors(this.canvas);
            if (!cols.length) return;
            saveBrandPalette(this.titleInput?.value || 'Brand Palette', cols.slice(0, 8));
            refreshAllLists();
            window.showToast?.('Brand palette saved!', 'success');
        });

        document.getElementById('extractPhotoInput')?.addEventListener('change', (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = async (ev) => {
                const cols = await extractPaletteFromImage(ev.target?.result, 6);
                renderSwatchRow('photoPaletteRow', cols, (c) => setFromHex(c, true));
                window.showToast?.(`Extracted ${cols.length} colours from photo`, 'success');
            };
            reader.readAsDataURL(file);
        });

        document.getElementById('runReplaceColorBtn')?.addEventListener('click', () => {
            const fromHex = document.getElementById('replaceFromColor')?.value;
            const toHex = document.getElementById('replaceToColor')?.value;
            const scope = document.getElementById('replaceScopeSelect')?.value || 'document';
            const n = replaceColorInCanvas(this.canvas, fromHex, toHex, scope);
            if (n > 0) this.history.pushState();
            refreshAllLists();
            window.showToast?.(`Replaced ${n} colour occurrence${n !== 1 ? 's' : ''}`, 'success');
        });

        this.canvas.on('object:modified', refreshAllLists);
        this.canvas.on('selection:created', refreshAllLists);
        syncInputs();
        renderGradientUI();
        refreshAllLists();
    }

    _bindAlignAndGroupControls() {
        document.querySelectorAll('[data-align]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const rel = document.getElementById('alignRelativeSelect')?.value || 'page';
                if (alignActiveObjects(this.cm, btn.getAttribute('data-align'), rel)) {
                    this.history.pushState();
                }
            });
        });

        document.querySelectorAll('[data-prop-align]').forEach((btn) => {
            btn.addEventListener('click', () => {
                if (alignActiveObjects(this.cm, btn.getAttribute('data-prop-align'), 'selection')) {
                    this.history.pushState();
                }
            });
        });

        document.getElementById('distHBtn')?.addEventListener('click', () => {
            if (distributeActiveObjects(this.cm, 'h')) this.history.pushState();
            else window.showToast?.('Select 3+ unlocked objects to space evenly', 'error');
        });
        document.getElementById('distVBtn')?.addEventListener('click', () => {
            if (distributeActiveObjects(this.cm, 'v')) this.history.pushState();
            else window.showToast?.('Select 3+ unlocked objects to space evenly', 'error');
        });

        document.getElementById('layerGroupBtn')?.addEventListener('click', () => {
            const active = this.canvas.getActiveObject();
            if (!active || active.type !== 'activeSelection') return;
            const grp = active.toGroup();
            grp.set('layerName', 'Group');
            this.canvas.requestRenderAll();
            this.history.pushState();
            this.layers.render();
        });

        document.getElementById('layerUngroupBtn')?.addEventListener('click', () => {
            const active = this.canvas.getActiveObject();
            if (!active || active.type !== 'group') return;
            active.toActiveSelection();
            this.canvas.requestRenderAll();
            this.history.pushState();
            this.layers.render();
        });

        document.getElementById('layerDupBtn')?.addEventListener('click', () => {
            this.cm.duplicateActive();
        });

        document.getElementById('propLayoutAnchor')?.addEventListener('change', (e) => {
            const active = this.canvas.getActiveObject();
            if (!active) return;
            active.set('layoutAnchor', e.target.value);
            this.history.pushState();
        });
        document.getElementById('propScaleMode')?.addEventListener('change', (e) => {
            const active = this.canvas.getActiveObject();
            if (!active) return;
            active.set('layoutScaleMode', e.target.value);
            this.history.pushState();
        });
        document.getElementById('propBrandRole')?.addEventListener('change', (e) => {
            const active = this.canvas.getActiveObject();
            if (!active) return;
            active.set('brandRole', e.target.value);
            this.history.pushState();
        });
    }

    _bindBrandKits() {
        const nameIn = document.getElementById('bkNameInput');
        const logoIn = document.getElementById('bkLogoInput');
        const logoPrev = document.getElementById('bkLogoPreview');
        const primIn = document.getElementById('bkPrimaryColor');
        const secIn = document.getElementById('bkSecondaryColor');
        const bgIn = document.getElementById('bkBgColor');
        const headSel = document.getElementById('bkHeadingFont');
        const bodySel = document.getElementById('bkBodyFont');
        const saveBtn = document.getElementById('bkSaveBtn');
        const openApplyBtn = document.getElementById('bkApplyOpenBtn');
        const savedListEl = document.getElementById('bkSavedList');

        const modal = document.getElementById('applyBrandModal');
        const closeModalBtn = document.getElementById('closeApplyBrandModal');
        const cancelModalBtn = document.getElementById('applyBrandCancelBtn');
        const confirmApplyBtn = document.getElementById('applyBrandConfirmBtn');
        const scopeSel = document.getElementById('applyBrandScope');
        const mapPrimSel = document.getElementById('mapFromPrimary');
        const mapSecSel = document.getElementById('mapFromSecondary');
        const untaggedCheck = document.getElementById('applyUntaggedCheck');
        const previewBox = document.getElementById('applyBrandPreviewBox');
        if (!saveBtn) return;

        let curLogo = { dataUrl: '', width: 0, height: 0 };

        const populateFontSelects = () => {
            const opts = getAllFonts().map((f) => `<option value="${f.family}">${f.family}</option>`).join('');
            if (headSel) { headSel.innerHTML = opts; headSel.value = 'Plus Jakarta Sans'; }
            if (bodySel) { bodySel.innerHTML = opts; bodySel.value = 'Inter'; }
        };
        populateFontSelects();

        const getKitFromInputs = () => ({
            name: nameIn?.value || 'My Brand Kit',
            logoDataUrl: curLogo.dataUrl,
            logoWidth: curLogo.width,
            logoHeight: curLogo.height,
            primaryColor: primIn?.value || '#6142DB',
            secondaryColor: secIn?.value || '#FFD35A',
            backgroundColor: bgIn?.value || '#FFF9EF',
            headingFont: headSel?.value || 'Plus Jakarta Sans',
            bodyFont: bodySel?.value || 'Inter',
        });

        const loadKitIntoInputs = (kit) => {
            if (!kit) return;
            if (nameIn) nameIn.value = kit.name || 'My Brand Kit';
            if (primIn) primIn.value = kit.primaryColor || '#6142DB';
            if (secIn) secIn.value = kit.secondaryColor || '#FFD35A';
            if (bgIn) bgIn.value = kit.backgroundColor || '#FFF9EF';
            if (headSel && kit.headingFont) headSel.value = kit.headingFont;
            if (bodySel && kit.bodyFont) bodySel.value = kit.bodyFont;
            curLogo = { dataUrl: kit.logoDataUrl || '', width: kit.logoWidth || 0, height: kit.logoHeight || 0 };
            if (logoPrev) {
                logoPrev.innerHTML = curLogo.dataUrl
                    ? `<img src="${curLogo.dataUrl}" alt="Brand logo">`
                    : '<i class="ph-bold ph-image"></i>';
            }
        };

        const renderSavedKits = () => {
            if (!savedListEl) return;
            const kits = getSavedBrandKits();
            if (kits.length === 0) {
                savedListEl.innerHTML = `<p style="font-size:0.76rem; color:var(--text-muted);">No saved brand kits yet.</p>`;
                return;
            }
            savedListEl.innerHTML = kits.map((k, idx) => `
                <div class="ed-palette-card" style="cursor:pointer;" data-load-kit="${idx}">
                    <div class="ed-palette-head">
                        <span>${k.name}</span>
                        <span style="font-size:0.66rem; color:var(--text-muted);">${k.headingFont}</span>
                    </div>
                    <div class="ed-swatch-row">
                        <span class="ed-mini-swatch" style="background:${k.primaryColor};"></span>
                        <span class="ed-mini-swatch" style="background:${k.secondaryColor};"></span>
                        <span class="ed-mini-swatch" style="background:${k.backgroundColor};"></span>
                    </div>
                </div>
            `).join('');
            savedListEl.querySelectorAll('[data-load-kit]').forEach((card) => {
                card.addEventListener('click', () => {
                    loadKitIntoInputs(kits[Number(card.getAttribute('data-load-kit'))]);
                    window.showToast?.('Brand kit loaded into editor', 'success');
                });
            });
        };

        logoIn?.addEventListener('change', async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
                const decoded = await validateAndDecodeImageFile(file);
                curLogo = { dataUrl: decoded.dataUrl, width: decoded.width, height: decoded.height };
                saveProjectAsset(decoded, this.projectId);
                saveAssetToIDB(decoded, this.projectId).catch(() => {});
                if (logoPrev) logoPrev.innerHTML = `<img src="${decoded.dataUrl}" alt="Brand logo">`;
            } catch (err) {
                window.showToast?.(err.message || 'Invalid logo file', 'error');
            }
            e.target.value = '';
        });

        saveBtn.addEventListener('click', () => {
            const saved = saveBrandKit(getKitFromInputs());
            renderSavedKits();
            window.showToast?.(`Saved "${saved.name}"!`, 'success');
        });

        const getManualMapping = () => ({
            fromPrimary: mapPrimSel?.value || '',
            fromSecondary: mapSecSel?.value || '',
            applyToUntagged: Boolean(untaggedCheck?.checked),
        });

        const refreshBrandPreview = async () => {
            if (!previewBox) return;
            const kit = getKitFromInputs();
            await ensureBrandKitFontsLoaded(kit);
            const curJSON = this.canvas.toJSON(IMAGE_CUSTOM_PROPS);
            const previewJSON = applyBrandKitToCanvasJSON(curJSON, kit, getManualMapping());
            const url = await renderPageToDataUrl({
                width: this.cm.logicalWidth,
                height: this.cm.logicalHeight,
                canvasJSON: previewJSON,
            }, { format: 'png', quality: 0.9 });
            if (url) previewBox.innerHTML = `<img src="${url}" alt="Branded preview">`;
        };

        openApplyBtn?.addEventListener('click', async () => {
            const curJSON = this.canvas.toJSON(IMAGE_CUSTOM_PROPS);
            const docCols = detectLegacyColors(curJSON);
            const optsHtml = `<option value="">None</option>` + docCols.map((c) => `<option value="${c}">${c}</option>`).join('');
            if (mapPrimSel) { mapPrimSel.innerHTML = optsHtml; if (docCols[0]) mapPrimSel.value = docCols[0]; }
            if (mapSecSel) { mapSecSel.innerHTML = optsHtml; if (docCols[1]) mapSecSel.value = docCols[1]; }
            modal?.classList.add('open');
            await refreshBrandPreview();
        });

        [mapPrimSel, mapSecSel, untaggedCheck].forEach((el) => el?.addEventListener('change', refreshBrandPreview));
        closeModalBtn?.addEventListener('click', () => modal?.classList.remove('open'));
        cancelModalBtn?.addEventListener('click', () => modal?.classList.remove('open'));

        confirmApplyBtn?.addEventListener('click', async () => {
            const kit = getKitFromInputs();
            const mapping = getManualMapping();
            const scope = scopeSel?.value || 'current';
            await ensureBrandKitFontsLoaded(kit);

            if (scope === 'all' && this.pageManager) {
                this.pageManager.syncCurrentPageSnapshot(false);
                this.pageManager.pages = this.pageManager.pages.map((p) => ({
                    ...p,
                    canvasJSON: applyBrandKitToCanvasJSON(p.canvasJSON, kit, mapping),
                }));
                await this.pageManager._loadActivePageOntoCanvas();
                this.pageManager.syncCurrentPageSnapshot(true);
                this.pageManager.renderStrip();
                this.history.pushState();
            } else {
                const curJSON = this.canvas.toJSON(IMAGE_CUSTOM_PROPS);
                const brandedJSON = applyBrandKitToCanvasJSON(curJSON, kit, mapping);
                await new Promise((resolve) => {
                    this.canvas.loadFromJSON(brandedJSON, () => {
                        this.canvas.requestRenderAll();
                        resolve();
                    });
                });
                this.layers.render();
                this.history.pushState();
            }

            modal?.classList.remove('open');
            window.showToast?.(`Applied "${kit.name}" (Ctrl+Z to undo)`, 'success');
        });

        const existingKits = getSavedBrandKits();
        if (existingKits[0]) loadKitIntoInputs(existingKits[0]);
        renderSavedKits();
    }

    _bindBulkCreateModal() {
        const modal = document.getElementById('bulkCreateModal');
        const openBtn1 = document.getElementById('openBulkCreateBtn');
        const openBtn2 = document.getElementById('fileBulkCreateBtn');
        const closeBtn = document.getElementById('closeBulkCreateModal');
        const cancelBtn = document.getElementById('bulkCancelBtn');
        const tplSel = document.getElementById('bulkTemplateSelect');
        const csvIn = document.getElementById('bulkCsvInput');
        const fmtSel = document.getElementById('bulkFormatSelect');
        const mapList = document.getElementById('bulkMappingList');
        const rowsBox = document.getElementById('bulkRowsContainer');
        const selCountEl = document.getElementById('bulkSelectedCount');
        const previewBox = document.getElementById('bulkRowPreviewBox');
        const genBtn = document.getElementById('bulkGenerateBtn');
        const progWrap = document.getElementById('bulkProgressWrap');
        const progText = document.getElementById('bulkProgressText');
        const progBar = document.getElementById('bulkProgressBar');
        if (!modal || !tplSel) return;

        const templates = getStarterTemplates().filter((t) => Array.isArray(t.quickEditFields) && t.quickEditFields.length > 0);
        tplSel.innerHTML = templates.map((t) => `<option value="${t._id}">${t.title}</option>`).join('');
        if (templates.some((t) => t._id === 'tpl-participation-certificate')) {
            tplSel.value = 'tpl-participation-certificate';
        }

        let csvHeaders = [];
        let csvRows = [];
        let mapping = {};
        let validatedRows = [];
        let activeSignal = null;

        const getSelectedTemplate = () => templates.find((t) => t._id === tplSel.value) || templates[0];

        const updateSelectedCount = () => {
            const count = validatedRows.filter((r) => r.selected).length;
            if (selCountEl) selCountEl.textContent = String(count);
            if (genBtn) genBtn.disabled = count === 0;
        };

        const renderRows = () => {
            if (!rowsBox) return;
            const tpl = getSelectedTemplate();
            const textFields = (tpl?.quickEditFields || []).filter((f) => f.type === 'text' || f.type === 'textarea');
            const primaryKey = textFields[0]?.key;

            validatedRows = validateBulkRows(csvRows, mapping, textFields);
            rowsBox.innerHTML = validatedRows.map((r, idx) => `
                <div class="ed-bulk-row ${r.status}" data-brow="${idx}">
                    <label style="display:flex; align-items:flex-start; gap:8px; flex:1; cursor:pointer;">
                        <input type="checkbox" data-bcheck="${idx}" ${r.selected ? 'checked' : ''}>
                        <div>
                            <strong>#${r.rowNumber}: ${r.values[primaryKey] || '(Blank)'}</strong>
                            ${r.issues.length ? `<div style="font-size:0.72rem; color:${r.status === 'error' ? '#DC2626' : '#B45309'}; margin-top:2px;">${r.issues.join(' • ')}</div>` : ''}
                        </div>
                    </label>
                </div>
            `).join('') || `<p style="font-size:0.8rem; color:var(--text-muted); padding:12px;">Upload a CSV file to inspect rows.</p>`;

            rowsBox.querySelectorAll('[data-bcheck]').forEach((cb) => {
                cb.addEventListener('change', (e) => {
                    e.stopPropagation();
                    validatedRows[Number(cb.getAttribute('data-bcheck'))].selected = cb.checked;
                    updateSelectedCount();
                });
            });

            rowsBox.querySelectorAll('[data-brow]').forEach((rowEl) => {
                rowEl.addEventListener('click', async (e) => {
                    if (e.target.tagName === 'INPUT') return;
                    const r = validatedRows[Number(rowEl.getAttribute('data-brow'))];
                    if (!r || !previewBox) return;
                    previewBox.innerHTML = '<span style="font-size:0.78rem; color:var(--text-muted);">Rendering preview...</span>';
                    const editedJSON = applyQuickEditsToCanvasJSON(tpl, r.values);
                    const url = await renderPageToDataUrl({
                        width: tpl.width,
                        height: tpl.height,
                        canvasJSON: editedJSON,
                    }, { format: 'png', quality: 0.85 });
                    if (url) previewBox.innerHTML = `<img src="${url}" alt="Row ${r.rowNumber} preview">`;
                });
            });

            updateSelectedCount();
        };

        const renderMapping = () => {
            if (!mapList) return;
            const tpl = getSelectedTemplate();
            const textFields = (tpl?.quickEditFields || []).filter((f) => f.type === 'text' || f.type === 'textarea');
            mapping = {};

            mapList.innerHTML = textFields.map((f) => {
                const autoMatch = csvHeaders.find((h) => h.toLowerCase().includes(f.key.toLowerCase()) || h.toLowerCase().includes(f.label.toLowerCase().split(' ')[0])) || '';
                mapping[f.key] = autoMatch;
                const opts = `<option value="">-- Skip --</option>` + csvHeaders.map((h) => `<option value="${h}" ${h === autoMatch ? 'selected' : ''}>${h}</option>`).join('');
                return `
                    <div class="ed-prop-row">
                        <label for="bmap_${f.key}">${f.label}</label>
                        <select id="bmap_${f.key}" data-bmap-key="${f.key}" class="ed-dims-select" style="width:150px; height:30px;">${opts}</select>
                    </div>
                `;
            }).join('');

            mapList.querySelectorAll('[data-bmap-key]').forEach((sel) => {
                sel.addEventListener('change', () => {
                    mapping[sel.getAttribute('data-bmap-key')] = sel.value;
                    renderRows();
                });
            });

            renderRows();
        };

        csvIn?.addEventListener('change', (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (ev) => {
                const parsed = parseCsv(ev.target?.result || '');
                csvHeaders = parsed.headers;
                csvRows = parsed.rows;
                renderMapping();
            };
            reader.readAsText(file, 'UTF-8');
        });

        tplSel.addEventListener('change', renderMapping);

        const openModal = () => {
            const curPage = all[curIdx] || { width: this.cm.logicalWidth, height: this.cm.logicalHeight };
            if (dpiSel && !dpiSel.dataset.userChanged) {
                dpiSel.value = (curPage.width <= 1300 && curPage.height <= 1600) ? '96' : '300';
            }
            if (progWrap) progWrap.style.display = 'none';
            if (progBar) progBar.style.width = '0%';
            renderMapping();
            modal.classList.add('open');
        };
        const closeModal = () => {
            if (activeSignal) activeSignal.cancelled = true;
            modal.classList.remove('open');
        };

        openBtn1?.addEventListener('click', openModal);
        openBtn2?.addEventListener('click', openModal);
        closeBtn?.addEventListener('click', closeModal);
        cancelBtn?.addEventListener('click', closeModal);

        genBtn?.addEventListener('click', async () => {
            const tpl = getSelectedTemplate();
            const textFields = (tpl?.quickEditFields || []).filter((f) => f.type === 'text' || f.type === 'textarea');
            const primaryKey = textFields[0]?.key;
            const selected = validatedRows.filter((r) => r.selected);
            if (selected.length === 0) return;

            activeSignal = { cancelled: false };
            genBtn.disabled = true;
            if (progWrap) progWrap.style.display = 'block';

            try {
                const res = await runBulkExportJob({
                    template: tpl,
                    selectedRows: selected,
                    primaryKey,
                    format: fmtSel?.value || 'zip',
                    signal: activeSignal,
                    onProgress: (cur, total, label) => {
                        if (progText) progText.textContent = `Generating ${cur}/${total}: ${label}`;
                        if (progBar) progBar.style.width = `${Math.round((cur / total) * 100)}%`;
                    },
                });
                if (!res.cancelled) {
                    window.showToast?.(`Generated ${res.count} file${res.count !== 1 ? 's' : ''}!`, 'success');
                    modal.classList.remove('open');
                }
            } catch (err) {
                window.showToast?.(err.message || 'Bulk export failed', 'error');
            } finally {
                activeSignal = null;
                updateSelectedCount();
            }
        });
    }

    _bindSmartResizeModal() {
        const modal = document.getElementById('smartResizeModal');
        const openBtn = document.getElementById('openSmartResizeBtn');
        const closeBtn = document.getElementById('closeSmartResizeModal');
        const cancelBtn = document.getElementById('smartResizeCancelBtn');
        const addBtn = document.getElementById('smartResizeAddSelectedBtn');
        const gridEl = document.getElementById('smartResizePreviewsGrid');
        if (!modal || !gridEl) return;

        let generatedResults = [];

        const closeModal = () => modal.classList.remove('open');
        closeBtn?.addEventListener('click', closeModal);
        cancelBtn?.addEventListener('click', closeModal);

        openBtn?.addEventListener('click', async () => {
            if (this.pageManager) this.pageManager.syncCurrentPageSnapshot(false);
            const sourcePage = this.pageManager
                ? this.pageManager.pages[this.pageManager.activeIndex]
                : {
                    name: 'Page 1',
                    width: this.cm.logicalWidth,
                    height: this.cm.logicalHeight,
                    canvasJSON: this.canvas.toJSON(),
                };

            generatedResults = SMART_RESIZE_PRESETS.map((preset) => {
                const res = computeSmartResizedPage(sourcePage, preset.width, preset.height, `${sourcePage.name} (${preset.name})`);
                return { preset, ...res, thumbUrl: '' };
            });

            gridEl.innerHTML = generatedResults.map((item, idx) => `
                <label class="ed-smart-card">
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
                        <span style="font-weight:800; font-size:0.84rem;">
                            <input type="checkbox" value="${idx}" ${idx < 3 ? 'checked' : ''}> ${item.preset.name}
                        </span>
                        <span style="font-size:0.74rem; color:var(--text-muted); font-weight:700;">${item.preset.width}&times;${item.preset.height}</span>
                    </div>
                    <div class="ed-smart-thumb" id="smartThumb_${idx}"><span style="font-size:0.75rem; color:var(--text-muted);">Rendering preview...</span></div>
                    ${item.warnings.length > 0 ? `<div class="ed-smart-warn">${item.warnings[0]}</div>` : ''}
                </label>
            `).join('');

            modal.classList.add('open');

            for (let i = 0; i < generatedResults.length; i++) {
                const url = await renderPageToDataUrl(generatedResults[i].page, { format: 'png', quality: 0.85 });
                generatedResults[i].page.thumb = url;
                const box = document.getElementById(`smartThumb_${i}`);
                if (box && url) box.innerHTML = `<img src="${url}" alt="${generatedResults[i].preset.name}">`;
            }
        });

        addBtn?.addEventListener('click', async () => {
            const checkedIdxs = Array.from(gridEl.querySelectorAll('input[type="checkbox"]:checked')).map((c) => Number(c.value));
            if (checkedIdxs.length === 0) {
                window.showToast?.('Select at least one format to add', 'error');
                return;
            }
            if (!this.pageManager) return;

            this.pageManager.syncCurrentPageSnapshot(true);
            checkedIdxs.forEach((idx) => {
                const item = generatedResults[idx];
                if (item) this.pageManager.pages.push(item.page);
            });
            await this.pageManager.switchToPage(this.pageManager.pages.length - 1);
            this.history.pushState();
            this.pageManager.renderStrip();
            closeModal();
            window.showToast?.(`Added ${checkedIdxs.length} smart-resized page${checkedIdxs.length !== 1 ? 's' : ''}!`, 'success');
        });
    }

    _bindCutoutTool() {
        const modal = document.getElementById('cutoutModal');
        const openBtn = document.getElementById('openCutoutBtn');
        const closeBtn = document.getElementById('closeCutoutModal');
        const cancelBtn = document.getElementById('cutoutCancelBtn');
        const applyBtn = document.getElementById('cutoutApplyBtn');
        const undoBtn = document.getElementById('cutoutUndoBtn');
        const resetBtn = document.getElementById('cutoutResetBtn');
        const displayCanvas = document.getElementById('cutoutDisplayCanvas');
        const brushIn = document.getElementById('cutoutBrushSize');
        const softIn = document.getElementById('cutoutSoftness');
        const tolIn = document.getElementById('cutoutTolerance');
        const zoomIn = document.getElementById('cutoutZoomRange');
        if (!modal || !displayCanvas) return;

        let activeImgObj = null;
        let activeTool = 'erase';
        let brushSize = 28;
        let softness = 0.25;
        let tolerance = 32;
        let zoom = 1;
        let isDrawing = false;
        let maskCanvas = null;
        let origCanvas = null;
        let maskUndoStack = [];

        const renderDisplay = () => {
            if (!origCanvas || !maskCanvas) return;
            const w = origCanvas.width;
            const h = origCanvas.height;
            const dCtx = displayCanvas.getContext('2d');
            dCtx.clearRect(0, 0, w, h);
            dCtx.drawImage(origCanvas, 0, 0);
            dCtx.globalCompositeOperation = 'destination-in';
            dCtx.drawImage(maskCanvas, 0, 0);
            dCtx.globalCompositeOperation = 'source-over';
            displayCanvas.style.width = `${Math.round(w * zoom)}px`;
            displayCanvas.style.height = `${Math.round(h * zoom)}px`;
        };

        const pushMaskSnapshot = () => {
            if (!maskCanvas) return;
            const ctx = maskCanvas.getContext('2d');
            maskUndoStack.push(ctx.getImageData(0, 0, maskCanvas.width, maskCanvas.height));
            if (maskUndoStack.length > 25) maskUndoStack.shift();
            if (undoBtn) undoBtn.disabled = maskUndoStack.length <= 1;
        };

        const stampBrush = (x, y) => {
            if (!maskCanvas) return;
            const ctx = maskCanvas.getContext('2d');
            const r = brushSize / 2;
            ctx.save();
            ctx.globalCompositeOperation = activeTool === 'erase' ? 'destination-out' : 'source-over';
            if (softness > 0.05) {
                const grad = ctx.createRadialGradient(x, y, r * (1 - softness), x, y, r);
                grad.addColorStop(0, 'rgba(255,255,255,1)');
                grad.addColorStop(1, 'rgba(255,255,255,0)');
                ctx.fillStyle = grad;
            } else {
                ctx.fillStyle = '#FFFFFF';
            }
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            renderDisplay();
        };

        const getLocalCoords = (e) => {
            const rect = displayCanvas.getBoundingClientRect();
            const scaleX = displayCanvas.width / Math.max(1, rect.width);
            const scaleY = displayCanvas.height / Math.max(1, rect.height);
            return {
                x: (e.clientX - rect.left) * scaleX,
                y: (e.clientY - rect.top) * scaleY,
            };
        };

        displayCanvas.addEventListener('pointerdown', (e) => {
            if (!origCanvas || !maskCanvas) return;
            displayCanvas.setPointerCapture?.(e.pointerId);
            const pt = getLocalCoords(e);

            if (activeTool === 'wand') {
                const oCtx = origCanvas.getContext('2d');
                const mCtx = maskCanvas.getContext('2d');
                const imgData = oCtx.getImageData(0, 0, origCanvas.width, origCanvas.height);
                const mData = mCtx.getImageData(0, 0, maskCanvas.width, maskCanvas.height);
                const removed = floodFillMask(imgData, mData, pt.x, pt.y, tolerance);
                if (removed > 0) {
                    mCtx.putImageData(mData, 0, 0);
                    pushMaskSnapshot();
                    renderDisplay();
                }
                return;
            }

            isDrawing = true;
            stampBrush(pt.x, pt.y);
        });

        displayCanvas.addEventListener('pointermove', (e) => {
            if (!isDrawing) return;
            const pt = getLocalCoords(e);
            stampBrush(pt.x, pt.y);
        });

        const endStroke = () => {
            if (!isDrawing) return;
            isDrawing = false;
            pushMaskSnapshot();
        };
        displayCanvas.addEventListener('pointerup', endStroke);
        displayCanvas.addEventListener('pointercancel', endStroke);

        document.querySelectorAll('[data-cut-tool]').forEach((btn) => {
            btn.addEventListener('click', () => {
                activeTool = btn.getAttribute('data-cut-tool');
                document.querySelectorAll('[data-cut-tool]').forEach((b) => {
                    const active = b === btn;
                    b.classList.toggle('active', active);
                    b.setAttribute('aria-pressed', String(active));
                });
            });
        });

        brushIn?.addEventListener('input', () => {
            brushSize = Number(brushIn.value);
            const v = document.getElementById('cutoutBrushSizeVal');
            if (v) v.textContent = String(brushSize);
        });
        softIn?.addEventListener('input', () => {
            softness = Number(softIn.value) / 100;
            const v = document.getElementById('cutoutSoftnessVal');
            if (v) v.textContent = softIn.value;
        });
        tolIn?.addEventListener('input', () => {
            tolerance = Number(tolIn.value);
            const v = document.getElementById('cutoutToleranceVal');
            if (v) v.textContent = String(tolerance);
        });
        zoomIn?.addEventListener('input', () => {
            zoom = Number(zoomIn.value);
            const v = document.getElementById('cutoutZoomVal');
            if (v) v.textContent = String(Math.round(zoom * 100));
            renderDisplay();
        });

        undoBtn?.addEventListener('click', () => {
            if (maskUndoStack.length <= 1 || !maskCanvas) return;
            maskUndoStack.pop();
            const prev = maskUndoStack[maskUndoStack.length - 1];
            maskCanvas.getContext('2d').putImageData(prev, 0, 0);
            if (undoBtn) undoBtn.disabled = maskUndoStack.length <= 1;
            renderDisplay();
        });

        resetBtn?.addEventListener('click', () => {
            if (!maskCanvas) return;
            const ctx = maskCanvas.getContext('2d');
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, maskCanvas.width, maskCanvas.height);
            pushMaskSnapshot();
            renderDisplay();
        });

        const closeModal = () => modal.classList.remove('open');
        closeBtn?.addEventListener('click', closeModal);
        cancelBtn?.addEventListener('click', closeModal);

        openBtn?.addEventListener('click', () => {
            const active = this.canvas.getActiveObject();
            if (!active || active.type !== 'image') return;
            activeImgObj = active;
            const src = active.originalSrc || active.getSrc();
            if (!active.originalSrc) active.set('originalSrc', src);

            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
                const w = img.naturalWidth || img.width;
                const h = img.naturalHeight || img.height;
                displayCanvas.width = w;
                displayCanvas.height = h;

                origCanvas = document.createElement('canvas');
                origCanvas.width = w;
                origCanvas.height = h;
                origCanvas.getContext('2d').drawImage(img, 0, 0, w, h);

                maskCanvas = document.createElement('canvas');
                maskCanvas.width = w;
                maskCanvas.height = h;
                const mCtx = maskCanvas.getContext('2d');

                const finishInit = () => {
                    maskUndoStack = [];
                    pushMaskSnapshot();
                    zoom = Math.min(1, 340 / Math.max(1, h), 680 / Math.max(1, w));
                    zoom = Number(Math.max(0.5, zoom).toFixed(2));
                    if (zoomIn) zoomIn.value = String(zoom);
                    const zv = document.getElementById('cutoutZoomVal');
                    if (zv) zv.textContent = String(Math.round(zoom * 100));
                    renderDisplay();
                    modal.classList.add('open');
                };

                if (active.cutoutMask) {
                    const mImg = new Image();
                    mImg.onload = () => {
                        mCtx.drawImage(mImg, 0, 0, w, h);
                        finishInit();
                    };
                    mImg.src = active.cutoutMask;
                } else {
                    mCtx.fillStyle = '#FFFFFF';
                    mCtx.fillRect(0, 0, w, h);
                    finishInit();
                }
            };
            img.src = src;
        });

        applyBtn?.addEventListener('click', async () => {
            if (!activeImgObj || !maskCanvas) return;
            const maskUrl = maskCanvas.toDataURL('image/png');
            const origSrc = activeImgObj.originalSrc || activeImgObj.getSrc();
            const compositedUrl = await composeCutoutImage(origSrc, maskUrl);

            const keepLeft = activeImgObj.left;
            const keepTop = activeImgObj.top;
            const keepAngle = activeImgObj.angle || 0;
            const keepScaleX = activeImgObj.scaleX || 1;
            const keepScaleY = activeImgObj.scaleY || 1;

            activeImgObj.setSrc(compositedUrl, () => {
                activeImgObj.set({
                    originalSrc: origSrc,
                    cutoutMask: maskUrl,
                    left: keepLeft,
                    top: keepTop,
                    angle: keepAngle,
                    scaleX: keepScaleX,
                    scaleY: keepScaleY,
                });
                if (activeImgObj.photoAdjustments) applyAdjustmentsToImage(activeImgObj);
                activeImgObj.setCoords();
                this.canvas.requestRenderAll();
                this.history.pushState();
                closeModal();
                window.showToast?.('Cutout mask applied!', 'success');
            });
        });
    }

    _bindElementsAndPen() {
        const searchIn = document.getElementById('elementSearchInput');
        const catTabs = document.getElementById('elementCatTabs');
        const gridEl = document.getElementById('elementsGrid');
        let activeCat = 'All';

        const renderElements = () => {
            if (!gridEl) return;
            const q = (searchIn?.value || '').trim().toLowerCase();
            const items = ELEMENTS_CATALOG.filter((el) => {
                if (activeCat !== 'All' && el.category !== activeCat) return false;
                if (q && !`${el.name} ${el.tags} ${el.category}`.toLowerCase().includes(q)) return false;
                return true;
            });

            gridEl.innerHTML = items.map((el) => `
                <button type="button" class="ed-element-card" data-el-id="${el.id}">
                    ${el.svgPreview}
                    <span>${el.name}</span>
                </button>
            `).join('') || `<p style="grid-column:1/-1; font-size:0.78rem; color:var(--text-muted);">No matching elements</p>`;

            gridEl.querySelectorAll('[data-el-id]').forEach((card) => {
                card.addEventListener('click', () => {
                    const item = ELEMENTS_CATALOG.find((x) => x.id === card.getAttribute('data-el-id'));
                    if (!item) return;
                    const created = item.create(this.cm.logicalWidth / 2, this.cm.logicalHeight / 2);
                    const list = Array.isArray(created) ? created : [created];
                    list.forEach((o) => this.canvas.add(o));
                    if (list.length > 1) {
                        this.canvas.setActiveObject(new window.fabric.ActiveSelection(list, { canvas: this.canvas }));
                    } else if (list[0]) {
                        this.canvas.setActiveObject(list[0]);
                    }
                    this.canvas.requestRenderAll();
                    this.history.pushState();
                    this.layers.render();
                });
            });
        };

        if (catTabs) {
            catTabs.innerHTML = ELEMENT_CATEGORIES.map((c) => `
                <button type="button" class="${c === activeCat ? 'active' : ''}" data-el-cat="${c}">${c}</button>
            `).join('');
            catTabs.querySelectorAll('[data-el-cat]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    activeCat = btn.getAttribute('data-el-cat');
                    catTabs.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
                    renderElements();
                });
            });
        }

        searchIn?.addEventListener('input', renderElements);
        renderElements();

        // Freehand Pen
        const penBtn = document.getElementById('penModeBtn');
        const penSize = document.getElementById('penSizeInput');
        const penSmooth = document.getElementById('penSmoothInput');
        const penColor = document.getElementById('penColorInput');
        let strokeCount = 1;

        const syncBrush = () => {
            if (!this.canvas.freeDrawingBrush) {
                this.canvas.freeDrawingBrush = new window.fabric.PencilBrush(this.canvas);
            }
            this.canvas.freeDrawingBrush.width = Math.max(1, Number(penSize?.value) || 6);
            this.canvas.freeDrawingBrush.color = penColor?.value || '#201D38';
            this.canvas.freeDrawingBrush.decimate = Math.max(0, Number(penSmooth?.value) || 4);
        };

        penBtn?.addEventListener('click', () => {
            const next = !this.canvas.isDrawingMode;
            this.canvas.isDrawingMode = next;
            if (next) syncBrush();
            penBtn.setAttribute('aria-pressed', String(next));
            penBtn.innerHTML = next
                ? '<i class="ph-bold ph-pen-nib"></i> Disable Freehand Pen'
                : '<i class="ph-bold ph-pen-nib"></i> Enable Freehand Pen';
        });

        [penSize, penSmooth, penColor].forEach((el) => el?.addEventListener('input', syncBrush));

        this.canvas.on('path:created', (opt) => {
            if (opt.path) {
                opt.path.set('layerName', `Brush Stroke #${strokeCount++}`);
                this.history.pushState();
                this.layers.render();
            }
        });

        // Double-click a Group containing text to ungroup & edit text seamlessly
        this.canvas.on('mouse:dblclick', (opt) => {
            const target = opt.target;
            if (!target || target.type !== 'group' || target.locked) return;
            const hasText = target.getObjects().some((o) => o.type === 'textbox' || o.type === 'i-text' || o.type === 'text');
            if (!hasText) return;
            const items = target.toActiveSelection().getObjects();
            const textObj = items.find((o) => o.type === 'textbox' || o.type === 'i-text' || o.type === 'text');
            if (textObj) {
                this.canvas.setActiveObject(textObj);
                textObj.enterEditing?.();
                this.canvas.requestRenderAll();
                this.history.pushState();
                this.layers.render();
            }
        });
    }

    _bindExportPanel() {
        const modal = document.getElementById('exportModal');
        const closeBtn = document.getElementById('closeExportModal');
        const cancelBtn = document.getElementById('exportCancelBtn');
        const startBtn = document.getElementById('exportStartBtn');
        const formatSel = document.getElementById('exportFormatSelect');
        const scopeSel = document.getElementById('exportScopeSelect');
        const jpegBgWrap = document.getElementById('exportJpegBgWrap');
        const jpegBgIn = document.getElementById('exportJpegBg');
        const qualWrap = document.getElementById('exportQualityWrap');
        const qualIn = document.getElementById('exportQualityRange');
        const qualVal = document.getElementById('exportQualityVal');
        const dpiWrap = document.getElementById('exportDpiWrap');
        const dpiSel = document.getElementById('exportDpiSelect');
        const pagesBox = document.getElementById('exportPageCheckboxes');
        const dimsSummary = document.getElementById('exportDimsSummary');
        const progWrap = document.getElementById('exportProgressWrap');
        const progText = document.getElementById('exportProgressText');
        const progBar = document.getElementById('exportProgressBar');
        if (!modal) return;

        let activeSignal = null;

        const getAllPages = () => {
            if (this.pageManager) {
                this.pageManager.syncCurrentPageSnapshot(false);
                return this.pageManager.pages.map((p, idx) => ({ ...p, originalIndex: idx + 1 }));
            }
            return [{
                name: 'Page 1',
                width: this.cm.logicalWidth,
                height: this.cm.logicalHeight,
                canvasJSON: this.canvas.toJSON(),
                originalIndex: 1,
            }];
        };

        const getTargetPages = () => {
            const all = getAllPages();
            const scope = scopeSel?.value || 'current';
            if (scope === 'all') return all;
            if (scope === 'selected' && pagesBox) {
                const checked = new Set(
                    Array.from(pagesBox.querySelectorAll('input:checked')).map((c) => Number(c.value))
                );
                return all.filter((_, idx) => checked.has(idx));
            }
            const curIdx = this.pageManager ? this.pageManager.activeIndex : 0;
            return [all[curIdx] || all[0]];
        };

        const refreshSummary = () => {
            const fmt = formatSel?.value || 'png';
            if (jpegBgWrap) jpegBgWrap.style.display = fmt === 'jpeg' ? 'flex' : 'none';
            if (qualWrap) qualWrap.style.display = (fmt === 'jpeg' || fmt === 'webp') ? 'flex' : 'none';
            if (dpiWrap) dpiWrap.style.display = fmt === 'pdf' ? 'flex' : 'none';
            if (pagesBox) pagesBox.style.display = scopeSel?.value === 'selected' ? 'flex' : 'none';

            const targets = getTargetPages();
            const p = targets[0] || { width: this.cm.logicalWidth, height: this.cm.logicalHeight };
            const dpi = Number(dpiSel?.value) || 300;
            const { widthMm, heightMm } = computePhysicalMm(p.width, p.height, dpi);
            const countNote = targets.length > 1 ? ` (${targets.length} pages${fmt !== 'pdf' ? ' → ZIP' : ''})` : '';

            if (dimsSummary) {
                dimsSummary.textContent = fmt === 'pdf'
                    ? `Print: ${widthMm} × ${heightMm} mm @ ${dpi} DPI${countNote}`
                    : `Output: ${p.width} × ${p.height} px${countNote}`;
            }
        };

        this.openExportModal = () => {
            const activeObj = this.cm.canvas.getActiveObject();
            if (activeObj && activeObj.isEditing && typeof activeObj.exitEditing === 'function') {
                activeObj.exitEditing();
            }
            this.cm.canvas.discardActiveObject();
            this.cm.canvas.renderAll();
            this.pageManager?.syncCurrentPageSnapshot(false);

            const all = getAllPages();
            const curIdx = this.pageManager ? this.pageManager.activeIndex : 0;
            if (pagesBox) {
                pagesBox.innerHTML = all.map((p, idx) => `
                    <label class="ed-check-row" style="font-size:0.78rem;">
                        <input type="checkbox" value="${idx}" ${idx === curIdx ? 'checked' : ''}>
                        <span>${p.name}</span>
                    </label>
                `).join('');
                pagesBox.querySelectorAll('input').forEach((c) => c.addEventListener('change', refreshSummary));
            }
            const curPage = all[curIdx] || { width: this.cm.logicalWidth, height: this.cm.logicalHeight };
            if (dpiSel && !dpiSel.dataset.userChanged) {
                dpiSel.value = (curPage.width <= 1300 && curPage.height <= 1600) ? '96' : '300';
            }
            if (progWrap) progWrap.style.display = 'none';
            if (progBar) progBar.style.width = '0%';
            if (startBtn) startBtn.disabled = false;
            refreshSummary();
            modal.classList.add('open');
        };

        formatSel?.addEventListener('change', refreshSummary);
        scopeSel?.addEventListener('change', refreshSummary);
        dpiSel?.addEventListener('change', () => {
            dpiSel.dataset.userChanged = 'true';
            refreshSummary();
        });
        qualIn?.addEventListener('input', () => {
            if (qualVal) qualVal.textContent = qualIn.value;
        });

        const closeModal = () => {
            if (activeSignal) activeSignal.cancelled = true;
            modal.classList.remove('open');
        };
        closeBtn?.addEventListener('click', closeModal);
        cancelBtn?.addEventListener('click', closeModal);

        startBtn?.addEventListener('click', async () => {
            if (activeSignal) return;
            const activeObj = this.cm.canvas.getActiveObject();
            if (activeObj && activeObj.isEditing && typeof activeObj.exitEditing === 'function') {
                activeObj.exitEditing();
            }
            this.cm.canvas.discardActiveObject();
            this.cm.canvas.renderAll();
            this.pageManager?.syncCurrentPageSnapshot(false);

            const targets = getTargetPages();
            if (targets.length === 0) {
                window.showToast?.('Select at least one page to export', 'error');
                return;
            }

            activeSignal = { cancelled: false };
            startBtn.disabled = true;
            if (progWrap) progWrap.style.display = 'block';

            try {
                const res = await runExportJob({
                    pages: targets,
                    title: this.titleInput?.value,
                    format: formatSel?.value || 'png',
                    quality: (Number(qualIn?.value) || 92) / 100,
                    jpegBg: jpegBgIn?.value || '#FFFFFF',
                    dpi: Number(dpiSel?.value) || 300,
                    signal: activeSignal,
                    onProgress: (cur, total, name) => {
                        if (progText) progText.textContent = `Exporting ${name} (${cur}/${total})...`;
                        if (progBar) progBar.style.width = `${Math.round((cur / total) * 100)}%`;
                    },
                });
                if (!res.cancelled) {
                    window.showToast?.(`Exported ${res.count} page${res.count !== 1 ? 's' : ''}!`, 'success');
                    modal.classList.remove('open');
                }
            } catch (err) {
                window.showToast?.(err.message || 'Export failed', 'error');
            } finally {
                activeSignal = null;
                startBtn.disabled = false;
            }
        });
    }

    _bindDesignCheckPanel() {
        const modal = document.getElementById('designCheckModal');
        const closeBtn = document.getElementById('closeDesignCheckModal');
        const scopeSel = document.getElementById('designCheckScope');
        const runBtn = document.getElementById('designCheckRunBtn');
        const undoBtn = document.getElementById('designCheckUndoBtn');
        const summaryEl = document.getElementById('designCheckSummary');
        const listEl = document.getElementById('designCheckList');
        if (!modal) return;

        let lastUndo = null;

        const getScopedPages = () => {
            if (!this.pageManager) {
                return [{
                    name: 'Page 1',
                    width: this.cm.logicalWidth,
                    height: this.cm.logicalHeight,
                    canvasJSON: this.cm.canvas.toJSON(IMAGE_CUSTOM_PROPS),
                }];
            }
            this.pageManager.syncActivePageFromCanvas();
            const all = this.pageManager.pages;
            if (scopeSel?.value === 'current') {
                return [all[this.pageManager.activeIndex]].filter(Boolean);
            }
            return all;
        };

        const selectFindingObject = async (finding) => {
            if (this.pageManager && finding.pageIndex !== this.pageManager.activeIndex) {
                await this.pageManager.switchToPage(finding.pageIndex);
            }
            const objs = this.cm.canvas.getObjects();
            const target = objs[finding.objectIndex];
            if (target) {
                this.cm.canvas.setActiveObject(target);
                this.cm.canvas.requestRenderAll();
                this.onSelectionChange?.();
            }
        };

        const renderCheck = () => {
            const pages = getScopedPages();
            const baseOffset = scopeSel?.value === 'current' && this.pageManager ? this.pageManager.activeIndex : 0;
            const findings = checkPagesForProblems(pages).map((f) => ({
                ...f,
                pageIndex: f.pageIndex + baseOffset,
            }));

            if (summaryEl) {
                summaryEl.textContent = findings.length === 0
                    ? 'No design issues found across selected pages.'
                    : `${findings.length} issue${findings.length === 1 ? '' : 's'} found`;
            }

            if (!listEl) return;
            if (findings.length === 0) {
                listEl.innerHTML = '<div style="padding:14px;border:2px solid var(--border-ink);border-radius:10px;background:var(--color-sage,#ACCAAA);font-weight:700;">Everything looks print- and screen-ready!</div>';
                return;
            }

            listEl.innerHTML = '';
            findings.forEach((f) => {
                const row = document.createElement('div');
                row.style.cssText = 'padding:10px 12px;border:2px solid var(--border-ink);border-radius:10px;background:var(--bg-surface-alt);display:flex;flex-direction:column;gap:6px;cursor:pointer;';
                row.innerHTML = `
                    <div style="font-size:0.75rem;font-weight:800;color:var(--color-cobalt);">${f.pageName} &bull; ${f.layerName}</div>
                    <div style="font-size:0.86rem;font-weight:600;">${f.message}</div>
                `;
                row.addEventListener('click', (e) => {
                    if (e.target.closest('button')) return;
                    selectFindingObject(f);
                });

                if (f.fixType) {
                    const actions = document.createElement('div');
                    actions.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;';
                    const fixBtn = document.createElement('button');
                    fixBtn.type = 'button';
                    fixBtn.className = 'ed-btn ed-btn-primary';
                    fixBtn.textContent = f.fixLabel || 'Apply Fix';
                    fixBtn.addEventListener('click', async () => {
                        const pageList = this.pageManager ? this.pageManager.pages : pages;
                        const targetPage = pageList[f.pageIndex];
                        const res = applyDesignFix(targetPage, f);
                        if (!res.applied) return;
                        lastUndo = { pageIndex: f.pageIndex, page: res.undoPageSnapshot };
                        if (this.pageManager) {
                            this.pageManager.pages[f.pageIndex] = res.nextPage;
                            if (this.pageManager.activeIndex === f.pageIndex) {
                                await this.pageManager.switchToPage(f.pageIndex);
                            }
                        }
                        if (undoBtn) undoBtn.style.display = 'inline-flex';
                        window.showToast?.(res.description || 'Applied fix', 'success');
                        renderCheck();
                    });
                    actions.appendChild(fixBtn);
                    row.appendChild(actions);
                }
                listEl.appendChild(row);
            });
        };

        undoBtn?.addEventListener('click', async () => {
            if (!lastUndo || !this.pageManager) return;
            this.pageManager.pages[lastUndo.pageIndex] = lastUndo.page;
            await this.pageManager.switchToPage(lastUndo.pageIndex);
            lastUndo = null;
            undoBtn.style.display = 'none';
            renderCheck();
        });

        runBtn?.addEventListener('click', renderCheck);
        closeBtn?.addEventListener('click', () => modal.classList.remove('open'));
        modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });

        this.openDesignCheckModal = () => {
            renderCheck();
            modal.classList.add('open');
        };
    }
}
