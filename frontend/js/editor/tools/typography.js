import { loadFont } from './fonts.js';

export const TEXT_COMBINATIONS = [
    {
        id: 'neon-cyber',
        name: 'Neon Cyber',
        preview: 'NEON / STUDIO',
        items: [
            { text: 'NEON', fontSize: 64, fontFamily: 'Righteous', fontWeight: '700', fill: '#75E2BF', effect: 'neon', offsetY: -36 },
            { text: 'CREATIVE STUDIO', fontSize: 22, fontFamily: 'Space Grotesk', fontWeight: '700', fill: '#201D38', charSpacing: 220, offsetY: 30 },
        ],
    },
    {
        id: 'cartoon-pop',
        name: '3D Cartoon Pop',
        preview: 'PLAYFUL 2D',
        items: [
            { text: 'PLAYFUL', fontSize: 68, fontFamily: 'Fredoka', fontWeight: '700', fill: '#FFD35A', effect: '3d', offsetY: -38 },
            { text: 'Design System', fontSize: 28, fontFamily: 'Caveat', fontWeight: '700', fill: '#6142DB', offsetY: 32 },
        ],
    },
    {
        id: 'editorial',
        name: 'Minimal Editorial',
        preview: 'AUTUMN / ISSUE',
        items: [
            { text: 'AUTUMN ISSUE', fontSize: 54, fontFamily: 'Playfair Display', fontWeight: '700', fill: '#201D38', offsetY: -32 },
            { text: 'Crafted typography & modern layouts', fontSize: 20, fontFamily: 'Inter', fontWeight: '400', fill: '#4C476B', offsetY: 28 },
        ],
    },
    {
        id: 'hindi-festival',
        name: 'Hindi Greeting (हिन्दी)',
        preview: 'शुभकामनाएँ',
        items: [
            { text: 'शुभकामनाएँ', fontSize: 58, fontFamily: 'Rozha One', fontWeight: '400', fill: '#FF806E', effect: '3d', offsetY: -32 },
            { text: 'सृजनात्मक डिज़ाइन स्टूडियो', fontSize: 24, fontFamily: 'Noto Sans Devanagari', fontWeight: '700', fill: '#201D38', offsetY: 34 },
        ],
    },
    {
        id: 'punjabi-greeting',
        name: 'Punjabi Greeting (ਪੰਜਾਬੀ)',
        preview: 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ',
        items: [
            { text: 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ', fontSize: 54, fontFamily: 'Baloo Paaji 2', fontWeight: '700', fill: '#6142DB', effect: 'lift', offsetY: -32 },
            { text: 'ਰਚਨਾਤਮਕ ਡਿਜ਼ਾਈਨ', fontSize: 24, fontFamily: 'Noto Sans Gurmukhi', fontWeight: '700', fill: '#201D38', offsetY: 34 },
        ],
    },
];

export const LANGUAGE_SAMPLES = {
    en: { label: 'English', text: 'Your Imagination. Your Design.', font: 'Plus Jakarta Sans' },
    hi: { label: 'हिन्दी (Hindi)', text: 'आपकी कल्पना, आपका डिज़ाइन।', font: 'Noto Sans Devanagari' },
    pa: { label: 'ਪੰਜਾਬੀ (Punjabi)', text: 'ਤੁਹਾਡੀ ਕਲਪਨਾ, ਤੁਹਾਡਾ ਡਿਜ਼ਾਈਨ।', font: 'Noto Sans Gurmukhi' },
};

export function isTextObject(obj) {
    return Boolean(obj && (obj.type === 'textbox' || obj.type === 'i-text' || obj.type === 'text'));
}

export async function addEditableText(cm, preset = 'heading', customCfg = {}) {
    const presets = {
        heading: { text: 'Creative Headline', fontSize: 56, fontWeight: '800', fontFamily: 'Plus Jakarta Sans', width: 420 },
        subheading: { text: 'Design Subheading', fontSize: 34, fontWeight: '600', fontFamily: 'Poppins', width: 360 },
        body: { text: 'Double-click to edit your body text with clean wrapping.', fontSize: 22, fontWeight: '400', fontFamily: 'Inter', width: 340 },
        custom: { text: 'Custom Text Block', fontSize: 38, fontWeight: '700', fontFamily: 'Fredoka', width: 360 },
    };
    const cfg = { ...(presets[preset] || presets.body), ...customCfg };
    await loadFont(cfg.fontFamily);

    const tb = new window.fabric.Textbox(cfg.text, {
        left: cm.logicalWidth / 2 - (cfg.width || 360) / 2,
        top: cm.logicalHeight / 2 - 30,
        width: cfg.width || 360,
        fontSize: cfg.fontSize,
        fontWeight: cfg.fontWeight,
        fontFamily: cfg.fontFamily,
        fill: cfg.fill || '#201D38',
        charSpacing: cfg.charSpacing || 0,
        lineHeight: cfg.lineHeight || 1.2,
    });

    if (cfg.effect) {
        applyTextEffect(tb, cfg.effect);
    }

    cm.canvas.add(tb);
    cm.canvas.setActiveObject(tb);
    cm.canvas.requestRenderAll();
    cm.onChange();
    return tb;
}

export async function addTextCombination(cm, comboId) {
    const combo = TEXT_COMBINATIONS.find((c) => c.id === comboId);
    if (!combo) return;

    const created = [];
    for (const item of combo.items) {
        await loadFont(item.fontFamily);
        const tb = new window.fabric.Textbox(item.text, {
            left: cm.logicalWidth / 2 - 200,
            top: cm.logicalHeight / 2 + (item.offsetY || 0),
            width: 400,
            textAlign: 'center',
            fontSize: item.fontSize,
            fontWeight: item.fontWeight,
            fontFamily: item.fontFamily,
            fill: item.fill,
            charSpacing: item.charSpacing || 0,
        });
        if (item.effect) applyTextEffect(tb, item.effect);
        cm.canvas.add(tb);
        created.push(tb);
    }

    if (created.length > 1) {
        const sel = new window.fabric.ActiveSelection(created, { canvas: cm.canvas });
        cm.canvas.setActiveObject(sel);
    } else if (created[0]) {
        cm.canvas.setActiveObject(created[0]);
    }
    cm.canvas.requestRenderAll();
    cm.onChange();
}

export function applyTextEffect(tb, effectName, intensity = 1) {
    if (!isTextObject(tb)) return;
    const baseColor = typeof tb.fill === 'string' && tb.fill !== 'transparent' ? tb.fill : '#6142DB';

    // Reset previous effect properties
    tb.set({
        shadow: null,
        stroke: null,
        strokeWidth: 0,
        textBackgroundColor: '',
        path: null,
        textEffect: effectName,
    });
    if (tb.fill === 'transparent' || typeof tb.fill !== 'string') {
        tb.set('fill', baseColor);
    }

    switch (effectName) {
        case 'shadow':
            tb.set('shadow', new window.fabric.Shadow({ color: 'rgba(32,29,56,0.35)', blur: 10 * intensity, offsetX: 4, offsetY: 6 }));
            break;
        case 'outline':
            tb.set({ stroke: '#201D38', strokeWidth: Math.max(1, Math.round(2.5 * intensity)), paintFirst: 'stroke' });
            break;
        case 'neon':
            tb.set({
                fill: '#FFFFFF',
                stroke: baseColor,
                strokeWidth: 2,
                paintFirst: 'stroke',
                shadow: new window.fabric.Shadow({ color: baseColor, blur: 22 * intensity, offsetX: 0, offsetY: 0 }),
            });
            break;
        case 'glow':
            tb.set('shadow', new window.fabric.Shadow({ color: '#FFD35A', blur: 18 * intensity, offsetX: 0, offsetY: 0 }));
            break;
        case 'hollow':
            tb.set({ fill: 'transparent', stroke: baseColor, strokeWidth: Math.max(1.5, 2.5 * intensity), paintFirst: 'stroke' });
            break;
        case 'lift':
            tb.set('shadow', new window.fabric.Shadow({ color: 'rgba(32,29,56,0.45)', blur: 20 * intensity, offsetX: 0, offsetY: 10 }));
            break;
        case 'echo':
            tb.set('shadow', new window.fabric.Shadow({ color: '#83D5FF', blur: 0, offsetX: 6 * intensity, offsetY: 6 * intensity }));
            break;
        case 'highlight':
            tb.set('textBackgroundColor', '#FFD35A');
            break;
        case 'gradient':
            tb.set('fill', new window.fabric.Gradient({
                type: 'linear',
                coords: { x1: 0, y1: 0, x2: tb.width || 300, y2: 0 },
                colorStops: [
                    { offset: 0, color: '#6142DB' },
                    { offset: 0.5, color: '#FF806E' },
                    { offset: 1, color: '#FFD35A' },
                ],
            }));
            break;
        case '3d':
            tb.set({
                stroke: '#201D38',
                strokeWidth: 2.5,
                paintFirst: 'stroke',
                shadow: new window.fabric.Shadow({ color: '#201D38', blur: 0, offsetX: 5 * intensity, offsetY: 5 * intensity }),
            });
            break;
        case 'curved': {
            const w = Math.max(200, tb.width || 320);
            const path = new window.fabric.Path(`M 0 60 Q ${w / 2} -20 ${w} 60`, { visible: false });
            tb.set({ path, pathAlign: 'center', pathSide: 'left' });
            break;
        }
        case 'circular': {
            const r = 110;
            const path = new window.fabric.Path(
                `M ${-r}, 0 a ${r},${r} 0 1,1 ${r * 2},0 a ${r},${r} 0 1,1 ${-r * 2},0`,
                { visible: false }
            );
            tb.set({ path, pathAlign: 'center', pathSide: 'left' });
            break;
        }
        default:
            break;
    }
}

export function toggleListFormat(tb, mode = 'bullet') {
    if (!isTextObject(tb)) return;
    const lines = (tb.text || '').split('\n');
    const updated = lines.map((line, i) => {
        const stripped = line.replace(/^(\u2022\s+|\d+\.\s+)/, '');
        if (mode === 'bullet') {
            return line.startsWith('\u2022 ') ? stripped : `\u2022 ${stripped}`;
        }
        const prefix = `${i + 1}. `;
        return /^\d+\.\s+/.test(line) ? stripped : `${prefix}${stripped}`;
    });
    tb.set('text', updated.join('\n'));
}

export function autoFitText(tb) {
    if (!isTextObject(tb)) return;
    const targetW = tb.getScaledWidth();
    const len = Math.max(4, (tb.text || '').length);
    const nextSize = Math.max(14, Math.min(96, Math.round((targetW / len) * 1.75)));
    tb.set({ fontSize: nextSize, scaleX: 1, scaleY: 1 });
}

export function extractTextStyle(tb) {
    if (!isTextObject(tb)) return null;
    return {
        fontFamily: tb.fontFamily,
        fontSize: tb.fontSize,
        fontWeight: tb.fontWeight,
        fontStyle: tb.fontStyle,
        underline: tb.underline,
        linethrough: tb.linethrough,
        fill: tb.fill,
        stroke: tb.stroke,
        strokeWidth: tb.strokeWidth,
        shadow: tb.shadow ? tb.shadow.toObject() : null,
        textBackgroundColor: tb.textBackgroundColor,
        lineHeight: tb.lineHeight,
        charSpacing: tb.charSpacing,
        textAlign: tb.textAlign,
        opacity: tb.opacity,
    };
}

export async function applyExtractedTextStyle(tb, style) {
    if (!isTextObject(tb) || !style) return;
    if (style.fontFamily) await loadFont(style.fontFamily);
    const next = { ...style };
    if (style.shadow) next.shadow = new window.fabric.Shadow(style.shadow);
    tb.set(next);
}
