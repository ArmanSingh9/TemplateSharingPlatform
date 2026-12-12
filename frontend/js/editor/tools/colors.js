const RECENT_COLORS_KEY = 'templatehub_recent_colors';
const FAV_COLORS_KEY = 'templatehub_fav_colors';
const BRAND_PALETTES_KEY = 'templatehub_brand_palettes';

export const DEFAULT_PALETTES = [
    { name: 'TemplateHub 2D', colors: ['#6142DB', '#FFD35A', '#75E2BF', '#FF806E', '#83D5FF', '#FFB8D9', '#201D38', '#FFF9EF'] },
    { name: 'Bold Brutalist', colors: ['#111827', '#FACC15', '#EF4444', '#3B82F6', '#10B981', '#FFFFFF'] },
    { name: 'Pastel Studio', colors: ['#EDE9FE', '#FEF3C7', '#D1FAE5', '#FFE4E6', '#E0F2FE', '#FCE7F3'] },
    { name: 'Editorial Mono', colors: ['#0F172A', '#334155', '#64748B', '#94A3B8', '#E2E8F0', '#F8FAFC'] },
];

export const GRADIENT_PRESETS = [
    { name: 'Violet Mint', type: 'linear', angle: 135, stops: [{ offset: 0, color: '#6142DB', alpha: 1 }, { offset: 1, color: '#75E2BF', alpha: 1 }] },
    { name: 'Mango Coral', type: 'linear', angle: 90, stops: [{ offset: 0, color: '#FFD35A', alpha: 1 }, { offset: 1, color: '#FF806E', alpha: 1 }] },
    { name: 'Sky Candy', type: 'linear', angle: 45, stops: [{ offset: 0, color: '#83D5FF', alpha: 1 }, { offset: 1, color: '#FFB8D9', alpha: 1 }] },
    { name: 'Sunset Pop', type: 'linear', angle: 180, stops: [{ offset: 0, color: '#FF806E', alpha: 1 }, { offset: 0.5, color: '#FFD35A', alpha: 1 }, { offset: 1, color: '#6142DB', alpha: 1 }] },
    { name: 'Radial Glow', type: 'radial', angle: 0, stops: [{ offset: 0, color: '#FFD35A', alpha: 1 }, { offset: 1, color: '#FF806E', alpha: 0.85 }] },
];

export function clamp(v, min, max) {
    return Math.min(max, Math.max(min, Number(v) || 0));
}

export function rgbToHex(r, g, b) {
    const toHex = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function hexToRgb(hex) {
    let clean = String(hex || '').replace('#', '').trim();
    if (clean.length === 3) clean = clean.split('').map((c) => c + c).join('');
    if (!/^[0-9a-f]{6}$/i.test(clean)) return { r: 97, g: 66, b: 219 };
    return {
        r: parseInt(clean.slice(0, 2), 16),
        g: parseInt(clean.slice(2, 4), 16),
        b: parseInt(clean.slice(4, 6), 16),
    };
}

export function parseColor(input) {
    if (!input || typeof input !== 'string') return { r: 97, g: 66, b: 219, a: 1 };
    const s = input.trim();
    if (s.startsWith('#')) {
        const clean = s.slice(1);
        if (clean.length === 8) {
            const rgb = hexToRgb(clean.slice(0, 6));
            return { ...rgb, a: Number((parseInt(clean.slice(6, 8), 16) / 255).toFixed(2)) };
        }
        return { ...hexToRgb(clean), a: 1 };
    }
    const m = s.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/i);
    if (m) {
        return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] !== undefined ? Number(m[4]) : 1 };
    }
    return { r: 97, g: 66, b: 219, a: 1 };
}

export function rgbaToCss(r, g, b, a = 1) {
    const alpha = clamp(a, 0, 1);
    if (alpha >= 0.999) return rgbToHex(r, g, b);
    return `rgba(${clamp(Math.round(r), 0, 255)}, ${clamp(Math.round(g), 0, 255)}, ${clamp(Math.round(b), 0, 255)}, ${Number(alpha.toFixed(2))})`;
}

export function rgbToHsl(r, g, b) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    let h = 0;
    let s = 0;
    const l = (max + min) / 2;

    if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
        else if (max === gn) h = (bn - rn) / d + 2;
        else h = (rn - gn) / d + 4;
        h /= 6;
    }
    return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

