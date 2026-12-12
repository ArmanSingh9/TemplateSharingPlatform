import { BATCH_A_TEMPLATES } from './batches/batchA.js';
import { BATCH_B_TEMPLATES } from './batches/batchB.js';
import { BATCH_C_TEMPLATES } from './batches/batchC.js';
import { BATCH_D_TEMPLATES } from './batches/batchD.js';
import { BATCH_E_TEMPLATES } from './batches/batchE.js';
import { BATCH_F_TEMPLATES } from './batches/batchF.js';
import { BATCH_G_TEMPLATES } from './batches/batchG.js';
import { BATCH_H_TEMPLATES } from './batches/batchH.js';

const previewCache = new Map();

function makeGameplaySvgDataUrl() {
    const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#1E1B4B"/>
          <stop offset="55%" stop-color="#4C1D95"/>
          <stop offset="100%" stop-color="#0F172A"/>
        </linearGradient>
        <radialGradient id="sun" cx="68%" cy="38%" r="32%">
          <stop offset="0%" stop-color="#FFD35A"/>
          <stop offset="55%" stop-color="#FF806E"/>
          <stop offset="100%" stop-color="#FF806E" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="1280" height="720" fill="url(#sky)"/>
      <circle cx="880" cy="270" r="240" fill="url(#sun)"/>
      <path d="M0 540 L260 390 L480 490 L760 300 L1030 470 L1280 350 L1280 720 L0 720 Z" fill="#17142B"/>
      <path d="M520 560 L790 420 L1100 580 L1280 480 L1280 720 L480 720 Z" fill="#0D0B1A"/>
      <rect x="740" y="250" width="22" height="110" rx="8" fill="#75E2BF" opacity="0.85"/>
      <circle cx="960" cy="220" r="10" fill="#83D5FF"/>
      <circle cx="1040" cy="180" r="6" fill="#FFD35A"/>
      <circle cx="820" cy="140" r="8" fill="#FFB8D9"/>
    </svg>`.trim();
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const STARTER_TEMPLATES = [
    {
        _id: 'tpl-pc-repair-poster',
        title: 'PC Repair Shop Poster',
        description: 'Bold 2D poster for computer & laptop repair shops with editable services, prices, and contact phone number.',
        category: 'Posters',
        subcategory: 'Business Poster',
        color: 'yellow',
        orientation: 'portrait',
        fileFormat: 'TEMPLATE',
        isEditable: true,
        width: 800,
        height: 1120,
        uploadedBy: { name: 'TemplateHub Studio' },
        downloads: 142,
        averageRating: 4.9,
        ratingsCount: 18,
        createdAt: '2026-12-01T10:00:00.000Z',
        quickEditFields: [
            { key: 'shopName', label: 'Shop Name', type: 'text', layerName: 'Shop Name', maxFontSize: 24, minFontSize: 14 },
            { key: 'services', label: 'Services', type: 'textarea', layerName: 'Services List', maxFontSize: 28, minFontSize: 16 },
            { key: 'prices', label: 'Prices', type: 'textarea', layerName: 'Service Prices', maxFontSize: 28, minFontSize: 16 },
            { key: 'phone', label: 'Phone', type: 'text', layerName: 'Phone Number', maxFontSize: 34, minFontSize: 18 },
            { key: 'photo', label: 'Shop / Service Photo', type: 'image', layerName: 'Shop Photo', insertBox: { left: 530, top: 68, width: 190, height: 150 } },
            { key: 'themeColor', label: 'Theme Colour', type: 'color', targetLayers: ['Top Header Block', 'Service Prices', 'Services Heading'], defaultValue: '#6142DB' },
        ],
        canvasJSON: {
            version: '5.3.1',
            background: '#FFF9EF',
            objects: [
                {
                    type: 'rect', layerName: 'Top Header Block',
                    left: 40, top: 40, width: 720, height: 220, rx: 22, ry: 22,
                    fill: '#6142DB', stroke: '#201D38', strokeWidth: 4,
                },
                {
                    type: 'rect', layerName: 'Shop Badge Pill',
                    left: 72, top: 68, width: 220, height: 42, rx: 21, ry: 21,
                    fill: '#FFD35A', stroke: '#201D38', strokeWidth: 3,
                },
                {
                    type: 'textbox', layerName: 'Shop Name',
                    left: 84, top: 77, width: 196, text: 'TECHFIX PRO',
                    fontSize: 22, fontWeight: '800', fontFamily: 'Plus Jakarta Sans',
                    fill: '#201D38', textAlign: 'center',
                },
                {
                    type: 'textbox', layerName: 'Main Poster Headline',
                    left: 72, top: 126, width: 656, text: 'FAST & RELIABLE PC REPAIR',
                    fontSize: 48, fontWeight: '800', fontFamily: 'Plus Jakarta Sans',
                    fill: '#FFFFFF', textAlign: 'left', lineHeight: 1.1,
                },
                {
                    type: 'rect', layerName: 'Services Card',
                    left: 40, top: 290, width: 720, height: 520, rx: 24, ry: 24,
                    fill: '#FFFFFF', stroke: '#201D38', strokeWidth: 4,
                },
                {
                    type: 'textbox', layerName: 'Services Heading',
                    left: 76, top: 324, width: 400, text: 'POPULAR SERVICES',
                    fontSize: 28, fontWeight: '800', fontFamily: 'Poppins',
                    fill: '#6142DB',
                },
                {
                    type: 'textbox', layerName: 'Prices Heading',
                    left: 520, top: 324, width: 200, text: 'STARTING AT',
                    fontSize: 28, fontWeight: '800', fontFamily: 'Poppins',
                    fill: '#FF806E', textAlign: 'right',
                },
                {
                    type: 'rect', layerName: 'Services Divider',
                    left: 76, top: 372, width: 648, height: 4,
                    fill: '#201D38',
                },
                {
                    type: 'textbox', layerName: 'Services List',
                    left: 76, top: 404, width: 440,
                    text: '• Screen & Hinge Replacement\n• SSD & RAM Speed Upgrade\n• Virus Removal & OS Install\n• Custom Gaming PC Assembly',
                    fontSize: 28, fontWeight: '600', fontFamily: 'Inter',
                    fill: '#201D38', lineHeight: 1.75,
                },
                {
                    type: 'textbox', layerName: 'Service Prices',
                    left: 530, top: 404, width: 190,
                    text: '₹1,499\n₹999\n₹699\n₹2,499',
                    fontSize: 28, fontWeight: '800', fontFamily: 'Plus Jakarta Sans',
                    fill: '#6142DB', textAlign: 'right', lineHeight: 1.75,
                },
                {
                    type: 'rect', layerName: 'Same-Day Banner',
                    left: 40, top: 836, width: 720, height: 84, rx: 18, ry: 18,
                    fill: '#75E2BF', stroke: '#201D38', strokeWidth: 4,
                },
                {
                    type: 'textbox', layerName: 'Turnaround Note',
                    left: 60, top: 862, width: 680,
                    text: 'FREE DIAGNOSTICS  •  SAME-DAY TURNAROUND',
                    fontSize: 24, fontWeight: '800', fontFamily: 'Poppins',
                    fill: '#201D38', textAlign: 'center',
                },
                {
                    type: 'rect', layerName: 'Contact Footer Bar',
                    left: 40, top: 944, width: 720, height: 132, rx: 22, ry: 22,
                    fill: '#FFD35A', stroke: '#201D38', strokeWidth: 4,
                },
                {
                    type: 'textbox', layerName: 'Phone Number',
                    left: 60, top: 974, width: 680,
                    text: 'Call / WhatsApp: +91 98765 43210',
                    fontSize: 34, fontWeight: '800', fontFamily: 'Plus Jakarta Sans',
                    fill: '#201D38', textAlign: 'center',
                },
                {
                    type: 'textbox', layerName: 'Shop Address',
                    left: 60, top: 1024, width: 680,
                    text: 'Shop 14, Nehru Place Tech Market • Open 10 AM – 8 PM',
                    fontSize: 20, fontWeight: '600', fontFamily: 'Inter',
                    fill: '#201D38', textAlign: 'center',
                },
            ],
        },
    },
    {
        _id: 'tpl-hindi-birthday-invite',
        title: 'Hindi-English Birthday Invitation',
        description: 'Bilingual Hindi & English birthday invitation card with editable celebrant name, date, time, and venue.',
        category: 'Birthday Cards',
        subcategory: 'Bilingual Invite',
        color: 'pink',
        orientation: 'portrait',
        fileFormat: 'TEMPLATE',
        isEditable: true,
        width: 900,
        height: 1200,
        uploadedBy: { name: 'TemplateHub Studio' },
        downloads: 98,
        averageRating: 4.8,
        ratingsCount: 14,
        createdAt: '2026-12-03T12:00:00.000Z',
        quickEditFields: [
            { key: 'name', label: 'Name', type: 'text', layerName: 'Celebrant Name', maxFontSize: 64, minFontSize: 26 },
            { key: 'date', label: 'Date & Time', type: 'textarea', layerName: 'Event Date & Time', maxFontSize: 32, minFontSize: 18 },
            { key: 'venue', label: 'Venue', type: 'textarea', layerName: 'Event Venue', maxFontSize: 28, minFontSize: 16 },
            { key: 'photo', label: 'Photo', type: 'image', layerName: 'Celebrant Photo', insertBox: { left: 375, top: 312, width: 150, height: 150 } },
        ],
        canvasJSON: {
            version: '5.3.1',
            background: '#FFF9EF',
            objects: [
                {
                    type: 'rect', layerName: 'Outer Celebration Border',
                    left: 36, top: 36, width: 828, height: 1128, rx: 32, ry: 32,
                    fill: '#FFFFFF', stroke: '#201D38', strokeWidth: 5,
                },
                {
                    type: 'rect', layerName: 'Top Banner Card',
                    left: 72, top: 72, width: 756, height: 210, rx: 24, ry: 24,
                    fill: '#FFB8D9', stroke: '#201D38', strokeWidth: 4,
                },
                {
                    type: 'textbox', layerName: 'Hindi Greeting Header',
                    left: 92, top: 108, width: 716,
                    text: 'जन्मदिन की हार्दिक शुभकामनाएँ',
                    fontSize: 48, fontWeight: '700', fontFamily: 'Noto Sans Devanagari',
                    fill: '#201D38', textAlign: 'center',
                },
                {
                    type: 'textbox', layerName: 'English Invitation Subtitle',
                    left: 92, top: 196, width: 716,
                    text: 'YOU ARE CORDIALLY INVITED TO CELEBRATE',
                    fontSize: 22, fontWeight: '800', fontFamily: 'Poppins',
                    fill: '#6142DB', textAlign: 'center',
                },
                {
                    type: 'circle', layerName: 'Decorative Sunburst Circle',
                    left: 375, top: 312, radius: 75,
                    fill: '#FFD35A', stroke: '#201D38', strokeWidth: 4,
                },
                {
                    type: 'textbox', layerName: 'Celebrant Age Badge',
                    left: 390, top: 360, width: 120,
                    text: '21ST',
                    fontSize: 42, fontWeight: '800', fontFamily: 'Fredoka',
                    fill: '#201D38', textAlign: 'center',
                },
                {
                    type: 'textbox', layerName: 'Celebrant Name',
                    left: 80, top: 500, width: 740,
                    text: 'AARAV SHARMA',
                    fontSize: 64, fontWeight: '800', fontFamily: 'Plus Jakarta Sans',
                    fill: '#6142DB', textAlign: 'center',
                },
                {
                    type: 'rect', layerName: 'Event Details Card',
                    left: 80, top: 620, width: 740, height: 340, rx: 24, ry: 24,
                    fill: '#83D5FF', stroke: '#201D38', strokeWidth: 4,
                },
                {
                    type: 'textbox', layerName: 'Event Date & Time',
                    left: 110, top: 664, width: 680,
                    text: 'DATE: Saturday, 24 Oct 2026\nTIME: 7:00 PM Onwards',
                    fontSize: 32, fontWeight: '800', fontFamily: 'Poppins',
                    fill: '#201D38', textAlign: 'center', lineHeight: 1.5,
                },
                {
                    type: 'textbox', layerName: 'Event Venue',
                    left: 110, top: 800, width: 680,
                    text: 'VENUE: The Royal Orchid Banquet\nSector 17, Chandigarh',
                    fontSize: 28, fontWeight: '700', fontFamily: 'Inter',
                    fill: '#201D38', textAlign: 'center', lineHeight: 1.45,
                },
                {
                    type: 'rect', layerName: 'RSVP Footer Pill',
                    left: 140, top: 1004, width: 620, height: 96, rx: 48, ry: 48,
                    fill: '#75E2BF', stroke: '#201D38', strokeWidth: 4,
                },
                {
                    type: 'textbox', layerName: 'RSVP Contact',
                    left: 160, top: 1034, width: 580,
                    text: 'Dinner, Music & Cake • RSVP: +91 98111 22334',
                    fontSize: 24, fontWeight: '800', fontFamily: 'Poppins',
                    fill: '#201D38', textAlign: 'center',
                },
            ],
        },
    },
    {
        _id: 'tpl-ps5-livestream-thumb',
        title: 'PS5 Livestream Thumbnail',
        description: 'High-contrast 16:9 YouTube gaming thumbnail with editable stream title and replaceable gameplay background image.',
        category: 'YouTube Thumbnails',
        subcategory: 'Gaming Stream',
        color: 'violet',
        orientation: 'landscape',
        fileFormat: 'TEMPLATE',
        isEditable: true,
        width: 1280,
        height: 720,
        uploadedBy: { name: 'TemplateHub Studio' },
        downloads: 215,
        averageRating: 5.0,
        ratingsCount: 27,
        createdAt: '2026-12-05T15:30:00.000Z',
        quickEditFields: [
            { key: 'title', label: 'Stream Title', type: 'textarea', layerName: 'Stream Title', maxFontSize: 92, minFontSize: 40 },
            { key: 'subtitle', label: 'Subtitle', type: 'text', layerName: 'Stream Subtitle', maxFontSize: 28, minFontSize: 16 },
            { key: 'photo', label: 'Gameplay Photo', type: 'image', layerName: 'Gameplay Screenshot (Replaceable)' },
        ],
        canvasJSON: {
            version: '5.3.1',
            background: '#161329',
            objects: [
                {
                    type: 'image', layerName: 'Gameplay Screenshot (Replaceable)',
                    left: 0, top: 0, width: 1280, height: 720, scaleX: 1, scaleY: 1,
                    src: makeGameplaySvgDataUrl(),
                },
                {
                    type: 'rect', layerName: 'Left Readability Overlay',
                    left: 0, top: 0, width: 690, height: 720,
                    fill: 'rgba(22, 19, 41, 0.72)',
                },
                {
                    type: 'rect', layerName: 'Live Status Badge',
                    left: 60, top: 64, width: 220, height: 60, rx: 14, ry: 14,
                    fill: '#FF806E', stroke: '#201D38', strokeWidth: 4,
                },
                {
                    type: 'textbox', layerName: 'Live Badge Label',
                    left: 70, top: 76, width: 200,
                    text: 'PS5 LIVE',
                    fontSize: 32, fontWeight: '800', fontFamily: 'Plus Jakarta Sans',
                    fill: '#201D38', textAlign: 'center',
                },
                {
                    type: 'textbox', layerName: 'Stream Title',
                    left: 60, top: 164, width: 620,
                    text: 'BOSS RUSH\nNIGHTMARE',
                    fontSize: 92, fontWeight: '800', fontFamily: 'Bebas Neue',
                    fill: '#FFD35A', stroke: '#201D38', strokeWidth: 3, lineHeight: 1.0,
                },
                {
                    type: 'rect', layerName: 'Subtitle Pill',
                    left: 60, top: 416, width: 460, height: 66, rx: 14, ry: 14,
                    fill: '#75E2BF', stroke: '#201D38', strokeWidth: 4,
                },
                {
                    type: 'textbox', layerName: 'Stream Subtitle',
                    left: 76, top: 432, width: 428,
                    text: '4K 60FPS • NO DAMAGE RUN',
                    fontSize: 28, fontWeight: '800', fontFamily: 'Poppins',
                    fill: '#201D38', textAlign: 'center',
                },
                {
                    type: 'rect', layerName: 'Channel Tag Bar',
                    left: 60, top: 580, width: 340, height: 64, rx: 32, ry: 32,
                    fill: '#6142DB', stroke: '#FFFFFF', strokeWidth: 3,
                },
                {
                    type: 'textbox', layerName: 'Channel Handle',
                    left: 80, top: 596, width: 300,
                    text: '@ARMANPLAYS',
                    fontSize: 26, fontWeight: '800', fontFamily: 'Space Grotesk',
                    fill: '#FFFFFF', textAlign: 'center',
                },
            ],
        },
    },
];

export function getStarterTemplates() {
    return [
        ...STARTER_TEMPLATES,
        ...BATCH_A_TEMPLATES,
        ...BATCH_B_TEMPLATES,
        ...BATCH_C_TEMPLATES,
        ...BATCH_D_TEMPLATES,
        ...BATCH_E_TEMPLATES,
        ...BATCH_F_TEMPLATES,
        ...BATCH_G_TEMPLATES,
        ...BATCH_H_TEMPLATES,
    ];
}

export function getStarterTemplateById(id) {
    return getStarterTemplates().find((t) => t._id === id) || null;
}

export async function generateStarterPreview(template) {
    if (!template || !template.canvasJSON) return '';
    if (previewCache.has(template._id)) return previewCache.get(template._id);
    const dataUrl = await renderCanvasJSONToDataUrl(template.canvasJSON, template.width, template.height, 480);
    if (dataUrl) previewCache.set(template._id, dataUrl);
    return dataUrl;
}

export async function renderCanvasJSONToDataUrl(canvasJSON, logicalW = 800, logicalH = 600, targetWidth = 480) {
    if (!canvasJSON || typeof window === 'undefined' || !window.fabric) return '';
    const scale = targetWidth / (logicalW || 800);
    const targetH = Math.round((logicalH || 600) * scale);

    const el = document.createElement('canvas');
    el.width = targetWidth;
    el.height = targetH;
    const staticCanvas = new window.fabric.StaticCanvas(el, {
        width: targetWidth,
        height: targetH,
    });

    await new Promise((resolve) => {
        staticCanvas.loadFromJSON(canvasJSON, () => {
            staticCanvas.setZoom(scale);
            staticCanvas.renderAll();
            resolve();
        });
    });

    const dataUrl = staticCanvas.toDataURL({ format: 'png', quality: 0.94 });
    staticCanvas.dispose();
    return dataUrl;
}

function fitFontSizeForText(text, boxWidth, maxSize, minSize, lineCountCap = 4) {
    const str = String(text || '');
    const lines = str.split('\n');
    const longest = Math.max(1, ...lines.map((l) => l.length));
    // Approximate average character width (~0.56 * fontSize) and adjust for multiline length
    const widthFit = Math.floor((boxWidth * 1.45) / Math.max(8, longest * 0.58));
    const linePenalty = lines.length > lineCountCap ? Math.max(0.7, lineCountCap / lines.length) : 1;
    const computed = Math.round(Math.min(maxSize, widthFit) * linePenalty);
    return Math.max(minSize, Math.min(maxSize, computed));
}

export function applyQuickEditsToCanvasJSON(template, values = {}) {
    const cloned = JSON.parse(JSON.stringify(template.canvasJSON));
    const fields = template.quickEditFields || [];

    for (const field of fields) {
        const val = values[field.key];
        if (val === undefined || val === null || val === '') continue;

        if (field.type === 'color' && Array.isArray(field.targetLayers)) {
            cloned.objects.forEach((obj) => {
                if (field.targetLayers.includes(obj.layerName)) {
                    obj.fill = val;
                }
            });
            continue;
        }

        if (field.type === 'image') {
            const existing = cloned.objects.find((o) => o.layerName === field.layerName && o.type === 'image');
            if (existing) {
                existing.src = val;
            } else if (field.insertBox) {
                cloned.objects.push({
                    type: 'image',
                    layerName: field.layerName,
                    left: field.insertBox.left,
                    top: field.insertBox.top,
                    width: field.insertBox.width,
                    height: field.insertBox.height,
                    scaleX: 1,
                    scaleY: 1,
                    src: val,
                });
            }
            continue;
        }

        const targetObj = cloned.objects.find((o) => o.layerName === field.layerName);
        if (targetObj) {
            targetObj.text = String(val);
            if (field.maxFontSize && field.minFontSize) {
                targetObj.fontSize = fitFontSizeForText(
                    val,
                    targetObj.width || 400,
                    field.maxFontSize,
                    field.minFontSize
                );
            }
            // Ensure Hindi (Devanagari) / Punjabi (Gurmukhi) render with a Unicode-capable font
            if (/[\u0900-\u097F]/.test(val) && !String(targetObj.fontFamily || '').includes('Devanagari')) {
                targetObj.fontFamily = 'Noto Sans Devanagari';
            } else if (/[\u0A00-\u0A7F]/.test(val) && !String(targetObj.fontFamily || '').includes('Gurmukhi')) {
                targetObj.fontFamily = 'Noto Sans Gurmukhi';
            }
        }
    }

    return cloned;
}
