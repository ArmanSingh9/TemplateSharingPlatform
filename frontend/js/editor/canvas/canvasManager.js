export class CanvasManager {
    constructor(canvasId, stageEl, onChangeCallback) {
        this.stageEl = stageEl;
        this.onChange = onChangeCallback || (() => {});
        this.logicalWidth = 1200;
        this.logicalHeight = 800;
        this.zoom = 1;
        this.panMode = false;
        this.isPanning = false;
        this.clipboard = null;

        this.canvas = new window.fabric.Canvas(canvasId, {
            width: this.logicalWidth,
            height: this.logicalHeight,
            backgroundColor: '#FFFFFF',
            preserveObjectStacking: true,
            selection: true,
            selectionColor: 'rgba(243, 106, 120, 0.14)',
            selectionBorderColor: '#F36A78',
            selectionLineWidth: 1.5,
        });

        // Guard against Fabric 5.3.0 stylesToArray TypeError on Textbox objects without styles
        if (window.fabric.util?.stylesToArray && !window.fabric.util.__thPatchedStylesToArray) {
            const origStylesToArray = window.fabric.util.stylesToArray;
            window.fabric.util.stylesToArray = function (styles, text) {
                if (!styles || !text || typeof styles !== 'object') return [];
                try {
                    return origStylesToArray.call(this, styles, text);
                } catch {
                    return [];
                }
            };
            window.fabric.util.__thPatchedStylesToArray = true;
        }

        // Style Fabric selection boundaries & handles with sunset accents
        window.fabric.Object.prototype.set({
            transparentCorners: false,
            cornerColor: '#FFBA47',
            cornerStrokeColor: '#100E18',
            borderColor: '#F36A78',
            cornerSize: 10,
            cornerStyle: 'circle',
            borderScaleFactor: 2,
            padding: 4,
        });

        this._bindPanEvents();
    }

    _bindPanEvents() {
        let lastPos = null;

        this.canvas.on('mouse:down', (opt) => {
            if (!this.panMode) return;
            this.isPanning = true;
            lastPos = { x: opt.e.clientX, y: opt.e.clientY };
        });

        this.canvas.on('mouse:move', (opt) => {
            if (!this.isPanning || !lastPos || !this.stageEl) return;
            const dx = opt.e.clientX - lastPos.x;
            const dy = opt.e.clientY - lastPos.y;
            this.stageEl.scrollLeft -= dx;
            this.stageEl.scrollTop -= dy;
            lastPos = { x: opt.e.clientX, y: opt.e.clientY };
        });

        this.canvas.on('mouse:up', () => {
            this.isPanning = false;
            lastPos = null;
        });
    }

    setPanMode(enabled) {
        this.panMode = Boolean(enabled);
        this.canvas.selection = !this.panMode;
        this.canvas.forEachObject((obj) => {
            obj.selectable = !this.panMode;
        });
        if (this.stageEl) {
            this.stageEl.classList.toggle('pan-active', this.panMode);
        }
        this.canvas.discardActiveObject();
        this.canvas.requestRenderAll();
    }

    setDimensions(width, height) {
        this.logicalWidth = width;
        this.logicalHeight = height;
        this._applyZoomToCanvas();
        this.onChange();
    }

    setZoom(nextZoom) {
        this.zoom = Math.min(2.5, Math.max(0.15, nextZoom));
        this._applyZoomToCanvas();
        return this.zoom;
    }

    fitToScreen() {
        if (!this.stageEl) return this.setZoom(1);
        const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1200;
        const viewportH = typeof window !== 'undefined' ? window.innerHeight : 800;
        const rawW = Math.min(this.stageEl.clientWidth || viewportW, viewportW);
        const rawH = Math.min(this.stageEl.clientHeight || viewportH, viewportH);
        const pad = rawW < 500 ? 24 : 56;
        const availW = Math.max(160, rawW - pad);
        const availH = Math.max(160, rawH - pad);
        const scale = Math.min(availW / this.logicalWidth, availH / this.logicalHeight, 1);
        return this.setZoom(Number(scale.toFixed(2)));
    }

    _applyZoomToCanvas() {
        this.canvas.setDimensions({
            width: Math.round(this.logicalWidth * this.zoom),
            height: Math.round(this.logicalHeight * this.zoom),
        });
        this.canvas.setZoom(this.zoom);
        this.canvas.requestRenderAll();
        this.onZoomChange?.(this.zoom);
    }

    setBackgroundColor(color) {
        const frame = document.getElementById('canvasFrame');
        if (!color || color === 'transparent') {
            this.canvas.setBackgroundColor(null, () => {
                this.canvas.requestRenderAll();
                frame?.classList.add('transparent-bg');
                this.onChange();
            });
            return;
        }
        frame?.classList.remove('transparent-bg');
        this.canvas.setBackgroundColor(color, () => {
            this.canvas.requestRenderAll();
            this.onChange();
        });
    }

    addText(preset = 'heading') {
        const presets = {
            heading: { text: 'Creative Headline', fontSize: 56, fontWeight: '800', fontFamily: 'Plus Jakarta Sans' },
            subheading: { text: 'Design Subheading', fontSize: 34, fontWeight: '600', fontFamily: 'Poppins' },
            body: { text: 'Double-click to edit your text block.', fontSize: 22, fontWeight: '400', fontFamily: 'Inter' },
        };
        const cfg = presets[preset] || presets.body;
        const tb = new window.fabric.IText(cfg.text, {
            left: this.logicalWidth / 2 - 140,
            top: this.logicalHeight / 2 - 30,
            fontSize: cfg.fontSize,
            fontWeight: cfg.fontWeight,
            fontFamily: cfg.fontFamily,
            fill: '#201D38',
        });
        this.canvas.add(tb);
        this.canvas.setActiveObject(tb);
        this.canvas.requestRenderAll();
        this.onChange();
        return tb;
    }

    addShape(type) {
        const cx = this.logicalWidth / 2;
        const cy = this.logicalHeight / 2;
        let obj;

        if (type === 'rect') {
            obj = new window.fabric.Rect({
                left: cx - 80, top: cy - 60, width: 160, height: 120,
                rx: 14, ry: 14, fill: '#FFD35A', stroke: '#201D38', strokeWidth: 3,
            });
        } else if (type === 'circle') {
            obj = new window.fabric.Circle({
                left: cx - 65, top: cy - 65, radius: 65,
                fill: '#75E2BF', stroke: '#201D38', strokeWidth: 3,
            });
        } else if (type === 'triangle') {
            obj = new window.fabric.Triangle({
                left: cx - 70, top: cy - 60, width: 140, height: 125,
                fill: '#FF806E', stroke: '#201D38', strokeWidth: 3,
            });
        } else if (type === 'star') {
            const pts = [];
            for (let i = 0; i < 10; i++) {
                const r = i % 2 === 0 ? 70 : 32;
                const a = (Math.PI / 5) * i - Math.PI / 2;
                pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
            }
            obj = new window.fabric.Polygon(pts, {
                left: cx - 70, top: cy - 70,
                fill: '#83D5FF', stroke: '#201D38', strokeWidth: 3,
            });
        } else if (type === 'line') {
            obj = new window.fabric.Line([cx - 100, cy, cx + 100, cy], {
                stroke: '#201D38', strokeWidth: 5, fill: '#201D38',
            });
        }

        if (obj) {
            this.canvas.add(obj);
            this.canvas.setActiveObject(obj);
            this.canvas.requestRenderAll();
            this.onChange();
        }
        return obj;
    }

    addImageFromDataUrl(dataUrl, meta = {}) {
        window.fabric.Image.fromURL(dataUrl, (img) => {
            const origW = meta.width || img.width || 200;
            const origH = meta.height || img.height || 200;
            const maxDim = Math.min(this.logicalWidth, this.logicalHeight) * 0.55;
            if (img.width > maxDim || img.height > maxDim) {
                const scale = Math.min(maxDim / img.width, maxDim / img.height);
                img.scale(scale);
            }
            img.set({
                left: (this.logicalWidth - img.getScaledWidth()) / 2,
                top: (this.logicalHeight - img.getScaledHeight()) / 2,
                layerName: meta.name ? `Photo: ${meta.name}` : undefined,
                originalSrc: dataUrl,
                originalWidth: origW,
                originalHeight: origH,
                cropAspect: 'free',
                cropZoom: 1,
                panX: 0.5,
                panY: 0.5,
                frameShape: 'rect',
            });
            this.canvas.add(img);
            this.canvas.setActiveObject(img);
            this.canvas.requestRenderAll();
            this.onChange();
        });
    }

    duplicateActive() {
        const active = this.canvas.getActiveObject();
        if (!active) return;
        active.clone((cloned) => {
            this.canvas.discardActiveObject();
            cloned.set({
                left: (cloned.left || 0) + 24,
                top: (cloned.top || 0) + 24,
                evented: true,
            });
            if (cloned.type === 'activeSelection') {
                cloned.canvas = this.canvas;
                cloned.forEachObject((obj) => this.canvas.add(obj));
                cloned.setCoords();
            } else {
                this.canvas.add(cloned);
            }
            this.canvas.setActiveObject(cloned);
            this.canvas.requestRenderAll();
            this.onChange();
        });
    }

    deleteActive() {
        const active = this.canvas.getActiveObject();
        if (!active) return;
        if (active.type === 'activeSelection') {
            active.forEachObject((obj) => this.canvas.remove(obj));
        } else {
            this.canvas.remove(active);
        }
        this.canvas.discardActiveObject();
        this.canvas.requestRenderAll();
        this.onChange();
    }

    copyActive() {
        const active = this.canvas.getActiveObject();
        if (!active) return false;
        active.clone((cloned) => {
            this.clipboard = cloned;
        });
        return true;
    }

    pasteClipboard() {
        if (!this.clipboard) return;
        this.clipboard.clone((clonedObj) => {
            this.canvas.discardActiveObject();
            clonedObj.set({
                left: (clonedObj.left || 0) + 24,
                top: (clonedObj.top || 0) + 24,
                evented: true,
            });
            if (clonedObj.type === 'activeSelection') {
                clonedObj.canvas = this.canvas;
                clonedObj.forEachObject((obj) => this.canvas.add(obj));
                clonedObj.setCoords();
            } else {
                this.canvas.add(clonedObj);
            }
            this.clipboard.top += 24;
            this.clipboard.left += 24;
            this.canvas.setActiveObject(clonedObj);
            this.canvas.requestRenderAll();
            this.onChange();
        });
    }
}
