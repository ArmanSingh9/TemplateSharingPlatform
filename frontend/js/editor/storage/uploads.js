const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_EXT = /\.(jpe?g|png|webp)$/i;
const ASSETS_KEY_PREFIX = 'templatehub_assets_';
const DEFAULT_ASSETS_KEY = 'templatehub_editor_assets';

export const IMAGE_CUSTOM_PROPS = [
    'layerName',
    'textEffect',
    'originalSrc',
    'originalWidth',
    'originalHeight',
    'cropAspect',
    'cropZoom',
    'panX',
    'panY',
    'frameShape',
    'photoAdjustments',
    'cutoutMask',
    'locked',
    'visible',
    'layoutAnchor',
    'layoutScaleMode',
    'focalPoint',
    'brandRole',
    'campaignField',
    'campaignFieldId',
    'isBleed',
];

export function validateAndDecodeImageFile(file) {
    return new Promise((resolve, reject) => {
        if (!file) {
            reject(new Error('No file selected.'));
            return;
        }
        const typeOk = ALLOWED_MIME.has(file.type) || ALLOWED_EXT.test(file.name || '');
        if (!typeOk) {
            reject(new Error('Unsupported format. Please use JPEG, PNG, or WebP images.'));
            return;
        }

        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Could not read the image file.'));
        reader.onload = (ev) => {
            const dataUrl = ev.target?.result;
            if (!dataUrl) {
                reject(new Error('Image file was empty.'));
                return;
            }
            const img = new Image();
            img.onload = () => {
                if (!img.naturalWidth || !img.naturalHeight) {
                    reject(new Error('Image could not be decoded (invalid dimensions).'));
                    return;
                }
                resolve({
                    id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    name: file.name || 'Pasted Image',
                    dataUrl,
                    width: img.naturalWidth,
                    height: img.naturalHeight,
                });
            };
            img.onerror = () => reject(new Error('This image could not be opened or decoded.'));
            img.src = dataUrl;
        };
        reader.readAsDataURL(file);
    });
}

