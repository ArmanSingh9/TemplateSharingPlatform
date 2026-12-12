const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '[::1]']);

function detectApiOrigin() {
    if (typeof window === 'undefined') return 'http://localhost:5000';

    const explicit =
        window.__TEMPLATEHUB_CONFIG__?.apiOrigin ||
        document.querySelector('meta[name="templatehub-api-origin"]')?.getAttribute('content');
    if (explicit) return explicit.replace(/\/+$/, '');

    if (LOCAL_HOSTS.has(window.location.hostname)) {
        return `http://${window.location.hostname}:5000`;
    }

    return 'https://templatehub-backend-l9yp.onrender.com';
}

export const API_ORIGIN = detectApiOrigin();
export const API_URL = `${API_ORIGIN}/api`;

export function resolveAssetUrl(url) {
    if (!url || typeof url !== 'string') return '';
    if (url.startsWith('/uploads/')) {
        return `${API_ORIGIN}${url}`;
    }
    return url;
}

let _runtimeConfigPromise = null;
export async function getRuntimeConfig() {
    if (!_runtimeConfigPromise) {
        _runtimeConfigPromise = fetch(`${API_URL}/config`)
            .then((res) => (res.ok ? res.json() : {}))
            .catch(() => ({ googleLoginEnabled: false, googleClientId: null }));
    }
    return _runtimeConfigPromise;
}

if (typeof window !== 'undefined') {
    window.TemplateHubConfig = {
        API_ORIGIN,
        API_URL,
        resolveAssetUrl,
        getRuntimeConfig,
    };
}
