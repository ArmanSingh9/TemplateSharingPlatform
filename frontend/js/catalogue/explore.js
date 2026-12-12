import api from '../shared/api.js';
import { resolveAssetUrl } from '../shared/config.js';
import { getStarterTemplates, generateStarterPreview } from '../templates/starterTemplates.js';
import { generateProjectId } from '../editor/storage/storage.js';

const EDITABLE_FORMATS = new Set(['PPTX', 'PPT', 'DOCX', 'DOC', 'XLSX', 'XLS', 'FIG', 'PSD', 'AI', 'SVG', 'HTML', 'ZIP']);
const HISTORY_KEY = 'templatehub_search_history';
const BOOKMARKS_KEY = 'templatehub_bookmarks';
const RECENTLY_VIEWED_KEY = 'recentlyViewedTemplates';
const EXPLORE_SCROLL_KEY = 'templatehub_explore_scroll';

function getTemplateDimensions(t) {
    const w = Number(t.width || t.canvasJSON?.width || 0);
    const h = Number(t.height || t.canvasJSON?.height || 0);
    if (w > 0 && h > 0) {
        const ori = w === h ? 'square' : (w > h ? 'landscape' : 'portrait');
        return {
            width: w,
            height: h,
            aspectRatio: `${w} / ${h}`,
            dimsLabel: `${w} × ${h} px`,
            orientation: (t.orientation || ori).toLowerCase(),
        };
    }
    const ori = (t.orientation || '').toLowerCase();
    if (ori === 'portrait') return { width: 0, height: 0, aspectRatio: '3 / 4', dimsLabel: 'Portrait', orientation: 'portrait' };
    if (ori === 'square') return { width: 0, height: 0, aspectRatio: '1 / 1', dimsLabel: 'Square', orientation: 'square' };
    if (ori === 'landscape') return { width: 0, height: 0, aspectRatio: '16 / 9', dimsLabel: 'Landscape', orientation: 'landscape' };
    return { width: 0, height: 0, aspectRatio: '4 / 3', dimsLabel: getFileFormat(t), orientation: '' };
}

function matchesFormatFilter(t, filterVal) {
    if (!filterVal) return true;
    const f = filterVal.toUpperCase();
    const dims = getTemplateDimensions(t);
    const cat = `${t.category || ''} ${t.subcategory || ''} ${t.title || ''}`.toLowerCase();
    if (f === 'THUMBNAIL') return cat.includes('thumbnail') || (dims.width === 1280 && dims.height === 720);
    if (f === 'POSTER') return cat.includes('poster') || cat.includes('flyer') || cat.includes('rate card') || cat.includes('menu');
    if (f === 'STORY') return cat.includes('story') || cat.includes('status') || (dims.width === 1080 && dims.height === 1920);
    if (f === 'SQUARE') return dims.orientation === 'square' || (dims.width > 0 && dims.width === dims.height);
    if (f === 'DOCUMENT') return /resume|cv|certificate|timetable|assignment|brochure|catalogue|proposal|deck|card|id card/.test(cat);
    return getFileFormat(t) === f;
}

function matchesAudienceFilter(t, audienceVal) {
    if (!audienceVal) return true;
    const text = `${t.category || ''} ${t.subcategory || ''} ${t.title || ''} ${t.description || ''}`.toLowerCase();
    if (audienceVal === 'students') {
        return /resume|student|timetable|college|certificate|assignment|educational|tuition|club|exam|school/.test(text);
    }
    if (audienceVal === 'creators') {
        return /thumbnail|youtube|gaming|stream|livestream|banner|instagram|carousel|creator|photography|linkedin/.test(text);
    }
    if (audienceVal === 'business') {
        return /repair|salon|restaurant|menu|bakery|visiting card|business|shop|sale|offer|quotation|electrician|tailoring|tiffin|catalogue|proposal|advertisement/.test(text);
    }
    if (audienceVal === 'events') {
        return /birthday|wedding|gurpurab|diwali|festival|fest|invitation|greeting|exhibition|celebration|collage/.test(text);
    }
    return true;
}

function getEditableLayerHighlight(t) {
    if (!t?.canvasJSON?.objects || !Array.isArray(t.quickEditFields) || t.quickEditFields.length === 0) {
        return null;
    }
    const cw = Number(t.width || t.canvasJSON.width || 0);
    const ch = Number(t.height || t.canvasJSON.height || 0);
    if (!cw || !ch) return null;

    const preferred = t.quickEditFields.find((f) => f.type === 'text' && /headline|title|heading|name|shop/i.test(`${f.key} ${f.label}`))
        || t.quickEditFields.find((f) => f.type === 'image' && f.insertBox)
        || t.quickEditFields.find((f) => f.type === 'text' || f.type === 'textarea')
        || t.quickEditFields[0];
    if (!preferred) return null;

    let box = preferred.insertBox || null;
    if (!box && preferred.layerName) {
        const obj = t.canvasJSON.objects.find((o) => o.layerName === preferred.layerName);
        if (obj) {
            const ow = (obj.width || 240) * (obj.scaleX || 1);
            const oh = (obj.height || (obj.fontSize ? obj.fontSize * 1.45 : 64)) * (obj.scaleY || 1);
            box = { left: obj.left || 40, top: obj.top || 40, width: ow, height: oh };
        }
    }
    if (!box) return null;

    const leftPct = Math.max(3, Math.min(86, (box.left / cw) * 100));
    const topPct = Math.max(3, Math.min(86, (box.top / ch) * 100));
    const widthPct = Math.max(14, Math.min(94 - leftPct, (box.width / cw) * 100));
    const heightPct = Math.max(9, Math.min(94 - topPct, (box.height / ch) * 100));

    const shortLabel = preferred.type === 'image'
        ? 'Editable photo'
        : `Editable ${(preferred.label || 'headline').toLowerCase()}`;

    return { leftPct, topPct, widthPct, heightPct, label: shortLabel };
}

