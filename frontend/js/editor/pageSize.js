export const MAX_CANVAS_SIDE = 8192;
export const MIN_CANVAS_SIDE = 50;
export const MAX_CANVAS_AREA = 33554432; // ~33.5 MP safe browser limit

export const PAGE_PRESETS = {
    social: [
        { id: 'ig-square', name: 'Instagram Square', width: 1080, height: 1080, unit: 'px', dpi: 72 },
        { id: 'ig-portrait', name: 'Instagram Portrait', width: 1080, height: 1350, unit: 'px', dpi: 72 },
        { id: 'ig-story', name: 'Instagram Story', width: 1080, height: 1920, unit: 'px', dpi: 72 },
        { id: 'yt-thumb', name: 'YouTube Thumbnail', width: 1280, height: 720, unit: 'px', dpi: 72 },
        { id: 'yt-banner', name: 'YouTube Banner', width: 2560, height: 1440, unit: 'px', dpi: 72 },
        { id: 'fb-post', name: 'Facebook Post', width: 1200, height: 630, unit: 'px', dpi: 72 },
        { id: 'li-post', name: 'LinkedIn Post', width: 1200, height: 1200, unit: 'px', dpi: 72 },
        { id: 'vertical-video', name: 'Vertical Video', width: 1080, height: 1920, unit: 'px', dpi: 72 },
    ],
    print: [
        { id: 'a0', name: 'A0', width: 841, height: 1189, unit: 'mm', dpi: 150 },
        { id: 'a1', name: 'A1', width: 594, height: 841, unit: 'mm', dpi: 150 },
        { id: 'a2', name: 'A2', width: 420, height: 594, unit: 'mm', dpi: 150 },
        { id: 'a3', name: 'A3', width: 297, height: 420, unit: 'mm', dpi: 300 },
        { id: 'a4', name: 'A4', width: 210, height: 297, unit: 'mm', dpi: 300 },
        { id: 'a5', name: 'A5', width: 148, height: 210, unit: 'mm', dpi: 300 },
        { id: 'a6', name: 'A6', width: 105, height: 148, unit: 'mm', dpi: 300 },
        { id: 'letter', name: 'Letter', width: 8.5, height: 11, unit: 'in', dpi: 300 },
        { id: 'legal', name: 'Legal', width: 8.5, height: 14, unit: 'in', dpi: 300 },
        { id: 'biz-card', name: 'Business Card', width: 3.5, height: 2, unit: 'in', dpi: 300 },
        { id: 'poster', name: 'Poster', width: 18, height: 24, unit: 'in', dpi: 150 },
        { id: 'flyer', name: 'Flyer', width: 8.5, height: 11, unit: 'in', dpi: 300 },
        { id: 'invitation', name: 'Invitation Card', width: 5, height: 7, unit: 'in', dpi: 300 },
        { id: 'certificate', name: 'Certificate', width: 11, height: 8.5, unit: 'in', dpi: 300 },
        { id: 'resume', name: 'Resume', width: 8.5, height: 11, unit: 'in', dpi: 300 },
    ],
    other: [
        { id: 'pres-16-9', name: 'Presentation 16:9', width: 1920, height: 1080, unit: 'px', dpi: 96 },
        { id: 'pres-4-3', name: 'Presentation 4:3', width: 1600, height: 1200, unit: 'px', dpi: 96 },
        { id: 'desktop-wp', name: 'Desktop Wallpaper', width: 1920, height: 1080, unit: 'px', dpi: 96 },
        { id: 'mobile-wp', name: 'Mobile Wallpaper', width: 1080, height: 1920, unit: 'px', dpi: 96 },
        { id: 'logo', name: 'Logo', width: 1000, height: 1000, unit: 'px', dpi: 96 },
    ],
};

export function toPixels(value, unit = 'px', dpi = 96) {
    const v = Number(value) || 0;
    const d = Math.max(36, Math.min(600, Number(dpi) || 96));
    if (unit === 'px') return Math.round(v);
    if (unit === 'in') return Math.round(v * d);
    if (unit === 'cm') return Math.round((v / 2.54) * d);
    if (unit === 'mm') return Math.round((v / 25.4) * d);
    return Math.round(v);
}

export function fromPixels(px, unit = 'px', dpi = 96) {
    const p = Number(px) || 0;
    const d = Math.max(36, Math.min(600, Number(dpi) || 96));
    if (unit === 'px') return Math.round(p);
    if (unit === 'in') return Number((p / d).toFixed(2));
    if (unit === 'cm') return Number(((p / d) * 2.54).toFixed(2));
    if (unit === 'mm') return Number(((p / d) * 25.4).toFixed(1));
    return Math.round(p);
}

export function validateDimensions(widthPx, heightPx) {
    let w = Math.round(Number(widthPx) || 0);
    let h = Math.round(Number(heightPx) || 0);
    let warning = '';

    if (w < MIN_CANVAS_SIDE || h < MIN_CANVAS_SIDE) {
        return {
            valid: false,
            widthPx: Math.max(MIN_CANVAS_SIDE, w),
            heightPx: Math.max(MIN_CANVAS_SIDE, h),
            warning: `Minimum canvas size is ${MIN_CANVAS_SIDE} × ${MIN_CANVAS_SIDE} px.`,
        };
    }

    if (w > MAX_CANVAS_SIDE || h > MAX_CANVAS_SIDE) {
        const ratio = Math.min(MAX_CANVAS_SIDE / w, MAX_CANVAS_SIDE / h);
        w = Math.round(w * ratio);
        h = Math.round(h * ratio);
        warning = `Scaled to ${w} × ${h} px to stay within the ${MAX_CANVAS_SIDE} px browser limit.`;
    }

    if (w * h > MAX_CANVAS_AREA) {
        const areaRatio = Math.sqrt(MAX_CANVAS_AREA / (w * h));
        w = Math.round(w * areaRatio);
        h = Math.round(h * areaRatio);
        warning = `Scaled to ${w} × ${h} px to prevent browser memory overload.`;
    }

    return { valid: true, widthPx: w, heightPx: h, warning };
}

export function resizeExistingCanvas(canvasManager, newWidth, newHeight, scaleContent = false) {
    const oldW = canvasManager.logicalWidth;
    const oldH = canvasManager.logicalHeight;

    if (scaleContent && oldW > 0 && oldH > 0) {
        const scale = Math.min(newWidth / oldW, newHeight / oldH);
        const offsetX = (newWidth - oldW * scale) / 2;
        const offsetY = (newHeight - oldH * scale) / 2;

        canvasManager.canvas.getObjects().forEach((obj) => {
            obj.set({
                left: (obj.left || 0) * scale + offsetX,
                top: (obj.top || 0) * scale + offsetY,
                scaleX: (obj.scaleX || 1) * scale,
                scaleY: (obj.scaleY || 1) * scale,
            });
            obj.setCoords();
        });
    }

    canvasManager.setDimensions(newWidth, newHeight);
}
