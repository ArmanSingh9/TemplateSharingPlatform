// ═══════════════════════════
//  GLOBAL UTILITIES
// ═══════════════════════════

// Toast notification system
window.showToast = function(message, type = 'success') {
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        container.className = 'toast-container';
        container.setAttribute('aria-live', 'polite');
        document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.setAttribute('role', 'status');
    const icon = type === 'success' ? 'ph-bold ph-check-circle' : 'ph-bold ph-warning-circle';
    toast.innerHTML = `<i class="${icon}"></i><span style="flex:1;">${message}</span>`;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Dismiss notification');
    closeBtn.innerHTML = '<i class="ph-bold ph-x"></i>';
    closeBtn.style.cssText = 'background:none;border:none;cursor:pointer;color:inherit;opacity:0.6;padding:2px;line-height:1;';
    closeBtn.onclick = () => toast.remove();
    toast.appendChild(closeBtn);

    container.appendChild(toast);

    // Keep error explanations visible until the user acts / dismisses
    if (type !== 'error') {
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateY(-8px)';
            toast.style.transition = 'all 0.25s ease';
            setTimeout(() => toast.remove(), 250);
        }, 3500);
    }
};

// ═══════════════════════════
//  AUTH STATE MANAGEMENT
// ═══════════════════════════
window.checkAuth = () => {
    let user = null;
    try { user = JSON.parse(localStorage.getItem('user')); } catch(e) {}
    const token = localStorage.getItem('token');

    const navLinks = document.getElementById('navLinks');
    const loginBtn = document.getElementById('loginNavBtn');
    const signupBtn = document.getElementById('signupNavBtn');
    const myProjectsLink = document.getElementById('myProjectsNavLink');
    const profileDropdown = document.getElementById('profileDropdown');
    const profileTrigger = document.getElementById('profileDropdownBtn');
    const profileMenu = document.getElementById('profileDropdownMenu');

    // Remove previous dynamic logout
    const old = navLinks && navLinks.querySelector('.logout-btn');
    if (old) old.remove();

    if (user && token) {
        if (myProjectsLink) myProjectsLink.style.display = '';

        // Update legacy profile link if present on other pages
        const profileLink = navLinks && navLinks.querySelector('#profileNavLink');
        if (profileLink) {
            profileLink.href = '/admin.html';
            profileLink.innerHTML = `<i class="ph ph-user-circle"></i> ${user.name ? user.name.split(' ')[0] : 'Profile'}`;
        }

        if (loginBtn) loginBtn.style.display = 'none';
        if (signupBtn) signupBtn.style.display = 'none';

        if (profileDropdown && profileTrigger) {
            profileDropdown.style.display = 'relative';
            profileDropdown.style.display = 'inline-block';
            const firstName = user.name ? user.name.split(' ')[0] : 'Profile';
            const initials = (user.name || 'U').substring(0, 2).toUpperCase();
            profileTrigger.innerHTML = `<span class="creator-avatar" style="width:24px;height:24px;font-size:0.65rem;">${initials}</span><span>${firstName}</span><i class="ph-bold ph-caret-down"></i>`;
            if (!profileTrigger.dataset.bound) {
                profileTrigger.dataset.bound = 'true';
                profileTrigger.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const open = profileMenu.classList.toggle('open');
                    profileTrigger.setAttribute('aria-expanded', String(open));
                });
                document.addEventListener('click', () => {
                    if (profileMenu && profileMenu.classList.contains('open')) {
                        profileMenu.classList.remove('open');
                        profileTrigger.setAttribute('aria-expanded', 'false');
                    }
                });
            }
        } else if (navLinks) {
            const logoutBtn = document.createElement('button');
            logoutBtn.className = 'btn-nav-ghost logout-btn';
            logoutBtn.innerHTML = '<i class="ph ph-sign-out"></i> Sign Out';
            logoutBtn.style.cursor = 'pointer';
            logoutBtn.onclick = window.logout;
            const nav = navLinks.closest('.nav-inner') || navLinks.parentElement;
            const actions = nav.querySelector('.nav-actions');
            if (actions) actions.insertBefore(logoutBtn, actions.firstChild);
        }
    } else {
        if (myProjectsLink) myProjectsLink.style.display = 'none';
        if (profileDropdown) profileDropdown.style.display = 'none';

        const profileLink = navLinks && navLinks.querySelector('#profileNavLink');
        if (profileLink) {
            profileLink.href = '/login.html';
            profileLink.innerHTML = `<i class="ph ph-sign-in"></i> Login`;
        }
        if (loginBtn) loginBtn.style.display = '';
        if (signupBtn) signupBtn.style.display = '';
    }
};

