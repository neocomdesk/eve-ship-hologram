import { gunzipSync } from 'node:zlib';

const BINARIES_ORIGIN = 'https://binaries.eveonline.com';
const CLIENT_MANIFEST = `${BINARIES_ORIGIN}/eveclient_TQ.json`;
const FETCH_TIMEOUT_MS = 60_000;
const FETCH_ATTEMPTS = 3;
const RETRY_BACKOFF_MS = 2_000;

export function parseResfileIndex(text) {
  const index = new Map();
  for (const line of text.split('\n')) {
    const [path, cdnPath, md5] = line.trim().split(',');
    if (path && cdnPath && md5) index.set(path.toLowerCase(), { cdnPath, md5 });
  }
  return index;
}

export function resfileIndexCdnPath(appIndexText) {
  const row = appIndexText
    .split('\n')
    .map((line) => line.trim().split(','))
    .find(([path]) => path === 'app:/resfileindex.txt');
  if (!row?.[1]) throw new Error('The EVE client lists no app:/resfileindex.txt');
  return row[1];
}

export async function fetchBytes(url, userAgent) {
  let lastErr;
  for (let attempt = 1; attempt <= FETCH_ATTEMPTS; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': userAgent },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      lastErr = err;
      if (attempt < FETCH_ATTEMPTS) {
        await new Promise((r) => setTimeout(r, RETRY_BACKOFF_MS * attempt));
      }
    }
  }
  throw lastErr;
}

function unpacked(bytes) {
  return bytes[0] === 0x1f && bytes[1] === 0x8b ? gunzipSync(bytes) : bytes;
}

export async function fetchResfileIndex(userAgent) {
  const { build } = JSON.parse(await fetchBytes(CLIENT_MANIFEST, userAgent));
  if (!/^\d+$/.test(String(build))) throw new Error(`${CLIENT_MANIFEST} names no client build`);
  const appIndex = await fetchBytes(`${BINARIES_ORIGIN}/eveonline_${build}.txt`, userAgent);
  const cdnPath = resfileIndexCdnPath(unpacked(appIndex).toString('utf8'));
  const resIndex = await fetchBytes(`${BINARIES_ORIGIN}/${cdnPath}`, userAgent);
  return { build: Number(build), index: parseResfileIndex(unpacked(resIndex).toString('utf8')) };
}
