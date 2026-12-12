export function alignActiveObjects(canvasManager, direction, relativeTo = 'page') {
    const canvas = canvasManager.canvas;
    const active = canvas.getActiveObject();
    if (!active) return false;

    const pageW = canvasManager.logicalWidth;
    const pageH = canvasManager.logicalHeight;

    // Multi-selection aligned relative to selection bounds
    if (active.type === 'activeSelection' && relativeTo === 'selection') {
        const objs = active.getObjects();
        if (objs.length < 2) return false;
        const selLeft = active.left;
        const selTop = active.top;
        const selW = active.width;
        const selH = active.height;

        objs.forEach((obj) => {
            if (obj.locked) return;
            const ow = obj.getScaledWidth();
            const oh = obj.getScaledHeight();
            if (direction === 'left') obj.set('left', -selW / 2);
            else if (direction === 'center') obj.set('left', -ow / 2);
            else if (direction === 'right') obj.set('left', selW / 2 - ow);
            else if (direction === 'top') obj.set('top', -selH / 2);
            else if (direction === 'middle') obj.set('top', -oh / 2);
            else if (direction === 'bottom') obj.set('top', selH / 2 - oh);
            obj.setCoords();
        });
        active.setCoords();
        canvas.requestRenderAll();
        return true;
    }

    // Single object or whole selection aligned relative to page
    if (active.locked) return false;
    const w = active.getScaledWidth();
    const h = active.getScaledHeight();

    if (direction === 'left') active.set('left', 0);
    else if (direction === 'center') active.set('left', (pageW - w) / 2);
    else if (direction === 'right') active.set('left', pageW - w);
    else if (direction === 'top') active.set('top', 0);
    else if (direction === 'middle') active.set('top', (pageH - h) / 2);
    else if (direction === 'bottom') active.set('top', pageH - h);

    active.setCoords();
    canvas.requestRenderAll();
    return true;
}

export function distributeActiveObjects(canvasManager, axis = 'h') {
    const canvas = canvasManager.canvas;
    const active = canvas.getActiveObject();
    if (!active || active.type !== 'activeSelection') return false;

    const objs = active.getObjects().filter((o) => !o.locked);
    if (objs.length < 3) return false;

    if (axis === 'h') {
        const sorted = [...objs].sort((a, b) => a.left - b.left);
        const minLeft = sorted[0].left;
        const last = sorted[sorted.length - 1];
        const maxRight = last.left + last.getScaledWidth();
        const totalObjW = sorted.reduce((sum, o) => sum + o.getScaledWidth(), 0);
        const gap = (maxRight - minLeft - totalObjW) / (sorted.length - 1);

        let cursor = minLeft;
        sorted.forEach((o) => {
            o.set('left', cursor);
            o.setCoords();
            cursor += o.getScaledWidth() + gap;
        });
    } else {
        const sorted = [...objs].sort((a, b) => a.top - b.top);
        const minTop = sorted[0].top;
        const last = sorted[sorted.length - 1];
        const maxBottom = last.top + last.getScaledHeight();
        const totalObjH = sorted.reduce((sum, o) => sum + o.getScaledHeight(), 0);
        const gap = (maxBottom - minTop - totalObjH) / (sorted.length - 1);

        let cursor = minTop;
        sorted.forEach((o) => {
            o.set('top', cursor);
            o.setCoords();
            cursor += o.getScaledHeight() + gap;
        });
    }

    active.setCoords();
    canvas.requestRenderAll();
    return true;
}