window.logout = function() {
    localStorage.removeItem('user');
    localStorage.removeItem('token');
    window.showToast('Signed out successfully');
    setTimeout(() => window.location.href = '/index.html', 800);
};

// ═══════════════════════════
//  TEMPLATE CARD GENERATOR
//  (Dribbble-style)
// ═══════════════════════════
window.createTemplateCard = function(template, delay = 0) {
    const bgMap = {
        'presentations': 'bg-pres',
        'documents': 'bg-docs',
        'spreadsheets': 'bg-spread',
        'code': 'bg-code',
        'design': 'bg-design',
    };

    const iconMap = {
        'presentations': 'ph-presentation-chart',
        'documents': 'ph-file-text',
        'spreadsheets': 'ph-table',
        'code': 'ph-code',
        'design': 'ph-palette',
    };

    const cat = (template.category || '').toLowerCase();
    const bgClass = bgMap[cat] || 'bg-other';
    const iconName = iconMap[cat] || 'ph-file';

    const creatorName = template.uploadedBy?.name || 'Anonymous';
    const initials = creatorName.substring(0, 2).toUpperCase();
    const ratingHtml = template.averageRating 
        ? `<span class="stat-item"><i class="ph-fill ph-star" style="color:var(--brand-yellow)"></i> ${template.averageRating.toFixed(1)}</span>` 
        : `<span class="stat-item" style="font-size:0.72rem; color:var(--brand-mint); font-weight:700;">NEW</span>`;

    const previewSrc = template.previewImage
        ? (window.TemplateHubConfig?.resolveAssetUrl
            ? window.TemplateHubConfig.resolveAssetUrl(template.previewImage)
            : (template.previewImage.startsWith('/uploads/') && ['localhost', '127.0.0.1', '0.0.0.0', '[::1]'].includes(window.location.hostname)
                ? `http://${window.location.hostname}:5000${template.previewImage}`
                : template.previewImage))
        : '';

    const previewHtml = previewSrc
        ? `<img src="${previewSrc}" alt="${template.title}" loading="lazy" decoding="async">`
        : `<div class="card-preview-placeholder">
             <i class="ph-bold ${iconName}"></i>
             <span>${template.category || 'Template'}</span>
           </div>`;

    return `
        <a href="/detail.html?id=${template._id}" class="template-card fade-up" style="animation-delay:${delay}s">
          <div class="card-preview ${!template.previewImage ? bgClass : ''}">
            ${previewHtml}
            <div class="img-badge">${template.category || 'Template'}</div>
            <div class="card-overlay">
              <button class="card-overlay-btn primary">View Details</button>
            </div>
          </div>
          <div class="card-meta">
            <div style="min-width:0; flex:1;">
              <div class="card-title-text">${template.title}</div>
              <div class="card-creator" style="margin-top:5px;">
                <div class="creator-avatar">${initials}</div>
                <span class="creator-name">${creatorName}</span>
              </div>
            </div>
            <div class="card-stats">
              ${ratingHtml}
              <span class="stat-item">
                <i class="ph-bold ph-cloud-arrow-down"></i>
                ${template.downloads || 0}
              </span>
            </div>
          </div>
        </a>
    `;
};

// ═══════════════════════════
//  INIT
// ═══════════════════════════
document.addEventListener('DOMContentLoaded', () => {
    document.body.classList.add('page-ready');
    initAccessibilityAndTransitions();
    initHeroDecorations();
    window.checkAuth();
    initMobileMenu();
    initBackToTop();
    initCookieBanner();
    initPasswordToggles();
    initDarkMode();
});

function initAccessibilityAndTransitions() {
    // Skip-to-content link for keyboard users
    const mainTarget = document.querySelector('.page-body, .auth-wrapper, main');
    if (mainTarget && !document.querySelector('.skip-link')) {
        if (!mainTarget.id) mainTarget.id = 'main-content';
        const skip = document.createElement('a');
        skip.href = `#${mainTarget.id}`;
        skip.className = 'skip-link';
        skip.textContent = 'Skip to content';
        document.body.insertBefore(skip, document.body.firstChild);
    }

    // Smooth page transition on internal navigation
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reducedMotion) {
        document.addEventListener('click', (e) => {
            const link = e.target.closest('a[href]');
            if (!link) return;
            const href = link.getAttribute('href');
            if (!href || href.startsWith('#') || href.startsWith('mailto:') || link.target === '_blank' || e.metaKey || e.ctrlKey || e.shiftKey) return;
            if (link.origin === window.location.origin) {
                e.preventDefault();
                document.body.classList.add('page-leaving');
                setTimeout(() => { window.location.href = link.href; }, 140);
            }
        });
    }
}

