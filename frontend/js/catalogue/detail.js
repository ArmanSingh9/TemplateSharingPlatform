import api from '../shared/api.js';
import { resolveAssetUrl } from '../shared/config.js';
import {
    getStarterTemplateById,
    generateStarterPreview,
    applyQuickEditsToCanvasJSON,
    renderCanvasJSONToDataUrl,
} from '../templates/starterTemplates.js';
import { generateProjectId, saveProjectPayload } from '../editor/storage/storage.js';
import { loadFont } from '../editor/tools/fonts.js';

document.addEventListener('DOMContentLoaded', async () => {
    const container = document.getElementById('detailContainer');
    const breadcrumb = document.getElementById('breadcrumbTitle');
    const urlParams = new URLSearchParams(window.location.search);
    const templateId = urlParams.get('id');

    if (!templateId) {
        container.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:80px;">
            <h2 style="font-size:1.5rem; font-weight:800;">Template not found</h2>
            <a href="/explore.html" style="color:var(--brand-purple); font-weight:600; margin-top:12px; display:inline-block;">← Back to Explore</a>
        </div>`;
        return;
    }

    try {
        const starter = getStarterTemplateById(templateId);
        let template;
        if (starter) {
            template = { ...starter, previewImage: await generateStarterPreview(starter) };
        } else {
            template = await api.getTemplateById(templateId);
        }

        document.title = `${template.title} | TemplateHub`;
        if (breadcrumb) breadcrumb.textContent = template.title;

        // Record in localStorage for Recently Viewed Designs on homepage
        try {
            const key = 'recentlyViewedTemplates';
            const existing = JSON.parse(localStorage.getItem(key) || '[]');
            const summary = {
                _id: template._id,
                title: template.title,
                category: template.category,
                previewImage: template.previewImage,
                downloads: template.downloads || 0,
                averageRating: template.averageRating || 0,
                uploadedBy: template.uploadedBy ? { name: template.uploadedBy.name } : undefined
            };
            const updated = [summary, ...existing.filter(item => item._id !== template._id)].slice(0, 8);
            localStorage.setItem(key, JSON.stringify(updated));
        } catch (e) { /* ignore storage errors */ }

        const catBgMap = {
            'presentations': 'bg-pres', 'documents': 'bg-docs',
            'spreadsheets': 'bg-spread', 'code': 'bg-code',
            'design': 'bg-design'
        };
        const iconMap = {
            'Presentations': 'ph-presentation-chart', 'Documents': 'ph-file-text',
            'Spreadsheets': 'ph-table', 'Code': 'ph-code', 'Design': 'ph-palette'
        };

        const cat = (template.category || '').toLowerCase();
        const bgClass = catBgMap[cat] || 'bg-other';
        const icon = iconMap[template.category] || 'ph-file';
        const creatorName = template.uploadedBy?.name || 'Anonymous';

        const resolvedPreview = resolveAssetUrl(template.previewImage);
        const w = Number(template.width || template.canvasJSON?.width || 0);
        const h = Number(template.height || template.canvasJSON?.height || 0);
        const aspectRatio = (w > 0 && h > 0) ? `${w} / ${h}` : (template.orientation === 'portrait' ? '3 / 4' : template.orientation === 'square' ? '1 / 1' : '16 / 9');
        const dimsText = (w > 0 && h > 0) ? `${w} × ${h} px` : (template.orientation ? template.orientation.charAt(0).toUpperCase() + template.orientation.slice(1) : 'Standard');
        const fileFormat = (template.fileFormat || (template.canvasJSON ? 'Editable Template' : 'Original File')).toUpperCase();
        const isLegacyUpload = !template.canvasJSON;

        const previewContent = resolvedPreview
            ? `<img src="${resolvedPreview}" alt="${template.title}" style="width:100%;height:100%;object-fit:contain;">`
            : `<div class="card-preview-placeholder ${bgClass}" style="width:100%;height:100%;">
                 <i class="ph-bold ${icon}" style="font-size:5rem;"></i>
                 <span>${template.category}</span>
               </div>`;

        const currentRating = template.averageRating ? template.averageRating.toFixed(1) : '—';
        const editableFieldsHtml = Array.isArray(template.quickEditFields) && template.quickEditFields.length > 0
            ? `<div class="detail-editable-options">
                 <div class="detail-options-label"><i class="ph-bold ph-sliders-horizontal"></i> Editable options included</div>
                 <div class="detail-options-pills">
                   ${template.quickEditFields.map((f) => `<span>${f.label || f.key}</span>`).join('')}
                 </div>
               </div>`
            : '';

        container.innerHTML = `
            <!-- LEFT: Full Artwork Preview -->
            <div>
                <div class="detail-preview detail-artwork-stage" style="aspect-ratio:${aspectRatio};">
                    ${previewContent}
                </div>

                <!-- Creator info below image -->
                <div class="detail-creator-card">
                    <div class="creator-avatar" style="width:40px;height:40px;font-size:0.9rem;">
                        ${creatorName.substring(0, 2).toUpperCase()}
                    </div>
                    <div>
                        <div style="font-size:0.72rem; font-weight:700; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.5px;">Created by</div>
                        <div style="font-size:0.95rem; font-weight:700; color:var(--text-primary);">${creatorName}</div>
                    </div>
                </div>
            </div>

            <!-- RIGHT: Info & Actions -->
            <div class="detail-info fade-up" style="animation-delay:0.1s;">
                <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:12px;">
                  <span class="detail-category-badge">${template.category}</span>
                  <span class="detail-dims-badge"><i class="ph-bold ph-ruler"></i> ${dimsText}</span>
                  <span class="detail-dims-badge">${fileFormat}</span>
                </div>
                <h1>${template.title}</h1>
                <p class="desc">${template.description}</p>

                ${editableFieldsHtml}

                <div class="detail-stats">
                    <div class="detail-stat">
                        <span class="label">Dimensions</span>
                        <span class="value" style="font-size:1.05rem;">${dimsText}</span>
                    </div>
                    <div class="detail-stat">
                        <span class="label">Downloads</span>
                        <span class="value">${template.downloads || 0}</span>
                    </div>
                    <div class="detail-stat">
                        <span class="label">Rating</span>
                        <span class="value" id="currentRatingVal" style="color:var(--color-gold);display:flex;align-items:center;gap:6px;">
                            <i class="ph-fill ph-star"></i> ${currentRating}
                        </span>
                    </div>
                </div>

                <!-- Interactive Stars -->
                <div style="margin-bottom:24px;">
                    <div style="font-size:0.75rem; font-weight:700; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.5px; margin-bottom:10px;">Rate this template</div>
                    <div class="star-rating" id="starContainer">
                        <i class="ph-fill ph-star star-btn" data-val="1"></i>
                        <i class="ph-fill ph-star star-btn" data-val="2"></i>
                        <i class="ph-fill ph-star star-btn" data-val="3"></i>
                        <i class="ph-fill ph-star star-btn" data-val="4"></i>
                        <i class="ph-fill ph-star star-btn" data-val="5"></i>
                    </div>
                </div>

                <!-- Actions -->
                <div class="detail-actions">
                    ${template.canvasJSON ? `
                    <button id="useTemplateBtn" class="btn-gold-primary btn-bouncy">
                        <i class="ph-bold ph-paint-brush"></i> Use Template
                    </button>` : ''}
                    ${template.quickEditFields ? `
                    <button id="quickEditToggleBtn" class="btn-outline btn-bouncy">
                        <i class="ph-bold ph-lightning"></i> Quick Edit
                    </button>` : ''}
                    <button id="downloadBtn" class="${isLegacyUpload ? 'btn-gold-primary' : 'btn-download'} btn-bouncy">
                        <i class="ph-bold ph-cloud-arrow-down"></i> ${isLegacyUpload ? 'Download Original' : 'Download PNG'}
                    </button>
                    <button class="btn-share btn-bouncy" onclick="navigator.clipboard.writeText(window.location.href).then(()=>window.showToast('Link copied!','success'))">
                        <i class="ph-bold ph-share-network"></i> Share
                    </button>
                </div>

                <!-- QUICK EDIT FORM (for starter templates with declared fields) -->
                <div id="quickEditPanel" class="quick-edit-card" style="display:none;"></div>
            </div>
        `;

        // Quick Edit interactive form
        const qeToggle = document.getElementById('quickEditToggleBtn');
        const qePanel = document.getElementById('quickEditPanel');
        if (qeToggle && qePanel && template.quickEditFields) {
            const formValues = {};
            template.quickEditFields.forEach((f) => {
                if (f.type === 'color') {
                    formValues[f.key] = f.defaultValue || '#6142DB';
                } else if (f.type !== 'image') {
                    const obj = template.canvasJSON.objects.find((o) => o.layerName === f.layerName);
                    formValues[f.key] = obj?.text || '';
                }
            });

            qePanel.innerHTML = `
                <div class="quick-edit-header">
                    <div>
                        <h3 style="font-family:var(--font-display); font-size:1.1rem; font-weight:800;">Quick Edit</h3>
                        <p style="font-size:0.8rem; color:var(--text-muted);">Personalize this template in seconds</p>
                    </div>
                </div>
                <div class="quick-edit-fields">
                    ${template.quickEditFields.map((f) => {
                        if (f.type === 'textarea') {
                            return `
                                <div class="quick-edit-field">
                                    <label for="qe_${f.key}">${f.label}</label>
                                    <textarea id="qe_${f.key}" rows="3" data-qe-key="${f.key}">${formValues[f.key] || ''}</textarea>
                                </div>
                            `;
                        }
                        if (f.type === 'color') {
                            return `
                                <div class="quick-edit-field" style="display:flex; align-items:center; justify-content:space-between; gap:10px;">
                                    <label for="qe_${f.key}" style="margin:0;">${f.label}</label>
                                    <input type="color" id="qe_${f.key}" value="${formValues[f.key]}" data-qe-key="${f.key}" style="width:48px; height:34px; border:var(--stroke-sm); border-radius:8px; cursor:pointer;">
                                </div>
                            `;
                        }
                        if (f.type === 'image') {
                            return `
                                <div class="quick-edit-field">
                                    <label for="qe_${f.key}">${f.label}</label>
                                    <input type="file" id="qe_${f.key}" accept="image/*" data-qe-img="${f.key}" style="font-size:0.84rem;">
                                </div>
                            `;
                        }
                        return `
                            <div class="quick-edit-field">
                                <label for="qe_${f.key}">${f.label}</label>
                                <input type="text" id="qe_${f.key}" value="${String(formValues[f.key] || '').replace(/"/g, '&quot;')}" data-qe-key="${f.key}">
                            </div>
                        `;
                    }).join('')}
                </div>
                <div class="quick-edit-actions">
                    <button type="button" id="quickEditOpenEditorBtn" class="btn-primary btn-bouncy">
                        <i class="ph-bold ph-paint-brush"></i> Open Full Editor
                    </button>
                    <button type="button" id="quickEditDownloadBtn" class="btn-outline btn-bouncy">
                        <i class="ph-bold ph-download-simple"></i> Download PNG
                    </button>
                </div>
            `;

            let debounceTimer = null;
            const refreshQuickPreview = async () => {
                const editedJSON = applyQuickEditsToCanvasJSON(template, formValues);
                const hasHi = Object.values(formValues).some((v) => typeof v === 'string' && /[\u0900-\u097F]/.test(v));
                const hasPa = Object.values(formValues).some((v) => typeof v === 'string' && /[\u0A00-\u0A7F]/.test(v));
                if (hasHi) await loadFont('Noto Sans Devanagari');
                if (hasPa) await loadFont('Noto Sans Gurmukhi');

                const url = await renderCanvasJSONToDataUrl(editedJSON, template.width, template.height, 480);
                const previewImg = container.querySelector('.detail-preview img');
                if (previewImg && url) previewImg.src = url;
            };

            qePanel.querySelectorAll('[data-qe-key]').forEach((el) => {
                el.addEventListener('input', () => {
                    formValues[el.getAttribute('data-qe-key')] = el.value;
                    clearTimeout(debounceTimer);
                    debounceTimer = setTimeout(refreshQuickPreview, 120);
                });
            });

            qePanel.querySelectorAll('[data-qe-img]').forEach((el) => {
                el.addEventListener('change', () => {
                    const file = el.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = (ev) => {
                        formValues[el.getAttribute('data-qe-img')] = ev.target?.result;
                        refreshQuickPreview();
                    };
                    reader.readAsDataURL(file);
                });
            });

            qeToggle.addEventListener('click', () => {
                const isOpen = qePanel.style.display !== 'none';
                qePanel.style.display = isOpen ? 'none' : 'block';
                if (!isOpen) qePanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            });

            document.getElementById('quickEditOpenEditorBtn')?.addEventListener('click', () => {
                const editedJSON = applyQuickEditsToCanvasJSON(template, formValues);
                const newProjectId = generateProjectId();
                saveProjectPayload({
                    id: newProjectId,
                    title: template.title,
                    width: template.width,
                    height: template.height,
                    canvasJSON: editedJSON,
                });
                window.location.href = `/editor.html?template=${encodeURIComponent(templateId)}&project=${encodeURIComponent(newProjectId)}`;
            });

            document.getElementById('quickEditDownloadBtn')?.addEventListener('click', async () => {
                const editedJSON = applyQuickEditsToCanvasJSON(template, formValues);
                const fullUrl = await renderCanvasJSONToDataUrl(editedJSON, template.width, template.height, template.width);
                if (!fullUrl) return;
                const a = document.createElement('a');
                a.href = fullUrl;
                a.download = `${(template.title || 'design').toLowerCase().replace(/[^a-z0-9-_]+/g, '-')}.png`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                window.showToast?.('Edited PNG downloaded!', 'success');
            });
        }

        // Use Template handler (opens a new editable project with its own ID)
        const useBtn = document.getElementById('useTemplateBtn');
        if (useBtn) {
            useBtn.onclick = () => {
                const newProjectId = generateProjectId();
                window.location.href = `/editor.html?template=${encodeURIComponent(templateId)}&project=${encodeURIComponent(newProjectId)}`;
            };
        }

        // Download handler (preserves existing backend download for older uploads)
        document.getElementById('downloadBtn').onclick = () => {
            if (template.canvasJSON && template.previewImage) {
                const a = document.createElement('a');
                a.href = template.previewImage;
                a.download = `${(template.title || 'template').toLowerCase().replace(/[^a-z0-9-_]+/g, '-')}.png`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                window.showToast('Preview PNG downloaded!', 'success');
                return;
            }
            api.downloadTemplate(templateId);
        };

        // Star rating logic
        const stars = document.querySelectorAll('.star-btn');
        stars.forEach(star => {
            star.addEventListener('mouseover', () => {
                const val = parseInt(star.getAttribute('data-val'));
                stars.forEach(s => s.classList.toggle('filled', parseInt(s.getAttribute('data-val')) <= val));
            });
            star.addEventListener('mouseout', () => {
                stars.forEach(s => s.classList.remove('filled'));
            });
            star.onclick = async () => {
                const val = parseInt(star.getAttribute('data-val'));
                stars.forEach(s => {
                    if (parseInt(s.getAttribute('data-val')) <= val) {
                        s.style.color = 'var(--brand-yellow)';
                    } else {
                        s.style.color = '';
                    }
                });
                try {
                    const res = await api.rateTemplate(templateId, val);
                    document.getElementById('currentRatingVal').innerHTML = `<i class="ph-fill ph-star"></i> ${res.averageRating.toFixed(1)}`;
                    window.showToast('Thanks for rating!', 'success');
                } catch (err) {
                    window.showToast(err.message || 'Please login to rate', 'error');
                    if (err.message && (err.message.toLowerCase().includes('login') || err.message.toLowerCase().includes('token') || err.message.toLowerCase().includes('authorized'))) {
                        setTimeout(() => window.location.href = '/login.html', 1500);
                    }
                }
            };
        });

        // Load related templates
        try {
            const related = await api.getTemplates({ category: template.category });
            const filtered = related.filter(t => t._id !== templateId).slice(0, 4);
            if (filtered.length > 0) {
                const relatedSection = document.getElementById('relatedSection');
                const relatedGrid = document.getElementById('relatedGrid');
                if (relatedSection && relatedGrid) {
                    relatedSection.style.display = '';
                    relatedGrid.innerHTML = filtered.map((t, i) => window.createTemplateCard(t, i * 0.06)).join('');
                }
            }
        } catch (e) { /* ignore related error */ }

    } catch (err) {
        container.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:80px;">
            <h2 style="font-size:1.5rem; font-weight:800; color:var(--brand-pink);">Failed to load</h2>
            <p style="color:var(--brand-gray-500); margin-top:10px;">${err.message}</p>
        </div>`;
    }
});
