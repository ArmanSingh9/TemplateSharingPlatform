const FAV_FONTS_KEY = 'templatehub_fav_fonts';
const RECENT_FONTS_KEY = 'templatehub_recent_fonts';

export const FONT_LIBRARY = [
    // Sans-Serif & Modern UI (25)
    { family: 'Plus Jakarta Sans', category: 'Sans', scripts: ['latin'] },
    { family: 'Poppins', category: 'Sans', scripts: ['latin', 'devanagari'] },
    { family: 'Inter', category: 'Sans', scripts: ['latin'] },
    { family: 'Roboto', category: 'Sans', scripts: ['latin'] },
    { family: 'Open Sans', category: 'Sans', scripts: ['latin'] },
    { family: 'Montserrat', category: 'Sans', scripts: ['latin'] },
    { family: 'Lato', category: 'Sans', scripts: ['latin'] },
    { family: 'Nunito', category: 'Sans', scripts: ['latin'] },
    { family: 'Raleway', category: 'Sans', scripts: ['latin'] },
    { family: 'Ubuntu', category: 'Sans', scripts: ['latin'] },
    { family: 'Rubik', category: 'Sans', scripts: ['latin'] },
    { family: 'Work Sans', category: 'Sans', scripts: ['latin'] },
    { family: 'DM Sans', category: 'Sans', scripts: ['latin'] },
    { family: 'Manrope', category: 'Sans', scripts: ['latin'] },
    { family: 'Outfit', category: 'Sans', scripts: ['latin'] },
    { family: 'Space Grotesk', category: 'Sans', scripts: ['latin'] },
    { family: 'Quicksand', category: 'Sans', scripts: ['latin'] },
    { family: 'Barlow', category: 'Sans', scripts: ['latin'] },
    { family: 'Mulish', category: 'Sans', scripts: ['latin'] },
    { family: 'Karla', category: 'Sans', scripts: ['latin'] },
    { family: 'Josefin Sans', category: 'Sans', scripts: ['latin'] },
    { family: 'Cabin', category: 'Sans', scripts: ['latin'] },
    { family: 'Fira Sans', category: 'Sans', scripts: ['latin'] },
    { family: 'PT Sans', category: 'Sans', scripts: ['latin'] },
    { family: 'Source Sans 3', category: 'Sans', scripts: ['latin'] },

    // Display & Creative (25)
    { family: 'Fredoka', category: 'Display', scripts: ['latin'] },
    { family: 'Bebas Neue', category: 'Display', scripts: ['latin'] },
    { family: 'Anton', category: 'Display', scripts: ['latin'] },
    { family: 'Oswald', category: 'Display', scripts: ['latin'] },
    { family: 'Righteous', category: 'Display', scripts: ['latin'] },
    { family: 'Bangers', category: 'Display', scripts: ['latin'] },
    { family: 'Luckiest Guy', category: 'Display', scripts: ['latin'] },
    { family: 'Boogaloo', category: 'Display', scripts: ['latin'] },
    { family: 'Syne', category: 'Display', scripts: ['latin'] },
    { family: 'Bricolage Grotesque', category: 'Display', scripts: ['latin'] },
    { family: 'Titan One', category: 'Display', scripts: ['latin'] },
    { family: 'Alfa Slab One', category: 'Display', scripts: ['latin'] },
    { family: 'Archivo Black', category: 'Display', scripts: ['latin'] },
    { family: 'Black Ops One', category: 'Display', scripts: ['latin'] },
    { family: 'Bungee', category: 'Display', scripts: ['latin'] },
    { family: 'Carter One', category: 'Display', scripts: ['latin'] },
    { family: 'Comfortaa', category: 'Display', scripts: ['latin'] },
    { family: 'Concert One', category: 'Display', scripts: ['latin'] },
    { family: 'Creepster', category: 'Display', scripts: ['latin'] },
    { family: 'Fugaz One', category: 'Display', scripts: ['latin'] },
    { family: 'Lilita One', category: 'Display', scripts: ['latin'] },
    { family: 'Lobster', category: 'Display', scripts: ['latin'] },
    { family: 'Passion One', category: 'Display', scripts: ['latin'] },
    { family: 'Patua One', category: 'Display', scripts: ['latin'] },
    { family: 'Russo One', category: 'Display', scripts: ['latin'] },

    // Serif & Editorial (20)
    { family: 'Playfair Display', category: 'Serif', scripts: ['latin'] },
    { family: 'Merriweather', category: 'Serif', scripts: ['latin'] },
    { family: 'Lora', category: 'Serif', scripts: ['latin'] },
    { family: 'PT Serif', category: 'Serif', scripts: ['latin'] },
    { family: 'Libre Baskerville', category: 'Serif', scripts: ['latin'] },
    { family: 'Crimson Text', category: 'Serif', scripts: ['latin'] },
    { family: 'EB Garamond', category: 'Serif', scripts: ['latin'] },
    { family: 'Cormorant Garamond', category: 'Serif', scripts: ['latin'] },
    { family: 'Bitter', category: 'Serif', scripts: ['latin'] },
    { family: 'Arvo', category: 'Serif', scripts: ['latin'] },
    { family: 'Zilla Slab', category: 'Serif', scripts: ['latin'] },
    { family: 'Bodoni Moda', category: 'Serif', scripts: ['latin'] },
    { family: 'Cinzel', category: 'Serif', scripts: ['latin'] },
    { family: 'DM Serif Display', category: 'Serif', scripts: ['latin'] },
    { family: 'Fraunces', category: 'Serif', scripts: ['latin'] },
    { family: 'Spectral', category: 'Serif', scripts: ['latin'] },
    { family: 'Vollkorn', category: 'Serif', scripts: ['latin'] },
    { family: 'Cardo', category: 'Serif', scripts: ['latin'] },
    { family: 'Abril Fatface', category: 'Serif', scripts: ['latin'] },
    { family: 'Yeseva One', category: 'Serif', scripts: ['latin'] },

    // Handwriting & Script (15)
    { family: 'Pacifico', category: 'Script', scripts: ['latin'] },
    { family: 'Dancing Script', category: 'Script', scripts: ['latin'] },
    { family: 'Caveat', category: 'Script', scripts: ['latin'] },
    { family: 'Great Vibes', category: 'Script', scripts: ['latin'] },
    { family: 'Satisfy', category: 'Script', scripts: ['latin'] },
    { family: 'Sacramento', category: 'Script', scripts: ['latin'] },
    { family: 'Shadows Into Light', category: 'Script', scripts: ['latin'] },
    { family: 'Indie Flower', category: 'Script', scripts: ['latin'] },
    { family: 'Amatic SC', category: 'Script', scripts: ['latin'] },
    { family: 'Patrick Hand', category: 'Script', scripts: ['latin'] },
    { family: 'Permanent Marker', category: 'Script', scripts: ['latin'] },
    { family: 'Kalam', category: 'Script', scripts: ['latin', 'devanagari'] },
    { family: 'Yellowtail', category: 'Script', scripts: ['latin'] },
    { family: 'Courgette', category: 'Script', scripts: ['latin'] },
    { family: 'Kaushan Script', category: 'Script', scripts: ['latin'] },

    // Monospace (6)
    { family: 'JetBrains Mono', category: 'Mono', scripts: ['latin'] },
    { family: 'Fira Code', category: 'Mono', scripts: ['latin'] },
    { family: 'Source Code Pro', category: 'Mono', scripts: ['latin'] },
    { family: 'IBM Plex Mono', category: 'Mono', scripts: ['latin'] },
    { family: 'Space Mono', category: 'Mono', scripts: ['latin'] },
    { family: 'Roboto Mono', category: 'Mono', scripts: ['latin'] },

    // Hindi / Devanagari & Punjabi / Gurmukhi & Unicode (18)
    { family: 'Noto Sans Devanagari', category: 'Hindi', scripts: ['devanagari', 'latin'] },
    { family: 'Noto Serif Devanagari', category: 'Hindi', scripts: ['devanagari', 'latin'] },
    { family: 'Mukta', category: 'Hindi', scripts: ['devanagari', 'latin'] },
    { family: 'Hind', category: 'Hindi', scripts: ['devanagari', 'latin'] },
    { family: 'Rozha One', category: 'Hindi', scripts: ['devanagari', 'latin'] },
    { family: 'Teko', category: 'Hindi', scripts: ['devanagari', 'latin'] },
    { family: 'Yatra One', category: 'Hindi', scripts: ['devanagari', 'latin'] },
    { family: 'Eczar', category: 'Hindi', scripts: ['devanagari', 'latin'] },
    { family: 'Tiro Devanagari Hindi', category: 'Hindi', scripts: ['devanagari', 'latin'] },
    { family: 'Noto Sans Gurmukhi', category: 'Punjabi', scripts: ['gurmukhi', 'latin'] },
    { family: 'Noto Serif Gurmukhi', category: 'Punjabi', scripts: ['gurmukhi', 'latin'] },
    { family: 'Mukta Mahee', category: 'Punjabi', scripts: ['gurmukhi', 'latin'] },
    { family: 'Baloo Paaji 2', category: 'Punjabi', scripts: ['gurmukhi', 'latin'] },
    { family: 'Tiro Gurmukhi', category: 'Punjabi', scripts: ['gurmukhi', 'latin'] },
    { family: 'Noto Sans', category: 'Unicode', scripts: ['latin', 'unicode'] },
    { family: 'Noto Sans Arabic', category: 'Unicode', scripts: ['arabic'] },
    { family: 'Noto Sans Tamil', category: 'Unicode', scripts: ['tamil'] },
    { family: 'Noto Sans Bengali', category: 'Unicode', scripts: ['bengali'] },
];