export function hslToRgb(h, s, l) {
    const hn = (((h % 360) + 360) % 360) / 360;
    const sn = clamp(s, 0, 100) / 100;
    const ln = clamp(l, 0, 100) / 100;
    if (sn === 0) {
        const v = Math.round(ln * 255);
        return { r: v, g: v, b: v };
    }
    const hue2rgb = (p, q, t) => {
        let tt = t;
        if (tt < 0) tt += 1;
        if (tt > 1) tt -= 1;
        if (tt < 1 / 6) return p + (q - p) * 6 * tt;
        if (tt < 1 / 2) return q;
        if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
        return p;
    };
    const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
    const p = 2 * ln - q;
    return {
        r: Math.round(hue2rgb(p, q, hn + 1 / 3) * 255),
        g: Math.round(hue2rgb(p, q, hn) * 255),
        b: Math.round(hue2rgb(p, q, hn - 1 / 3) * 255),
    };
}

export function getContrastRatio(hex1, hex2) {
    const lum = (hex) => {
        const { r, g, b } = hexToRgb(hex);
        const [rs, gs, bs] = [r, g, b].map((c) => {
            const v = c / 255;
            return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
    };
    const l1 = lum(hex1);
    const l2 = lum(hex2);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    return {
        ratio: Number(ratio.toFixed(2)),
        aaNormal: ratio >= 4.5,
        aaLarge: ratio >= 3.0,
        aaaNormal: ratio >= 7.0,
    };
}

export function getComplementary(hex) {
    const { r, g, b } = hexToRgb(hex);
    const { h, s, l } = rgbToHsl(r, g, b);
    const c = hslToRgb(h + 180, s, l);
    return [hex.toUpperCase(), rgbToHex(c.r, c.g, c.b)];
}

export function getAnalogous(hex) {
    const { r, g, b } = hexToRgb(hex);
    const { h, s, l } = rgbToHsl(r, g, b);
    return [-30, 0, 30].map((d) => {
        const c = hslToRgb(h + d, s, l);
        return rgbToHex(c.r, c.g, c.b);
    });
}

export function getMonochromatic(hex) {
    const { r, g, b } = hexToRgb(hex);
    const { h, s } = rgbToHsl(r, g, b);
    return [20, 35, 50, 68, 84].map((lVal) => {
        const c = hslToRgb(h, s, lVal);
        return rgbToHex(c.r, c.g, c.b);
    });
}

export function getRecentColors() {
    try { return JSON.parse(localStorage.getItem(RECENT_COLORS_KEY) || '[]'); } catch { return []; }
}

export function recordRecentColor(hex) {
    const clean = String(hex || '').toUpperCase();
    if (!/^#[0-9A-F]{6}$/.test(clean)) return;
    const list = [clean, ...getRecentColors().filter((c) => c !== clean)].slice(0, 12);
    localStorage.setItem(RECENT_COLORS_KEY, JSON.stringify(list));
}

export function getFavoriteColors() {
    try { return JSON.parse(localStorage.getItem(FAV_COLORS_KEY) || '[]'); } catch { return []; }
}

export function toggleFavoriteColor(hex) {
    const clean = String(hex || '').toUpperCase();
    const list = getFavoriteColors();
    const idx = list.indexOf(clean);
    if (idx >= 0) list.splice(idx, 1);
    else list.unshift(clean);
    localStorage.setItem(FAV_COLORS_KEY, JSON.stringify(list));
    return idx < 0;
}

export function getBrandPalettes() {
    try { return JSON.parse(localStorage.getItem(BRAND_PALETTES_KEY) || '[]'); } catch { return []; }
}

export function saveBrandPalette(name, colors) {
    const list = getBrandPalettes();
    list.unshift({ name: name || 'My Brand Palette', colors });
    localStorage.setItem(BRAND_PALETTES_KEY, JSON.stringify(list.slice(0, 10)));
}

export function extractDocumentColors(canvas) {
    const set = new Set();
    const addIfHex = (val) => {
        if (typeof val === 'string' && val !== 'transparent') {
            const { r, g, b } = parseColor(val);
            set.add(rgbToHex(r, g, b));
        }
    };
    if (canvas.backgroundColor) addIfHex(canvas.backgroundColor);
    const scanObj = (obj) => {
        if (!obj) return;
        addIfHex(obj.fill);
        addIfHex(obj.stroke);
        if (obj.shadow?.color) addIfHex(obj.shadow.color);
        if (obj.fill?.colorStops) obj.fill.colorStops.forEach((s) => addIfHex(s.color));
        if (obj._objects) obj._objects.forEach(scanObj);
    };
    canvas.getObjects().forEach(scanObj);
    return [...set];
}

export function extractPaletteFromImage(dataUrl, count = 6) {
    return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            const c = document.createElement('canvas');
            c.width = 48;
            c.height = 48;
            const ctx = c.getContext('2d');
            ctx.drawImage(img, 0, 0, 48, 48);
            const data = ctx.getImageData(0, 0, 48, 48).data;
            const buckets = new Map();
            for (let i = 0; i < data.length; i += 4) {
                if (data[i + 3] < 128) continue;
                const r = Math.round(data[i] / 32) * 32;
                const g = Math.round(data[i + 1] / 32) * 32;
                const b = Math.round(data[i + 2] / 32) * 32;
                const hex = rgbToHex(r, g, b);
                buckets.set(hex, (buckets.get(hex) || 0) + 1);
            }
            const sorted = [...buckets.entries()].sort((a, b) => b[1] - a[1]).slice(0, count).map((e) => e[0]);
            resolve(sorted);
        };
        img.onerror = () => resolve([]);
        img.src = dataUrl;
    });
}

