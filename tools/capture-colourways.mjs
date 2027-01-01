#!/usr/bin/env node
/**
 * Capture the ten colourway screenshots used by the home page strip and the /designs/ picker.
 *
 * The file names under assets/om/img/colourways/<slug>.webp are the slugs /designs/
 * and index.html already use. They are NOT the kit template folder names, so the map
 * below is explicit rather than derived: 01-burgundy-gold is burgundy-letter, and so on.
 *
 * Output: 780x1688 webp per colourway (a 390x844 viewport at device pixel ratio 2),
 * which is the first screen of the invitation - the sealed envelope - as a guest sees it.
 *
 * Usage:
 *   node tools/capture-colourways.mjs --base http://127.0.0.1:8099
 *   node tools/capture-colourways.mjs --base http://127.0.0.1:8099 --slug terracotta-sand
 *   node tools/capture-colourways.mjs --base http://127.0.0.1:8099 --slug dusty-blue --out /tmp/shots
 *   node tools/capture-colourways.mjs --base http://127.0.0.1:8099 --dry-run
 *
 * Serve the repo first (python3 -m http.server 8099), or pass --base with any host that
 * serves the repository root. Nothing is written unless a capture succeeds.
 *
 * Which page gets captured
 * ------------------------
 * /invitation/ does not select a colourway today: it renders one fixed palette from
 * assets/om/tokens.css and reads only ?o=<uuid> (an order id) from the URL. The ten
 * colourways exist as the ten <slug>-arch.html pages, and those are what the current
 * webps were captured from: a fresh capture of terracotta-sand-arch.html matches
 * assets/om/img/colourways/terracotta-sand.webp. So --source arch is the default.
 *
 * --source kit captures the new-design kit template for the same colour instead
 * (kit/templates/<folder>), which looks different - a cover card, not the gate.
 * --source gate captures --gate-pattern, e.g. '/invitation/?c={slug}', for when the
 * rebuilt gate grows a colourway parameter. The map below still holds, because the
 * slugs are the site-wide names.
 */

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const COLOURWAYS = [
  { slug: 'burgundy-letter', template: '01-burgundy-gold' },
  { slug: 'ivory-blush',     template: '02-ivory-rose' },
  { slug: 'emerald-palace',  template: '03-emerald-gold' },
  { slug: 'midnight-nile',   template: '04-midnight-silver' },
  { slug: 'terracotta-sand', template: '05-terracotta-sand' },
  { slug: 'black-tie',       template: '06-noir-gold' },
  { slug: 'olive-grove',     template: '07-sage-ivory' },
  { slug: 'dusty-blue',      template: '08-dusty-blue' },
  { slug: 'marble-gold',     template: '09-marble-gold' },
  { slug: 'kraft-wax',       template: '10-kraft-wax' },
];

const WIDTH = 390;
const HEIGHT = 844;
const DPR = 2;

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  if (i === -1) return fallback;
  const v = process.argv[i + 1];
  return v && !v.startsWith('--') ? v : true;
}

const base = String(arg('base', 'http://127.0.0.1:8099')).replace(/\/+$/, '');
const only = arg('slug', null);
const outDir = resolve(String(arg('out', 'assets/om/img/colourways')));
const dryRun = Boolean(arg('dry-run', false));
const gatePattern = arg('gate-pattern', null);
const source = String(arg('source', gatePattern ? 'gate' : 'arch'));
if (!['arch', 'kit', 'gate'].includes(source)) {
  console.error('--source must be arch, kit or gate');
  process.exit(2);
}
const settleMs = Number(arg('settle', 1400));
const chrome = process.env.CHROME || 'google-chrome';

const plan = only
  ? String(only).split(',').map((s) => s.trim()).filter(Boolean).map((slug) => {
      const c = COLOURWAYS.find((x) => x.slug === slug);
      if (!c) {
        console.error('Unknown slug: ' + slug);
        console.error('Known slugs: ' + COLOURWAYS.map((x) => x.slug).join(', '));
        process.exit(2);
      }
      return c;
    })
  : COLOURWAYS;

