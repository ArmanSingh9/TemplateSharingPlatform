export const ELEMENT_CATEGORIES = [
    'All',
    'Arrows',
    'Ribbons',
    'Badges',
    'Bubbles',
    'Stars & Dividers',
    'Stickers',
];

function makeStarburstPoints(spikes = 12, outerR = 72, innerR = 54) {
    const pts = [];
    for (let i = 0; i < spikes * 2; i++) {
        const r = i % 2 === 0 ? outerR : innerR;
        const a = (Math.PI / spikes) * i - Math.PI / 2;
        pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
    }
    return pts;
}

export const ELEMENTS_CATALOG = [
    {
        id: 'arrow-pointer',
        name: 'Bold Pointer Arrow',
        category: 'Arrows',
        tags: 'arrow pointer direction',
        svgPreview: '<svg viewBox="0 0 40 40"><path d="M5 16H22V9L35 20L22 31V24H5Z" fill="#FFD35A" stroke="#201D38" stroke-width="2.5" stroke-linejoin="round"/></svg>',
        create(cx, cy) {
            return new window.fabric.Polygon([
                { x: 0, y: 12 }, { x: 75, y: 12 }, { x: 75, y: 0 },
                { x: 115, y: 24 }, { x: 75, y: 48 }, { x: 75, y: 36 }, { x: 0, y: 36 },
            ], {
                left: cx - 58, top: cy - 24,
                fill: '#FFD35A', stroke: '#201D38', strokeWidth: 3,
                layerName: 'Pointer Arrow',
            });
        },
    },
    {
        id: 'arrow-curved',
        name: 'Curved Arrow',
        category: 'Arrows',
        tags: 'arrow curve hand drawn',
        svgPreview: '<svg viewBox="0 0 40 40"><path d="M7 28C10 12 24 10 31 18M24 19L32 19L30 11" fill="none" stroke="#6142DB" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        create(cx, cy) {
            return new window.fabric.Path('M 10 70 Q 45 10 105 35 L 90 20 M 105 35 L 88 48', {
                left: cx - 55, top: cy - 35,
                fill: 'transparent', stroke: '#6142DB', strokeWidth: 6, strokeLineCap: 'round', strokeLineJoin: 'round',
                layerName: 'Curved Arrow',
            });
        },
    },
    {
        id: 'ribbon-banner',
        name: 'Banner Ribbon',
        category: 'Ribbons',
        tags: 'ribbon banner label',
        svgPreview: '<svg viewBox="0 0 40 40"><path d="M4 13H36L31 20L36 27H4L9 20Z" fill="#FF806E" stroke="#201D38" stroke-width="2.5" stroke-linejoin="round"/></svg>',
        create(cx, cy) {
            return new window.fabric.Polygon([
                { x: 0, y: 0 }, { x: 200, y: 0 }, { x: 180, y: 28 },
                { x: 200, y: 56 }, { x: 0, y: 56 }, { x: 20, y: 28 },
            ], {
                left: cx - 100, top: cy - 28,
                fill: '#FF806E', stroke: '#201D38', strokeWidth: 3,
                layerName: 'Banner Ribbon',
            });
        },
    },
    {
        id: 'badge-sale-499',
        name: 'Sale ₹499 Badge',
        category: 'Badges',
        tags: 'sale price 499 badge offer',
        svgPreview: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="15" fill="#FFD35A" stroke="#201D38" stroke-width="2.5"/><text x="20" y="23" text-anchor="middle" font-size="8" font-weight="800" fill="#201D38">₹499</text></svg>',
        create(cx, cy) {
            const shape = new window.fabric.Polygon(makeStarburstPoints(12, 74, 58), {
                left: cx - 74, top: cy - 74,
                fill: '#FFD35A', stroke: '#201D38', strokeWidth: 3.5,
                layerName: 'Sale Badge Shape',
            });
            const label = new window.fabric.Textbox('SALE\n₹499', {
                left: cx - 55, top: cy - 30, width: 110,
                fontSize: 26, fontWeight: '800', fontFamily: 'Plus Jakarta Sans',
                fill: '#201D38', textAlign: 'center', lineHeight: 1.05,
                layerName: 'Sale Price Text',
            });
            return [shape, label];
        },
    },
    {
        id: 'badge-pill',
        name: 'Offer Pill Badge',
        category: 'Badges',
        tags: 'badge pill tag offer',
        svgPreview: '<svg viewBox="0 0 40 40"><rect x="4" y="12" width="32" height="16" rx="8" fill="#75E2BF" stroke="#201D38" stroke-width="2.5"/></svg>',
        create(cx, cy) {
            return new window.fabric.Rect({
                left: cx - 75, top: cy - 24, width: 150, height: 48, rx: 24, ry: 24,
                fill: '#75E2BF', stroke: '#201D38', strokeWidth: 3,
                layerName: 'Offer Pill Badge',
            });
        },
    },
    {
        id: 'bubble-speech',
        name: 'Comic Speech Bubble',
        category: 'Bubbles',
        tags: 'speech bubble comic talk',
        svgPreview: '<svg viewBox="0 0 40 40"><path d="M6 8H34V26H18L10 34V26H6Z" fill="#83D5FF" stroke="#201D38" stroke-width="2.5" stroke-linejoin="round"/></svg>',
        create(cx, cy) {
            return new window.fabric.Path('M 16 0 H 164 Q 180 0 180 16 V 84 Q 180 100 164 100 H 64 L 30 132 L 38 100 H 16 Q 0 100 0 84 V 16 Q 0 0 16 0 Z', {
                left: cx - 90, top: cy - 66,
                fill: '#83D5FF', stroke: '#201D38', strokeWidth: 3,
                layerName: 'Speech Bubble',
            });
        },
    },
    {
        id: 'star-sparkle',
        name: '4-Point Sparkle',
        category: 'Stars & Dividers',
        tags: 'star sparkle shine',
        svgPreview: '<svg viewBox="0 0 40 40"><path d="M20 4L24 16L36 20L24 24L20 36L16 24L4 20L16 16Z" fill="#FFD35A" stroke="#201D38" stroke-width="2.5"/></svg>',
        create(cx, cy) {
            return new window.fabric.Path('M 50 0 L 62 38 L 100 50 L 62 62 L 50 100 L 38 62 L 0 50 L 38 38 Z', {
                left: cx - 50, top: cy - 50,
                fill: '#FFD35A', stroke: '#201D38', strokeWidth: 3,
                layerName: '4-Point Sparkle',
            });
        },
    },
    {
        id: 'divider-squiggle',
        name: 'Squiggle Divider',
        category: 'Stars & Dividers',
        tags: 'divider wave squiggle line',
        svgPreview: '<svg viewBox="0 0 40 40"><path d="M4 20Q10 12 16 20T28 20T36 20" fill="none" stroke="#FF806E" stroke-width="3" stroke-linecap="round"/></svg>',
        create(cx, cy) {
            return new window.fabric.Path('M 0 16 Q 20 0 40 16 T 80 16 T 120 16 T 160 16 T 200 16', {
                left: cx - 100, top: cy - 8,
                fill: 'transparent', stroke: '#FF806E', strokeWidth: 5, strokeLineCap: 'round',
                layerName: 'Squiggle Divider',
            });
        },
    },
    {
        id: 'sticker-corner',
        name: 'Photo Corner',
        category: 'Stickers',
        tags: 'photo corner frame bracket',
        svgPreview: '<svg viewBox="0 0 40 40"><path d="M8 32V8H32V16H16V32Z" fill="#FFB8D9" stroke="#201D38" stroke-width="2.5" stroke-linejoin="round"/></svg>',
        create(cx, cy) {
            return new window.fabric.Path('M 0 80 V 0 H 80 V 24 H 24 V 80 Z', {
                left: cx - 40, top: cy - 40,
                fill: '#FFB8D9', stroke: '#201D38', strokeWidth: 3,
                layerName: 'Photo Corner',
            });
        },
    },
    {
        id: 'sticker-bolt',
        name: '2D Lightning Sticker',
        category: 'Stickers',
        tags: 'lightning bolt sticker flash',
        svgPreview: '<svg viewBox="0 0 40 40"><path d="M22 4L10 22H20L17 36L30 18H20Z" fill="#FFD35A" stroke="#201D38" stroke-width="2.5" stroke-linejoin="round"/></svg>',
        create(cx, cy) {
            return new window.fabric.Polygon([
                { x: 38, y: 0 }, { x: 0, y: 54 }, { x: 28, y: 54 },
                { x: 18, y: 96 }, { x: 64, y: 40 }, { x: 34, y: 40 },
            ], {
                left: cx - 32, top: cy - 48,
                fill: '#FFD35A', stroke: '#201D38', strokeWidth: 3,
                layerName: 'Lightning Sticker',
            });
        },
    },
];
