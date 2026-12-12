export function floodFillMask(imageData, maskData, startX, startY, tolerance = 32) {
    const w = imageData.width;
    const h = imageData.height;
    const x0 = Math.max(0, Math.min(w - 1, Math.round(startX)));
    const y0 = Math.max(0, Math.min(h - 1, Math.round(startY)));

    const src = imageData.data;
    const mask = maskData.data;
    const idx0 = (y0 * w + x0) * 4;
    const r0 = src[idx0];
    const g0 = src[idx0 + 1];
    const b0 = src[idx0 + 2];

    const maxDistSq = tolerance * tolerance * 3;
    const visited = new Uint8Array(w * h);
    const stack = [x0, y0];
    let removedCount = 0;

    while (stack.length > 0) {
        const y = stack.pop();
        const x = stack.pop();
        const pIdx = y * w + x;
        if (visited[pIdx]) continue;
        visited[pIdx] = 1;

        const i = pIdx * 4;
        const dr = src[i] - r0;
        const dg = src[i + 1] - g0;
        const db = src[i + 2] - b0;
        if (dr * dr + dg * dg + db * db > maxDistSq) continue;

        mask[i + 3] = 0;
        removedCount++;

        if (x > 0 && !visited[pIdx - 1]) stack.push(x - 1, y);
        if (x < w - 1 && !visited[pIdx + 1]) stack.push(x + 1, y);
        if (y > 0 && !visited[pIdx - w]) stack.push(x, y - 1);
        if (y < h - 1 && !visited[pIdx + w]) stack.push(x, y + 1);
    }

    return removedCount;
}

export function canvasPointToImageLocal(imgObj, pointer) {
    if (!imgObj || !window.fabric?.util) return { x: 0, y: 0 };
    const matrix = imgObj.calcTransformMatrix();
    const inv = window.fabric.util.invertTransform(matrix);
    const local = window.fabric.util.transformPoint(new window.fabric.Point(pointer.x, pointer.y), inv);
    return {
        x: local.x + (imgObj.width || 0) / 2 + (imgObj.cropX || 0),
        y: local.y + (imgObj.height || 0) / 2 + (imgObj.cropY || 0),
    };
}

export function composeCutoutImage(originalSrc, maskDataUrl) {
    return new Promise((resolve) => {
        const origImg = new Image();
        origImg.crossOrigin = 'anonymous';
        origImg.onload = () => {
            const w = origImg.naturalWidth || origImg.width;
            const h = origImg.naturalHeight || origImg.height;
            const c = document.createElement('canvas');
            c.width = w;
            c.height = h;
            const ctx = c.getContext('2d');
            ctx.drawImage(origImg, 0, 0, w, h);

            if (!maskDataUrl) {
                resolve(c.toDataURL('image/png'));
                return;
            }

            const maskImg = new Image();
            maskImg.onload = () => {
                ctx.globalCompositeOperation = 'destination-in';
                ctx.drawImage(maskImg, 0, 0, w, h);
                ctx.globalCompositeOperation = 'source-over';
                resolve(c.toDataURL('image/png'));
            };
            maskImg.onerror = () => resolve(c.toDataURL('image/png'));
            maskImg.src = maskDataUrl;
        };
        origImg.onerror = () => resolve(originalSrc);
        origImg.src = originalSrc;
    });
}
