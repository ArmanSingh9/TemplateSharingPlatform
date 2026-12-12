import { getCurrentOwnerKey } from '../storage/idbStorage.js';
import { loadFont } from './fonts.js';

const BRAND_KITS_KEY = 'templatehub_brand_kits';

export const BRAND_ROLES = [
    { value: '', label: 'None' },
    { value: 'logo', label: 'Logo' },
    { value: 'heading', label: 'Heading' },
    { value: 'body', label: 'Body' },
    { value: 'accent', label: 'Accent' },
    { value: 'background', label: 'Background' },
];

export function getSavedBrandKits() {
    try {
        const raw = JSON.parse(localStorage.getItem(BRAND_KITS_KEY) || '{}');
        const owner = getCurrentOwnerKey();
        return Array.isArray(raw[owner]) ? raw[owner] : [];
    } catch {
        return [];
    }
}

export function saveBrandKit(kit) {
    const owner = getCurrentOwnerKey();
    let store = {};
    try {
        store = JSON.parse(localStorage.getItem(BRAND_KITS_KEY) || '{}');
    } catch {
        store = {};
    }
    const list = Array.isArray(store[owner]) ? store[owner] : [];
    const entry = {
        id: kit.id || `kit-${Date.now()}`,
        name: (kit.name || 'My Brand Kit').trim() || 'My Brand Kit',
        logoDataUrl: kit.logoDataUrl || '',
        logoWidth: kit.logoWidth || 0,
        logoHeight: kit.logoHeight || 0,
        primaryColor: kit.primaryColor || '#6142DB',
        secondaryColor: kit.secondaryColor || '#FFD35A',
        backgroundColor: kit.backgroundColor || '#FFF9EF',
        headingFont: kit.headingFont || 'Plus Jakarta Sans',
        bodyFont: kit.bodyFont || 'Inter',
        updatedAt: new Date().toISOString(),
    };
    const next = [entry, ...list.filter((k) => k.id !== entry.id)].slice(0, 10);
    store[owner] = next;
    localStorage.setItem(BRAND_KITS_KEY, JSON.stringify(store));
    return entry;
}

export function detectLegacyColors(canvasJSON) {
    const set = new Set();
    if (typeof canvasJSON?.background === 'string') set.add(canvasJSON.background.toUpperCase());
    (canvasJSON?.objects || []).forEach((o) => {
        if (o.type === 'image') return;
        if (typeof o.fill === 'string' && o.fill !== 'transparent' && o.fill.startsWith('#')) {
            set.add(o.fill.toUpperCase());
        }
    });
    return [...set];
}

export function applyBrandKitToCanvasJSON(canvasJSON, kit, manualMapping = {}) {
    const cloned = JSON.parse(JSON.stringify(canvasJSON || { version: '5.3.1', objects: [] }));
    const hasExplicitRoles = (cloned.objects || []).some((o) => Boolean(o.brandRole));

    if (kit.backgroundColor) {
        cloned.background = kit.backgroundColor;
    }

    const mapColorIfLegacy = (hex) => {
        if (typeof hex !== 'string' || !hex.startsWith('#')) return hex;
        const up = hex.toUpperCase();
        if (manualMapping.fromPrimary && up === manualMapping.fromPrimary.toUpperCase()) return kit.primaryColor;
        if (manualMapping.fromSecondary && up === manualMapping.fromSecondary.toUpperCase()) return kit.secondaryColor;
        return hex;
    };

    cloned.objects = (cloned.objects || []).map((obj) => {
        const next = { ...obj };
        const role = next.brandRole || '';

        // Never alter product/content photos unless explicitly marked as 'logo'
        if (next.type === 'image') {
            if (role === 'logo' && kit.logoDataUrl) {
                const targetW = (next.width || 120) * (next.scaleX || 1);
                const targetH = (next.height || 120) * (next.scaleY || 1);
                const lw = kit.logoWidth || targetW;
                const lh = kit.logoHeight || targetH;
                const scale = Math.min(targetW / lw, targetH / lh);
                next.src = kit.logoDataUrl;
                next.originalSrc = kit.logoDataUrl;
                next.width = lw;
                next.height = lh;
                next.scaleX = scale;
                next.scaleY = scale;
            }
            return next;
        }

        if (role === 'background') {
            next.fill = kit.backgroundColor || next.fill;
            return next;
        }
        if (role === 'accent') {
            next.fill = kit.primaryColor;
            return next;
        }
        if (role === 'heading') {
            next.fontFamily = kit.headingFont;
            next.fill = kit.primaryColor;
            return next;
        }
        if (role === 'body') {
            next.fontFamily = kit.bodyFont;
            return next;
        }

        // Legacy / un-tagged fallback
        if (!hasExplicitRoles || manualMapping.applyToUntagged) {
            if (next.type === 'textbox' || next.type === 'i-text' || next.type === 'text') {
                const isHeading = (next.fontSize || 24) >= 32;
                next.fontFamily = isHeading ? kit.headingFont : kit.bodyFont;
                if (typeof next.fill === 'string') next.fill = mapColorIfLegacy(next.fill);
            } else if (typeof next.fill === 'string') {
                next.fill = mapColorIfLegacy(next.fill);
            }
        }
        return next;
    });

    return cloned;
}

export async function ensureBrandKitFontsLoaded(kit) {
    await Promise.all([
        loadFont(kit.headingFont),
        loadFont(kit.bodyFont),
    ]);
}