const loadedFamilies = new Set(['Inter', 'Poppins', 'Plus Jakarta Sans']);
const customFonts = [];

export function getAllFonts() {
    return [...customFonts, ...FONT_LIBRARY];
}

export function getFavoriteFonts() {
    try {
        const list = JSON.parse(localStorage.getItem(FAV_FONTS_KEY) || '[]');
        return Array.isArray(list) ? list : [];
    } catch {
        return [];
    }
}

export function toggleFavoriteFont(family) {
    const list = getFavoriteFonts();
    const idx = list.indexOf(family);
    if (idx >= 0) list.splice(idx, 1);
    else list.unshift(family);
    localStorage.setItem(FAV_FONTS_KEY, JSON.stringify(list));
    return idx < 0;
}

export function getRecentFonts() {
    try {
        const list = JSON.parse(localStorage.getItem(RECENT_FONTS_KEY) || '[]');
        return Array.isArray(list) ? list : [];
    } catch {
        return [];
    }
}

export function recordRecentFont(family) {
    if (!family) return;
    const list = [family, ...getRecentFonts().filter((f) => f !== family)].slice(0, 8);
    localStorage.setItem(RECENT_FONTS_KEY, JSON.stringify(list));
}

export async function loadFont(family) {
    if (!family) return;
    if (!loadedFamilies.has(family)) {
        const encoded = encodeURIComponent(family).replace(/%20/g, '+');
        const href = `https://fonts.googleapis.com/css2?family=${encoded}:ital,wght@0,400;0,600;0,700;0,800;1,400;1,700&display=swap`;
        if (!document.querySelector(`link[data-font-family="${family}"]`)) {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = href;
            link.setAttribute('data-font-family', family);
            document.head.appendChild(link);
        }
        loadedFamilies.add(family);
    }

    if (document.fonts && document.fonts.load) {
        try {
            await Promise.race([
                document.fonts.load(`16px "${family}"`),
                new Promise((resolve) => setTimeout(resolve, 1500)),
            ]);
        } catch {
            // fallback gracefully if offline
        }
    }
}

export async function registerCustomFontFile(file) {
    const cleanName = file.name.replace(/\.(ttf|otf|woff2?)$/i, '').replace(/[^a-zA-Z0-9 _-]/g, '').trim() || 'CustomFont';
    const buffer = await file.arrayBuffer();
    const face = new FontFace(cleanName, buffer);
    await face.load();
    document.fonts.add(face);
    loadedFamilies.add(cleanName);
    if (!customFonts.some((f) => f.family === cleanName)) {
        customFonts.unshift({ family: cleanName, category: 'Custom', scripts: ['latin', 'unicode'] });
    }
    return cleanName;
}

export async function ensureFontsReadyForCanvas(canvas) {
    if (!canvas) return;
    const families = new Set();
    canvas.getObjects().forEach((obj) => {
        if (obj.fontFamily) families.add(obj.fontFamily);
    });
    await Promise.all([...families].map((f) => loadFont(f)));
    if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
    }
}
