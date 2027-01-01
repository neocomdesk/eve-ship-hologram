import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright';

const [dist = 'dist', out = 'render-check-out'] = process.argv.slice(2);
const DATA = process.env.DATA_URL ?? 'https://data.neocomdesk.com/hologram-skins/v7/';
const HULLS = (process.env.HULLS ?? '621,587,12021').split(',').map(Number);
const ANGLE = process.env.ANGLE ?? 'd3d11';
const RENDERER = process.env.RENDERER ?? '';
const MIN_SHIP = Number(process.env.MIN_SHIP ?? 0.03);
const MAX_SHIP = Number(process.env.MAX_SHIP ?? 0.6);
const MIN_HULL = Number(process.env.MIN_HULL ?? 0.03);
const STUB = Buffer.from('UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAdQhCKUof+BiOh/AAA=', 'base64');
const BAD = /Error compiling|CONTEXT_LOST|context lost/i;
const types = { '.js': 'text/javascript', '.html': 'text/html' };

async function fetched(url, tries = 3) {
  try {
    const response = await fetch(url);
    if (response.status < 500 || tries <= 1) return response;
  } catch (error) {
    if (tries <= 1) throw error;
  }
  return fetched(url, tries - 1);
}

const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  try {
    if (path.startsWith('/data/backdrop/')) {
      res.writeHead(200, { 'content-type': 'image/webp' });
      return res.end(STUB);
    }
    if (path.startsWith('/data/')) {
      const r = await fetched(DATA + path.slice(6));
      if (!r.ok) console.log(`data ${r.status} ${path}`);
      res.writeHead(r.status, { 'content-type': r.headers.get('content-type') ?? 'application/octet-stream' });
      return res.end(Buffer.from(await r.arrayBuffer()));
    }
    const file = path.startsWith('/dist/') ? join(resolve(dist), path.slice(6)) : join(import.meta.dirname, 'index.html');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch (error) {
    console.log(`serve ${path}: ${error.message}`);
    res.writeHead(404);
    res.end();
  }
}).listen(0);
const port = await new Promise((done) => server.on('listening', () => done(server.address().port)));

const problems = [];
const browserLog = [];
const browser = await chromium.launch({
  channel: process.env.CHANNEL || undefined,
  args: [
    `--use-angle=${ANGLE}`,
    '--use-gl=angle',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--enable-logging=stderr',
  ],
  logger: {
    isEnabled: (name) => name === 'browser',
    log: (_, __, message) => {
      const text = String(message);
      if (BAD.test(text) || /X\d{4}|HRESULT|ERR:|compile/i.test(text)) browserLog.push(text);
    },
  },
});
await mkdir(out, { recursive: true });
console.log(`browser ${browser.version()}`);

async function shipShare(page, path) {
  await page.evaluate(() => {
    window.held = true;
    const gl = document.getElementById('c').getContext('webgl2');
    gl?.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  });
  const png = (await page.screenshot({ path })).toString('base64');
  await page.evaluate(() => (window.held = false));
  return page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
    ctx.drawImage(bitmap, 0, 0);
    const { data: px } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
    const { width, height } = bitmap;
    const grid = 24;
    const cells = new Array(grid * grid).fill(0);
    let lit = 0;
    for (let i = 0; i < px.length; i += 4) {
      if (Math.max(px[i], px[i + 1], px[i + 2]) <= 16) continue;
      lit++;
      const at = i / 4;
      cells[Math.floor(((at / width) | 0) * grid / height) * grid + Math.floor(((at % width) * grid) / width)]++;
    }
    const full = (width * height) / (grid * grid) / 4;
    return { lit: lit / (width * height), hull: cells.filter((n) => n > full).length / cells.length };
  }, png);
}

for (const type of HULLS) {
  const page = await browser.newPage({ viewport: { width: 720, height: 720 } });
  const log = [];
  page.on('console', (m) => log.push(`${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => log.push(`pageerror: ${e.message}`));
  await page.addInitScript(() => {
    const frame = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (draw) =>
      frame(function run(time) {
        if (window.held) frame(run);
        else draw(time);
      });
    const compile = WebGL2RenderingContext.prototype.compileShader;
    window.hlsl = [];
    WebGL2RenderingContext.prototype.compileShader = function (shader) {
      compile.call(this, shader);
      if (this.getShaderParameter(shader, this.SHADER_TYPE) !== this.FRAGMENT_SHADER) return;
      const translated = this.getExtension('WEBGL_debug_shaders')?.getTranslatedShaderSource(shader);
      if (translated && !window.hlsl.includes(translated)) window.hlsl.push(translated);
    };
  });
  await page.goto(`http://localhost:${port}/?type=${type}`);
  await page.waitForFunction(() => window.ready || window.failed, null, { timeout: 60000 });
  const renderer = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : String(gl?.getParameter(gl.RENDERER));
  });
  await page.waitForTimeout(8000);
  const shares = [await shipShare(page, `${out}/${type}-0.png`)];
  const ready = await page.evaluate(() => !!window.ready && !window.lost);
  const skins = ready ? await page.evaluate((t) => window.hologram.skinsFor?.(t) ?? [], type) : [];
  const skin = skins.find((choice) => choice.materialSetId != null);
  if (skin) {
    await page.evaluate((id) => window.view.setSkin(id), skin.materialSetId);
    await page.waitForTimeout(20000);
    shares.push(await shipShare(page, `${out}/${type}-skin.png`));
  }
  const state = await page.evaluate(() => ({ failed: window.failed ?? null, lost: !!window.lost, hlsl: window.hlsl }));
  for (const [i, text] of state.hlsl.entries()) await writeFile(`${out}/${type}-${i}.hlsl`, text);
  console.log(JSON.stringify({ type, renderer, skin: skin?.materialSetId ?? null, shares, failed: state.failed, lost: state.lost }));
  for (const line of log) if (/^(error|warning)/.test(line) || BAD.test(line)) console.log(`  ${line}`);
  if (RENDERER && !renderer.includes(RENDERER)) problems.push(`${type}: renderer ${renderer}`);
  if (ready && !skin) problems.push(`${type}: the data lists no SKIN`);
  if (state.failed) problems.push(`${type}: ${state.failed}`);
  if (state.lost) problems.push(`${type}: context lost`);
  if (log.some((line) => BAD.test(line))) problems.push(`${type}: console reports a shader or context failure`);
  shares.forEach((share, i) => {
    if (share.lit < MIN_SHIP) problems.push(`${type}: nothing drawn (shot ${i}, ${share.lit.toFixed(4)} lit)`);
    else if (share.lit > MAX_SHIP) problems.push(`${type}: frame flooded (shot ${i}, ${share.lit.toFixed(4)} lit)`);
    else if (share.hull < MIN_HULL) problems.push(`${type}: lights drawn but no hull (shot ${i}, ${share.hull.toFixed(4)} of cells filled)`);
  });
  await page.close();
}
await browser.close();
server.close();
for (const line of browserLog) console.log(`browser: ${line}`);
if (browserLog.some((line) => BAD.test(line))) problems.push('browser log reports a shader or context failure');
if (problems.length) {
  console.error(`FAIL\n${problems.join('\n')}`);
  process.exit(1);
}
console.log('PASS');
