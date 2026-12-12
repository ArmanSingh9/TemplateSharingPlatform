import { saveProject, clearSavedProject } from './storage.js';
import { exportCanvasAsPng } from './export.js';

function toHexColor(val, fallback = '#6142DB') {
    if (!val || typeof val !== 'string') return fallback;
    if (/^#[0-9a-f]{6}$/i.test(val)) return val;
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) return fallback;
    ctx.fillStyle = val;
    return /^#[0-9a-f]{6}$/i.test(ctx.fillStyle) ? ctx.fillStyle : fallback;
}

export class ToolbarController {
    constructor({ canvasManager, history, layers, titleInput }) {
        this.cm = canvasManager;
        this.history = history;
        this.layers = layers;
        this.titleInput = titleInput;
        this.canvas = canvasManager.canvas;
        this.saveStatusText = document.getElementById('saveStatusText');
        this.zoomPctLabel = document.getElementById('zoomPctLabel');

        this._bindLeftSidebar();
        this._bindTopToolbar();
        this._bindRightPanel();
        this._bindBottomToolbar();
    }

    _markSaved(text = 'Saved locally') {
        if (this.saveStatusText) this.saveStatusText.textContent = text;
    }

    _updateZoomLabel(zoom) {
        if (this.zoomPctLabel) this.zoomPctLabel.textContent = `${Math.round(zoom * 100)}%`;
    }

    _bindLeftSidebar() {
        document.querySelectorAll('.ed-rail-tab').forEach((tab) => {
            tab.addEventListener('click', () => {
                const target = tab.getAttribute('data-tab');
                document.querySelectorAll('.ed-rail-tab').forEach((t) => {
                    const active = t === tab;
                    t.classList.toggle('active', active);
                    t.setAttribute('aria-selected', String(active));
                });
                document.querySelectorAll('.ed-tab-pane').forEach((pane) => {
                    pane.classList.toggle('active', pane.getAttribute('data-pane') === target);
                });
                if (target === 'layers') this.layers.render();
            });
        });

        document.querySelectorAll('[data-add-text]').forEach((btn) => {
            btn.addEventListener('click', () => {
                this.cm.addText(btn.getAttribute('data-add-text'));
            });
        });

        document.querySelectorAll('[data-add-shape]').forEach((btn) => {
            btn.addEventListener('click', () => {
                this.cm.addShape(btn.getAttribute('data-add-shape'));
            });
        });

        const uploadInput = document.getElementById('imageUploadInput');
        const thumbsGrid = document.getElementById('uploadedThumbsGrid');
        uploadInput?.addEventListener('change', (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (ev) => {
                const dataUrl = ev.target?.result;
                if (!dataUrl) return;
                this.cm.addImageFromDataUrl(dataUrl);
                if (thumbsGrid) {
                    const thumbBtn = document.createElement('button');
                    thumbBtn.type = 'button';
                    thumbBtn.className = 'ed-uploaded-thumb';
                    thumbBtn.innerHTML = `<img src="${dataUrl}" alt="Uploaded asset">`;
                    thumbBtn.addEventListener('click', () => this.cm.addImageFromDataUrl(dataUrl));
                    thumbsGrid.prepend(thumbBtn);
                }
            };
            reader.readAsDataURL(file);
            uploadInput.value = '';
        });

        document.querySelectorAll('.ed-bg-swatch').forEach((swatch) => {
            swatch.addEventListener('click', () => {
                this.cm.setBackgroundColor(swatch.getAttribute('data-bg'));
            });
        });

        const customBg = document.getElementById('customBgColor');
        customBg?.addEventListener('input', () => {
            this.cm.setBackgroundColor(customBg.value);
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
            if (!confirm('Start a new blank canvas? Unsaved changes will be cleared.')) return;
            this.canvas.clear();
            this.cm.setBackgroundColor('#FFFFFF');
            clearSavedProject();
            if (this.titleInput) this.titleInput.value = 'Untitled Design';
            this.history.pushState();
            this.layers.render();
            this._markSaved('New canvas');
        });

        const doSave = () => {
            saveProject(this.cm, this.titleInput?.value);
            this._markSaved(`Saved at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
            window.showToast?.('Design saved locally!', 'success');
        };

        const doDownload = () => {
            exportCanvasAsPng(this.cm, this.titleInput?.value);
            window.showToast?.('PNG downloaded!', 'success');
        };

        document.getElementById('saveBtn')?.addEventListener('click', doSave);
        document.getElementById('fileSaveBtn')?.addEventListener('click', doSave);
        document.getElementById('downloadBtn')?.addEventListener('click', doDownload);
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
        };

        this.canvas.on('selection:created', syncPropsFromSelection);
        this.canvas.on('selection:updated', syncPropsFromSelection);
        this.canvas.on('selection:cleared', syncPropsFromSelection);
        this.canvas.on('object:modified', syncPropsFromSelection);
        this.canvas.on('object:moving', syncPropsFromSelection);
        this.canvas.on('object:scaling', syncPropsFromSelection);
        this.canvas.on('object:rotating', syncPropsFromSelection);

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

        document.getElementById('duplicateObjBtn')?.addEventListener('click', () => this.cm.duplicateActive());
        document.getElementById('deleteObjBtn')?.addEventListener('click', () => this.cm.deleteActive());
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

        const dimsSelect = document.getElementById('canvasDimsSelect');
        dimsSelect?.addEventListener('change', () => {
            const [w, h] = dimsSelect.value.split('x').map(Number);
            if (w && h) {
                this.cm.setDimensions(w, h);
                const z = this.cm.fitToScreen();
                this._updateZoomLabel(z);
            }
        });
    }
}
