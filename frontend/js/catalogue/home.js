import api from '../shared/api.js';

function initHeroTemplateSwitcher() {
    const bar = document.querySelector('.lens-switcher-bar');
    const buttons = document.querySelectorAll('.lens-switch-btn');
    const lensFrame = document.getElementById('lensHeroFrame');
    const previewImg = document.getElementById('heroLensPreviewImg');
    const titleEl = document.getElementById('heroLensTitle');
    const dimsEl = document.getElementById('heroLensDims');
    const editBtn = document.getElementById('heroOpenEditorBtn');
    if (!buttons.length || !editBtn) return;

    let indicator = bar?.querySelector('.lens-switch-indicator');
    if (bar && !indicator) {
        indicator = document.createElement('span');
        indicator.className = 'lens-switch-indicator';
        indicator.setAttribute('aria-hidden', 'true');
        bar.appendChild(indicator);
    }

    const moveIndicator = (targetBtn) => {
        if (!indicator || !targetBtn || !bar) return;
        const barRect = bar.getBoundingClientRect();
        const btnRect = targetBtn.getBoundingClientRect();
        const w = Math.min(34, Math.max(20, btnRect.width * 0.5));
        const left = btnRect.left - barRect.left + (btnRect.width - w) / 2;
        indicator.style.width = `${w}px`;
        indicator.style.transform = `translateX(${left}px)`;
    };

    const initialActive = bar?.querySelector('.lens-switch-btn.active') || buttons[0];
    requestAnimationFrame(() => moveIndicator(initialActive));
    window.addEventListener('resize', () => {
        const cur = bar?.querySelector('.lens-switch-btn.active');
        if (cur) moveIndicator(cur);
    });

    buttons.forEach((btn) => {
        btn.addEventListener('click', () => {
            buttons.forEach((b) => {
                b.classList.remove('active');
                b.setAttribute('aria-selected', 'false');
            });
            btn.classList.add('active');
            btn.setAttribute('aria-selected', 'true');
            moveIndicator(btn);

            const tplId = btn.dataset.tplId;
            const tplTitle = btn.dataset.tplTitle || 'Template';
            const tplDims = btn.dataset.tplDims || '';
            const tplImg = btn.dataset.tplImg || '';
            const ringRot = btn.dataset.ringRot || '0deg';

            if (lensFrame) lensFrame.style.setProperty('--ring-rot', ringRot);
            if (previewImg && tplImg) {
                previewImg.src = tplImg;
                previewImg.alt = `${tplTitle} preview inside lens`;
            }
            if (titleEl) titleEl.textContent = tplTitle;
            if (dimsEl) dimsEl.textContent = tplDims;
            editBtn.href = `/editor.html?template=${encodeURIComponent(tplId)}`;
        });
    });
}

document.addEventListener('DOMContentLoaded', initHeroTemplateSwitcher);

const CATEGORY_META = [
    { name: 'Presentations', icon: 'ph-presentation-chart', color: 'var(--color-yellow)' },
    { name: 'Documents', icon: 'ph-file-text', color: 'var(--color-sky)' },
    { name: 'Spreadsheets', icon: 'ph-table', color: 'var(--color-mint)' },
    { name: 'Code', icon: 'ph-code', color: 'var(--color-pink)' },
    { name: 'Design', icon: 'ph-palette', color: 'var(--color-coral)' },
    { name: 'Marketing', icon: 'ph-megaphone', color: 'var(--color-violet-soft)' },
    { name: 'Education', icon: 'ph-graduation-cap', color: 'var(--color-yellow)' }
];

function renderSection(sectionId, gridId, items, limit = 4) {
    const section = document.getElementById(sectionId);
    const grid = document.getElementById(gridId);
    if (!section || !grid) return;

    const slice = items.slice(0, limit);
    if (slice.length === 0) {
        section.style.display = 'none';
        return;
    }

    section.style.display = '';
    grid.innerHTML = slice.map((t, i) => window.createTemplateCard(t, i * 0.05)).join('');
}

