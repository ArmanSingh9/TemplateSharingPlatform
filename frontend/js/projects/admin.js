import api from '../shared/api.js';
import { resolveAssetUrl } from '../shared/config.js';
import {
    getCurrentOwnerKey, listDrafts, getDraftById, saveDraftSafe,
    trashDraft, deleteDraftPermanently,
} from '../editor/storage/idbStorage.js';
import { generateProjectId } from '../editor/storage/storage.js';
import { syncLocalDraftToCloud, isSignedIn } from '../editor/storage/cloudSync.js';

function formatRelativeTime(iso) {
    if (!iso) return 'Just now';
    const diffSec = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
    if (diffSec < 60) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

async function initLocalDraftsPanel() {
    const container = document.getElementById('localDraftsContainer');
    const ownerBadge = document.getElementById('draftOwnerBadge');
    const activeTab = document.getElementById('draftsActiveTab');
    const trashTab = document.getElementById('draftsTrashTab');
    if (!container) return;

    const ownerKey = getCurrentOwnerKey();
    if (ownerBadge) {
        ownerBadge.textContent = ownerKey === 'guest' ? 'Guest Workspace' : 'Account Drafts';
    }

    let showingTrash = false;

    const renderDrafts = async () => {
        try {
            const localDrafts = await listDrafts({ includeTrashed: showingTrash, ownerKey });
            const guestDrafts = ownerKey !== 'guest' ? await listDrafts({ includeTrashed: showingTrash, ownerKey: 'guest' }) : [];
            let cloudDesigns = [];
            if (isSignedIn()) {
                try {
                    cloudDesigns = await api.getDesigns(showingTrash);
                } catch {
                    // Offline or remote unavailable — keep local drafts
                }
            }

            const localByCloudId = new Map(localDrafts.filter((d) => d.cloudId).map((d) => [d.cloudId, d]));
            const cloudOnly = cloudDesigns
                .filter((cd) => !localByCloudId.has(cd._id))
                .map((cd) => ({
                    id: `cloud-${cd._id}`,
                    cloudId: cd._id,
                    title: cd.title,
                    width: cd.width,
                    height: cd.height,
                    thumb: cd.thumb,
                    pages: Array(cd.pagesCount || 1).fill(null),
                    updatedAt: cd.updatedAt,
                    isCloudOnly: true,
                }));

            const combined = [...localDrafts, ...cloudOnly, ...guestDrafts].sort(
                (a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()
            );
            const latestBanner = document.getElementById('latestDesignBanner');
            if (latestBanner) {
                if (!showingTrash && combined.length > 0) {
                    const latest = combined[0];
                    const latestHref = latest.isCloudOnly
                        ? `/editor.html?cloudId=${encodeURIComponent(latest.cloudId)}`
                        : `/editor.html?project=${encodeURIComponent(latest.id)}${latest.cloudId ? `&cloudId=${encodeURIComponent(latest.cloudId)}` : ''}`;
                    const latestThumb = latest.thumb
                        ? `<img src="${latest.thumb}" alt="${latest.title || 'Latest design'}">`
                        : `<i class="ph-bold ph-paint-brush"></i>`;
                    latestBanner.innerHTML = `
                        <div class="latest-project-hero">
                            <div class="latest-project-thumb">${latestThumb}</div>
                            <div class="latest-project-info">
                                <span class="latest-project-tag">Latest Design</span>
                                <h2 class="latest-project-title">${latest.title || 'Untitled Design'}</h2>
                                <p class="latest-project-meta">${latest.width || 1200} &times; ${latest.height || 800} px &bull; Edited ${formatRelativeTime(latest.updatedAt)}</p>
                            </div>
                            <a href="${latestHref}" class="btn-gold-primary btn-bouncy latest-resume-btn">
                                <i class="ph-bold ph-play"></i> Resume
                            </a>
                        </div>
                    `;
                } else {
                    latestBanner.innerHTML = '';
                }
            }
            if (combined.length === 0) {
                container.innerHTML = `
                    <div style="text-align:center; padding:36px 16px;">
                        <p style="color:var(--text-muted); font-size:0.9rem; margin-bottom:14px;">
                            ${showingTrash ? 'Trash is empty.' : 'No saved design drafts yet.'}
                        </p>
                        ${!showingTrash ? `<a href="/editor.html" class="btn-outline btn-bouncy"><i class="ph-bold ph-paint-brush"></i> Create Your First Design</a>` : ''}
                    </div>
                `;
                return;
            }

            container.innerHTML = combined.map((d) => {
                const thumb = d.thumb
                    ? `<img src="${d.thumb}" alt="${d.title}">`
                    : `<i class="ph-bold ph-paint-brush" style="color:var(--color-violet);"></i>`;
                const pagesCount = Array.isArray(d.pages) ? d.pages.length : 1;
                const openHref = d.isCloudOnly
                    ? `/editor.html?cloudId=${encodeURIComponent(d.cloudId)}`
                    : `/editor.html?project=${encodeURIComponent(d.id)}${d.cloudId ? `&cloudId=${encodeURIComponent(d.cloudId)}` : ''}`;
                const syncBadge = d.cloudId ? 'Cloud Synced' : (d.ownerKey === 'guest' ? 'Guest Draft' : 'Local Draft');

                return `
                    <div class="my-template-row" data-draft-id="${d.id}">
                        <div class="tmpl-thumb">${thumb}</div>
                        <div class="tmpl-info">
                            <div class="tmpl-title">${d.title || 'Untitled Design'}</div>
                            <div class="tmpl-meta">${syncBadge} &bull; ${pagesCount} page${pagesCount !== 1 ? 's' : ''} &bull; ${d.width}&times;${d.height} px &bull; Edited ${formatRelativeTime(d.updatedAt)}</div>
                        </div>
                        ${!showingTrash ? `
                            <a href="${openHref}" class="btn-outline" style="padding:6px 12px; font-size:0.78rem;">Open</a>
                            ${!d.cloudId && isSignedIn() ? `<button type="button" class="btn-primary" style="padding:6px 12px; font-size:0.78rem;" data-d-act="cloud" data-id="${d.id}">Save to my account</button>` : ''}
                            ${!d.isCloudOnly ? `
                                <button type="button" class="delete-btn" style="color:var(--text-primary);" data-d-act="rename" data-id="${d.id}" title="Rename"><i class="ph-bold ph-pencil-simple"></i></button>
                                <button type="button" class="delete-btn" style="color:var(--color-violet);" data-d-act="dup" data-id="${d.id}" title="Duplicate"><i class="ph-bold ph-copy"></i></button>
                            ` : ''}
                            <button type="button" class="delete-btn" data-d-act="trash" data-id="${d.id}" data-cloud-id="${d.cloudId || ''}" title="Move to Trash"><i class="ph-bold ph-trash"></i></button>
                        ` : `
                            <button type="button" class="btn-outline" style="padding:6px 12px; font-size:0.78rem;" data-d-act="restore" data-id="${d.id}" data-cloud-id="${d.cloudId || ''}">Restore</button>
                            <button type="button" class="delete-btn" data-d-act="purge" data-id="${d.id}" data-cloud-id="${d.cloudId || ''}" title="Delete Forever"><i class="ph-bold ph-x"></i></button>
                        `}
                    </div>
                `;
            }).join('');

            container.querySelectorAll('[data-d-act]').forEach((btn) => {
                btn.addEventListener('click', async () => {
                    const act = btn.getAttribute('data-d-act');
                    const id = btn.getAttribute('data-id');
                    const cloudId = btn.getAttribute('data-cloud-id');
                    if (act === 'cloud') {
                        const existing = await getDraftById(id);
                        if (!existing) return;
                        btn.disabled = true;
                        btn.textContent = 'Uploading...';
                        try {
                            await syncLocalDraftToCloud(existing);
                            window.showToast?.('Saved to your account!', 'success');
                            renderDrafts();
                        } catch (err) {
                            window.showToast?.(err.message || 'Cloud sync failed — local draft kept', 'error');
                            btn.disabled = false;
                            btn.textContent = 'Save to my account';
                        }
                    } else if (act === 'rename') {
                        const existing = await getDraftById(id);
                        const nextName = prompt('Rename design:', existing?.title || 'Untitled Design');
                        if (nextName && nextName.trim()) {
                            await saveDraftSafe({ ...existing, title: nextName.trim() }, { forceOverwrite: true });
                            if (existing.cloudId && isSignedIn()) {
                                api.updateDesign(existing.cloudId, { title: nextName.trim(), forceOverwrite: true }).catch(() => {});
                            }
                            window.showToast?.('Design renamed', 'success');
                            renderDrafts();
                        }
                    } else if (act === 'dup') {
                        const existing = await getDraftById(id);
                        if (existing) {
                            await saveDraftSafe({
                                ...JSON.parse(JSON.stringify(existing)),
                                id: generateProjectId(),
                                cloudId: null,
                                title: `${existing.title} (Copy)`,
                                revision: 0,
                            }, { forceOverwrite: true });
                            window.showToast?.('Design duplicated', 'success');
                            renderDrafts();
                        }
                    } else if (act === 'trash') {
                        if (!id.startsWith('cloud-')) await trashDraft(id, false);
                        if (cloudId && isSignedIn()) await api.trashDesign(cloudId, false).catch(() => {});
                        window.showToast?.('Moved to Trash', 'success');
                        renderDrafts();
                    } else if (act === 'restore') {
                        if (!id.startsWith('cloud-')) await trashDraft(id, true);
                        if (cloudId && isSignedIn()) await api.trashDesign(cloudId, true).catch(() => {});
                        window.showToast?.('Restored from Trash', 'success');
                        renderDrafts();
                    } else if (act === 'purge') {
                        if (confirm('Delete this draft permanently?')) {
                            if (!id.startsWith('cloud-')) await deleteDraftPermanently(id);
                            if (cloudId && isSignedIn()) await api.deleteDesignPermanently(cloudId).catch(() => {});
                            window.showToast?.('Deleted permanently', 'success');
                            renderDrafts();
                        }
                    }
                });
            });
        } catch (err) {
            container.innerHTML = `<p style="color:var(--text-muted); padding:16px;">Local drafts unavailable: ${err.message}</p>`;
        }
    };

    activeTab?.addEventListener('click', () => {
        showingTrash = false;
        activeTab.classList.add('active');
        trashTab?.classList.remove('active');
        renderDrafts();
    });
    trashTab?.addEventListener('click', () => {
        showingTrash = true;
        trashTab.classList.add('active');
        activeTab?.classList.remove('active');
        renderDrafts();
    });

    await renderDrafts();
}

document.addEventListener('DOMContentLoaded', async () => {
    initLocalDraftsPanel();

    let user = null;
    try { user = JSON.parse(localStorage.getItem('user')); } catch(e) {}
    const token = localStorage.getItem('token');

    const authGate = document.getElementById('authGate');
    const dashContent = document.getElementById('dashboardContent');

    if (!user || !token) {
        if (authGate) authGate.style.display = 'block';
        return;
    }

    if (dashContent) dashContent.style.display = 'block';

    // Populate user info
    const nameEl = document.getElementById('userName');
    const emailEl = document.getElementById('userEmail');
    const avatarEl = document.getElementById('userAvatar');
    if (nameEl) nameEl.textContent = user.name || 'User';
    if (emailEl) emailEl.textContent = user.email || '';
    if (avatarEl) avatarEl.textContent = (user.name || 'U').substring(0, 2).toUpperCase();

    // Load my templates
    try {
        const templates = await api.getMyTemplates();

        const statTemplates = document.getElementById('statTemplates');
        const statDownloads = document.getElementById('statDownloads');
        const statRating = document.getElementById('statRating');

        const totalDownloads = templates.reduce((sum, t) => sum + (t.downloads || 0), 0);
        const ratings = templates.filter(t => t.averageRating > 0);
        const avgRating = ratings.length > 0
            ? (ratings.reduce((sum, t) => sum + t.averageRating, 0) / ratings.length).toFixed(1)
            : '—';

        if (statTemplates) statTemplates.textContent = templates.length;
        if (statDownloads) statDownloads.textContent = totalDownloads.toLocaleString();
        if (statRating) statRating.innerHTML = ratings.length > 0
            ? `<span style="color:var(--brand-yellow)">${avgRating}</span>`
            : '—';

        // Render template list
        const container = document.getElementById('myTemplatesContainer');
        if (!container) return;

        if (templates.length === 0) {
            container.innerHTML = `
                <div style="text-align:center; padding: 48px 24px;">
                    <i class="ph ph-cloud-arrow-up" style="font-size:3rem; color:var(--brand-gray-300); display:block; margin-bottom:12px;"></i>
                    <h3 style="font-size:1rem; font-weight:700; color:var(--brand-gray-700); margin-bottom:8px;">No templates yet</h3>
                    <p style="color:var(--brand-gray-500); font-size:0.875rem; margin-bottom:20px;">Share your first template with the community!</p>
                    <a href="/upload.html" class="btn-primary" style="font-size:0.85rem; padding:10px 24px;">Upload Template</a>
                </div>
            `;
            return;
        }

        const catBgMap = {
            'presentations': 'bg-pres', 'documents': 'bg-docs',
            'spreadsheets': 'bg-spread', 'code': 'bg-code', 'design': 'bg-design'
        };

        container.innerHTML = templates.map(t => {
            const cat = (t.category || '').toLowerCase();
            const bgClass = catBgMap[cat] || 'bg-other';
            const resolvedThumb = resolveAssetUrl(t.previewImage);
            const thumb = resolvedThumb
                ? `<img src="${resolvedThumb}" alt="${t.title}">`
                : `<div class="${bgClass}" style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;border-radius:8px;"><i class="ph-bold ph-file-text" style="color:rgba(255,255,255,0.8);font-size:1.2rem;"></i></div>`;

            return `
                <div class="my-template-row">
                    <div class="tmpl-thumb">${thumb}</div>
                    <div class="tmpl-info">
                        <div class="tmpl-title">${t.title}</div>
                        <div class="tmpl-meta">${t.category} &bull; Uploaded ${new Date(t.createdAt).toLocaleDateString('en-US', {month:'short', day:'numeric', year:'numeric'})}</div>
                    </div>
                    <div class="tmpl-stat"><i class="ph-bold ph-cloud-arrow-down"></i> ${t.downloads || 0}</div>
                    <div class="tmpl-stat" style="color:var(--brand-yellow)"><i class="ph-fill ph-star"></i> ${t.averageRating ? t.averageRating.toFixed(1) : '—'}</div>
                    <a href="/detail.html?id=${t._id}" class="delete-btn" style="color:var(--brand-purple); border-color:rgba(139,92,246,0.3);" title="View">
                        <i class="ph-bold ph-arrow-square-out"></i>
                    </a>
                    <button class="delete-btn" onclick="deleteTemplate('${t._id}', this)" title="Delete">
                        <i class="ph-bold ph-trash"></i>
                    </button>
                </div>
            `;
        }).join('');

    } catch (err) {
        console.error('Admin error:', err);
        const container = document.getElementById('myTemplatesContainer');
        if (container) container.innerHTML = `<p style="color:var(--brand-pink); font-weight:600; padding:20px;">Failed to load templates. Make sure the backend is running.</p>`;
    }
});

window.deleteTemplate = async (id, btn) => {
    if (!confirm('Are you sure you want to delete this template? This cannot be undone.')) return;
    try {
        btn.disabled = true;
        btn.innerHTML = '<div style="width:14px;height:14px;border:2px solid rgba(236,72,153,0.3);border-top-color:var(--brand-pink);border-radius:50%;animation:spin 0.7s linear infinite;"></div>';
        await api.deleteTemplate(id);
        btn.closest('.my-template-row').remove();
        window.showToast('Template deleted', 'success');
    } catch(err) {
        window.showToast(err.message || 'Delete failed', 'error');
        btn.disabled = false;
        btn.innerHTML = '<i class="ph-bold ph-trash"></i>';
    }
};
