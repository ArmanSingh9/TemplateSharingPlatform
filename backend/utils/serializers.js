/**
 * Canonical API response serializers for consistent payloads and
 * backward-compatible reading of older single-page saved designs.
 */

function serializeUserAuth(user, token) {
    return {
        _id: user._id || user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        ...(token ? { token } : {}),
    };
}

function serializeDesignSummary(d) {
    return {
        _id: d._id,
        title: d.title,
        documentVersion: d.documentVersion || 1,
        revision: d.revision || 1,
        width: d.width || 1200,
        height: d.height || 800,
        thumb: d.thumb || '',
        pagesCount: Array.isArray(d.pages) && d.pages.length > 0 ? d.pages.length : 1,
        trashedAt: d.trashedAt || null,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
    };
}

function serializeDesignDocument(d) {
    const obj = typeof d.toObject === 'function' ? d.toObject() : { ...d };
    const hasPages = Array.isArray(obj.pages) && obj.pages.length > 0;
    const normalizedPages = hasPages
        ? obj.pages
        : (obj.canvasJSON
            ? [{
                id: 'page-1',
                name: 'Page 1',
                width: obj.width || 1200,
                height: obj.height || 800,
                canvasJSON: obj.canvasJSON,
            }]
            : []);

    return {
        ...obj,
        documentVersion: obj.documentVersion || 1,
        revision: obj.revision || 1,
        width: obj.width || 1200,
        height: obj.height || 800,
        pages: normalizedPages,
        activePageIndex: obj.activePageIndex || 0,
        assets: Array.isArray(obj.assets) ? obj.assets : [],
        campaign: obj.campaign || null,
    };
}

module.exports = {
    serializeUserAuth,
    serializeDesignSummary,
    serializeDesignDocument,
};
