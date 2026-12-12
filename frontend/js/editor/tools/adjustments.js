export const DEFAULT_ADJUSTMENTS = {
    brightness: 0,
    contrast: 0,
    saturation: 0,
    warmth: 0,
    tint: 0,
    grayscale: 0,
    blur: 0,
    sharpen: 0,
};

export const ADJUSTMENT_SPECS = [
    { key: 'brightness', label: 'Brightness', min: -100, max: 100, step: 1, defaultVal: 0 },
    { key: 'contrast', label: 'Contrast', min: -100, max: 100, step: 1, defaultVal: 0 },
    { key: 'saturation', label: 'Saturation', min: -100, max: 100, step: 1, defaultVal: 0 },
    { key: 'warmth', label: 'Warmth', min: -100, max: 100, step: 1, defaultVal: 0 },
    { key: 'tint', label: 'Tint', min: -100, max: 100, step: 1, defaultVal: 0 },
    { key: 'grayscale', label: 'Grayscale', min: 0, max: 100, step: 1, defaultVal: 0 },
    { key: 'blur', label: 'Blur', min: 0, max: 100, step: 1, defaultVal: 0 },
    { key: 'sharpen', label: 'Sharpen', min: 0, max: 100, step: 1, defaultVal: 0 },
];

export function cloneAdjustments(adj) {
    return { ...DEFAULT_ADJUSTMENTS, ...(adj || {}) };
}

export function buildFabricFilters(adj = {}) {
    if (typeof window === 'undefined' || !window.fabric?.Image?.filters) return [];
    const F = window.fabric.Image.filters;
    const a = cloneAdjustments(adj);
    const filters = [];

    if (a.brightness !== 0) {
        filters.push(new F.Brightness({ brightness: a.brightness / 100 }));
    }
    if (a.contrast !== 0) {
        filters.push(new F.Contrast({ contrast: a.contrast / 100 }));
    }
    if (a.saturation !== 0) {
        filters.push(new F.Saturation({ saturation: a.saturation / 100 }));
    }
    if (a.warmth !== 0) {
        const w = (a.warmth / 100) * 0.28;
        filters.push(new F.ColorMatrix({
            matrix: [
                1 + w, 0, 0, 0, 0,
                0, 1 + w * 0.15, 0, 0, 0,
                0, 0, 1 - w, 0, 0,
                0, 0, 0, 1, 0,
            ],
        }));
    }
    if (a.tint !== 0) {
        const t = (a.tint / 100) * 0.25;
        filters.push(new F.ColorMatrix({
            matrix: [
                1 - t * 0.5, 0, 0, 0, 0,
                0, 1 + t, 0, 0, 0,
                0, 0, 1 - t * 0.5, 0, 0,
                0, 0, 0, 1, 0,
            ],
        }));
    }
    if (a.grayscale > 0) {
        const g = Math.min(1, Math.max(0, a.grayscale / 100));
        const inv = 1 - g;
        filters.push(new F.ColorMatrix({
            matrix: [
                0.299 * g + inv, 0.587 * g, 0.114 * g, 0, 0,
                0.299 * g, 0.587 * g + inv, 0.114 * g, 0, 0,
                0.299 * g, 0.587 * g, 0.114 * g + inv, 0, 0,
                0, 0, 0, 1, 0,
            ],
        }));
    }
    if (a.blur > 0) {
        filters.push(new F.Blur({ blur: (a.blur / 100) * 0.65 }));
    }
    if (a.sharpen > 0) {
        const k = (a.sharpen / 100) * 1.2;
        filters.push(new F.Convolute({
            matrix: [
                0, -k, 0,
                -k, 1 + 4 * k, -k,
                0, -k, 0,
            ],
        }));
    }

    return filters;
}

export function applyAdjustmentsToImage(imgObj, adj = null) {
    if (!imgObj || imgObj.type !== 'image') return;
    const next = cloneAdjustments(adj !== null ? adj : imgObj.photoAdjustments);
    imgObj.set('photoAdjustments', next);
    imgObj.filters = buildFabricFilters(next);
    imgObj.applyFilters();
}