function renderPopularCategories(templates) {
    const grid = document.getElementById('popularCategoriesGrid');
    if (!grid) return;

    const counts = templates.reduce((acc, t) => {
        const key = (t.category || '').toLowerCase();
        if (key) acc[key] = (acc[key] || 0) + 1;
        return acc;
    }, {});

    grid.innerHTML = CATEGORY_META.map((cat) => {
        const count = counts[cat.name.toLowerCase()] || 0;
        return `
            <a href="/explore.html?category=${encodeURIComponent(cat.name)}" class="category-tile">
                <div class="category-tile-icon" style="background:${cat.color};">
                    <i class="ph-bold ${cat.icon}"></i>
                </div>
                <div class="category-tile-info">
                    <div class="category-tile-name">${cat.name}</div>
                    <div class="category-tile-count">${count} template${count !== 1 ? 's' : ''}</div>
                </div>
                <i class="ph-bold ph-arrow-up-right category-tile-arrow"></i>
            </a>
        `;
    }).join('');
}

function renderRecentlyViewed() {
    let viewed = [];
    try {
        viewed = JSON.parse(localStorage.getItem('recentlyViewedTemplates') || '[]');
    } catch {
        viewed = [];
    }
    if (!Array.isArray(viewed) || viewed.length === 0) return;
    renderSection('recentlyViewedSection', 'recentlyViewedGrid', viewed, 4);
}

function initHeroParallax() {
    const stage = document.getElementById('heroStage');
    if (!stage) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (window.innerWidth < 960) return;

    const targets = stage.querySelectorAll('[data-parallax]');
    let rafId = null;

    stage.addEventListener('mousemove', (e) => {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
            const rect = stage.getBoundingClientRect();
            const nx = (e.clientX - rect.left) / rect.width - 0.5;
            const ny = (e.clientY - rect.top) / rect.height - 0.5;

            targets.forEach((el) => {
                const depth = Number(el.getAttribute('data-parallax')) || 10;
                el.style.transform = `translate3d(${(nx * depth).toFixed(1)}px, ${(ny * depth).toFixed(1)}px, 0)`;
            });
        });
    });

    stage.addEventListener('mouseleave', () => {
        targets.forEach((el) => {
            el.style.transform = '';
        });
    });

    // Interactive palette swatches recolor the 2D artboard preview
    const artAccent = document.getElementById('heroArtAccent');
    const miniArt = stage.querySelector('.mini-art');
    stage.querySelectorAll('.stage-palette-pill span').forEach((swatch) => {
        swatch.style.cursor = 'pointer';
        swatch.addEventListener('mouseenter', () => {
            const color = swatch.style.backgroundColor || swatch.style.background;
            if (artAccent && color) artAccent.setAttribute('fill', color);
            if (miniArt && color) miniArt.style.background = color;
        });
    });
}