function initHeroDecorations() {
    const hero = document.querySelector('.hero-section');
    if (!hero || hero.classList.contains('hero-lens-studio') || hero.querySelector('.hero-decor-layer')) return;

    const layer = document.createElement('div');
    layer.className = 'hero-decor-layer';
    layer.setAttribute('aria-hidden', 'true');
    layer.innerHTML = `
      <svg class="hero-decor-shape shape-star" width="68" height="68" viewBox="0 0 68 68" fill="none">
        <path d="M34 4L41.8 23.2L62 25.5L46.5 39.1L51.2 59L34 48.4L16.8 59L21.5 39.1L6 25.5L26.2 23.2L34 4Z" fill="#FFD35A" stroke="#201D38" stroke-width="3" stroke-linejoin="round"/>
      </svg>
      <svg class="hero-decor-shape shape-palette" width="84" height="76" viewBox="0 0 84 76" fill="none">
        <rect x="6" y="10" width="72" height="56" rx="16" fill="#FFB8D9" stroke="#201D38" stroke-width="3"/>
        <circle cx="26" cy="30" r="7" fill="#6142DB" stroke="#201D38" stroke-width="2.5"/>
        <circle cx="46" cy="28" r="7" fill="#75E2BF" stroke="#201D38" stroke-width="2.5"/>
        <circle cx="58" cy="46" r="7" fill="#FFD35A" stroke="#201D38" stroke-width="2.5"/>
        <circle cx="30" cy="48" r="6" fill="#83D5FF" stroke="#201D38" stroke-width="2.5"/>
      </svg>
      <svg class="hero-decor-shape shape-spark" width="62" height="62" viewBox="0 0 62 62" fill="none">
        <path d="M31 3L36.5 25.5L59 31L36.5 36.5L31 59L25.5 36.5L3 31L25.5 25.5L31 3Z" fill="#75E2BF" stroke="#201D38" stroke-width="3" stroke-linejoin="round"/>
      </svg>
      <svg class="hero-decor-shape shape-card" width="90" height="74" viewBox="0 0 90 74" fill="none">
        <rect x="10" y="12" width="70" height="52" rx="12" fill="#83D5FF" stroke="#201D38" stroke-width="3"/>
        <rect x="20" y="22" width="32" height="10" rx="5" fill="#FFFFFF" stroke="#201D38" stroke-width="2.5"/>
        <rect x="20" y="38" width="48" height="14" rx="6" fill="#FF806E" stroke="#201D38" stroke-width="2.5"/>
      </svg>
    `;
    hero.insertBefore(layer, hero.firstChild);
}

