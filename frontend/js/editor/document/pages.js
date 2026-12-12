import { IMAGE_CUSTOM_PROPS } from '../storage/uploads.js';
import { applyObjectLockState } from '../canvas/layers.js';
import { applyAdjustmentsToImage } from '../tools/adjustments.js';
import { ensureFontsReadyForCanvas } from '../tools/fonts.js';

export function generatePageId() {
    return `page-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function clonePageWithFreshIds(page, newName) {
    const clonedJSON = JSON.parse(JSON.stringify(page.canvasJSON || { version: '5.3.1', background: '#FFFFFF', objects: [] }));
    if (Array.isArray(clonedJSON.objects)) {
        clonedJSON.objects = clonedJSON.objects.map((obj) => ({
            ...obj,
            objectId: `obj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        }));
    }
    return {
        id: generatePageId(),
        name: newName || `${page.name} (Copy)`,
        width: page.width,
        height: page.height,
        canvasJSON: clonedJSON,
        thumb: page.thumb || '',
    };
}

export function normalizePagesFromSaved(saved, defaultW = 1200, defaultH = 800) {
    if (saved && Array.isArray(saved.pages) && saved.pages.length > 0) {
        return {
            pages: saved.pages.map((p, idx) => ({
                id: p.id || generatePageId(),
                name: p.name || `Page ${idx + 1}`,
                width: p.width || defaultW,
                height: p.height || defaultH,
                canvasJSON: p.canvasJSON || { version: '5.3.1', background: '#FFFFFF', objects: [] },
                thumb: p.thumb || '',
            })),
            activePageIndex: Math.max(0, Math.min(saved.pages.length - 1, saved.activePageIndex || 0)),
        };
    }

    // Older single-page design -> open as Page 1 automatically
    return {
        pages: [{
            id: generatePageId(),
            name: 'Page 1',
            width: saved?.width || defaultW,
            height: saved?.height || defaultH,
            canvasJSON: saved?.canvasJSON || { version: '5.3.1', background: '#FFFFFF', objects: [] },
            thumb: '',
        }],
        activePageIndex: 0,
    };
}

export class PageManager {
    constructor({ stripEl, canvasManager, layers, guides, onPageLoaded, onHistoryPush }) {
        this.stripEl = stripEl;
        this.cm = canvasManager;
        this.layers = layers;
        this.guides = guides;
        this.onPageLoaded = onPageLoaded || (() => {});
        this.onHistoryPush = onHistoryPush || (() => {});

        this.pages = [{
            id: generatePageId(),
            name: 'Page 1',
            width: this.cm.logicalWidth,
            height: this.cm.logicalHeight,
            canvasJSON: { version: '5.3.1', background: '#FFFFFF', objects: [] },
            thumb: '',
        }];
        this.activeIndex = 0;
        this.dragFromIdx = null;
    }

    initFromPages(pages, activeIndex = 0) {
        this.pages = pages;
        this.activeIndex = Math.max(0, Math.min(pages.length - 1, activeIndex));
        this.renderStrip();
    }

    syncCurrentPageSnapshot(captureThumb = true) {
        const cur = this.pages[this.activeIndex];
        if (!cur) return;
        cur.width = this.cm.logicalWidth;
        cur.height = this.cm.logicalHeight;
        cur.canvasJSON = this.cm.canvas.toJSON(IMAGE_CUSTOM_PROPS);
        if (captureThumb) {
            try {
                const mult = Math.min(0.2, 120 / Math.max(1, this.cm.canvas.width));
                cur.thumb = this.cm.canvas.toDataURL({ format: 'png', multiplier: mult });
            } catch {
                // ignore tainted canvas thumbnail errors
            }
        }
    }

    getSerializableState() {
        this.syncCurrentPageSnapshot(true);
        return {
            pages: this.pages,
            activePageIndex: this.activeIndex,
        };
    }

    restoreSnapshotState(pagesSnapshot, activeIdx) {
        this.pages = JSON.parse(JSON.stringify(pagesSnapshot));
        this.activeIndex = Math.max(0, Math.min(this.pages.length - 1, activeIdx || 0));
        this.renderStrip();
    }

    async switchToPage(index) {
        if (index < 0 || index >= this.pages.length || index === this.activeIndex) return;
        this.syncCurrentPageSnapshot(true);
        this.activeIndex = index;
        await this._loadActivePageOntoCanvas();
        this.renderStrip();
    }

    async addBlankPage() {
        this.syncCurrentPageSnapshot(true);
        const cur = this.pages[this.activeIndex];
        const newPage = {
            id: generatePageId(),
            name: `Page ${this.pages.length + 1}`,
            width: cur?.width || this.cm.logicalWidth,
            height: cur?.height || this.cm.logicalHeight,
            canvasJSON: { version: '5.3.1', background: '#FFFFFF', objects: [] },
            thumb: '',
        };
        this.pages.push(newPage);
        this.activeIndex = this.pages.length - 1;
        await this._loadActivePageOntoCanvas();
        this.onHistoryPush();
        this.renderStrip();
    }

    async duplicatePage(index) {
        this.syncCurrentPageSnapshot(true);
        const source = this.pages[index];
        if (!source) return;
        const copy = clonePageWithFreshIds(source, `${source.name} (Copy)`);
        this.pages.splice(index + 1, 0, copy);
        this.activeIndex = index + 1;
        await this._loadActivePageOntoCanvas();
        this.onHistoryPush();
        this.renderStrip();
    }

    renamePage(index, nextName) {
        const p = this.pages[index];
        const clean = (nextName || '').trim();
        if (!p || !clean) return;
        p.name = clean;
        this.onHistoryPush();
        this.renderStrip();
    }

