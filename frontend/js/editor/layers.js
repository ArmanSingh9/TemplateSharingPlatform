export class LayersPanel {
    constructor(listEl, canvas, onChange) {
        this.listEl = listEl;
        this.canvas = canvas;
        this.onChange = onChange || (() => {});
    }

    render() {
        if (!this.listEl) return;
        const objects = this.canvas.getObjects();
        const active = this.canvas.getActiveObject();

        if (objects.length === 0) {
            this.listEl.innerHTML = `<p style="font-size:0.82rem; color:var(--text-muted); text-align:center; padding:18px 8px;">No layers yet. Add text, shapes, or images to begin.</p>`;
            return;
        }

        // Display top-most layer first
        const reversed = [...objects].reverse();
        this.listEl.innerHTML = reversed.map((obj, revIdx) => {
            const realIdx = objects.length - 1 - revIdx;
            const isSelected = active === obj || (active?.type === 'activeSelection' && active.contains(obj));
            const label = this._getObjectLabel(obj, realIdx);
            return `
                <div class="ed-layer-item ${isSelected ? 'active' : ''}" data-layer-idx="${realIdx}">
                    <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${label}</span>
                    <div class="ed-layer-actions">
                        <button type="button" data-layer-act="up" data-idx="${realIdx}" title="Bring Forward" aria-label="Bring Forward"><i class="ph-bold ph-arrow-up"></i></button>
                        <button type="button" data-layer-act="down" data-idx="${realIdx}" title="Send Backward" aria-label="Send Backward"><i class="ph-bold ph-arrow-down"></i></button>
                        <button type="button" data-layer-act="del" data-idx="${realIdx}" title="Delete Layer" aria-label="Delete Layer"><i class="ph-bold ph-trash"></i></button>
                    </div>
                </div>
            `;
        }).join('');

        this.listEl.querySelectorAll('.ed-layer-item').forEach((row) => {
            row.addEventListener('click', (e) => {
                if (e.target.closest('button[data-layer-act]')) return;
                const idx = Number(row.getAttribute('data-layer-idx'));
                const target = this.canvas.getObjects()[idx];
                if (target) {
                    this.canvas.setActiveObject(target);
                    this.canvas.requestRenderAll();
                }
            });
        });

        this.listEl.querySelectorAll('button[data-layer-act]').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const act = btn.getAttribute('data-layer-act');
                const idx = Number(btn.getAttribute('data-idx'));
                const target = this.canvas.getObjects()[idx];
                if (!target) return;

                if (act === 'up') this.canvas.bringForward(target);
                else if (act === 'down') this.canvas.sendBackwards(target);
                else if (act === 'del') {
                    this.canvas.remove(target);
                    this.canvas.discardActiveObject();
                }
                this.canvas.requestRenderAll();
                this.onChange();
                this.render();
            });
        });
    }

    _getObjectLabel(obj, idx) {
        if (obj.layerName) return obj.layerName;
        if (obj.type === 'i-text' || obj.type === 'textbox' || obj.type === 'text') {
            const snippet = (obj.text || 'Text').slice(0, 18);
            return `T: ${snippet}`;
        }
        if (obj.type === 'image') return `Image #${idx + 1}`;
        return `${(obj.type || 'Shape').toUpperCase()} #${idx + 1}`;
    }
}