// ═══════════════════════════
//  MOBILE HAMBURGER MENU
// ═══════════════════════════
function initMobileMenu() {
    const nav = document.querySelector('.main-nav');
    if (!nav) return;

    const navInner = nav.querySelector('.nav-inner');
    if (!navInner) return;

    // Create hamburger button
    const hamburger = document.createElement('button');
    hamburger.id = 'hamburgerBtn';
    hamburger.setAttribute('aria-label', 'Toggle menu');
    hamburger.setAttribute('aria-expanded', 'false');
    hamburger.innerHTML = '<i class="ph-bold ph-list" style="font-size:1.35rem;"></i>';
    hamburger.style.cssText = 'display:none; background:var(--bg-surface-alt); border:var(--stroke-sm); border-radius:10px; box-shadow:var(--shadow-offset-xs); cursor:pointer; color:var(--text-primary); padding:7px 9px; line-height:1; margin-left:auto;';
    navInner.appendChild(hamburger);

    // Mobile menu drawer
    const drawer = document.createElement('div');
    drawer.id = 'mobileDrawer';
    drawer.setAttribute('role', 'dialog');
    drawer.setAttribute('aria-modal', 'true');
    drawer.setAttribute('aria-label', 'Mobile navigation');
    drawer.style.cssText = `
        display: none;
        position: fixed;
        inset: 0;
        z-index: 9998;
        background: rgba(32, 29, 56, 0.55);
        backdrop-filter: blur(4px);
    `;

    const panel = document.createElement('div');
    panel.style.cssText = `
        position: absolute;
        top: 0; right: 0;
        width: min(320px, 86vw);
        height: 100%;
        background: var(--bg-surface);
        color: var(--text-primary);
        border-left: 1px solid rgba(246, 243, 250, 0.14);
        box-shadow: -12px 0 36px rgba(10, 8, 16, 0.72);
        padding: 24px;
        overflow-y: auto;
        transform: translateX(100%);
        transition: transform 0.28s cubic-bezier(0.22,1,0.36,1);
    `;

    const isLoggedIn = !!(localStorage.getItem('token') && localStorage.getItem('user'));
    const authFooterHtml = isLoggedIn
        ? `<a href="/admin.html" class="btn-nav-primary" style="justify-content:center; padding:12px;">My Dashboard</a>
           <button type="button" onclick="window.logout()" class="btn-nav-ghost" style="justify-content:center; padding:12px; cursor:pointer;">Sign Out</button>`
        : `<a href="/register.html" class="btn-nav-primary" style="justify-content:center; padding:12px;">Sign Up Free</a>
           <a href="/login.html" class="btn-nav-ghost" style="justify-content:center; padding:12px;">Sign In</a>`;

    panel.innerHTML = `
        <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:24px;">
            <a href="/" class="nav-logo" style="font-size:1.1rem;">
                <div class="nav-logo-icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 32 32" fill="none">
                    <path d="M6 11V7.5C6 6.67 6.67 6 7.5 6H11M21 6H24.5C25.33 6 26 6.67 26 7.5V11M26 21V24.5C26 25.33 25.33 26 24.5 26H21M11 26H7.5C6.67 26 6 25.33 6 24.5V21" stroke="#FFBA47" stroke-width="2.6" stroke-linecap="round"/>
                    <path d="M9.5 16H12L14 11.5L16.5 20.5L19 13.5L20.5 16H22.5" stroke="#F36A78" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
                  </svg>
                </div>
                FrameRaag
            </a>
            <button id="closeDrawer" aria-label="Close menu" style="background:var(--bg-surface-alt);border:var(--stroke-sm);border-radius:10px;cursor:pointer;font-size:1.25rem;color:var(--text-primary);padding:6px 8px;line-height:1;">
                <i class="ph-bold ph-x"></i>
            </button>
        </div>
        <nav style="display:flex; flex-direction:column; gap:6px; margin-bottom:22px;">
            <a href="/" class="nav-link"><i class="ph ph-house"></i> Home</a>
            <a href="/explore.html" class="nav-link"><i class="ph ph-compass"></i> Explore</a>
            <a href="/upload.html" class="nav-link"><i class="ph ph-upload-simple"></i> Upload</a>
            <a href="/about.html" class="nav-link"><i class="ph ph-info"></i> About</a>
            <a href="/feedback.html" class="nav-link"><i class="ph ph-chat-centered-text"></i> Feedback</a>
            <a href="/admin.html" class="nav-link"><i class="ph ph-user-circle"></i> Profile</a>
        </nav>
        <div class="theme-drawer-row" style="display:flex; align-items:center; justify-content:space-between; padding:12px 14px; border:var(--stroke-sm); border-radius:12px; background:var(--bg-canvas); margin-bottom:18px; gap:8px;">
            <span style="font-weight:700; font-size:0.86rem;">Theme</span>
            <div class="theme-segmented" role="group" aria-label="Theme mode">
                <button type="button" class="theme-seg-btn" data-theme-opt="system">System</button>
                <button type="button" class="theme-seg-btn" data-theme-opt="light">Light</button>
                <button type="button" class="theme-seg-btn" data-theme-opt="dark">Dark</button>
            </div>
        </div>
        <div style="display:flex; flex-direction:column; gap:10px; padding-top:18px; border-top:var(--stroke-sm);">
            ${authFooterHtml}
        </div>
    `;

    drawer.appendChild(panel);
    document.body.appendChild(drawer);

    const openDrawer = () => {
        drawer.style.display = 'block';
        hamburger.setAttribute('aria-expanded', 'true');
        requestAnimationFrame(() => { panel.style.transform = 'translateX(0)'; });
        document.body.style.overflow = 'hidden';
    };

    const closeDrawer = () => {
        panel.style.transform = 'translateX(100%)';
        hamburger.setAttribute('aria-expanded', 'false');
        setTimeout(() => { drawer.style.display = 'none'; }, 280);
        document.body.style.overflow = '';
    };

    hamburger.onclick = openDrawer;
    drawer.addEventListener('click', e => { if (e.target === drawer) closeDrawer(); });
    panel.querySelector('#closeDrawer').onclick = closeDrawer;
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && drawer.style.display === 'block') closeDrawer();
    });
    panel.querySelectorAll('[data-theme-opt]').forEach((btn) => {
        btn.addEventListener('click', () => {
            window.setThemeMode?.(btn.getAttribute('data-theme-opt'));
        });
    });

    // Show hamburger on mobile
    const styleTag = document.createElement('style');
    styleTag.textContent = `
        @media (max-width: 768px) {
            #hamburgerBtn { display: block !important; }
            .nav-links { display: none !important; }
            .nav-actions { display: none !important; }
            .nav-search { display: none !important; }
        }
    `;
    document.head.appendChild(styleTag);
}