export function buildFabricGradient(obj, { type = 'linear', angle = 90, stops = [] }) {
    const w = obj?.width || 200;
    const h = obj?.height || 200;
    const colorStops = stops.map((s) => {
        const { r, g, b } = hexToRgb(s.color);
        return { offset: clamp(s.offset, 0, 1), color: rgbaToCss(r, g, b, s.alpha ?? 1) };
    });

    if (type === 'radial') {
        const r = Math.max(w, h) / 2;
        return new window.fabric.Gradient({
            type: 'radial',
            coords: { x1: w / 2, y1: h / 2, r1: 0, x2: w / 2, y2: h / 2, r2: r },
            colorStops,
        });
    }

    const rad = (angle * Math.PI) / 180;
    const dx = Math.cos(rad) * (w / 2);
    const dy = Math.sin(rad) * (h / 2);
    return new window.fabric.Gradient({
        type: 'linear',
        coords: { x1: w / 2 - dx, y1: h / 2 - dy, x2: w / 2 + dx, y2: h / 2 + dy },
        colorStops,
    });
}

export function applyColorToObject(obj, target, cssColor) {
    if (!obj) return;
    if (target === 'fill') {
        if (obj.type === 'group' && obj._objects) {
            obj._objects.forEach((child) => child.set('fill', cssColor));
        } else {
            obj.set('fill', cssColor);
        }
    } else if (target === 'stroke') {
        if (obj.type === 'group' && obj._objects) {
            obj._objects.forEach((child) => {
                child.set('stroke', cssColor);
                if (!child.strokeWidth) child.set('strokeWidth', 2);
            });
        } else {
            obj.set('stroke', cssColor);
            if (!obj.strokeWidth) obj.set('strokeWidth', 2);
        }
    } else if (target === 'shadow') {
        const cur = obj.shadow || { blur: 12, offsetX: 4, offsetY: 6 };
        obj.set('shadow', new window.fabric.Shadow({
            color: cssColor,
            blur: cur.blur || 12,
            offsetX: cur.offsetX ?? 4,
            offsetY: cur.offsetY ?? 6,
        }));
    }
}

export function replaceColorInCanvas(canvas, fromHex, toCss, scope = 'document') {
    const targetHex = fromHex.toUpperCase();
    const matches = (val) => {
        if (typeof val !== 'string' || val === 'transparent') return false;
        const { r, g, b } = parseColor(val);
        return rgbToHex(r, g, b) === targetHex;
    };

    let count = 0;
    const updateObj = (obj) => {
        if (matches(obj.fill)) { obj.set('fill', toCss); count++; }
        if (matches(obj.stroke)) { obj.set('stroke', toCss); count++; }
        if (obj.shadow && matches(obj.shadow.color)) {
            obj.shadow.color = toCss;
            count++;
        }
        if (obj._objects) obj._objects.forEach(updateObj);
    };

    if (scope === 'selection') {
        const active = canvas.getActiveObject();
        if (active) {
            if (active.type === 'activeSelection') active.forEachObject(updateObj);
            else updateObj(active);
        }
    } else {
        if (matches(canvas.backgroundColor)) {
            canvas.setBackgroundColor(toCss, () => {});
            count++;
        }
        canvas.getObjects().forEach(updateObj);
    }
    canvas.requestRenderAll();
    return count;
}
