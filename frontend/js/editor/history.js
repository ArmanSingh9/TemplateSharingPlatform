import { IMAGE_CUSTOM_PROPS } from './uploads.js';
import { applyObjectLockState } from './layers.js';

export class HistoryManager {
    constructor(canvas, onStateChange) {
        this.canvas = canvas;
        this.onStateChange = onStateChange || (() => {});
        this.undoStack = [];
        this.redoStack = [];
        this.isRestoring = false;
        this.maxEntries = 40;
    }

    pushState() {
        if (this.isRestoring) return;
        const snapshot = JSON.stringify(this.canvas.toJSON(IMAGE_CUSTOM_PROPS));
        const last = this.undoStack[this.undoStack.length - 1];
        if (last === snapshot) return;

        this.undoStack.push(snapshot);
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

    _restore(snapshot) {
        this.isRestoring = true;
        this.canvas.loadFromJSON(snapshot, () => {
            this.canvas.getObjects().forEach((o) => {
                if (o.locked) applyObjectLockState(o, true);
            });
            this.canvas.requestRenderAll();
            this.isRestoring = false;
            this._notify();
        });
    }

    _notify() {
        this.onStateChange({
            canUndo: this.canUndo(),
            canRedo: this.canRedo(),
        });
    }
}