function initSearchAndFilters() {
    const heroInput = document.getElementById('heroSearchInput');
    const heroBtn = document.getElementById('heroSearchBtn');
    const navInput = document.getElementById('navSearchInput');

    const runSearch = (val) => {
        const q = (val || '').trim();
        if (q) window.location.href = `/explore.html?search=${encodeURIComponent(q)}`;
    };

    if (heroBtn && heroInput) {
        heroBtn.addEventListener('click', () => runSearch(heroInput.value));
        heroInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') runSearch(heroInput.value);
        });
    }

    if (navInput) {
        navInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') runSearch(navInput.value);
        });
    }

    document.querySelectorAll('.cat-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.cat-btn').forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
            const cat = btn.getAttribute('data-cat');
            const titleEl = document.getElementById('gridTitle');
            if (titleEl) {
                titleEl.textContent = cat === 'All' ? 'Recently Uploaded Templates' : `${cat} Templates`;
            }
            if (window.loadHomeTemplates) {
                window.loadHomeTemplates(cat === 'All' ? null : cat);
            }
        });
    });

    const clearBtn = document.getElementById('clearHistoryBtn');
    if (clearBtn) {
        clearBtn.addEventListener('click', () => {
            localStorage.removeItem('recentlyViewedTemplates');
            const sec = document.getElementById('recentlyViewedSection');
            if (sec) sec.style.display = 'none';
            if (window.showToast) window.showToast('Recently viewed history cleared', 'success');
        });
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    initHeroParallax();
    initSearchAndFilters();
    renderRecentlyViewed();

    const grid = document.getElementById('homeGrid');
    if (!grid) return;

    window.loadHomeTemplates = async (category = null) => {
        grid.innerHTML = `
            <div class="skeleton" style="aspect-ratio:4/3; border-radius:16px;"></div>
            <div class="skeleton" style="aspect-ratio:4/3; border-radius:16px;"></div>
            <div class="skeleton" style="aspect-ratio:4/3; border-radius:16px;"></div>
            <div class="skeleton" style="aspect-ratio:4/3; border-radius:16px;"></div>
        `;

        try {
            const params = {};
            if (category) params.category = category;
            const templates = await api.getTemplates(params);
            const recent = templates.slice(0, 8);

            if (recent.length === 0) {
                grid.style.display = 'block';
                grid.innerHTML = `<div style="text-align:center; padding:56px 24px; grid-column:1/-1; background:var(--bg-surface); border:var(--stroke-md); border-radius:var(--radius-xl); box-shadow:var(--shadow-offset-sm);">
                    <i class="ph ph-cloud-arrow-up" style="font-size:3rem; color:var(--color-violet); display:block; margin-bottom:14px;"></i>
                    <h3 style="font-size:1.15rem; font-weight:800; margin-bottom:8px;">No templates in this category yet</h3>
                    <p style="color:var(--text-muted); font-size:0.9rem; margin-bottom:22px;">Be the first creator to publish one!</p>
                    <a href="/upload.html" class="btn-primary btn-bouncy"><i class="ph-bold ph-upload-simple"></i> Upload Template</a>
                </div>`;
                return;
            }

            grid.style.display = '';
            grid.innerHTML = recent.map((t, i) => window.createTemplateCard(t, i * 0.05)).join('');

            // Only populate curated homepage sections on initial unfiltered load
            if (!category) {
                renderPopularCategories(templates);

                const trending = [...templates]
                    .filter((t) => (t.downloads || 0) > 0 || (t.averageRating || 0) > 0)
                    .sort((a, b) => (b.downloads || 0) - (a.downloads || 0) || (b.averageRating || 0) - (a.averageRating || 0));
                renderSection('trendingSection', 'trendingGrid', trending, 4);

                const recommended = [...templates]
                    .filter((t) => (t.averageRating || 0) > 0)
                    .sort((a, b) => (b.averageRating || 0) - (a.averageRating || 0) || (b.ratingsCount || 0) - (a.ratingsCount || 0));
                renderSection('recommendedSection', 'recommendedGrid', recommended, 4);

                const matches = (t, cats, keywords) => {
                    const c = (t.category || '').toLowerCase();
                    const text = `${t.title || ''} ${t.description || ''} ${t.subject || ''}`.toLowerCase();
                    return cats.includes(c) || keywords.some((kw) => text.includes(kw));
                };

                renderSection(
                    'studentsSection',
                    'studentsGrid',
                    templates.filter((t) => matches(t, ['education', 'documents'], ['student', 'study', 'resume', 'notes', 'school', 'assignment'])),
                    4
                );
                renderSection(
                    'creatorsSection',
                    'creatorsGrid',
                    templates.filter((t) => matches(t, ['design', 'code'], ['creator', 'portfolio', 'poster', 'social', 'youtube', 'figma', 'ui'])),
                    4
                );
                renderSection(
                    'businessSection',
                    'businessGrid',
                    templates.filter((t) => matches(t, ['marketing', 'spreadsheets', 'presentations'], ['business', 'pitch', 'invoice', 'budget', 'startup', 'deck'])),
                    4
                );
                renderSection(
                    'festivalSection',
                    'festivalGrid',
                    templates.filter((t) => matches(t, ['festival', 'celebration'], ['festival', 'diwali', 'christmas', 'eid', 'holi', 'birthday', 'wedding', 'party', 'celebration', 'invitation'])),
                    4
                );

                // Community creations: deduplicate by creator for diversity
                const seenCreators = new Set();
                const community = [];
                for (const t of templates) {
                    const creatorId = t.uploadedBy?._id || t.uploadedBy?.name || t._id;
                    if (!seenCreators.has(creatorId)) {
                        seenCreators.add(creatorId);
                        community.push(t);
                    }
                }
                renderSection('communitySection', 'communityGrid', community, 4);
            }
        } catch (err) {
            console.error('Error loading home templates:', err);
            grid.style.display = 'block';
            grid.innerHTML = `<div style="text-align:center; padding:48px 24px; grid-column:1/-1; background:var(--bg-surface); border:var(--stroke-md); border-radius:var(--radius-xl); color:var(--color-coral); font-weight:700;">
                Unable to load templates right now. Please try again shortly.
            </div>`;
        }
    };

    window.loadHomeTemplates();
});
