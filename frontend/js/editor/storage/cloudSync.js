import api from '../../shared/api.js';
import { saveDraftSafe } from './idbStorage.js';

export function isSignedIn() {
    return Boolean(localStorage.getItem('token') && localStorage.getItem('user'));
}

function dataUrlToBlob(dataUrl) {
    const [header, b64] = dataUrl.split(',');
    const mime = (header.match(/data:([^;]+);/) || [])[1] || 'image/png';
    if (header.includes(';base64')) {
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return new Blob([bytes], { type: mime });
    }
    return new Blob([decodeURIComponent(b64)], { type: mime });
}

export async function uploadPendingDataUrlAssets(pages = []) {
    const uploadedAssets = [];
    const urlCache = new Map();

    const uploadIfDataUrl = async (val, label = 'asset') => {
        if (typeof val !== 'string' || !val.startsWith('data:image/')) return val;
        if (urlCache.has(val)) return urlCache.get(val);
        const blob = dataUrlToBlob(val);
        const ext = blob.type.includes('jpeg') ? 'jpg' : (blob.type.includes('webp') ? 'webp' : 'png');
        const res = await api.uploadDesignAsset(blob, `${label}.${ext}`);
        urlCache.set(val, res.url);
        uploadedAssets.push({ name: res.name || label, url: res.url });
        return res.url;
    };

    const nextPages = JSON.parse(JSON.stringify(pages));
    for (const p of nextPages) {
        const objs = p.canvasJSON?.objects || [];
        for (const obj of objs) {
            if (obj.type === 'image') {
                if (obj.src) obj.src = await uploadIfDataUrl(obj.src, 'photo');
                if (obj.originalSrc) obj.originalSrc = await uploadIfDataUrl(obj.originalSrc, 'photo-orig');
                if (obj.cutoutMask) obj.cutoutMask = await uploadIfDataUrl(obj.cutoutMask, 'mask');
            }
        }
    }

    return { pages: nextPages, uploadedAssets };
}

export async function syncLocalDraftToCloud(localRecord, { expectedCloudRevision = null, forceOverwrite = false } = {}) {
    if (!isSignedIn()) {
        throw new Error('Please sign in to save this design to your account.');
    }

    const pagesInput = Array.isArray(localRecord.pages) && localRecord.pages.length > 0
        ? localRecord.pages
        : [{
            id: 'page-1',
            name: 'Page 1',
            width: localRecord.width,
            height: localRecord.height,
            canvasJSON: localRecord.canvasJSON,
            thumb: localRecord.thumb || '',
        }];

    // Upload all required photo/mask assets BEFORE creating/updating the cloud design
    const { pages: cloudPages, uploadedAssets } = await uploadPendingDataUrlAssets(pagesInput);

    const payload = {
        title: localRecord.title || 'Untitled Design',
        documentVersion: localRecord.campaign ? 3 : (localRecord.documentVersion || 1),
        width: localRecord.width,
        height: localRecord.height,
        thumb: localRecord.thumb || '',
        pages: cloudPages,
        activePageIndex: localRecord.activePageIndex || 0,
        assets: uploadedAssets,
        ...(localRecord.campaign ? { campaign: localRecord.campaign } : {}),
    };

    let cloudDesign;
    if (localRecord.cloudId) {
        cloudDesign = await api.updateDesign(localRecord.cloudId, {
            ...payload,
            expectedRevision: expectedCloudRevision ?? localRecord.cloudRevision,
            forceOverwrite,
        });
    } else {
        cloudDesign = await api.createDesign(payload);
    }

    // Update local IndexedDB record with cloudId & cloudRevision
    const updatedLocal = await saveDraftSafe({
        ...localRecord,
        cloudId: cloudDesign._id,
        cloudRevision: cloudDesign.revision,
        pages: cloudPages,
    }, { forceOverwrite: true });

    return { cloudDesign, localRecord: updatedLocal };
}
