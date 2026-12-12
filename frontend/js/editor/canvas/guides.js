export class GuidesManager {
    constructor(canvasManager, elements) {
        this.cm = canvasManager;
        this.canvas = canvasManager.canvas;
        this.els = elements;

        this.state = {
            showRulers: true,
            showGrid: false,
            snapToGrid: false,
            smartAlign: true,
            gridSize: 20,
            showMargins: false,
            marginSize: 40,
            showBleed: false,
            bleedSize: 24,
            showSafeArea: false,
            safeAreaSize: 60,
        };

        this.guides = []; // { id, axis: 'h'|'v', pos: number }
        this._bindCanvasSnapping();
        this._bindRulerCreation();
    }

    updateAll() {
        this._renderRulers();
        this._renderOverlays();
    }

    addGuide(axis, pos = null) {
        const defaultPos = axis === 'h'
            ? Math.round(this.cm.logicalHeight / 2)
            : Math.round(this.cm.logicalWidth / 2);
        this.guides.push({
            id: `${axis}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            axis,
            pos: pos !== null ? Math.round(pos) : defaultPos,
        });
        this._renderOverlays();
    }

    clearGuides() {
        this.guides = [];
        this._renderOverlays();
    }

    _renderRulers() {
        const { rulerTop, rulerLeft } = this.els;
        if (!rulerTop || !rulerLeft) return;

        rulerTop.style.display = this.state.showRulers ? 'block' : 'none';
        rulerLeft.style.display = this.state.showRulers ? 'block' : 'none';
        if (!this.state.showRulers) return;

        const z = this.cm.zoom || 1;
        const w = Math.round(this.cm.logicalWidth * z);
        const h = Math.round(this.cm.logicalHeight * z);

        rulerTop.width = w;
        rulerTop.height = 22;
        rulerLeft.width = 22;
        rulerLeft.height = h;

        const step = z < 0.5 ? 100 : 50;

        const ctxT = rulerTop.getContext('2d');
        ctxT.clearRect(0, 0, w, 22);
        ctxT.fillStyle = '#4C476B';
        ctxT.font = '600 9px Inter, sans-serif';
        for (let x = 0; x <= this.cm.logicalWidth; x += 10) {
            const px = Math.round(x * z);
            const major = x % step === 0;
            ctxT.fillRect(px, major ? 6 : 14, 1, major ? 16 : 8);
            if (major) ctxT.fillText(String(x), px + 3, 12);
        }

        const ctxL = rulerLeft.getContext('2d');
        ctxL.clearRect(0, 0, 22, h);
        ctxL.fillStyle = '#4C476B';
        ctxL.font = '600 9px Inter, sans-serif';
        for (let y = 0; y <= this.cm.logicalHeight; y += 10) {
            const py = Math.round(y * z);
            const major = y % step === 0;
            ctxL.fillRect(major ? 6 : 14, py, major ? 16 : 8, 1);
            if (major) {
                ctxL.save();
                ctxL.translate(11, py + 3);
                ctxL.rotate(-Math.PI / 2);
                ctxL.fillText(String(y), -18, 0);
                ctxL.restore();
            }
        }
    }

    _renderOverlays() {
        const { guidesOverlay } = this.els;
        if (!guidesOverlay) return;

        const z = this.cm.zoom || 1;
        const w = Math.round(this.cm.logicalWidth * z);
        const h = Math.round(this.cm.logicalHeight * z);

        guidesOverlay.innerHTML = '';

        // Grid overlay
        if (this.state.showGrid) {
            const g = Math.max(8, this.state.gridSize * z);
            const gridDiv = document.createElement('div');
            gridDiv.className = 'ed-grid-overlay';
            gridDiv.style.backgroundSize = `${g}px ${g}px`;
            guidesOverlay.appendChild(gridDiv);
        }

        // Margins, Print Bleed, Safe Area boxes
        const drawBox = (insetPx, color, label) => {
            const inset = Math.round(insetPx * z);
            if (inset <= 0 || inset * 2 >= Math.min(w, h)) return;
            const box = document.createElement('div');
            box.className = 'ed-guide-box';
            box.style.cssText = `inset:${inset}px; border-color:${color};`;
            box.innerHTML = `<span style="background:${color};">${label}</span>`;
            guidesOverlay.appendChild(box);
        };

        if (this.state.showBleed) drawBox(this.state.bleedSize, '#FF806E', 'Bleed');
        if (this.state.showMargins) drawBox(this.state.marginSize, '#6142DB', 'Margin');
        if (this.state.showSafeArea) drawBox(this.state.safeAreaSize, '#75E2BF', 'Safe');

        // Draggable custom guidelines
        this.guides.forEach((g) => {
            const line = document.createElement('div');
            line.className = `ed-custom-guide ${g.axis}`;
            if (g.axis === 'h') line.style.top = `${Math.round(g.pos * z)}px`;
            else line.style.left = `${Math.round(g.pos * z)}px`;
            line.title = 'Drag to move, double-click to remove';

            line.addEventListener('dblclick', (e) => {
                e.stopPropagation();
                this.guides = this.guides.filter((x) => x.id !== g.id);
                this._renderOverlays();
            });

            line.addEventListener('mousedown', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const startClient = g.axis === 'h' ? e.clientY : e.clientX;
                const startPos = g.pos;

                const onMove = (me) => {
                    const delta = ((g.axis === 'h' ? me.clientY : me.clientX) - startClient) / (this.cm.zoom || 1);
                    const max = g.axis === 'h' ? this.cm.logicalHeight : this.cm.logicalWidth;
                    g.pos = Math.max(0, Math.min(max, Math.round(startPos + delta)));
                    if (g.axis === 'h') line.style.top = `${Math.round(g.pos * (this.cm.zoom || 1))}px`;
                    else line.style.left = `${Math.round(g.pos * (this.cm.zoom || 1))}px`;
                };
                const onUp = () => {
                    document.removeEventListener('mousemove', onMove);
                    document.removeEventListener('mouseup', onUp);
                };
                document.addEventListener('mousemove', onMove);
                document.addEventListener('mouseup', onUp);
            });

            guidesOverlay.appendChild(line);
        });
    }

    _bindRulerCreation() {
        const { rulerTop, rulerLeft } = this.els;
        rulerTop?.addEventListener('click', (e) => {
            const rect = rulerTop.getBoundingClientRect();
            const pos = (e.clientX - rect.left) / (this.cm.zoom || 1);
            this.addGuide('v', pos);
        });
        rulerLeft?.addEventListener('click', (e) => {
            const rect = rulerLeft.getBoundingClientRect();
            const pos = (e.clientY - rect.top) / (this.cm.zoom || 1);
            this.addGuide('h', pos);
        });
    }

    _bindCanvasSnapping() {
        const clearSmartLines = () => {
            this.els.guidesOverlay?.querySelectorAll('.ed-smart-line').forEach((n) => n.remove());
        };

        const showSmartLine = (axis, pos) => {
            if (!this.els.guidesOverlay) return;
            const z = this.cm.zoom || 1;
            const el = document.createElement('div');
            el.className = `ed-smart-line ${axis}`;
            if (axis === 'h') el.style.top = `${Math.round(pos * z)}px`;
            else el.style.left = `${Math.round(pos * z)}px`;
            this.els.guidesOverlay.appendChild(el);
        };

        this.canvas.on('object:moving', (e) => {
            const obj = e.target;
            if (!obj) return;
            clearSmartLines();

            if (this.state.snapToGrid) {
                const gs = this.state.gridSize;
                obj.set({
                    left: Math.round((obj.left || 0) / gs) * gs,
                    top: Math.round((obj.top || 0) / gs) * gs,
                });
            }

            if (this.state.smartAlign) {
                const thresh = 6;
                const w = obj.getScaledWidth();
                const h = obj.getScaledHeight();
                const cx = (obj.left || 0) + w / 2;
                const cy = (obj.top || 0) + h / 2;
                const canvasCx = this.cm.logicalWidth / 2;
                const canvasCy = this.cm.logicalHeight / 2;

                if (Math.abs(cx - canvasCx) < thresh) {
                    obj.set('left', canvasCx - w / 2);
                    showSmartLine('v', canvasCx);
                }
                if (Math.abs(cy - canvasCy) < thresh) {
                    obj.set('top', canvasCy - h / 2);
                    showSmartLine('h', canvasCy);
                }

                // Snap to custom guidelines
                this.guides.forEach((g) => {
                    if (g.axis === 'v' && Math.abs((obj.left || 0) - g.pos) < thresh) {
                        obj.set('left', g.pos);
                        showSmartLine('v', g.pos);
                    }
                    if (g.axis === 'h' && Math.abs((obj.top || 0) - g.pos) < thresh) {
                        obj.set('top', g.pos);
                        showSmartLine('h', g.pos);
                    }
                });
                // Snap to other unlocked objects' edges & centers
                this.canvas.getObjects().forEach((other) => {
                    if (other === obj || other.visible === false) return;
                    const ow = other.getScaledWidth();
                    const oh = other.getScaledHeight();
                    const ox = other.left || 0;
                    const oy = other.top || 0;
                    const ocx = ox + ow / 2;
                    const ocy = oy + oh / 2;

                    if (Math.abs((obj.left || 0) - ox) < thresh) { obj.set('left', ox); showSmartLine('v', ox); }
                    if (Math.abs(cx - ocx) < thresh) { obj.set('left', ocx - w / 2); showSmartLine('v', ocx); }
                    if (Math.abs((obj.left || 0) + w - (ox + ow)) < thresh) { obj.set('left', ox + ow - w); showSmartLine('v', ox + ow); }
                    if (Math.abs((obj.top || 0) - oy) < thresh) { obj.set('top', oy); showSmartLine('h', oy); }
                    if (Math.abs(cy - ocy) < thresh) { obj.set('top', ocy - h / 2); showSmartLine('h', ocy); }
                    if (Math.abs((obj.top || 0) + h - (oy + oh)) < thresh) { obj.set('top', oy + oh - h); showSmartLine('h', oy + oh); }
                });
            }
        });

        this.canvas.on('object:modified', clearSmartLines);
        this.canvas.on('mouse:up', clearSmartLines);
    }
}
