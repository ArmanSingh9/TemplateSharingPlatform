import { applyQuickEditsToCanvasJSON } from '../../templates/starterTemplates.js';
import { renderPageToDataUrl, computePhysicalMm } from '../export/export.js';

export function parseCsv(rawText = '') {
    const text = String(rawText || '').replace(/^\uFEFF/, '');
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        const next = text[i + 1];

        if (inQuotes) {
            if (ch === '"' && next === '"') {
                field += '"';
                i++;
            } else if (ch === '"') {
                inQuotes = false;
            } else {
                field += ch;
            }
            continue;
        }

        if (ch === '"') {
            inQuotes = true;
        } else if (ch === ',') {
            row.push(field.trim());
            field = '';
        } else if (ch === '\r' && next === '\n') {
            row.push(field.trim());
            rows.push(row);
            row = [];
            field = '';
            i++;
        } else if (ch === '\n' || ch === '\r') {
            row.push(field.trim());
            rows.push(row);
            row = [];
            field = '';
        } else {
            field += ch;
        }
    }

    if (field.length > 0 || row.length > 0) {
        row.push(field.trim());
        rows.push(row);
    }

    const nonEmpty = rows.filter((r) => r.some((cell) => cell !== ''));
    if (nonEmpty.length === 0) return { headers: [], rows: [] };

    const headers = nonEmpty[0];
    const dataRows = nonEmpty.slice(1).map((cells, idx) => {
        const obj = {};
        headers.forEach((h, colIdx) => {
            obj[h] = cells[colIdx] !== undefined ? cells[colIdx] : '';
        });
        return { rowNumber: idx + 1, cells: obj };
    });

    return { headers, rows: dataRows };
}

export function validateBulkRows(dataRows, mapping, quickEditFields = []) {
    const primaryField = quickEditFields.find((f) => f.type === 'text' || f.type === 'textarea') || quickEditFields[0];
    const seenPrimary = new Map();

    return dataRows.map((row) => {
        const values = {};
        const issues = [];
        let hasError = false;

        quickEditFields.forEach((f) => {
            const col = mapping[f.key];
            const val = col ? (row.cells[col] ?? '') : '';
            values[f.key] = val;

            if (f === primaryField && !String(val).trim()) {
                hasError = true;
                issues.push(`Blank required field: ${f.label}`);
            } else if (typeof val === 'string' && val.length > 36) {
                issues.push(`Long ${f.label} (${val.length} chars) — auto-fit applied`);
            }
        });

        if (primaryField && values[primaryField.key]) {
            const key = String(values[primaryField.key]).trim().toLowerCase();
            const count = (seenPrimary.get(key) || 0) + 1;
            seenPrimary.set(key, count);
            if (count > 1) {
                issues.push(`Duplicate name (#${count}) — unique filename will be used`);
            }
        }

        return {
            rowNumber: row.rowNumber,
            values,
            issues,
            status: hasError ? 'error' : (issues.length > 0 ? 'warn' : 'ok'),
            selected: !hasError,
        };
    });
}

export function buildUniqueBulkFilename(indexOneBased, rawName, usedCounts, ext = 'png') {
    const prefix = String(indexOneBased).padStart(2, '0');
    let slug = String(rawName || '')
        .trim()
        .toLowerCase()
        .replace(/[^\p{L}\p{N}_-]+/gu, '-')
        .replace(/^-+|-+$/g, '');
    if (!slug) slug = `item-${indexOneBased}`;

    const seen = (usedCounts.get(slug) || 0) + 1;
    usedCounts.set(slug, seen);
    const suffix = seen > 1 ? `-${seen}` : '';
    return `${prefix}-${slug}${suffix}.${ext}`;
}

export async function runBulkExportJob({
    template,
    selectedRows,
    primaryKey,
    format = 'zip',
    dpi = 300,
    signal,
    onProgress,
}) {
    if (!template || !Array.isArray(selectedRows) || selectedRows.length === 0) {
        return { cancelled: false, count: 0, filenames: [] };
    }

    const safeTitle = (template.title || 'bulk-export')
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, '-')
        .replace(/^-+|-+$/g, '');

    if (format === 'pdf') {
        const JsPDF = window.jspdf?.jsPDF;
        if (!JsPDF) throw new Error('PDF library (jsPDF) is not loaded.');
        const { widthMm, heightMm } = computePhysicalMm(template.width, template.height, dpi);
        const orientation = widthMm > heightMm ? 'l' : 'p';
        let pdf = null;

        for (let i = 0; i < selectedRows.length; i++) {
            if (signal?.cancelled) return { cancelled: true, count: i, filenames: [] };
            const r = selectedRows[i];
            onProgress?.(i + 1, selectedRows.length, r.values[primaryKey] || `Row ${r.rowNumber}`);
            const editedJSON = applyQuickEditsToCanvasJSON(template, r.values);
            const dataUrl = await renderPageToDataUrl({
                width: template.width,
                height: template.height,
                canvasJSON: editedJSON,
            }, { format: 'png', quality: 1 });

            if (!pdf) pdf = new JsPDF({ orientation, unit: 'mm', format: [widthMm, heightMm] });
            else pdf.addPage([widthMm, heightMm], orientation);
            pdf.addImage(dataUrl, 'PNG', 0, 0, widthMm, heightMm, undefined, 'FAST');
            await new Promise((res) => setTimeout(res, 0));
        }

        if (signal?.cancelled) return { cancelled: true, count: 0, filenames: [] };
        pdf.save(`${safeTitle}-bulk.pdf`);
        return { cancelled: false, count: selectedRows.length, filenames: [`${safeTitle}-bulk.pdf`] };
    }

    if (!window.JSZip) throw new Error('ZIP library (JSZip) is not loaded.');
    const zip = new window.JSZip();
    const usedCounts = new Map();
    const filenames = [];

    for (let i = 0; i < selectedRows.length; i++) {
        if (signal?.cancelled) return { cancelled: true, count: i, filenames };
        const r = selectedRows[i];
        const label = r.values[primaryKey] || `Row ${r.rowNumber}`;
        onProgress?.(i + 1, selectedRows.length, label);

        const editedJSON = applyQuickEditsToCanvasJSON(template, r.values);
        const dataUrl = await renderPageToDataUrl({
            width: template.width,
            height: template.height,
            canvasJSON: editedJSON,
        }, { format: 'png', quality: 1 });

        const fname = buildUniqueBulkFilename(i + 1, label, usedCounts, 'png');
        filenames.push(fname);
        zip.file(fname, dataUrl.split(',')[1], { base64: true });
        await new Promise((res) => setTimeout(res, 0));
    }

    if (signal?.cancelled) return { cancelled: true, count: 0, filenames };
    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeTitle}-bulk.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);

    return { cancelled: false, count: selectedRows.length, filenames };
}
