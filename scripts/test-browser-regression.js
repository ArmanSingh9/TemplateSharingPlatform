const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const FRONTEND_ORIGIN = process.env.TEST_FRONTEND_ORIGIN || 'http://localhost:3000';
const CHROME_PATH = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

function findChrome() {
    if (fs.existsSync(CHROME_PATH)) return CHROME_PATH;
    throw new Error(`Chrome executable not found at ${CHROME_PATH}`);
}

class CdpClient {
    constructor(wsUrl) {
        this.ws = new WebSocket(wsUrl);
        this.id = 0;
        this.pending = new Map();
        this.events = [];
    }

    async connect() {
        await new Promise((resolve, reject) => {
            this.ws.addEventListener('open', resolve, { once: true });
            this.ws.addEventListener('error', reject, { once: true });
        });
        this.ws.addEventListener('message', (ev) => {
            const msg = JSON.parse(ev.data);
            if (msg.id && this.pending.has(msg.id)) {
                const { resolve, reject } = this.pending.get(msg.id);
                this.pending.delete(msg.id);
                if (msg.error) reject(new Error(msg.error.message));
                else resolve(msg.result);
            } else if (msg.method) {
                this.events.push(msg);
            }
        });
    }

    send(method, params = {}) {
        const id = ++this.id;
        this.ws.send(JSON.stringify({ id, method, params }));
        return new Promise((resolve, reject) => {
            this.pending.set(id, { resolve, reject });
        });
    }

    async eval(expression) {
        const res = await this.send('Runtime.evaluate', {
            expression,
            awaitPromise: true,
            returnByValue: true,
        });
        if (res.exceptionDetails) {
            throw new Error(res.exceptionDetails.text || JSON.stringify(res.exceptionDetails));
        }
        return res.result?.value;
    }

    async waitFor(fnExpr, timeoutMs = 10000) {
        const start = Date.now();
        while (Date.now() - start < timeoutMs) {
            const val = await this.eval(fnExpr);
            if (val) return val;
            await new Promise((r) => setTimeout(r, 150));
        }
        throw new Error(`Timed out waiting for: ${fnExpr}`);
    }

    close() {
        this.ws.close();
    }
}

function parsePngDimensions(filePath) {
    const buf = fs.readFileSync(filePath);
    assert(buf.length > 24, `Downloaded PNG too small (${buf.length} bytes)`);
    assert.strictEqual(buf.slice(0, 8).toString('hex'), '89504e470d0a1a0a', 'Invalid PNG signature');
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    return { width, height, bytes: buf.length };
}