    async reorderPage(fromIdx, toIdx) {
        if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= this.pages.length || toIdx >= this.pages.length) return;
        this.syncCurrentPageSnapshot(true);
        const activeId = this.pages[this.activeIndex]?.id;
        const [moved] = this.pages.splice(fromIdx, 1);
        this.pages.splice(toIdx, 0, moved);
        this.activeIndex = Math.max(0, this.pages.findIndex((p) => p.id === activeId));
        this.onHistoryPush();
        this.renderStrip();
    }

    async deletePage(index) {
        if (this.pages.length <= 1) {
            window.showToast?.('Cannot delete the only page', 'error');
            return;
        }
        this.syncCurrentPageSnapshot(true);
        this.pages.splice(index, 1);
        if (this.activeIndex >= this.pages.length) {
            this.activeIndex = this.pages.length - 1;
        }
        await this._loadActivePageOntoCanvas();
        this.onHistoryPush();
        this.renderStrip();
    }

    async _loadActivePageOntoCanvas() {
        const page = this.pages[this.activeIndex];
        if (!page) return;
        this.cm.setDimensions(page.width, page.height);
        await new Promise((resolve) => {
            this.cm.canvas.loadFromJSON(page.canvasJSON, async () => {
                const frame = document.getElementById('canvasFrame');
                if (!page.canvasJSON?.background) frame?.classList.add('transparent-bg');
                else frame?.classList.remove('transparent-bg');

                await ensureFontsReadyForCanvas(this.cm.canvas);
                this.cm.canvas.getObjects().forEach((o) => {
                    if (o.locked) applyObjectLockState(o, true);
                    if (o.type === 'image' && o.photoAdjustments) applyAdjustmentsToImage(o);
                });
                this.cm.canvas.requestRenderAll();
                resolve();
            });
        });
        this.layers?.render();
        this.guides?.updateAll();
        this.onPageLoaded(page);
    }

    renderStrip() {
        if (!this.stripEl) return;
        this.stripEl.innerHTML = this.pages.map((p, idx) => `
            <div class="ed-page-card ${idx === this.activeIndex ? 'active' : ''}" data-page-idx="${idx}" draggable="true">
                <div class="ed-page-thumb">
                    ${p.thumb ? `<img src="${p.thumb}" alt="${p.name}">` : `<span>${idx + 1}</span>`}
                </div>
                <div class="ed-page-meta">
                    <span class="ed-page-name" title="Double-click to rename">${p.name}</span>
                    <span class="ed-page-dims">${p.width}&times;${p.height}</span>
                </div>
                <div class="ed-page-actions">
                    <button type="button" data-p-act="dup" data-idx="${idx}" title="Duplicate Page" aria-label="Duplicate Page"><i class="ph-bold ph-copy"></i></button>
                    <button type="button" data-p-act="del" data-idx="${idx}" title="Delete Page" aria-label="Delete Page" ${this.pages.length <= 1 ? 'disabled' : ''}><i class="ph-bold ph-trash"></i></button>
                </div>
            </div>
        `).join('') + `
            <button type="button" id="addPageBtn" class="ed-add-page-btn" title="Add New Page">
                <i class="ph-bold ph-plus"></i> Add Page
            </button>
        `;

        this.stripEl.querySelectorAll('.ed-page-card').forEach((card) => {
            const idx = Number(card.getAttribute('data-page-idx'));
            card.addEventListener('click', (e) => {
                if (e.target.closest('button[data-p-act]') || e.target.tagName === 'INPUT') return;
                this.switchToPage(idx);
            });
            card.querySelector('.ed-page-name')?.addEventListener('dblclick', (e) => {
                e.stopPropagation();
                const cur = this.pages[idx];
                const nameEl = card.querySelector('.ed-page-name');
                const input = document.createElement('input');
                input.type = 'text';
                input.value = cur.name;
                input.className = 'ed-layer-rename-input';
                nameEl.replaceWith(input);
                input.focus();
                input.select();
                const commit = () => this.renamePage(idx, input.value);
                input.addEventListener('blur', commit);
                input.addEventListener('keydown', (ke) => {
                    if (ke.key === 'Enter') commit();
                    if (ke.key === 'Escape') this.renderStrip();
                });
            });

            card.addEventListener('dragstart', () => { this.dragFromIdx = idx; });
            card.addEventListener('dragover', (e) => { e.preventDefault(); card.classList.add('drag-over'); });
            card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
            card.addEventListener('drop', (e) => {
                e.preventDefault();
                card.classList.remove('drag-over');
                if (this.dragFromIdx !== null && this.dragFromIdx !== idx) {
                    this.reorderPage(this.dragFromIdx, idx);
                }
                this.dragFromIdx = null;
            });
        });

        this.stripEl.querySelectorAll('button[data-p-act]').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const act = btn.getAttribute('data-p-act');
                const idx = Number(btn.getAttribute('data-idx'));
                if (act === 'dup') this.duplicatePage(idx);
                if (act === 'del') this.deletePage(idx);
            });
        });

        document.getElementById('addPageBtn')?.addEventListener('click', () => this.addBlankPage());

        const countEl = document.getElementById('pagesToggleCount');
        if (countEl) countEl.textContent = `Pages (${this.pages.length})`;

        const toggleBtn = document.getElementById('togglePagesBtn');
        if (!this.userToggledStrip) {
            const shouldCollapse = this.pages.length <= 1;
            this.stripEl.classList.toggle('is-collapsed', shouldCollapse);
            toggleBtn?.setAttribute('aria-expanded', String(!shouldCollapse));
        }
    }
}