// ═══════════════════════════
//  BACK TO TOP BUTTON
// ═══════════════════════════
function initBackToTop() {
    const btn = document.createElement('button');
    btn.id = 'backToTopBtn';
    btn.setAttribute('aria-label', 'Back to top');
    btn.innerHTML = '<i class="ph-bold ph-arrow-up"></i>';
    btn.style.cssText = `
        position: fixed;
        bottom: 28px;
        right: 28px;
        width: 46px;
        height: 46px;
        background: var(--color-yellow);
        color: var(--color-ink);
        border: var(--stroke-md);
        border-radius: 14px;
        display: none;
        align-items: center;
        justify-content: center;
        font-size: 1.1rem;
        cursor: pointer;
        z-index: 9997;
        box-shadow: var(--shadow-offset-sm);
        transition: all 0.2s;
    `;
    btn.onmouseover = () => { btn.style.background = 'var(--color-violet)'; btn.style.color = 'var(--color-white)'; btn.style.transform = 'translate(-2px, -2px)'; };
    btn.onmouseout = () => { btn.style.background = 'var(--color-yellow)'; btn.style.color = 'var(--color-ink)'; btn.style.transform = ''; };
    btn.onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });
    document.body.appendChild(btn);

    window.addEventListener('scroll', () => {
        btn.style.display = window.scrollY > 400 ? 'flex' : 'none';
    }, { passive: true });
}

// ═══════════════════════════
//  COOKIE CONSENT BANNER
// ═══════════════════════════
function initCookieBanner() {
    if (localStorage.getItem('cookiesAccepted')) return;

    const banner = document.createElement('div');
    banner.id = 'cookieBanner';
    banner.style.cssText = `
        position: fixed;
        bottom: 0;
        left: 0;
        right: 0;
        background: #181424;
        color: #F6F3FA;
        padding: 16px 24px;
        z-index: 99999;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
        border-top: 1px solid rgba(246, 243, 250, 0.14);
        font-family: 'Inter', sans-serif;
        animation: slideUpIn 0.4s ease forwards;
    `;
    banner.innerHTML = `
        <div style="display:flex; align-items:center; gap:12px; flex:1; min-width:0;">
            <span style="font-size:1.3rem;">🍪</span>
            <p style="font-size:0.82rem; font-weight:500; line-height:1.5; color:rgba(246,243,250,0.85); margin:0;">
                We use cookies to improve your experience and analyze usage. By continuing, you agree to our 
                <a href="/privacy.html" style="color:var(--color-gold, #FFBA47); font-weight:700;">Privacy Policy</a>.
            </p>
        </div>
        <div style="display:flex; gap:10px; flex-shrink:0;">
            <button id="cookieDecline" style="padding:8px 16px; background:transparent; color:rgba(246,243,250,0.75); border:1px solid rgba(246,243,250,0.22); border-radius:6px; cursor:pointer; font-size:0.8rem; font-weight:600; font-family:inherit;">Decline</button>
            <button id="cookieAccept" style="padding:8px 18px; background:var(--color-gold, #FFBA47); color:#100E18; border:none; border-radius:6px; cursor:pointer; font-size:0.8rem; font-weight:700; font-family:inherit;">Accept All</button>
        </div>
    `;
    document.body.appendChild(banner);

    const dismiss = (val) => {
        localStorage.setItem('cookiesAccepted', val);
        banner.style.transform = 'translateY(100%)';
        banner.style.transition = 'transform 0.3s ease';
        setTimeout(() => banner.remove(), 300);
    };

    document.getElementById('cookieAccept').onclick = () => dismiss('yes');
    document.getElementById('cookieDecline').onclick = () => dismiss('no');
}

