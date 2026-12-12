/**
 * Preflight & Design Quality Checker
 * Inspects pages for clipped text, safe-margin violations, low-DPI photos,
 * missing fonts/assets, and poor text contrast, and offers previewable, reversible fixes.
 */

function parseHexColor(color) {
    if (!color || typeof color !== 'string') return null;
    const hex = color.trim();
    const shortMatch = /^#([0-9a-f]{3})$/i.exec(hex);
    if (shortMatch) {
        const [r, g, b] = shortMatch[1].split('').map((c) => parseInt(c + c, 16));
        return { r, g, b };
    }
    const fullMatch = /^#([0-9a-f]{6})$/i.exec(hex);
    if (fullMatch) {
        const n = fullMatch[1];
        return {
            r: parseInt(n.slice(0, 2), 16),
            g: parseInt(n.slice(2, 4), 16),
            b: parseInt(n.slice(4, 6), 16),
        };
    }
    const rgbMatch = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(hex);
    if (rgbMatch) {
        return { r: Number(rgbMatch[1]), g: Number(rgbMatch[2]), b: Number(rgbMatch[3]) };
    }
    return null;
}

function relativeLuminance({ r, g, b }) {
    const [rs, gs, bs] = [r, g, b].map((v) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

export function computeContrastRatio(fgColor, bgColor) {
    const fg = parseHexColor(fgColor);
    const bg = parseHexColor(bgColor);
    if (!fg || !bg) return null;
    const l1 = relativeLuminance(fg);
    const l2 = relativeLuminance(bg);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function getObjectBounds(obj) {
    const scaleX = obj.scaleX || 1;
    const scaleY = obj.scaleY || 1;
    const w = Math.abs((obj.width || 100) * scaleX);
    const h = Math.abs((obj.height || 40) * scaleY);
    const left = obj.left || 0;
    const top = obj.top || 0;
    return { left, top, width: w, height: h, right: left + w, bottom: top + h };
}

function estimateWrappedTextHeight(obj) {
    const text = String(obj.text || '');
    const fontSize = (obj.fontSize || 24) * (obj.scaleY || 1);
    const lineHeight = obj.lineHeight || 1.2;
    const boxWidth = Math.max(40, (obj.width || 300) * (obj.scaleX || 1));
    // Conservative average glyph advance ~0.58em (accounts for Latin, Hindi, Punjabi)
    const charsPerLine = Math.max(1, Math.floor(boxWidth / (fontSize * 0.58)));
    const paragraphs = text.split(/\r?\n/);
    let totalLines = 0;
    for (const p of paragraphs) {
        totalLines += Math.max(1, Math.ceil(p.length / charsPerLine));
    }
    return totalLines * fontSize * lineHeight;
}

function findSolidBackgroundBehind(objects, idx, pageBg) {
    const target = objects[idx];
    const tb = getObjectBounds(target);
    const cx = tb.left + tb.width / 2;
    const cy = tb.top + tb.height / 2;

    for (let i = idx - 1; i >= 0; i--) {
        const bgObj = objects[i];
        if (bgObj.visible === false) continue;
        if ((bgObj.type === 'rect' || bgObj.type === 'circle') && typeof bgObj.fill === 'string') {
            const b = getObjectBounds(bgObj);
            if (cx >= b.left && cx <= b.right && cy >= b.top && cy <= b.bottom) {
                if (parseHexColor(bgObj.fill)) return bgObj.fill;
            }
        }
    }
    return typeof pageBg === 'string' && parseHexColor(pageBg) ? pageBg : '#FFFFFF';
}

export function checkPagesForProblems(pages, options = {}) {
    const safeMarginPx = Number(options.safeMarginPx) || 36;
    const minPrintDpi = Number(options.minPrintDpi) || 150;
    const targetPrintDpi = Number(options.targetPrintDpi) || 300;
    const availableFonts = options.availableFonts || null;

    const findings = [];

    (pages || []).forEach((page, pageIndex) => {
        const pageW = page.width || 1200;
        const pageH = page.height || 800;
        const pageName = page.name || `Page ${pageIndex + 1}`;
        const canvasJSON = page.canvasJSON || { objects: [] };
        const objects = canvasJSON.objects || [];

        objects.forEach((obj, objectIndex) => {
            if (obj.visible === false) return;
            const layerName = obj.layerName || obj.type || `Layer ${objectIndex + 1}`;
            const bounds = getObjectBounds(obj);

            // 1. Clipped text check
            if (obj.type === 'textbox' || obj.type === 'i-text' || obj.type === 'text') {
                const estHeight = estimateWrappedTextHeight(obj);
                const declaredHeight = obj.height ? obj.height * (obj.scaleY || 1) : estHeight;
                const overflowsBox = Boolean(obj.fixedHeight && estHeight > declaredHeight + 4) ||
                    (obj.clipToBox === true && estHeight > declaredHeight + 4);
                const overflowsPage = bounds.right > pageW || bounds.top + estHeight > pageH;

                if (overflowsBox || overflowsPage) {
                    findings.push({
                        id: `chk-${pageIndex}-${objectIndex}-clipped`,
                        type: 'clipped-text',
                        severity: 'error',
                        pageIndex,
                        pageName,
                        objectIndex,
                        layerName,
                        message: `"${layerName}" text overflows its box or page edge and may be clipped.`,
                        fixType: 'fit-text',
                        fixLabel: 'Fit text into box',
                    });
                }

                // 4a. Missing font check
                if (!obj.fontFamily || (availableFonts && !availableFonts.has(obj.fontFamily))) {
                    findings.push({
                        id: `chk-${pageIndex}-${objectIndex}-font`,
                        type: 'missing-font',
                        severity: 'warning',
                        pageIndex,
                        pageName,
                        objectIndex,
                        layerName,
                        message: `Font "${obj.fontFamily || 'Unknown'}" on "${layerName}" is missing or not loaded.`,
                        fixType: null,
                        fixLabel: null,
                    });
                }

                // 5. Contrast check on solid backgrounds
                if (typeof obj.fill === 'string') {
                    const bgColor = findSolidBackgroundBehind(objects, objectIndex, canvasJSON.background);
                    const ratio = computeContrastRatio(obj.fill, bgColor);
                    const fontSize = (obj.fontSize || 24) * (obj.scaleY || 1);
                    const isLarge = fontSize >= 24 || (fontSize >= 18.67 && String(obj.fontWeight) === 'bold');
                    const minRatio = isLarge ? 3.0 : 4.5;
                    if (ratio !== null && ratio < minRatio) {
                        findings.push({
                            id: `chk-${pageIndex}-${objectIndex}-contrast`,
                            type: 'poor-contrast',
                            severity: 'warning',
                            pageIndex,
                            pageName,
                            objectIndex,
                            layerName,
                            message: `"${layerName}" has low contrast (${ratio.toFixed(1)}:1 vs ${minRatio}:1 minimum) on ${bgColor}.`,
                            fixType: 'fix-contrast',
                            fixLabel: 'Boost text contrast',
                        });
                    }
                }
            }

            // 3 & 4b. Image checks: missing asset + low resolution at print size
            if (obj.type === 'image') {
                if (!obj.src) {
                    findings.push({
                        id: `chk-${pageIndex}-${objectIndex}-asset`,
                        type: 'missing-asset',
                        severity: 'error',
                        pageIndex,
                        pageName,
                        objectIndex,
                        layerName,
                        message: `Image "${layerName}" is missing its source file.`,
                        fixType: null,
                        fixLabel: null,
                    });
                } else {
                    const naturalW = obj.originalWidth || obj.width || 0;
                    const naturalH = obj.originalHeight || obj.height || 0;
                    const printedInchesW = bounds.width / targetPrintDpi;
                    const printedInchesH = bounds.height / targetPrintDpi;
                    if (naturalW > 0 && printedInchesW > 0 && printedInchesH > 0) {
                        const effDpi = Math.min(naturalW / printedInchesW, naturalH / printedInchesH);
                        if (effDpi < minPrintDpi) {
                            findings.push({
                                id: `chk-${pageIndex}-${objectIndex}-lowres`,
                                type: 'low-res-photo',
                                severity: 'warning',
                                pageIndex,
                                pageName,
                                objectIndex,
                                layerName,
                                effectiveDpi: Math.round(effDpi),
                                message: `"${layerName}" is low resolution (${Math.round(effDpi)} DPI at print size; ${minPrintDpi}+ DPI recommended).`,
                                fixType: null,
                                fixLabel: null,
                            });
                        }
                    }
                }
            }

            // 2. Safe margin check (skip intentional bleed or full-page background)
            const isFullCanvasBg = (obj.type === 'rect') && bounds.width >= pageW * 0.98 && bounds.height >= pageH * 0.98;
            if (!obj.isBleed && !isFullCanvasBg) {
                const outsideMargin =
                    bounds.left < safeMarginPx ||
                    bounds.top < safeMarginPx ||
                    bounds.right > pageW - safeMarginPx ||
                    bounds.bottom > pageH - safeMarginPx;

                if (outsideMargin) {
                    findings.push({
                        id: `chk-${pageIndex}-${objectIndex}-margin`,
                        type: 'outside-safe-margin',
                        severity: 'warning',
                        pageIndex,
                        pageName,
                        objectIndex,
                        layerName,
                        message: `"${layerName}" sits outside the ${safeMarginPx}px safe margin and may trim on print.`,
                        fixType: obj.type === 'image' || obj.type === 'rect' ? 'mark-bleed' : 'move-inside-margin',
                        fixLabel: obj.type === 'image' || obj.type === 'rect' ? 'Mark as intentional bleed' : 'Move inside safe margin',
                        altFixType: 'mark-bleed',
                    });
                }
            }
        });
    });

    return findings;
}

export function applyDesignFix(page, finding, options = {}) {
    const safeMarginPx = Number(options.safeMarginPx) || 36;
    const undoPageSnapshot = JSON.parse(JSON.stringify(page));
    const nextPage = JSON.parse(JSON.stringify(page));
    const obj = nextPage.canvasJSON?.objects?.[finding.objectIndex];
    if (!obj) return { nextPage, undoPageSnapshot, applied: false };

    const pageW = nextPage.width || 1200;
    const pageH = nextPage.height || 800;

    if (finding.fixType === 'fit-text') {
        const maxAvailW = Math.max(120, pageW - safeMarginPx * 2);
        if ((obj.left || 0) + (obj.width || 300) > pageW - safeMarginPx) {
            obj.width = Math.min(obj.width || maxAvailW, maxAvailW);
            obj.left = Math.max(safeMarginPx, Math.min(obj.left || safeMarginPx, pageW - safeMarginPx - obj.width));
        }
        let guard = 0;
        while (guard < 24 && (obj.fontSize || 24) > 12) {
            const estH = estimateWrappedTextHeight(obj);
            const maxH = obj.fixedHeight ? (obj.height || estH) : (pageH - (obj.top || 0) - safeMarginPx);
            if (estH <= maxH) break;
            obj.fontSize = Math.max(12, Math.round((obj.fontSize || 24) * 0.9));
            guard += 1;
        }
        obj.fixedHeight = false;
        obj.clipToBox = false;
        obj.height = Math.ceil(estimateWrappedTextHeight(obj));
        return { nextPage, undoPageSnapshot, applied: true, description: `Fitted "${finding.layerName}" into its box` };
    }

    if (finding.fixType === 'move-inside-margin') {
        const b = getObjectBounds(obj);
        if (b.left < safeMarginPx) obj.left = safeMarginPx;
        if (b.top < safeMarginPx) obj.top = safeMarginPx;
        if (b.right > pageW - safeMarginPx) obj.left = Math.max(safeMarginPx, pageW - safeMarginPx - b.width);
        if (b.bottom > pageH - safeMarginPx) obj.top = Math.max(safeMarginPx, pageH - safeMarginPx - b.height);
        return { nextPage, undoPageSnapshot, applied: true, description: `Moved "${finding.layerName}" inside safe margin` };
    }

    if (finding.fixType === 'mark-bleed') {
        obj.isBleed = true;
        return { nextPage, undoPageSnapshot, applied: true, description: `Marked "${finding.layerName}" as intentional bleed` };
    }

    if (finding.fixType === 'fix-contrast') {
        const bgColor = findSolidBackgroundBehind(nextPage.canvasJSON.objects, finding.objectIndex, nextPage.canvasJSON.background);
        const bgRgb = parseHexColor(bgColor) || { r: 255, g: 255, b: 255 };
        const bgLum = relativeLuminance(bgRgb);
        obj.fill = bgLum > 0.45 ? '#20242B' : '#FFFFFF';
        return { nextPage, undoPageSnapshot, applied: true, description: `Updated "${finding.layerName}" text color for high contrast` };
    }

    return { nextPage, undoPageSnapshot, applied: false };
}
