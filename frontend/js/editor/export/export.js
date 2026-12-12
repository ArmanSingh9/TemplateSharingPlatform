import { ensureFontsReadyForCanvas, loadFont } from '../tools/fonts.js';
import { applyAdjustmentsToImage } from '../tools/adjustments.js';

export function buildOrderedExportFilename(indexOneBased, pageName, ext) {
    const num = String(indexOneBased).padStart(2, '0');
    const safe = (pageName || `page-${indexOneBased}`)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, '-')
        .replace(/^-+|-+$/g, '') || `page-${indexOneBased}`;
    return `${num}-${safe}.${ext}`;
}

export function computePhysicalMm(widthPx, heightPx, dpi = 300) {
    const d = Math.max(72, Number(dpi) || 300);
    return {
        widthMm: Number(((widthPx / d) * 25.4).toFixed(1)),
        heightMm: Number(((heightPx / d) * 25.4).toFixed(1)),
    };
}

async function ensureFontsForJSON(canvasJSON) {
    const fams = new Set();
    (canvasJSON?.objects || []).forEach((o) => {
        if (o.fontFamily) fams.add(o.fontFamily);
        if (Array.isArray(o.objects)) {
            o.objects.forEach((c) => { if (c.fontFamily) fams.add(c.fontFamily); });
        }
    });
    await Promise.all([...fams].map((f) => loadFont(f)));
    if (document.fonts?.ready) await document.fonts.ready;
}

export async function renderPageToDataUrl(page, { format = 'png', quality = 0.92, jpegBg = '#FFFFFF' } = {}) {
    const w = page.width || 1200;
    const h = page.height || 800;

    await ensureFontsForJSON(page.canvasJSON);

    const el = document.createElement('canvas');
    el.width = w;
    el.height = h;
    const staticCanvas = new window.fabric.StaticCanvas(el, { width: w, height: h });

    const clonedJSON = JSON.parse(JSON.stringify(page.canvasJSON || { version: '5.3.1', objects: [] }));
    if (format === 'jpeg' && !clonedJSON.background) {
        clonedJSON.background = jpegBg || '#FFFFFF';
    }

    await new Promise((resolve) => {
        staticCanvas.loadFromJSON(clonedJSON, () => {
            staticCanvas.getObjects().forEach((obj) => {
                if (obj.type === 'image' && obj.photoAdjustments) {
                    applyAdjustmentsToImage(obj);
                }
            });
            staticCanvas.renderAll();
            resolve();
        });
    });

    const mime = format === 'jpeg' ? 'jpeg' : (format === 'webp' ? 'webp' : 'png');
    const dataUrl = staticCanvas.toDataURL({
        format: mime,
        quality: Math.max(0.1, Math.min(1, quality)),
        multiplier: 1,
    });
    staticCanvas.dispose();
    return dataUrl;
}

function triggerBlobDownload(blobOrUrl, filename) {
    const link = document.createElement('a');
    if (blobOrUrl instanceof Blob) {
        const url = URL.createObjectURL(blobOrUrl);
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
    } else {
        link.href = blobOrUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
    }
}

export async function runExportJob({
    pages,
    title = 'design',
    format = 'png',
    quality = 0.92,
    jpegBg = '#FFFFFF',
    dpi = 300,
    onProgress,
    signal,
}) {
    if (!Array.isArray(pages) || pages.length === 0) return { cancelled: false, count: 0 };

    const safeTitle = (title || 'design')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'design';

    // PDF Export (1 design page per PDF page)
    if (format === 'pdf') {
        const JsPDF = window.jspdf?.jsPDF;
        if (!JsPDF) throw new Error('PDF library (jsPDF) is not loaded.');

        let pdf = null;
        for (let i = 0; i < pages.length; i++) {
            if (signal?.cancelled) return { cancelled: true, count: i };
            onProgress?.(i + 1, pages.length, pages[i].name);

            const p = pages[i];
            const { widthMm, heightMm } = computePhysicalMm(p.width, p.height, dpi);
            const orientation = widthMm > heightMm ? 'l' : 'p';
            const dataUrl = await renderPageToDataUrl(p, { format: 'png', quality: 1, jpegBg });

            if (!pdf) {
                pdf = new JsPDF({ orientation, unit: 'mm', format: [widthMm, heightMm] });
            } else {
                pdf.addPage([widthMm, heightMm], orientation);
            }
            pdf.addImage(dataUrl, 'PNG', 0, 0, widthMm, heightMm, undefined, 'FAST');
        }

        if (signal?.cancelled) return { cancelled: true, count: 0 };
        pdf.save(`${safeTitle}.pdf`);
        return { cancelled: false, count: pages.length };
    }

    // Single Image Export
    if (pages.length === 1) {
        onProgress?.(1, 1, pages[0].name);
        const ext = format === 'jpeg' ? 'jpg' : format;
        const dataUrl = await renderPageToDataUrl(pages[0], { format, quality, jpegBg });
        if (signal?.cancelled) return { cancelled: true, count: 0 };
        triggerBlobDownload(dataUrl, `${safeTitle}.${ext}`);
        return { cancelled: false, count: 1 };
    }

    // Multi-Page Image Export -> ZIP
    if (!window.JSZip) throw new Error('ZIP library (JSZip) is not loaded.');
    const zip = new window.JSZip();
    const ext = format === 'jpeg' ? 'jpg' : format;

    for (let i = 0; i < pages.length; i++) {
        if (signal?.cancelled) return { cancelled: true, count: i };
        const p = pages[i];
        onProgress?.(i + 1, pages.length, p.name);
        const dataUrl = await renderPageToDataUrl(p, { format, quality, jpegBg });
        const base64 = dataUrl.split(',')[1];
        const fileName = buildOrderedExportFilename(p.originalIndex ?? (i + 1), p.name, ext);
        zip.file(fileName, base64, { base64: true });
    }

    if (signal?.cancelled) return { cancelled: true, count: 0 };
    const blob = await zip.generateAsync({ type: 'blob' });
    triggerBlobDownload(blob, `${safeTitle}-pages.zip`);
    return { cancelled: false, count: pages.length };
}

export async function exportCanvasAsPng(canvasManager, title = 'design') {
    const canvas = canvasManager.canvas;
    const prevZoom = canvasManager.zoom;
    await ensureFontsReadyForCanvas(canvas);
    canvas.discardActiveObject();
    canvasManager.setZoom(1);
    const dataUrl = canvas.toDataURL({ format: 'png', quality: 1, multiplier: 1 });
    canvasManager.setZoom(prevZoom);
    triggerBlobDownload(dataUrl, `${(title || 'design').trim().toLowerCase().replace(/[^a-z0-9-_]+/g, '-') || 'design'}.png`);
}
