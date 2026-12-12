export const SMART_RESIZE_PRESETS = [
    { id: 'square-post', name: 'Square Post', width: 1080, height: 1080 },
    { id: 'vertical-story', name: 'Vertical Story', width: 1080, height: 1920 },
    { id: 'yt-thumbnail', name: 'YouTube Thumbnail', width: 1280, height: 720 },
    { id: 'portrait-post', name: 'Portrait Post', width: 1080, height: 1350 },
];

export function computeSmartResizedPage(sourcePage, targetW, targetH, targetName = 'Resized Page') {
    const oldW = sourcePage.width || 1200;
    const oldH = sourcePage.height || 800;
    const clonedJSON = JSON.parse(JSON.stringify(sourcePage.canvasJSON || { version: '5.3.1', background: '#FFFFFF', objects: [] }));

    const scaleX = targetW / oldW;
    const scaleY = targetH / oldH;
    const uniformScale = Math.min(scaleX, scaleY);
    const safePadX = Math.round(targetW * 0.05);
    const safePadY = Math.round(targetH * 0.05);
    const safeW = targetW - safePadX * 2;
    const safeH = targetH - safePadY * 2;

    const warnings = [];

    clonedJSON.objects = (clonedJSON.objects || []).map((obj) => {
        const next = { ...obj };
        const objW = (obj.width || 100) * (obj.scaleX || 1);
        const objH = (obj.height || 100) * (obj.scaleY || 1);
        const anchor = obj.layoutAnchor || inferAnchor(obj, oldW, oldH);

        // Full-bleed background shape
        const isFullBleed = obj.type === 'rect' && objW >= oldW * 0.85 && objH >= oldH * 0.85;
        if (isFullBleed) {
            next.left = 0;
            next.top = 0;
            next.width = targetW;
            next.height = targetH;
            next.scaleX = 1;
            next.scaleY = 1;
            return next;
        }

        // Proportional scaling for logos, images, circles, polygons, and groups
        if (obj.type === 'image' || obj.type === 'circle' || obj.type === 'polygon' || obj.type === 'group' || obj.layoutScaleMode === 'proportional') {
            next.scaleX = Number(((obj.scaleX || 1) * uniformScale).toFixed(4));
            next.scaleY = Number(((obj.scaleY || 1) * uniformScale).toFixed(4));
            const newW = (obj.width || 100) * next.scaleX;
            const newH = (obj.height || 100) * next.scaleY;

            next.left = applyHorizontalAnchor(obj.left || 0, oldW, targetW, newW, safePadX, anchor);
            next.top = applyVerticalAnchor(obj.top || 0, oldH, targetH, newH, safePadY, anchor);

            if (obj.type === 'image' && obj.focalPoint) {
                next.panX = obj.focalPoint.x;
                next.panY = obj.focalPoint.y;
            }
            return next;
        }

        // Textboxes: wrap within safe area and keep prices/titles legible
        if (obj.type === 'textbox' || obj.type === 'i-text' || obj.type === 'text') {
            const rawFontSize = Math.round((obj.fontSize || 24) * Math.max(0.65, uniformScale));
            const isKeyCopy = /price|₹|\$|phone|call|whatsapp|title|headline|sale/i.test(`${obj.layerName || ''} ${obj.text || ''}`);
            const minReadable = isKeyCopy ? 18 : 14;
            next.fontSize = Math.max(minReadable, rawFontSize);

            const targetBoxW = Math.min(safeW, Math.max(180, Math.round((obj.width || 300) * scaleX)));
            next.width = targetBoxW;
            next.scaleX = 1;
            next.scaleY = 1;

            // Estimate wrapped height
            const lines = String(obj.text || '').split('\n');
            const charsPerLine = Math.max(8, Math.floor(targetBoxW / (next.fontSize * 0.54)));
            const totalLines = lines.reduce((sum, l) => sum + Math.max(1, Math.ceil(l.length / charsPerLine)), 0);
            const estHeight = Math.round(totalLines * next.fontSize * (obj.lineHeight || 1.25));

            next.left = applyHorizontalAnchor(obj.left || 0, oldW, targetW, targetBoxW, safePadX, anchor);
            next.top = applyVerticalAnchor(obj.top || 0, oldH, targetH, estHeight, safePadY, anchor);

            if (estHeight > safeH * 0.65 || next.left < safePadX || next.top + estHeight > targetH - safePadY) {
                warnings.push(`"${obj.layerName || 'Text'}" may be tight in ${targetW}×${targetH}; review after adding.`);
            }
            return next;
        }

        // Other shapes (cards, pills, dividers)
        const scaledW = Math.min(safeW, Math.round(objW * scaleX));
        const scaledH = Math.min(safeH, Math.round(objH * scaleY));
        next.width = Math.max(20, scaledW);
        next.height = Math.max(4, scaledH);
        next.scaleX = 1;
        next.scaleY = 1;
        next.left = applyHorizontalAnchor(obj.left || 0, oldW, targetW, next.width, safePadX, anchor);
        next.top = applyVerticalAnchor(obj.top || 0, oldH, targetH, next.height, safePadY, anchor);
        return next;
    });

    return {
        page: {
            id: `page-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: targetName,
            width: targetW,
            height: targetH,
            canvasJSON: clonedJSON,
            thumb: '',
        },
        warnings,
    };
}

function inferAnchor(obj, oldW, oldH) {
    const topRatio = (obj.top || 0) / Math.max(1, oldH);
    if (topRatio >= 0.72) return 'bottom';
    if (topRatio <= 0.2) return 'top';
    return 'center';
}

function applyHorizontalAnchor(oldLeft, oldW, targetW, newW, safePadX, anchor) {
    if (anchor === 'left') return safePadX;
    if (anchor === 'right') return Math.max(safePadX, targetW - safePadX - newW);
    const centerRatio = (oldLeft + (newW / 2)) / Math.max(1, oldW);
    if (Math.abs(centerRatio - 0.5) < 0.12) {
        return Math.max(safePadX, Math.round((targetW - newW) / 2));
    }
    const mapped = Math.round((oldLeft / Math.max(1, oldW)) * targetW);
    return Math.max(safePadX, Math.min(targetW - safePadX - newW, mapped));
}

function applyVerticalAnchor(oldTop, oldH, targetH, newH, safePadY, anchor) {
    if (anchor === 'top') return Math.max(safePadY, Math.round((oldTop / Math.max(1, oldH)) * targetH));
    if (anchor === 'bottom') return Math.max(safePadY, targetH - safePadY - newH);
    const mapped = Math.round((oldTop / Math.max(1, oldH)) * targetH);
    return Math.max(safePadY, Math.min(targetH - safePadY - newH, mapped));
}
