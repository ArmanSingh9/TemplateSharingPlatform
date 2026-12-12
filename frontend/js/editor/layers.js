export function applyObjectLockState(obj, locked) {
    if (!obj) return;
    obj.set({
        locked: Boolean(locked),
        lockMovementX: Boolean(locked),
        lockMovementY: Boolean(locked),
        lockScalingX: Boolean(locked),
        lockScalingY: Boolean(locked),
        lockRotation: Boolean(locked),
        hasControls: !locked,
        selectable: !locked,
        evented: !locked,
    });
}

export class LayersPanel {
    constructor(listEl, canvas, onChange) {
        this.listEl = listEl;
        this.canvas = canvas;
        this.onChange = onChange || (() => {});
        this.dragFromIdx = null;
    }

    render() {
        if (!this.listEl) return;
        const objects = this.canvas.getObjects();
        const active = this.canvas.getActiveObject();

        const groupBtn = document.getElementById('layerGroupBtn');
        const ungroupBtn = document.getElementById('layerUngroupBtn');
        if (groupBtn) groupBtn.disabled = !(active && active.type === 'activeSelection');
        if (ungroupBtn) ungroupBtn.disabled = !(active && active.type === 'group');

        if (objects.length === 0) {
            this.listEl.innerHTML = `<p style="font-size:0.82rem; color:var(--text-muted); text-align:center; padding:18px 8px;">No layers yet. Add text, shapes, or images to begin.</p>`;
            return;
        }

        const reversed = [...objects].reverse();
        this.listEl.innerHTML = reversed.map((obj, revIdx) => {
            const realIdx = objects.length - 1 - revIdx;
            const isSelected = active === obj || (active?.type === 'activeSelection' && active.contains(obj));
            const label = this._getObjectLabel(obj, realIdx);
            const thumb = this._getThumbHtml(obj);
            const isLocked = Boolean(obj.locked);
            const isHidden = obj.visible === false;

            return `
                <div class="ed-layer-item ${isSelected ? 'active' : ''} ${isHidden ? 'is-hidden' : ''}" data-layer-idx="${realIdx}" draggable="true">
                    <div class="ed-layer-left">
                        <span class="ed-layer-thumb">${thumb}</span>
                        <span class="ed-layer-name" title="Double-click to rename">${this._escape(label)}</span>
                    </div>
                    <div class="ed-layer-actions">
                        <button type="button" data-layer-act="rename" data-idx="${realIdx}" title="Rename" aria-label="Rename"><i class="ph-bold ph-pencil-simple"></i></button>
                        <button type="button" data-layer-act="vis" data-idx="${realIdx}" title="${isHidden ? 'Show' : 'Hide'}" aria-label="Toggle visibility"><i class="ph-bold ${isHidden ? 'ph-eye-slash' : 'ph-eye'}"></i></button>
                        <button type="button" data-layer-act="lock" data-idx="${realIdx}" title="${isLocked ? 'Unlock' : 'Lock'}" aria-label="Toggle lock"><i class="ph-bold ${isLocked ? 'ph-lock' : 'ph-lock-open'}"></i></button>
                        <button type="button" data-layer-act="del" data-idx="${realIdx}" title="Delete" aria-label="Delete"><i class="ph-bold ph-trash"></i></button>
                    </div>
                </div>
            `;
        }).join('');

        this.listEl.querySelectorAll('.ed-layer-item').forEach((row) => {
            const idx = Number(row.getAttribute('data-layer-idx'));

            row.addEventListener('click', (e) => {
                if (e.target.closest('button[data-layer-act]') || e.target.tagName === 'INPUT') return;
                const target = this.canvas.getObjects()[idx];
                if (!target || target.locked) return;

                if (e.ctrlKey || e.metaKey || e.shiftKey) {
                    const cur = this.canvas.getActiveObject();
                    let list = [];
                    if (cur?.type === 'activeSelection') list = cur.getObjects();
                    else if (cur) list = [cur];
                    if (list.includes(target)) list = list.filter((o) => o !== target);
                    else list.push(target);

                    this.canvas.discardActiveObject();
                    if (list.length === 1) this.canvas.setActiveObject(list[0]);
                    else if (list.length > 1) {
                        this.canvas.setActiveObject(new window.fabric.ActiveSelection(list, { canvas: this.canvas }));
                    }
                } else {
                    this.canvas.setActiveObject(target);
                }
                this.canvas.requestRenderAll();
                this.render();
            });

            row.querySelector('.ed-layer-name')?.addEventListener('dblclick', (e) => {
                e.stopPropagation();
                this._startInlineRename(row, idx);
            });

            // Drag-to-reorder
            row.addEventListener('dragstart', (e) => {
                this.dragFromIdx = idx;
                e.dataTransfer.effectAllowed = 'move';
            });
            row.addEventListener('dragover', (e) => {
                e.preventDefault();
                row.classList.add('drag-over');
            });
            row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
            row.addEventListener('drop', (e) => {
                e.preventDefault();
                row.classList.remove('drag-over');
                if (this.dragFromIdx === null || this.dragFromIdx === idx) return;
                const obj = this.canvas.getObjects()[this.dragFromIdx];
                if (obj) {
                    obj.moveTo(idx);
                    this.canvas.requestRenderAll();
                    this.onChange();
                    this.render();
                }
                this.dragFromIdx = null;
            });
        });

        this.listEl.querySelectorAll('button[data-layer-act]').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const act = btn.getAttribute('data-layer-act');
                const idx = Number(btn.getAttribute('data-idx'));
                const target = this.canvas.getObjects()[idx];
                if (!target) return;

                if (act === 'rename') {
                    this._startInlineRename(btn.closest('.ed-layer-item'), idx);
                    return;
                }
                if (act === 'vis') {
                    const nextVis = target.visible === false;
                    target.set('visible', nextVis);
                    if (!nextVis && this.canvas.getActiveObject() === target) {
                        this.canvas.discardActiveObject();
                    }
                } else if (act === 'lock') {
                    const nextLocked = !target.locked;
                    applyObjectLockState(target, nextLocked);
                    if (nextLocked && this.canvas.getActiveObject() === target) {
                        this.canvas.discardActiveObject();
                    }
                } else if (act === 'del') {
                    this.canvas.remove(target);
                    this.canvas.discardActiveObject();
                }

                this.canvas.requestRenderAll();
                this.onChange();
                this.render();
            });
        });
    }

    _startInlineRename(row, idx) {
        const target = this.canvas.getObjects()[idx];
        const nameEl = row?.querySelector('.ed-layer-name');
        if (!target || !nameEl) return;
        const curName = this._getObjectLabel(target, idx);
        const input = document.createElement('input');
        input.type = 'text';
        input.value = curName;
        input.className = 'ed-layer-rename-input';
        nameEl.replaceWith(input);
        input.focus();
        input.select();

        const commit = () => {
            const val = input.value.trim();
            if (val) target.set('layerName', val);
            this.onChange();
            this.render();
        };
        input.addEventListener('blur', commit);
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') commit();
            if (e.key === 'Escape') this.render();
        });
    }

    _getThumbHtml(obj) {
        if (obj.type === 'image' && obj.getSrc) {
            return `<img src="${obj.getSrc()}" alt="">`;
        }
        if (obj.type === 'i-text' || obj.type === 'textbox' || obj.type === 'text') {
            return `<i class="ph-bold ph-text-t"></i>`;
        }
        if (obj.type === 'group') {
            return `<i class="ph-bold ph-stack"></i>`;
        }
        const fill = typeof obj.fill === 'string' && obj.fill !== 'transparent' ? obj.fill : '#FFD35A';
        return `<span style="display:inline-block;width:14px;height:14px;border-radius:3px;border:1.5px solid #201D38;background:${fill};"></span>`;
    }

    _getObjectLabel(obj, idx) {
        if (obj.layerName) return obj.layerName;
        if (obj.type === 'i-text' || obj.type === 'textbox' || obj.type === 'text') {
            const snippet = (obj.text || 'Text').slice(0, 18);
            return `T: ${snippet}`;
        }
        if (obj.type === 'group') return `Group #${idx + 1}`;
        if (obj.type === 'image') return `Image #${idx + 1}`;
        return `${(obj.type || 'Shape').toUpperCase()} #${idx + 1}`;
    }

    _escape(s = '') {
        return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }
}