function urlFor(c) {
  if (source === 'gate') {
    const pattern = gatePattern || '/invitation/?c={slug}';
    return base + pattern.replace('{slug}', c.slug).replace('{template}', c.template);
  }
  if (source === 'kit') return base + '/kit/templates/' + c.template + '/index.html';
  return base + '/' + c.slug + '-arch.html';
}

if (dryRun) {
  for (const c of plan) console.log(c.slug.padEnd(16), urlFor(c), '->', join(outDir, c.slug + '.webp'));
  process.exit(0);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function freePort(start = 9411) {
  for (let p = start; p < start + 60; p++) {
    try {
      const r = await fetch('http://127.0.0.1:' + p + '/json/version');
      if (r.ok) continue; // something is already there
    } catch {
      return p;
    }
  }
  throw new Error('no free debugging port');
}

const port = await freePort();
const profile = mkdtempSync(join(tmpdir(), 'om-capture-'));
const proc = spawn(chrome, [
  '--headless=new',
  '--remote-debugging-port=' + port,
  '--disable-gpu',
  '--no-sandbox',
  '--hide-scrollbars',
  '--user-data-dir=' + profile,
  '--window-size=' + WIDTH + ',' + HEIGHT,
  'about:blank',
], { stdio: 'ignore' });

let ws;
try {
  let version;
  for (let i = 0; i < 80; i++) {
    try {
      version = await (await fetch('http://127.0.0.1:' + port + '/json/version')).json();
      break;
    } catch {
      await sleep(250);
    }
  }
  if (!version) throw new Error('chrome did not start');

  ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });

  let seq = 0;
  const pending = new Map();
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      const { res, rej } = pending.get(m.id);
      pending.delete(m.id);
      m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
    }
  });
  const send = (method, params = {}, sessionId) => {
    const id = ++seq;
    const msg = { id, method, params };
    if (sessionId) msg.sessionId = sessionId;
    ws.send(JSON.stringify(msg));
    return new Promise((res, rej) => {
      pending.set(id, { res, rej });
      setTimeout(() => {
        if (pending.has(id)) { pending.delete(id); rej(new Error('timeout on ' + method)); }
      }, 45000);
    });
  };

  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Page.enable', {}, sessionId);
  await send('Emulation.setDeviceMetricsOverride', {
    width: WIDTH, height: HEIGHT, deviceScaleFactor: DPR, mobile: true,
  }, sessionId);

  mkdirSync(outDir, { recursive: true });

  for (const c of plan) {
    const url = urlFor(c);
    const file = join(outDir, c.slug + '.webp');
    await send('Page.navigate', { url }, sessionId);
    // fonts and photographs are the whole picture here; wait for both, then let the
    // entrance animation finish before the shutter.
    await send('Runtime.evaluate', {
      expression: `(async () => {
        const settle = (ms) => new Promise(r => setTimeout(r, ms));
        await Promise.race([
          (async () => {
            await document.fonts.ready;
            await Promise.all([...document.images].map(i => i.complete ? null : new Promise(r => { i.onload = i.onerror = r; })));
          })(),
          settle(6000),
        ]);
      })()`,
      awaitPromise: true,
    }, sessionId);
    await sleep(settleMs);
    const shot = await send('Page.captureScreenshot', {
      format: 'webp', quality: 92, captureBeyondViewport: false,
    }, sessionId);
    const buf = Buffer.from(shot.data, 'base64');
    writeFileSync(file, buf);
    console.log(c.slug.padEnd(16), Math.round(buf.length / 1024) + ' KB', file);
  }

  await send('Target.closeTarget', { targetId });
} finally {
  try { ws && ws.close(); } catch {}
  proc.kill('SIGTERM');
  await sleep(300);
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
}
