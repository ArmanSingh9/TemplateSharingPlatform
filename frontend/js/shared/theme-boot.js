(function () {
    var KEY = 'frameraag_theme';
    function resolveTheme(mode) {
        if (mode === 'light' || mode === 'dark') return mode;
        try {
            return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        } catch (e) {
            return 'light';
        }
    }
    var mode = 'system';
    try {
        var saved = localStorage.getItem(KEY);
        if (saved === 'light' || saved === 'dark' || saved === 'system') {
            mode = saved;
        }
    } catch (e) {}
    var resolved = resolveTheme(mode);
    document.documentElement.setAttribute('data-theme', resolved);
    document.documentElement.setAttribute('data-theme-mode', mode);
})();