function escapeHtml(str = '') {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function getFileFormat(t) {
    if (t.fileFormat) return String(t.fileFormat).toUpperCase();
    const src = t.originalFileName || t.fileUrl || '';
    const match = src.match(/\.([a-z0-9]+)$/i);
    return match ? match[1].toUpperCase() : 'FILE';
}

function isTemplateEditable(t) {
    if (typeof t.isEditable === 'boolean' && t.isEditable) return true;
    return EDITABLE_FORMATS.has(getFileFormat(t));
}

function getBookmarks() {
    try {
        const parsed = JSON.parse(localStorage.getItem(BOOKMARKS_KEY) || '[]');
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function saveBookmarks(list) {
    localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(list));
}

function getSearchHistory() {
    try {
        const parsed = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function addSearchHistory(term) {
    const clean = (term || '').trim();
    if (!clean) return;
    const list = [clean, ...getSearchHistory().filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
}

function recordRecentlyViewed(t) {
    try {
        const prev = JSON.parse(localStorage.getItem(RECENTLY_VIEWED_KEY) || '[]');
        const next = [t, ...(Array.isArray(prev) ? prev.filter((x) => x._id !== t._id) : [])].slice(0, 8);
        localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(next));
    } catch {
        // ignore storage errors
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    const container = document.getElementById('templatesContainer');
    const titleEl = document.getElementById('exploreTitle');
    const countEl = document.getElementById('exploreCount');
    const sortSelect = document.getElementById('sortSelect');
    const subcategorySelect = document.getElementById('subcategorySelect');
    const orientationSelect = document.getElementById('orientationSelect');
    const formatSelect = document.getElementById('formatSelect');
    const audienceSelect = document.getElementById('audienceSelect');
    const editableToggle = document.getElementById('editableToggle');
    const bookmarksToggle = document.getElementById('bookmarksToggle');
    const savedCountBadge = document.getElementById('savedCountBadge');
    const clearFiltersBtn = document.getElementById('clearFiltersBtn');
    const activeFilterChips = document.getElementById('activeFilterChips');
    const shareFilterBtn = document.getElementById('shareFilterBtn');

    const exploreSearchInput = document.getElementById('exploreSearchInput');
    const exploreSearchBtn = document.getElementById('exploreSearchBtn');
    const exploreSearchClear = document.getElementById('exploreSearchClear');
    const searchSuggestionsPop = document.getElementById('searchSuggestionsPop');
    const navSearchInput = document.getElementById('navSearchInput');

    const viewGridBtn = document.getElementById('viewGridBtn');
    const viewMasonryBtn = document.getElementById('viewMasonryBtn');
    const viewListBtn = document.getElementById('viewListBtn');
    const sentinel = document.getElementById('infiniteScrollSentinel');

    // Quick Preview Modal elements
    const modalBackdrop = document.getElementById('quickPreviewModal');
    const modalClose = document.getElementById('quickModalClose');
    const modalPreview = document.getElementById('quickModalPreview');
    const modalCategory = document.getElementById('quickModalCategory');
    const modalTitle = document.getElementById('quickModalTitle');
    const modalDesc = document.getElementById('quickModalDesc');
    const modalCreator = document.getElementById('quickModalCreator');
    const modalFormat = document.getElementById('quickModalFormat');
    const modalStats = document.getElementById('quickModalStats');
    const modalDownload = document.getElementById('quickModalDownload');
    const modalDetailLink = document.getElementById('quickModalDetailLink');
    const modalFav = document.getElementById('quickModalFav');
    const modalEditLink = document.getElementById('quickModalEditLink');

    const urlParams = new URLSearchParams(window.location.search);
    const state = {
        category: urlParams.get('category') || 'All',
        subcategory: urlParams.get('subcategory') || '',
        color: urlParams.get('color') || '',
        orientation: urlParams.get('orientation') || '',
        format: urlParams.get('format') || '',
        audience: urlParams.get('audience') || '',
        editable: urlParams.get('editable') === 'true',
        savedOnly: urlParams.get('saved') === 'true',
        sort: urlParams.get('sort') || 'newest',
        search: urlParams.get('search') || '',
        view: urlParams.get('view') || 'grid',
    };

    let allFetchedTemplates = [];
    let filteredTemplates = [];
    let shownCount = 0;
    const PAGE_SIZE = 12;
    let activeModalTemplate = null;

    function updateSavedBadge() {
        if (savedCountBadge) savedCountBadge.textContent = String(getBookmarks().length);
    }

    function syncUrl() {
        const url = new URL(window.location.href);
        const setOrDel = (k, v, defaultVal = '') => {
            if (!v || v === defaultVal) url.searchParams.delete(k);
            else url.searchParams.set(k, v);
        };
        setOrDel('category', state.category, 'All');
        setOrDel('subcategory', state.subcategory);
        setOrDel('color', state.color);
        setOrDel('orientation', state.orientation);
        setOrDel('format', state.format);
        setOrDel('audience', state.audience);
        setOrDel('editable', state.editable ? 'true' : '');
        setOrDel('saved', state.savedOnly ? 'true' : '');
        setOrDel('sort', state.sort, 'newest');
        setOrDel('search', state.search);
        setOrDel('view', state.view, 'grid');
        window.history.replaceState({}, '', url);
    }

    function syncControlsFromState() {
        document.querySelectorAll('.cat-btn').forEach((btn) => {
            btn.classList.toggle('active', btn.getAttribute('data-cat') === state.category);
        });
        if (exploreSearchInput) exploreSearchInput.value = state.search;
        if (navSearchInput) navSearchInput.value = state.search;
        if (exploreSearchClear) exploreSearchClear.style.display = state.search ? 'inline-flex' : 'none';
        if (sortSelect) sortSelect.value = state.sort;
        if (subcategorySelect) subcategorySelect.value = state.subcategory;
        if (orientationSelect) orientationSelect.value = state.orientation;
        if (formatSelect) formatSelect.value = state.format;
        if (audienceSelect) audienceSelect.value = state.audience;

        document.querySelectorAll('.color-dot').forEach((dot) => {
            dot.classList.toggle('active', (dot.getAttribute('data-color') || '') === state.color);
        });

        if (editableToggle) {
            editableToggle.classList.toggle('active', state.editable);
            editableToggle.setAttribute('aria-pressed', String(state.editable));
        }
        if (bookmarksToggle) {
            bookmarksToggle.classList.toggle('active', state.savedOnly);
            bookmarksToggle.setAttribute('aria-pressed', String(state.savedOnly));
        }

        applyViewClass();
    }

    function applyViewClass() {
        container.classList.remove('view-grid', 'view-masonry', 'view-list');
        container.classList.add(`view-${state.view}`);
        if (viewGridBtn) viewGridBtn.classList.toggle('active', state.view === 'grid');
        if (viewMasonryBtn) viewMasonryBtn.classList.toggle('active', state.view === 'masonry');
        if (viewListBtn) viewListBtn.classList.toggle('active', state.view === 'list');
    }

    function populateSubcategories(templates) {
        if (!subcategorySelect) return;
        const current = state.subcategory;
        const styles = new Set();
        templates.forEach((t) => {
            if (t.subcategory) styles.add(t.subcategory);
            if (t.subject) styles.add(t.subject);
        });
        const sorted = Array.from(styles).sort();
        subcategorySelect.innerHTML = `<option value="">All Styles</option>` +
            sorted.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
        subcategorySelect.value = current;
    }

    function renderActiveChips() {
        if (!activeFilterChips) return;
        const chips = [];
        if (state.category !== 'All') chips.push({ key: 'category', label: `Category: ${state.category}` });
        if (state.subcategory) chips.push({ key: 'subcategory', label: `Style: ${state.subcategory}` });
        if (state.color) chips.push({ key: 'color', label: `Colour: ${state.color}` });
        if (state.orientation) chips.push({ key: 'orientation', label: `Orientation: ${state.orientation}` });
        if (state.format) chips.push({ key: 'format', label: `Format: ${state.format}` });
        if (state.audience) chips.push({ key: 'audience', label: `Audience: ${state.audience}` });
        if (state.editable) chips.push({ key: 'editable', label: 'Editable Only' });
        if (state.savedOnly) chips.push({ key: 'savedOnly', label: 'Saved Bookmarks' });
        if (state.search) chips.push({ key: 'search', label: `Search: "${state.search}"` });

        activeFilterChips.innerHTML = chips.map((c) => `
            <span class="filter-chip">
                ${escapeHtml(c.label)}
                <button type="button" data-clear-key="${c.key}" aria-label="Remove ${escapeHtml(c.label)}">&times;</button>
            </span>
        `).join('');

        if (clearFiltersBtn) clearFiltersBtn.style.display = chips.length > 0 ? 'inline-flex' : 'none';

        activeFilterChips.querySelectorAll('button[data-clear-key]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const key = btn.getAttribute('data-clear-key');
                if (key === 'category') state.category = 'All';
                else if (key === 'editable') state.editable = false;
                else if (key === 'savedOnly') state.savedOnly = false;
                else state[key] = '';
                syncControlsFromState();
                syncUrl();
                fetchAndRender();
            });
        });
    }

    function renderLayerHighlightHtml(highlight) {
        if (!highlight) return '';
        return `
            <div class="card-layer-focus" aria-hidden="true" style="left:${highlight.leftPct.toFixed(1)}%; top:${highlight.topPct.toFixed(1)}%; width:${highlight.widthPct.toFixed(1)}%; height:${highlight.heightPct.toFixed(1)}%;">
              <span class="layer-corner tl"></span>
              <span class="layer-corner tr"></span>
              <span class="layer-corner bl"></span>
              <span class="layer-corner br"></span>
              <span class="card-layer-label">${escapeHtml(highlight.label)}</span>
            </div>
        `;
    }

    function buildExploreCard(t, delay = 0) {
        const format = getFileFormat(t);
        const editable = isTemplateEditable(t);
        const dims = getTemplateDimensions(t);
        const layerHighlight = getEditableLayerHighlight(t);
        const bookmarks = getBookmarks();
        const isSaved = bookmarks.includes(t._id);
        const creatorName = t.uploadedBy?.name || 'Anonymous';
        const initials = creatorName.substring(0, 2).toUpperCase();
        const ratingHtml = t.averageRating
            ? `<span class="stat-item"><i class="ph-fill ph-star" style="color:var(--color-gold)"></i> ${t.averageRating.toFixed(1)}</span>`
            : `<span class="stat-item" style="font-size:0.72rem; color:var(--color-coral); font-weight:800;">NEW</span>`;

        const resolvedPreview = resolveAssetUrl(t.previewImage);
        const imgAttrs = dims.width && dims.height ? `width="${dims.width}" height="${dims.height}"` : '';
        const previewHtml = resolvedPreview
            ? `<img src="${escapeHtml(resolvedPreview)}" alt="${escapeHtml(t.title)}" ${imgAttrs} loading="lazy" decoding="async">`
            : `<div class="card-preview-placeholder">
                 <i class="ph-bold ph-file-text"></i>
                 <span>${escapeHtml(t.category || 'Template')} &bull; ${escapeHtml(format)}</span>
               </div>`;

        const useHref = t.canvasJSON
            ? `/editor.html?template=${t._id}&project=${generateProjectId()}`
            : `/detail.html?id=${t._id}#customize`;

        return `
            <article class="template-card fade-up" style="animation-delay:${delay}s" data-id="${t._id}">
              <div class="card-preview" style="aspect-ratio:${dims.aspectRatio};">
                <button type="button" class="card-fav-float ${isSaved ? 'saved' : ''}" data-action="fav" data-id="${t._id}" aria-label="${isSaved ? 'Remove bookmark' : 'Save bookmark'}" aria-pressed="${isSaved}">
                  <i class="${isSaved ? 'ph-fill' : 'ph-bold'} ph-bookmark-simple"></i>
                </button>
                <a href="/detail.html?id=${t._id}" class="card-preview-link" aria-label="${escapeHtml(t.title)} (${escapeHtml(dims.dimsLabel)})${layerHighlight ? ' — ' + escapeHtml(layerHighlight.label) : ''}">
                  ${previewHtml}
                  ${renderLayerHighlightHtml(layerHighlight)}
                </a>
                <div class="img-badge">${escapeHtml(t.category || 'Template')}</div>
              </div>
              <div class="card-meta">
                <div style="min-width:0; flex:1;">
                  <a href="/detail.html?id=${t._id}" class="card-title-text" style="display:block;">${escapeHtml(t.title)}</a>
                  <div class="card-dims-line">
                    <span>${escapeHtml(dims.dimsLabel)}</span>
                    <span aria-hidden="true">&bull;</span>
                    <span>${editable && t.canvasJSON ? 'Editable' : escapeHtml(format)}</span>
                  </div>
                  <div class="card-creator" style="margin-top:6px;">
                    <div class="creator-avatar">${escapeHtml(initials)}</div>
                    <span class="creator-name">${escapeHtml(creatorName)}</span>
                  </div>
                </div>
                <div class="card-stats">
                  ${ratingHtml}
                  <span class="stat-item">
                    <i class="ph-bold ph-cloud-arrow-down"></i>
                    ${t.downloads || 0}
                  </span>
                </div>
              </div>
              <div class="card-action-bar">
                <button type="button" class="card-mini-btn" data-action="preview" data-id="${t._id}">
                  <i class="ph-bold ph-eye"></i> Preview
                </button>
                ${editable
                    ? `<a href="${useHref}" class="card-mini-btn primary-gold"><i class="ph-bold ph-pencil-simple"></i> Use Template</a>`
                    : `<button type="button" class="card-mini-btn primary-gold" data-action="download" data-id="${t._id}"><i class="ph-bold ph-cloud-arrow-down"></i> Download</button>`
                }
              </div>
            </article>
        `;
    }

    function openQuickModal(t) {
        if (!modalBackdrop || !t) return;
        activeModalTemplate = t;
        recordRecentlyViewed(t);
        renderExploreRecentlyViewed();

        const format = getFileFormat(t);
        const editable = isTemplateEditable(t);
        const dims = getTemplateDimensions(t);
        const layerHighlight = getEditableLayerHighlight(t);
        const isSaved = getBookmarks().includes(t._id);

        const modalPreviewUrl = resolveAssetUrl(t.previewImage);
        modalPreview.style.aspectRatio = dims.aspectRatio;
        modalPreview.innerHTML = modalPreviewUrl
            ? `<div class="quick-modal-art-wrap"><img src="${escapeHtml(modalPreviewUrl)}" alt="${escapeHtml(t.title)}">${renderLayerHighlightHtml(layerHighlight)}</div>`
            : `<div class="card-preview-placeholder"><i class="ph-bold ph-file-text"></i><span>${escapeHtml(t.category || 'Template')}</span></div>`;

        modalCategory.textContent = t.category || 'Template';
        modalTitle.textContent = t.title || 'Untitled Template';
        modalDesc.textContent = t.description || 'No description provided.';
        modalCreator.innerHTML = `<i class="ph-bold ph-user"></i> ${escapeHtml(t.uploadedBy?.name || 'Anonymous')}`;
        modalFormat.innerHTML = `<i class="ph-bold ph-ruler"></i> ${escapeHtml(dims.dimsLabel)} &bull; ${escapeHtml(format)}${editable ? ' (Editable)' : ''}`;
        modalStats.innerHTML = `<i class="ph-bold ph-cloud-arrow-down"></i> ${t.downloads || 0} downloads`;
        modalDetailLink.href = `/detail.html?id=${t._id}`;

        modalFav.innerHTML = `<i class="${isSaved ? 'ph-fill' : 'ph-bold'} ph-bookmark-simple"></i> ${isSaved ? 'Saved' : 'Save'}`;
        if (modalEditLink) {
            if (editable) {
                modalEditLink.style.display = 'inline-flex';
                modalEditLink.href = t.canvasJSON
                    ? `/editor.html?template=${t._id}&project=${generateProjectId()}`
                    : `/detail.html?id=${t._id}#customize`;
                modalEditLink.innerHTML = `<i class="ph-bold ph-pencil-simple"></i> ${t.canvasJSON ? 'Use Template' : 'Edit'}`;
            } else {
                modalEditLink.style.display = 'none';
            }
        }

        modalBackdrop.classList.add('open');
        modalClose?.focus();
    }

    function closeQuickModal() {
        modalBackdrop?.classList.remove('open');
        activeModalTemplate = null;
    }

    function toggleBookmark(id) {
        const list = getBookmarks();
        const idx = list.indexOf(id);
        let saved;
        if (idx >= 0) {
            list.splice(idx, 1);
            saved = false;
        } else {
            list.unshift(id);
            saved = true;
        }
        saveBookmarks(list);
        updateSavedBadge();
        window.showToast?.(saved ? 'Saved to bookmarks' : 'Removed from bookmarks', 'success');

        document.querySelectorAll(`.card-fav-float[data-id="${id}"]`).forEach((btn) => {
            btn.classList.toggle('saved', saved);
            btn.setAttribute('aria-pressed', String(saved));
            btn.innerHTML = `<i class="${saved ? 'ph-fill' : 'ph-bold'} ph-bookmark-simple"></i>`;
        });

        if (activeModalTemplate && activeModalTemplate._id === id && modalFav) {
            modalFav.innerHTML = `<i class="${saved ? 'ph-fill' : 'ph-bold'} ph-bookmark-simple"></i> ${saved ? 'Saved' : 'Save'}`;
        }

        if (state.savedOnly) applyClientFiltersAndRender();
    }

    function renderBatch() {
        const batch = filteredTemplates.slice(shownCount, shownCount + PAGE_SIZE);
        batch.forEach((t, idx) => {
            const wrapper = document.createElement('div');
            wrapper.innerHTML = buildExploreCard(t, Math.min(idx * 0.03, 0.24)).trim();
            container.appendChild(wrapper.firstChild);
        });
        shownCount += batch.length;
    }

    function applyClientFiltersAndRender() {
        const bookmarks = getBookmarks();

        filteredTemplates = allFetchedTemplates.filter((t) => {
            if (state.subcategory) {
                const sub = (t.subcategory || t.subject || '').toLowerCase();
                if (sub !== state.subcategory.toLowerCase()) return false;
            }
            if (state.color) {
                const c = (t.color || '').toLowerCase();
                const text = `${t.title || ''} ${t.description || ''}`.toLowerCase();
                if (c !== state.color && !text.includes(state.color)) return false;
            }
            if (state.orientation) {
                if (getTemplateDimensions(t).orientation !== state.orientation) return false;
            }
            if (state.format) {
                if (!matchesFormatFilter(t, state.format)) return false;
            }
            if (state.audience) {
                if (!matchesAudienceFilter(t, state.audience)) return false;
            }
            if (state.editable && !isTemplateEditable(t)) return false;
            if (state.savedOnly && !bookmarks.includes(t._id)) return false;
            return true;
        });

        if (titleEl) {
            if (state.savedOnly) titleEl.textContent = 'Saved Bookmarks';
            else titleEl.textContent = state.category === 'All' ? 'All Templates' : state.category;
        }
        if (countEl) {
            countEl.textContent = `${filteredTemplates.length} template${filteredTemplates.length !== 1 ? 's' : ''} found`;
        }

        renderActiveChips();
        container.innerHTML = '';
        shownCount = 0;

        if (filteredTemplates.length === 0) {
            container.style.display = 'block';
            container.innerHTML = `
                <div style="text-align:center; padding:64px 24px; background:var(--bg-surface); border:var(--stroke-md); border-radius:var(--radius-xl); box-shadow:var(--shadow-offset-sm);">
                    <i class="ph-bold ph-magnifying-glass" style="font-size:3rem; color:var(--color-violet); display:block; margin-bottom:14px;"></i>
                    <h3 style="font-family:var(--font-display); font-size:1.25rem; font-weight:800; margin-bottom:8px;">No matching templates</h3>
                    <p style="color:var(--text-secondary); font-size:0.92rem; margin-bottom:20px;">Try adjusting your filters or clearing your search query.</p>
                    <button type="button" id="emptyResetBtn" class="btn-primary btn-bouncy"><i class="ph-bold ph-arrow-counter-clockwise"></i> Clear All Filters</button>
                </div>
            `;
            document.getElementById('emptyResetBtn')?.addEventListener('click', clearAllFilters);
            return;
        }

        container.style.display = '';
        applyViewClass();
        renderBatch();
        renderRelatedSection();
    }

    async function fetchAndRender() {
        container.style.display = '';
        container.innerHTML = `
            <div class="skeleton" style="aspect-ratio:4/3; border-radius:16px;"></div>
            <div class="skeleton" style="aspect-ratio:4/3; border-radius:16px;"></div>
            <div class="skeleton" style="aspect-ratio:4/3; border-radius:16px;"></div>
            <div class="skeleton" style="aspect-ratio:4/3; border-radius:16px;"></div>
        `;

        try {
            const params = {};
            if (state.category && state.category !== 'All') params.category = state.category;
            if (state.sort) params.sort = state.sort;
            if (state.search) params.search = state.search;
            if (state.subcategory) params.subcategory = state.subcategory;
            if (state.color) params.color = state.color;
            if (state.orientation) params.orientation = state.orientation;
            if (state.format) params.format = state.format;
            if (state.editable) params.editable = 'true';

            const rawStarters = getStarterTemplates().filter((st) => {
                if (state.category && state.category !== 'All' && st.category !== state.category) return false;
                if (state.search) {
                    const q = state.search.toLowerCase();
                    if (!`${st.title} ${st.description} ${st.category}`.toLowerCase().includes(q)) return false;
                }
                return true;
            });
            const matchingStarters = await Promise.all(rawStarters.slice(0, 24).map(async (st) => ({
                ...st,
                previewImage: st._cachedPreview || (st._cachedPreview = await generateStarterPreview(st)),
            })));

            let remoteTemplates = [];
            try {
                remoteTemplates = await api.getTemplates(params);
            } catch (apiErr) {
                console.warn('Remote API unavailable, showing local starter templates:', apiErr);
            }

            allFetchedTemplates = [...matchingStarters, ...remoteTemplates];
            populateSubcategories(allFetchedTemplates);
            applyClientFiltersAndRender();
        } catch (error) {
            console.error('Failed to load templates:', error);
            container.style.display = 'block';
            container.innerHTML = `
                <div style="text-align:center; padding:64px 24px; background:var(--bg-surface); border:var(--stroke-md); border-radius:var(--radius-xl); box-shadow:var(--shadow-offset-sm);">
                    <i class="ph-bold ph-warning-circle" style="font-size:3rem; color:var(--color-coral); display:block; margin-bottom:14px;"></i>
                    <h3 style="font-family:var(--font-display); font-size:1.2rem; font-weight:800;">Failed to load templates</h3>
                    <p style="color:var(--text-secondary); font-size:0.9rem; margin-top:8px;">Please check your connection and try again.</p>
                </div>
            `;
        }
    }

    function clearAllFilters() {
        state.category = 'All';
        state.subcategory = '';
        state.color = '';
        state.orientation = '';
        state.format = '';
        state.audience = '';
        state.editable = false;
        state.savedOnly = false;
        state.search = '';
        state.sort = 'newest';
        syncControlsFromState();
        syncUrl();
        fetchAndRender();
    }

    function renderExploreRecentlyViewed() {
        const section = document.getElementById('exploreRecentlyViewedSection');
        const grid = document.getElementById('exploreRecentlyViewedGrid');
        if (!section || !grid) return;
        let viewed = [];
        try {
            viewed = JSON.parse(localStorage.getItem(RECENTLY_VIEWED_KEY) || '[]');
        } catch {
            viewed = [];
        }
        if (!Array.isArray(viewed) || viewed.length === 0) {
            section.style.display = 'none';
            return;
        }
        section.style.display = '';
        grid.innerHTML = viewed.slice(0, 4).map((t, i) => window.createTemplateCard(t, i * 0.04)).join('');
    }

    function renderRelatedSection() {
        const section = document.getElementById('exploreRelatedSection');
        const grid = document.getElementById('exploreRelatedGrid');
        if (!section || !grid) return;

        const shownIds = new Set(filteredTemplates.slice(0, 4).map((t) => t._id));
        const related = allFetchedTemplates.filter((t) => !shownIds.has(t._id)).slice(0, 4);
        if (related.length === 0) {
            section.style.display = 'none';
            return;
        }
        section.style.display = '';
        grid.innerHTML = related.map((t, i) => window.createTemplateCard(t, i * 0.04)).join('');
    }

    function renderSuggestionsPopover(query = '') {
        if (!searchSuggestionsPop) return;
        const q = query.trim().toLowerCase();
        const history = getSearchHistory();

        const matchedTemplates = allFetchedTemplates
            .filter((t) => !q || `${t.title} ${t.category}`.toLowerCase().includes(q))
            .slice(0, 5);

        let html = '';
        if (history.length > 0 && !q) {
            html += `<div class="suggestion-group-label"><span>Recent Searches</span><button type="button" id="clearSearchHistBtn" style="background:none;border:none;cursor:pointer;color:var(--color-violet);font-weight:700;font-size:0.72rem;">Clear</button></div>`;
            html += `<div class="history-chip-row">${history.map((h) => `<button type="button" class="history-chip" data-suggest="${escapeHtml(h)}"><i class="ph ph-clock-counter-clockwise"></i> ${escapeHtml(h)}</button>`).join('')}</div>`;
        }

        if (matchedTemplates.length > 0) {
            html += `<div class="suggestion-group-label"><span>${q ? 'Matching Templates' : 'Popular Suggestions'}</span></div>`;
            html += matchedTemplates.map((t) => `
                <button type="button" class="suggestion-item" data-suggest="${escapeHtml(t.title)}">
                    <span><i class="ph-bold ph-magnifying-glass" style="color:var(--color-violet); margin-right:6px;"></i> ${escapeHtml(t.title)}</span>
                    <span style="font-size:0.75rem; color:var(--text-muted);">${escapeHtml(t.category || '')}</span>
                </button>
            `).join('');
        }

        if (!html) {
            searchSuggestionsPop.classList.remove('open');
            return;
        }

        searchSuggestionsPop.innerHTML = html;
        searchSuggestionsPop.classList.add('open');

        searchSuggestionsPop.querySelectorAll('[data-suggest]').forEach((el) => {
            el.addEventListener('click', () => {
                const term = el.getAttribute('data-suggest');
                state.search = term;
                addSearchHistory(term);
                syncControlsFromState();
                syncUrl();
                searchSuggestionsPop.classList.remove('open');
                fetchAndRender();
            });
        });

        document.getElementById('clearSearchHistBtn')?.addEventListener('click', (e) => {
            e.stopPropagation();
            localStorage.removeItem(HISTORY_KEY);
            renderSuggestionsPopover(exploreSearchInput?.value || '');
        });
    }

    // Event Bindings
    document.querySelectorAll('.cat-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            state.category = btn.getAttribute('data-cat') || 'All';
            syncControlsFromState();
            syncUrl();
            fetchAndRender();
        });
    });

    const executeSearch = (val) => {
        state.search = (val || '').trim();
        if (state.search) addSearchHistory(state.search);
        syncControlsFromState();
        syncUrl();
        searchSuggestionsPop?.classList.remove('open');
        fetchAndRender();
    };

    exploreSearchInput?.addEventListener('focus', () => renderSuggestionsPopover(exploreSearchInput.value));
    exploreSearchInput?.addEventListener('input', () => {
        if (exploreSearchClear) exploreSearchClear.style.display = exploreSearchInput.value ? 'inline-flex' : 'none';
        renderSuggestionsPopover(exploreSearchInput.value);
    });
    exploreSearchInput?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') executeSearch(exploreSearchInput.value);
        if (e.key === 'Escape') searchSuggestionsPop?.classList.remove('open');
    });
    exploreSearchBtn?.addEventListener('click', () => executeSearch(exploreSearchInput?.value));
    exploreSearchClear?.addEventListener('click', () => executeSearch(''));
    navSearchInput?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') executeSearch(navSearchInput.value);
    });

    document.addEventListener('click', (e) => {
        if (!e.target.closest('#exploreSearchWrap')) {
            searchSuggestionsPop?.classList.remove('open');
        }
    });

    subcategorySelect?.addEventListener('change', () => {
        state.subcategory = subcategorySelect.value;
        syncUrl();
        applyClientFiltersAndRender();
    });

    document.querySelectorAll('.color-dot').forEach((dot) => {
        dot.addEventListener('click', () => {
            state.color = dot.getAttribute('data-color') || '';
            syncControlsFromState();
            syncUrl();
            applyClientFiltersAndRender();
        });
    });

    orientationSelect?.addEventListener('change', () => {
        state.orientation = orientationSelect.value;
        syncUrl();
        applyClientFiltersAndRender();
    });

    formatSelect?.addEventListener('change', () => {
        state.format = formatSelect.value;
        syncUrl();
        applyClientFiltersAndRender();
    });

    audienceSelect?.addEventListener('change', () => {
        state.audience = audienceSelect.value;
        syncUrl();
        applyClientFiltersAndRender();
    });

    editableToggle?.addEventListener('click', () => {
        state.editable = !state.editable;
        syncControlsFromState();
        syncUrl();
        applyClientFiltersAndRender();
    });

    bookmarksToggle?.addEventListener('click', () => {
        state.savedOnly = !state.savedOnly;
        syncControlsFromState();
        syncUrl();
        applyClientFiltersAndRender();
    });

    sortSelect?.addEventListener('change', () => {
        state.sort = sortSelect.value;
        syncUrl();
        fetchAndRender();
    });

    [
        [viewGridBtn, 'grid'],
        [viewMasonryBtn, 'masonry'],
        [viewListBtn, 'list'],
    ].forEach(([btn, mode]) => {
        btn?.addEventListener('click', () => {
            state.view = mode;
            syncControlsFromState();
            syncUrl();
        });
    });

    clearFiltersBtn?.addEventListener('click', clearAllFilters);

    shareFilterBtn?.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(window.location.href);
            window.showToast?.('Filtered link copied to clipboard!', 'success');
        } catch {
            window.showToast?.('Copy the URL from your browser address bar', 'success');
        }
    });

    // Card delegated actions (Favourite, Quick Preview, Download)
    container.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-action]');
        if (!btn) return;
        const action = btn.getAttribute('data-action');
        const id = btn.getAttribute('data-id');
        const template = allFetchedTemplates.find((t) => t._id === id);

        if (action === 'fav') {
            e.preventDefault();
            e.stopPropagation();
            toggleBookmark(id);
        } else if (action === 'preview' && template) {
            openQuickModal(template);
        } else if (action === 'download') {
            if (template && (template.isStarter || String(id).startsWith('tpl-'))) {
                const pngUrl = template.previewImage || await generateStarterPreview(template);
                const a = document.createElement('a');
                a.href = pngUrl;
                a.download = `${(template.title || 'template').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
                document.body.appendChild(a);
                a.click();
                a.remove();
            } else {
                api.downloadTemplate(id);
            }
        }
    });

    modalClose?.addEventListener('click', closeQuickModal);
    modalBackdrop?.addEventListener('click', (e) => {
        if (e.target === modalBackdrop) closeQuickModal();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modalBackdrop?.classList.contains('open')) closeQuickModal();
    });
    modalDownload?.addEventListener('click', async () => {
        if (!activeModalTemplate) return;
        if (activeModalTemplate.isStarter || String(activeModalTemplate._id).startsWith('tpl-')) {
            const pngUrl = activeModalTemplate.previewImage || await generateStarterPreview(activeModalTemplate);
            const a = document.createElement('a');
            a.href = pngUrl;
            a.download = `${(activeModalTemplate.title || 'template').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
            document.body.appendChild(a);
            a.click();
            a.remove();
        } else {
            api.downloadTemplate(activeModalTemplate._id);
        }
    });
    modalFav?.addEventListener('click', () => {
        if (activeModalTemplate) toggleBookmark(activeModalTemplate._id);
    });

    // Infinite scroll via IntersectionObserver
    if (sentinel && 'IntersectionObserver' in window) {
        const observer = new IntersectionObserver((entries) => {
            if (entries[0].isIntersecting && shownCount < filteredTemplates.length) {
                renderBatch();
            }
        }, { rootMargin: '200px' });
        observer.observe(sentinel);
    }

    // Preserve scroll position for browser Back navigation
    const saveExploreScroll = () => {
        try {
            sessionStorage.setItem(EXPLORE_SCROLL_KEY, JSON.stringify({
                search: window.location.search,
                y: window.scrollY || window.pageYOffset || 0
            }));
        } catch {}
    };
    window.addEventListener('pagehide', saveExploreScroll);
    document.addEventListener('click', (e) => {
        const link = e.target.closest('a[href]');
        if (link && !link.getAttribute('href').startsWith('#')) {
            saveExploreScroll();
        }
    });

    // Initial boot
    updateSavedBadge();
    syncControlsFromState();
    renderExploreRecentlyViewed();
    await fetchAndRender();

    // Restore scroll position when returning via browser Back
    try {
        const rawScroll = sessionStorage.getItem(EXPLORE_SCROLL_KEY);
        if (rawScroll) {
            const parsed = JSON.parse(rawScroll);
            if (parsed && parsed.search === window.location.search && typeof parsed.y === 'number' && parsed.y > 0) {
                const needed = Math.ceil((parsed.y + 900) / 360) * 4;
                while (shownCount < Math.min(filteredTemplates.length, needed)) {
                    renderBatch();
                }
                requestAnimationFrame(() => window.scrollTo(0, parsed.y));
            }
        }
    } catch {}
});