export function loadProjectAssets(projectId = null) {
    try {
        const key = projectId ? `${ASSETS_KEY_PREFIX}${projectId}` : DEFAULT_ASSETS_KEY;
        const raw = localStorage.getItem(key);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

export function saveProjectAsset(asset, projectId = null) {
    const list = loadProjectAssets(projectId);
    const next = [asset, ...list.filter((a) => a.dataUrl !== asset.dataUrl)].slice(0, 12);
    const key = projectId ? `${ASSETS_KEY_PREFIX}${projectId}` : DEFAULT_ASSETS_KEY;
    try {
        localStorage.setItem(key, JSON.stringify(next));
    } catch {
        // Ignore quota exceeded gracefully
    }
    return next;
}

export function computeCropBox(origW, origH, aspect = 'free', zoom = 1, panX = 0.5, panY = 0.5) {
    const z = Math.max(1, Math.min(3, Number(zoom) || 1));
    let targetRatio = origW / origH;
    if (aspect === '1:1') targetRatio = 1;
    else if (aspect === '4:5') targetRatio = 4 / 5;
    else if (aspect === '16:9') targetRatio = 16 / 9;
    else if (aspect === '9:16') targetRatio = 9 / 16;

    let baseW = origW;
    let baseH = origH;
    if (origW / origH > targetRatio) {
        baseW = Math.round(origH * targetRatio);
    } else {
        baseH = Math.round(origW / targetRatio);
    }

    const cropW = Math.max(20, Math.round(baseW / z));
    const cropH = Math.max(20, Math.round(baseH / z));
    const maxOffsetX = Math.max(0, origW - cropW);
    const maxOffsetY = Math.max(0, origH - cropH);

    return {
        cropX: Math.round(maxOffsetX * Math.max(0, Math.min(1, panX))),
        cropY: Math.round(maxOffsetY * Math.max(0, Math.min(1, panY))),
        width: cropW,
        height: cropH,
    };
}

export function applyFrameClip(imgObj, frameShape = 'rect') {
    if (!imgObj) return;
    const w = imgObj.width || 200;
    const h = imgObj.height || 200;
    imgObj.set('frameShape', frameShape);

    if (frameShape === 'circle') {
        const radius = Math.min(w, h) / 2;
        imgObj.set('clipPath', new window.fabric.Circle({
            radius,
            originX: 'center',
            originY: 'center',
        }));
    } else if (frameShape === 'rounded') {
        const r = Math.round(Math.min(w, h) * 0.14);
        imgObj.set('clipPath', new window.fabric.Rect({
            width: w,
            height: h,
            rx: r,
            ry: r,
            originX: 'center',
            originY: 'center',
        }));
    } else {
        imgObj.set('clipPath', null);
    }
}

export function applyImageCropAndFrame(imgObj, { aspect, zoom, panX, panY, frameShape }) {
    if (!imgObj || imgObj.type !== 'image') return;

    const origW = imgObj.originalWidth || imgObj.width || 200;
    const origH = imgObj.originalHeight || imgObj.height || 200;
    if (!imgObj.originalSrc && imgObj.getSrc) {
        imgObj.set({
            originalSrc: imgObj.getSrc(),
            originalWidth: origW,
            originalHeight: origH,
        });
    }

    const nextAspect = aspect ?? imgObj.cropAspect ?? 'free';
    const nextZoom = zoom ?? imgObj.cropZoom ?? 1;
    const nextPanX = panX ?? imgObj.panX ?? 0.5;
    const nextPanY = panY ?? imgObj.panY ?? 0.5;
    const nextFrame = frameShape ?? imgObj.frameShape ?? 'rect';

    const prevScaledW = imgObj.getScaledWidth();
    const box = computeCropBox(origW, origH, nextAspect, nextZoom, nextPanX, nextPanY);

    imgObj.set({
        cropX: box.cropX,
        cropY: box.cropY,
        width: box.width,
        height: box.height,
        cropAspect: nextAspect,
        cropZoom: nextZoom,
        panX: nextPanX,
        panY: nextPanY,
    });

    // Keep visual width consistent when adjusting crop
    if (prevScaledW && box.width) {
        const uniformScale = prevScaledW / box.width;
        imgObj.set({ scaleX: uniformScale, scaleY: uniformScale });
    }

    applyFrameClip(imgObj, nextFrame);
    imgObj.setCoords();
}

export function replacePhotoPreservingFrame(imgObj, decodedAsset, callback) {
    if (!imgObj || imgObj.type !== 'image' || !decodedAsset) return;

    const keepLeft = imgObj.left;
    const keepTop = imgObj.top;
    const keepAngle = imgObj.angle || 0;
    const keepScaledW = imgObj.getScaledWidth();
    const keepScaledH = imgObj.getScaledHeight();
    const keepFrame = imgObj.frameShape || 'rect';
    const keepAspect = imgObj.cropAspect || 'free';
    const keepZoom = imgObj.cropZoom || 1;

    imgObj.setSrc(decodedAsset.dataUrl, () => {
        const box = computeCropBox(decodedAsset.width, decodedAsset.height, keepAspect, keepZoom, 0.5, 0.5);
        imgObj.set({
            originalSrc: decodedAsset.dataUrl,
            originalWidth: decodedAsset.width,
            originalHeight: decodedAsset.height,
            cropX: box.cropX,
            cropY: box.cropY,
            width: box.width,
            height: box.height,
            panX: 0.5,
            panY: 0.5,
            left: keepLeft,
            top: keepTop,
            angle: keepAngle,
            scaleX: keepScaledW / box.width,
            scaleY: keepScaledH / box.height,
        });
        applyFrameClip(imgObj, keepFrame);
        imgObj.setCoords();
        callback?.();
    });
}