async function runJourneyAtViewport(cdp, browserCdp, downloadDir, viewport) {
    await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: viewport.width,
        height: viewport.height,
        deviceScaleFactor: 1,
        mobile: viewport.mobile,
    });

    // Clear previous downloads
    for (const f of fs.readdirSync(downloadDir)) {
        fs.unlinkSync(path.join(downloadDir, f));
    }

    // 1. Open Explore -> search PC Repair Shop -> Detail -> Use Template
    await cdp.send('Page.navigate', { url: `${FRONTEND_ORIGIN}/explore.html?search=PC%20Repair%20Shop` });
    await cdp.waitFor(`Boolean(document.querySelector('[data-id="tpl-pc-repair-poster"]'))`, 12000);
    await cdp.eval(`document.querySelector('[data-id="tpl-pc-repair-poster"] a')?.click()`);

    await cdp.waitFor(`Boolean(document.getElementById('useTemplateBtn'))`);
    await cdp.eval(`document.getElementById('useTemplateBtn').click()`);

    // 2. Wait for populated editable canvas (fails on blank artboard or canvas init error)
    await cdp.waitFor(`Boolean(window.__thEditor && window.__thEditor.isReady())`, 12000);
    const initialCheck = await cdp.eval(`(() => {
        const objs = window.__thEditor.cm.canvas.getObjects();
        const status = document.getElementById('saveStatusText')?.textContent;
        const dlDisabled = document.getElementById('downloadBtn')?.disabled;
        return { count: objs.length, status, dlDisabled };
    })()`);
    assert(initialCheck.count >= 10, `Expected populated artboard (>=10 objects), got ${initialCheck.count}`);
    assert.strictEqual(initialCheck.dlDisabled, false, 'Download button must be enabled once ready');

    // 3. Edit known price text layer -> ₹399, Save, Reload, verify persistence
    const updated = await cdp.eval(`(() => {
        const c = window.__thEditor.cm.canvas;
        const priceObj = c.getObjects().find(o => o.layerName === 'Service Prices');
        if (!priceObj) return false;
        priceObj.set('text', '₹399\\n₹999\\n₹699\\n₹2,499');
        c.requestRenderAll();
        c.fire('object:modified', { target: priceObj });
        return true;
    })()`);
    assert.strictEqual(updated, true, 'Must find and edit Service Prices layer');

    // Trigger Save via File -> Save Locally
    await cdp.eval(`document.getElementById('saveBtn').click()`);
    await cdp.waitFor(`document.getElementById('saveStatusText')?.textContent === 'Saved on this device'`, 8000);

    // Reload and verify edited ₹399 persists
    await cdp.send('Page.reload', { ignoreCache: false });
    await cdp.waitFor(`Boolean(window.__thEditor && window.__thEditor.isReady())`, 12000);
    const afterReloadText = await cdp.eval(`(() => {
        const c = window.__thEditor.cm.canvas;
        const priceObj = c.getObjects().find(o => o.layerName === 'Service Prices');
        return priceObj ? priceObj.text : '';
    })()`);
    assert(afterReloadText.includes('₹399'), `Expected ₹399 after reload, got: ${afterReloadText}`);

    // 4. Click Download -> Export PNG (using real CDP mouse event) -> inspect downloaded file on disk
    await cdp.eval(`document.getElementById('downloadBtn').click()`);
    await cdp.waitFor(`document.getElementById('exportModal')?.classList.contains('open')`);
    const btnRect = await cdp.eval(`(() => {
        const r = document.getElementById('exportStartBtn').getBoundingClientRect();
        return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    })()`);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: btnRect.x, y: btnRect.y, button: 'left', clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: btnRect.x, y: btnRect.y, button: 'left', clickCount: 1 });

    const start = Date.now();
    let downloadedPng = null;
    while (Date.now() - start < 10000) {
        const files = fs.readdirSync(downloadDir).filter((f) => !f.endsWith('.crdownload'));
        if (files.length > 0) {
            const candidate = path.join(downloadDir, files[0]);
            if (fs.statSync(candidate).size > 1000) {
                downloadedPng = candidate;
                break;
            }
        }
        await new Promise((r) => setTimeout(r, 200));
    }
    assert(downloadedPng, `Download did not produce a .png file. Debug: ${await cdp.eval(`JSON.stringify({ url: location.href, modalOpen: Boolean(document.getElementById('exportModal')?.classList.contains('open')) })`)} | bEvents=${JSON.stringify(browserCdp?.events?.filter(e=>e.method.startsWith('Browser.download')))} | files=${JSON.stringify(fs.readdirSync(downloadDir))}`);
    const dims = parsePngDimensions(downloadedPng);
    assert.strictEqual(dims.width, 800, `Expected 800px wide PNG, got ${dims.width}`);
    assert.strictEqual(dims.height, 1120, `Expected 1120px tall PNG, got ${dims.height}`);
    assert(dims.bytes > 10000, `Exported PNG looks blank/too small (${dims.bytes} bytes)`);

    // Assert zero runtime exceptions captured
    const runtimeExceptions = cdp.events.filter((e) => e.method === 'Runtime.exceptionThrown');
    assert.strictEqual(runtimeExceptions.length, 0, `Browser exceptions: ${JSON.stringify(runtimeExceptions)}`);

    console.log(`✅ Browser regression passed at ${viewport.width}x${viewport.height}: ${path.basename(downloadedPng)} (${dims.width}x${dims.height}, ${dims.bytes} bytes)`);
}

async function main() {
    const chrome = findChrome();
    const userDataDir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'th-cdp-prof-'));
    const downloadDir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'th-cdp-dl-'));
    const port = 9229;

    const proc = spawn(chrome, [
        '--headless=new',
        `--remote-debugging-port=${port}`,
        `--user-data-dir=${userDataDir}`,
        '--disable-gpu',
        '--no-sandbox',
    ], { stdio: 'ignore' });

    try {
        let targets = null;
        for (let i = 0; i < 30; i++) {
            try {
                const res = await fetch(`http://127.0.0.1:${port}/json/list`);
                targets = await res.json();
                if (targets && targets.length > 0) break;
            } catch {}
            await new Promise((r) => setTimeout(r, 250));
        }
        assert(targets && targets[0]?.webSocketDebuggerUrl, 'Could not connect to Chrome CDP');

        const verRes = await fetch(`http://127.0.0.1:${port}/json/version`);
        const ver = await verRes.json();
        const browserCdp = ver?.webSocketDebuggerUrl ? new CdpClient(ver.webSocketDebuggerUrl) : null;
        if (browserCdp) {
            await browserCdp.connect();
            const tInfo = await browserCdp.send('Target.getTargets');
            const ctxId = tInfo?.targetInfos?.[0]?.browserContextId;
            await browserCdp.send('Browser.setDownloadBehavior', {
                behavior: 'allowAndName',
                downloadPath: downloadDir,
                eventsEnabled: true,
                ...(ctxId ? { browserContextId: ctxId } : {}),
            });
        }

        const cdp = new CdpClient(targets[0].webSocketDebuggerUrl);
        await cdp.connect();
        await cdp.send('Page.enable');
        await cdp.send('Runtime.enable');

        await runJourneyAtViewport(cdp, browserCdp, downloadDir, { width: 1440, height: 900, mobile: false });
        await runJourneyAtViewport(cdp, browserCdp, downloadDir, { width: 390, height: 844, mobile: true });

        cdp.close();
        if (browserCdp) browserCdp.close();
        console.log('ALL_BROWSER_REGRESSION_TESTS_PASSED');
    } finally {
        proc.kill();
        await new Promise((r) => setTimeout(r, 300));
        try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
        try { fs.rmSync(downloadDir, { recursive: true, force: true }); } catch {}
    }
}

main().catch((err) => {
    console.error('❌ Browser regression failed:', err);
    process.exit(1);
});
