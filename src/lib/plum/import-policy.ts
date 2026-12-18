import { z } from 'zod';

export const IMPORT_CHUNK_BYTES = 16 * 1024 * 1024;
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024 * 1024;
export const importUrlSchema = z.object({ url: z.string().trim().url().max(8000), rightsConfirmed: z.literal(true) });
export const transferSchema = z.object({
  url: z.string().trim().url().max(8000),
  uploadUrl: z.string().url().max(2000),
  path: z.string().regex(/^imports\/[0-9a-f-]{36}\.(mp4|webm|mkv|mov|m4v)$/),
  size: z.number().int().positive().max(MAX_IMPORT_BYTES),
  contentType: z.enum(['video/mp4', 'video/webm', 'video/x-matroska', 'video/quicktime']),
  validator: z.string().max(500).nullable(),
});
export type VideoTransfer = z.infer<typeof transferSchema>;

export function isPublicAddress(address: string): boolean {
  if (address.includes(':')) {
    // Only globally routed IPv6 unicast; exclude transition/documentation ranges.
    return /^[23][0-9a-f]{3}:/i.test(address) && !/^(2001:(db8|0):|2002:)/i.test(address);
  }
  const parts = address.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a = 0, b = 0] = parts;
  return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && [0, 168].includes(b)) ||
    (a === 198 && [18, 19, 51].includes(b)) || (a === 203 && b === 0));
}

export function publicVideoUrl(raw: string): URL {
  const url = new URL(raw);
  const host = url.hostname.toLowerCase();
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443') ||
    !host.includes('.') || host.endsWith('.') || /^[\d.]+$/.test(host) || host.includes(':') ||
    /\.(local|internal|localhost|test|invalid)$/.test(host)) {
    throw new Error('Use a public HTTPS video link.');
  }
  return url;
}

export function parseVideoRange(value: string | null) {
  const match = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(value ?? '');
  if (!match) throw new Error('This host does not support importing in parts. Upload the video file instead.');
  const start = Number(match[1]), end = Number(match[2]), total = Number(match[3]);
  if (![start, end, total].every(Number.isSafeInteger) || start > end || end >= total || total > MAX_IMPORT_BYTES) {
    throw new Error('The video is too large or its file size is invalid (maximum 5 GB).');
  }
  return { start, end, total };
}

export function videoFormat(bytes: Uint8Array) {
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    return { extension: 'mp4', contentType: 'video/mp4' as const };
  }
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    const webm = new TextDecoder().decode(bytes.slice(0, 4096)).includes('webm');
    return webm ? { extension: 'webm', contentType: 'video/webm' as const } : { extension: 'mkv', contentType: 'video/x-matroska' as const };
  }
  throw new Error('This link is not a supported video file. Use MP4, WebM or MKV, not a web page or live stream.');
                                   }