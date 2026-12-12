import { computeSmartResizedPage } from './smartResize.js';

export const CAMPAIGN_FORMAT_VERSION = 1;
export const CAMPAIGN_FIELDS = ['headline', 'price', 'offerDate', 'logo', 'productPhoto'];
const PENDING_TX_PREFIX = 'templatehub_campaign_tx_';

function genId(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function inferCampaignField(obj) {
    if (!obj) return null;
    if (obj.campaignField && CAMPAIGN_FIELDS.includes(obj.campaignField)) {
        return obj.campaignField;
    }
    const name = `${obj.layerName || ''}`.toLowerCase();
    if (obj.type === 'image') {
        if (obj.brandRole === 'logo' || /logo/.test(name)) return 'logo';
        return 'productPhoto';
    }
    if (obj.type === 'textbox' || obj.type === 'i-text' || obj.type === 'text') {
        if (/price|rate|₹|\$|fee/.test(name) || /₹\s*\d+/.test(obj.text || '')) return 'price';
        if (/date|valid|offer|till|weekend/.test(name)) return 'offerDate';
        if (/headline|title|shop name|heading/.test(name)) return 'headline';
    }
    return null;
}

function tagObjectsWithCampaignFields(canvasJSON) {
    const cloned = JSON.parse(JSON.stringify(canvasJSON || { version: '5.3.1', objects: [] }));
    const seen = new Set();
    cloned.objects = (cloned.objects || []).map((obj) => {
        const next = { ...obj };
        const field = inferCampaignField(next);
        if (field && !seen.has(field)) {
            next.campaignField = field;
            next.campaignFieldId = next.campaignFieldId || `cf-${field}`;
            seen.add(field);
        }
        return next;
    });
    return cloned;
}

function extractFieldValuesFromJSON(canvasJSON) {
    const values = {
        headline: '',
        price: '',
        offerDate: '',
        logo: '',
        productPhoto: '',
    };
    for (const obj of canvasJSON?.objects || []) {
        const f = inferCampaignField(obj);
        if (!f || values[f]) continue;
        if (f === 'logo' || f === 'productPhoto') {
            values[f] = obj.src || '';
        } else {
            values[f] = obj.text || '';
        }
    }
    return values;
}

/**
 * Creates a 3-format linked campaign (Poster, Square Post, Vertical Story)
 * from a single source page, keeping each format's own layout, crop, and text size.
 */
export function createCampaignFromPage(sourcePage, campaignName = 'Shop Offer Campaign') {
    const basePageId = sourcePage.id || genId('page');
    const baseTaggedJSON = tagObjectsWithCampaignFields(sourcePage.canvasJSON);
    const basePage = {
        ...sourcePage,
        id: basePageId,
        name: sourcePage.name || 'Poster',
        width: sourcePage.width || 800,
        height: sourcePage.height || 1120,
        canvasJSON: baseTaggedJSON,
    };

    const squareResized = computeSmartResizedPage(basePage, 1080, 1080, 'Square Post').page;
    const squarePage = {
        ...squareResized,
        id: genId('page'),
        name: 'Square Post',
        width: 1080,
        height: 1080,
        canvasJSON: tagObjectsWithCampaignFields(squareResized.canvasJSON),
    };

    const storyResized = computeSmartResizedPage(basePage, 1080, 1920, 'Vertical Story').page;
    const storyPage = {
        ...storyResized,
        id: genId('page'),
        name: 'Vertical Story',
        width: 1080,
        height: 1920,
        canvasJSON: tagObjectsWithCampaignFields(storyResized.canvasJSON),
    };

    const pages = [basePage, squarePage, storyPage];
    const values = extractFieldValuesFromJSON(baseTaggedJSON);

    const campaign = {
        id: genId('camp'),
        formatVersion: CAMPAIGN_FORMAT_VERSION,
        name: campaignName,
        linkedFields: {
            headline: true,
            price: true,
            offerDate: true,
            logo: true,
            productPhoto: true,
        },
        values,
        variants: [
            {
                variantId: genId('var'),
                pageId: basePage.id,
                format: 'poster',
                label: `Poster (${basePage.width}×${basePage.height})`,
                overrides: {},
            },
            {
                variantId: genId('var'),
                pageId: squarePage.id,
                format: 'square-post',
                label: 'Square Post (1080×1080)',
                overrides: {},
            },
            {
                variantId: genId('var'),
                pageId: storyPage.id,
                format: 'vertical-story',
                label: 'Vertical Story (1080×1920)',
                overrides: {},
            },
        ],
    };

    return { campaign, pages };
}

function findTargetObject(canvasJSON, fieldKey) {
    const objs = canvasJSON?.objects || [];
    return objs.find((o) => o.campaignField === fieldKey) || objs.find((o) => inferCampaignField(o) === fieldKey);
}

/**
 * Previews a linked field change across all campaign variants without mutating pages.
 */
export function previewCampaignUpdate(campaign, pages, fieldKey, newValue) {
    if (!campaign || !Array.isArray(pages)) return [];
    const isLinkedGlobal = campaign.linkedFields?.[fieldKey] !== false;

    return (campaign.variants || []).map((v) => {
        const page = pages.find((p) => p.id === v.pageId);
        const obj = page ? findTargetObject(page.canvasJSON, fieldKey) : null;
        const overridden = Boolean(v.overrides?.[fieldKey]);
        const currentValue = obj ? (fieldKey === 'logo' || fieldKey === 'productPhoto' ? obj.src || '' : obj.text || '') : '';
        const willUpdate = Boolean(isLinkedGlobal && !overridden && obj);

        return {
            variantId: v.variantId,
            pageId: v.pageId,
            format: v.format,
            label: v.label,
            overridden,
            willUpdate,
            currentValue,
            nextValue: willUpdate ? newValue : currentValue,
            fontSize: obj?.fontSize || null,
        };
    });
}

/**
 * Applies a campaign-wide field update to all linked, non-overridden variants,
 * preserving each format's layout, crop, and text size, and returning a 1-step undo snapshot.
 */
export function applyCampaignFieldUpdate(campaign, pages, fieldKey, newValue) {
    const undoSnapshot = {
        campaign: JSON.parse(JSON.stringify(campaign)),
        pages: JSON.parse(JSON.stringify(pages)),
    };

    const nextCampaign = JSON.parse(JSON.stringify(campaign));
    nextCampaign.values = { ...(nextCampaign.values || {}), [fieldKey]: newValue };

    const isLinkedGlobal = nextCampaign.linkedFields?.[fieldKey] !== false;
    let updatedCount = 0;

    const nextPages = pages.map((page) => {
        const variant = (nextCampaign.variants || []).find((v) => v.pageId === page.id);
        if (!variant || !isLinkedGlobal || variant.overrides?.[fieldKey]) {
            return JSON.parse(JSON.stringify(page));
        }

        const nextPage = JSON.parse(JSON.stringify(page));
        const obj = findTargetObject(nextPage.canvasJSON, fieldKey);
        if (obj) {
            obj.campaignField = fieldKey;
            if (fieldKey === 'logo' || fieldKey === 'productPhoto') {
                obj.src = newValue;
                obj.originalSrc = newValue;
            } else {
                obj.text = String(newValue);
            }
            updatedCount += 1;
        }
        return nextPage;
    });

    return {
        campaign: nextCampaign,
        pages: nextPages,
        undoSnapshot,
        updatedCount,
    };
}

/**
 * Unlinks (overrides) or re-links a single field on one specific variant page.
 */
export function setVariantFieldOverride(campaign, pages, pageId, fieldKey, isOverridden, localValue = undefined) {
    const undoSnapshot = {
        campaign: JSON.parse(JSON.stringify(campaign)),
        pages: JSON.parse(JSON.stringify(pages)),
    };

    const nextCampaign = JSON.parse(JSON.stringify(campaign));
    const variant = (nextCampaign.variants || []).find((v) => v.pageId === pageId);
    if (!variant) return { campaign: nextCampaign, pages, undoSnapshot };

    variant.overrides = { ...(variant.overrides || {}), [fieldKey]: Boolean(isOverridden) };
    const valueToApply = isOverridden
        ? localValue
        : nextCampaign.values?.[fieldKey];

    const nextPages = pages.map((page) => {
        if (page.id !== pageId || valueToApply === undefined) {
            return JSON.parse(JSON.stringify(page));
        }
        const nextPage = JSON.parse(JSON.stringify(page));
        const obj = findTargetObject(nextPage.canvasJSON, fieldKey);
        if (obj) {
            obj.campaignField = fieldKey;
            if (fieldKey === 'logo' || fieldKey === 'productPhoto') {
                obj.src = valueToApply;
                obj.originalSrc = valueToApply;
            } else {
                obj.text = String(valueToApply);
            }
        }
        return nextPage;
    });

    return { campaign: nextCampaign, pages: nextPages, undoSnapshot };
}

export function undoCampaignUpdate(undoSnapshot) {
    if (!undoSnapshot) return null;
    return {
        campaign: JSON.parse(JSON.stringify(undoSnapshot.campaign)),
        pages: JSON.parse(JSON.stringify(undoSnapshot.pages)),
    };
}

export function savePendingCampaignTx(projectId, txData) {
    if (!projectId || typeof localStorage === 'undefined') return;
    localStorage.setItem(`${PENDING_TX_PREFIX}${projectId}`, JSON.stringify({
        ...txData,
        savedAt: new Date().toISOString(),
    }));
}

export function getPendingCampaignTx(projectId) {
    if (!projectId || typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(`${PENDING_TX_PREFIX}${projectId}`);
    if (!raw) return null;
    try {
        return JSON.parse(raw);
    } catch {
        return null;
    }
}

export function clearPendingCampaignTx(projectId) {
    if (!projectId || typeof localStorage === 'undefined') return;
    localStorage.removeItem(`${PENDING_TX_PREFIX}${projectId}`);
}