// ═══════════════════════════
//  PASSWORD SHOW/HIDE TOGGLE
// ═══════════════════════════
function initPasswordToggles() {
    document.querySelectorAll('input[type="password"]').forEach(input => {
        const wrapper = document.createElement('div');
        wrapper.style.cssText = 'position:relative; display:block;';

        input.parentNode.insertBefore(wrapper, input);
        wrapper.appendChild(input);
        input.style.paddingRight = '44px';

        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.innerHTML = '<i class="ph ph-eye"></i>';
        toggle.style.cssText = `
            position: absolute;
            right: 12px;
            top: 50%;
            transform: translateY(-50%);
            background: none;
            border: none;
            cursor: pointer;
            color: var(--brand-gray-500);
            font-size: 1.1rem;
            padding: 4px;
            line-height: 1;
            transition: color 0.15s;
        `;
        toggle.onmouseover = () => toggle.style.color = 'var(--brand-purple)';
        toggle.onmouseout = () => toggle.style.color = 'var(--brand-gray-500)';

        let visible = false;
        toggle.onclick = () => {
            visible = !visible;
            input.type = visible ? 'text' : 'password';
            toggle.innerHTML = visible ? '<i class="ph ph-eye-slash"></i>' : '<i class="ph ph-eye"></i>';
        };

        wrapper.appendChild(toggle);
    });
}

// ═══════════════════════════
//  THEME CONTROL (SYSTEM | LIGHT | DARK)
// ═══════════════════════════
function initDarkMode() {
    const KEY = 'frameraag_theme';
    const resolveTheme = (mode) => {
        if (mode === 'light' || mode === 'dark') return mode;
        return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    };

    const syncControls = (mode) => {
        document.querySelectorAll('[data-theme-opt]').forEach((b) => {
            const active = b.getAttribute('data-theme-opt') === mode;
            b.classList.toggle('active', active);
            b.setAttribute('aria-pressed', String(active));
        });
    };

    window.setThemeMode = (mode) => {
        const nextMode = (mode === 'light' || mode === 'dark' || mode === 'system') ? mode : 'system';
        try { localStorage.setItem(KEY, nextMode); } catch {}
        const resolved = resolveTheme(nextMode);
        document.documentElement.setAttribute('data-theme', resolved);
        document.documentElement.setAttribute('data-theme-mode', nextMode);
        syncControls(nextMode);
    };

    const initialMode = (() => {
        try {
            const s = localStorage.getItem(KEY);
            return (s === 'light' || s === 'dark' || s === 'system') ? s : 'system';
        } catch { return 'system'; }
    })();
    window.setThemeMode(initialMode);

    window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
        const curMode = document.documentElement.getAttribute('data-theme-mode') || 'system';
        if (curMode === 'system') {
            document.documentElement.setAttribute('data-theme', resolveTheme('system'));
        }
    });

    const buildSegmented = (id) => {
        const wrap = document.createElement('div');
        wrap.id = id;
        wrap.className = 'theme-segmented';
        wrap.setAttribute('role', 'group');
        wrap.setAttribute('aria-label', 'Color theme');
        wrap.innerHTML = `
            <button type="button" class="theme-seg-btn" data-theme-opt="system" title="Match system theme">System</button>
            <button type="button" class="theme-seg-btn" data-theme-opt="light" title="Light mode">Light</button>
            <button type="button" class="theme-seg-btn" data-theme-opt="dark" title="Dark mode">Dark</button>
        `;
        wrap.querySelectorAll('[data-theme-opt]').forEach((b) => {
            b.addEventListener('click', () => window.setThemeMode(b.getAttribute('data-theme-opt')));
        });
        return wrap;
    };

    const actions = document.querySelector('.nav-inner .nav-actions');
    if (actions && !document.getElementById('themeControlNav')) {
        actions.insertBefore(buildSegmented('themeControlNav'), actions.firstChild);
    }

    const edRight = document.querySelector('.ed-topbar-right');
    if (edRight && !document.getElementById('themeControlEditor')) {
        edRight.insertBefore(buildSegmented('themeControlEditor'), edRight.firstChild);
    }

    syncControls(initialMode);
}
