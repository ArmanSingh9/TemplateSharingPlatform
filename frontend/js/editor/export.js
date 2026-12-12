import { ensureFontsReadyForCanvas } from './fonts.js';
import { applyAdjustmentsToImage } from './adjustments.js';

export async function exportCanvasAsPng(canvasManager, title = 'design') {
    const canvas = canvasManager.canvas;
    const prevZoom = canvasManager.zoom;

    await ensureFontsReadyForCanvas(canvas);
    canvas.getObjects().forEach((obj) => {
        if (obj.type === 'image' && obj.photoAdjustments) {
            applyAdjustmentsToImage(obj);
        }
    });

    // Temporarily render at 1:1 logical resolution for crisp export
    canvas.discardActiveObject();
    canvasManager.setZoom(1);

    const dataUrl = canvas.toDataURL({
        format: 'png',
        quality: 1,
        multiplier: 1,
    });

    canvasManager.setZoom(prevZoom);

    const safeName = (title || 'design')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'design';

    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${safeName}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
}
