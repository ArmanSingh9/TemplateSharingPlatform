import { IMAGE_CUSTOM_PROPS } from '../storage/uploads.js';
import { applyObjectLockState } from '../canvas/layers.js';

export class HistoryManager {
    constructor(canvas, onStateChange) {
        this.canvas = canvas;
        this.onStateChange = onStateChange || (() => {});
        this.pageManager = null;
        this.undoStack = [];
        this.redoStack = [];
        this.isRestoring = false;
        this.maxEntries = 40;
    }

    setPageManager(pm) {
        this.pageManager = pm;
    }

    pushState() {
        if (this.isRestoring) return;
        const canvasJSON = this.canvas.toJSON(IMAGE_CUSTOM_PROPS);
        let entry;
        if (this.pageManager) {
            this.pageManager.syncCurrentPageSnapshot(false);
            entry = JSON.stringify({
                canvasJSON,
                pages: this.pageManager.pages,
                activePageIndex: this.pageManager.activeIndex,
            });
        } else {
            entry = JSON.stringify({ canvasJSON });
        }

        const last = this.undoStack[this.undoStack.length - 1];
        if (last === entry) return;

        this.undoStack.push(entry);
        if (this.undoStack.length > this.maxEntries) {
            this.undoStack.shift();
        }
        this.redoStack = [];
        this._notify();
    }

    canUndo() {
        return this.undoStack.length > 1;
    }

    canRedo() {
        return this.redoStack.length > 0;
    }

    undo() {
        if (!this.canUndo()) return;
        const current = this.undoStack.pop();
        this.redoStack.push(current);
        const prev = this.undoStack[this.undoStack.length - 1];
        this._restore(prev);
    }

    redo() {
        if (!this.canRedo()) return;
        const next = this.redoStack.pop();
        this.undoStack.push(next);
        this._restore(next);
    }

    _restore(snapshotStr) {
        this.isRestoring = true;
        const parsed = JSON.parse(snapshotStr);
        const jsonToLoad = parsed.canvasJSON || parsed;

        if (this.pageManager && Array.isArray(parsed.pages)) {
            this.pageManager.restoreSnapshotState(parsed.pages, parsed.activePageIndex);
            const activePage = this.pageManager.pages[this.pageManager.activeIndex];
            if (activePage) {
                this.pageManager.cm.setDimensions(activePage.width, activePage.height);
            }
        }

        this.canvas.loadFromJSON(jsonToLoad, () => {
            this.canvas.getObjects().forEach((o) => {
                if (o.locked) applyObjectLockState(o, true);
            });
            this.canvas.requestRenderAll();
            this.isRestoring = false;
            this._notify();
            this.pageManager?.onPageLoaded(this.pageManager.pages[this.pageManager.activeIndex]);
        });
    }

    _notify() {
        this.onStateChange({
            canUndo: this.canUndo(),
            canRedo: this.canRedo(),
        });
    }
}
