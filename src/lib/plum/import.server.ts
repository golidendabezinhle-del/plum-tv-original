import { IMPORT_CHUNK_BYTES, parseVideoRange, publicVideoUrl, isPublicAddress, type VideoTransfer } from './import-policy';

// Resolve A/AAAA records, including hosts whose public DNS answer is a CNAME.
// Some signed media hosts use rotating subdomains that point through a CDN alias.
async function resolvePublicAddresses(hostname: string, signal: AbortSignal, depth = 0): Promise<string[]> {
  if (depth > 5) throw new Error('The video host has too many DNS aliases.');
  const results = await Promise.all(['A', 'AAAA'].map(async (type) => {
    const response = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(hostname)}&type=${type}`, {
      headers: { accept: 'application/dns-json' }, signal, redirect: 'manual',
    });
    if (!response.ok) throw new Error('Could not verify the video host. Try again.');
    const body = await response.json() as { Answer?: { type: number; data: string }[] };
    return body.Answer ?? [];
  }));
  const answers = results.flat();
  const addresses = answers.filter((answer) => answer.type === 1 || answer.type === 28).map((answer) => answer.data);
  const aliases = answers.filter((answer) => answer.type === 5).map((answer) => answer.data.replace(/\.$/, ''));
  const nested = await Promise.all(aliases.map((alias) => resolvePublicAddresses(alias, signal, depth + 1)));
  return [...addresses, ...nested.flat()];
}

// Resolve every redirect target before fetching; never send app credentials to a source host.
async function checkHost(url: URL, signal: AbortSignal) {
  const addresses = await resolvePublicAddresses(url.hostname, signal);
  if (!addresses.length || addresses.some((address) => !isPublicAddress(address))) {
    throw new Error('Only public video hosts are allowed.');
  }
}
async function limitedBody(response: Response, limit: number): Promise<Uint8Array> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('The video host returned an empty file.');
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.length;
      if (size > limit) throw new Error('The video host ignored the requested part. Upload the file instead.');
      chunks.push(part.value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const result = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.length; }
  return result;
}

export async function sourcePart(raw: string, start: number, end: number, validator: string | null = null) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45000);
  try {
    let url = publicVideoUrl(raw);
    for (let redirects = 0; redirects <= 4; redirects++) {
      await checkHost(url, ctrl.signal);
      const response = await fetch(url.href, {
        signal: ctrl.signal, redirect: 'manual',
        headers: { Range: `bytes=${start}-${end}`, 'Accept-Encoding': 'identity', ...(validator ? { 'If-Range': validator } : {}) },
      });
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        await response.body?.cancel();
        const location = response.headers.get('location');
        if (!location) break;
        url = publicVideoUrl(new URL(location, url).href);
        continue;
      }
      if (response.status !== 206) {
        await response.body?.cancel();
        if ([401, 403, 404, 410].includes(response.status)) throw new Error('This link expired or access was denied. Paste a fresh, downloadable video link.');
        throw new Error('This host cannot transfer the video in parts, or the file changed. Upload the file instead.');
      }
      const range = parseVideoRange(response.headers.get('content-range'));
      if (range.start !== start || range.end !== Math.min(end, range.total - 1)) {
        await response.body?.cancel();
        throw new Error('The video host returned the wrong part. Import stopped to protect the file.');
      }
      const ct = response.headers.get('content-type') ?? '';
      if (/text\/|html|mpegurl|dash\+xml/i.test(ct)) {
        await response.body?.cancel();
        throw new Error('Use a direct video file, not a web page or live stream.');
      }
      const bytes = await limitedBody(response, Math.min(IMPORT_CHUNK_BYTES, end - start + 1));
      if (bytes.length !== range.end - range.start + 1) throw new Error('The download was interrupted. Try again with a fresh link.');
      const etag = response.headers.get('etag');
      return { bytes, size: range.total, validator: etag && !etag.startsWith('W/') ? etag : response.headers.get('last-modified') };
    }
    throw new Error('The video link redirected too many times.');
  } catch (error) {
    if (ctrl.signal.aborted) throw new Error('The video host took too long. Try again.');
    throw error;
  } finally { clearTimeout(timer); }
}

export function storageConfig(authorization: string | null) {
  const base = process.env['SUPABASE_URL'];
  const apikey = process.env['SUPABASE_PUBLISHABLE_KEY'];
  if (!base || !apikey || !authorization?.startsWith('Bearer ')) throw new Error('Your admin session or storage connection is unavailable. Sign in again.');
  return { base: base.replace(/\/+$/, ''), headers: { authorization, apikey, 'Tus-Resumable': '1.0.0' } };
}

export function uploadAddress(raw: string, base: string) {
  const url = new URL(raw, base);
  const root = new URL(base);
  const prefix = `${root.pathname.replace(/\/$/, '')}/storage/v1/upload/resumable/`;
  const isAllowedHost = url.origin === root.origin || url.hostname.endsWith('.supabase.co');
  if (!isAllowedHost || !url.pathname.startsWith(prefix) || url.username || url.password || url.search || url.hash) {
    throw new Error('Invalid storage transfer.');
  }
  return new URL(url.pathname, root.origin).href;
}


export async function storageRequest(url: string, init: RequestInit) {
  const response = await fetch(url, { ...init, redirect: 'manual', signal: AbortSignal.timeout(45000) });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error('Storage could not accept this transfer. Check available storage and your admin access, then retry.');
  }
  return response;
}

export async function transferOffset(transfer: VideoTransfer, config: ReturnType<typeof storageConfig>) {
  const response = await storageRequest(uploadAddress(transfer.uploadUrl, config.base), { method: 'HEAD', headers: config.headers });
  const metadata = new Map((response.headers.get('upload-metadata') ?? '').split(',').map((pair) => {
    const [key = '', encoded = ''] = pair.trim().split(' ');
    return [key, atob(encoded)];
  }));
  const offset = Number(response.headers.get('upload-offset'));
  if (metadata.get('bucketName') !== 'videos' || metadata.get('objectName') !== transfer.path ||
    Number(response.headers.get('upload-length')) !== transfer.size || !Number.isSafeInteger(offset) ||
    offset < 0 || offset > transfer.size || (offset !== transfer.size && offset % IMPORT_CHUNK_BYTES !== 0)) {
    throw new Error('This storage transfer does not match the video.');
  }
  return offset;
}