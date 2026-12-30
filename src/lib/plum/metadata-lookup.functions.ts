import { createServerFn } from '@tanstack/react-start';
import { requirePlumAdmin } from '@/integrations/plum/auth-middleware';

type CinemetaMeta = {
  id?: string; name?: string; title?: string; type?: string; releaseInfo?: string;
  year?: number | string; description?: string; poster?: string; background?: string;
  genres?: string[]; genre?: string[]; imdbRating?: string;
};

function inputUrl(value: unknown): string {
  if (typeof value !== 'string' || value.length > 8000) throw new Error('Paste a valid content link (maximum 8 KB).');
  let url: URL;
  try { url = new URL(value.trim()); } catch { throw new Error('Paste a valid HTTP or HTTPS content link.'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('Use a public HTTP or HTTPS link.');
  return url.href;
}

function decodePathSegment(value: string): string {
  try { return decodeURIComponent(value); } catch { return value; }
}

function cleanQuery(value: string): string {
  return value
    .replace(/\.(mp4|mkv|webm|m3u8|mov|avi|m4v)$/i, '')
    .replace(/\b(19|20|21)\d{2}[-_. ]\d{1,2}[-_. ]\d{1,2}\b/gi, ' ')
    .replace(/\b\d{1,2}[ _.-]+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)[ _.-]+(19|20|21)\d{2}\b/gi, ' ')
    .replace(/[._+\-]+/g, ' ')
    .replace(/\b(19|20|21)\d{2}\b/g, ' ')
    .replace(/\b(v\d+|480p|720p|1080p|2160p|4k|8k|bluray|web[- ]?dl|webrip|x264|x265|h264|h265)\b/gi, ' ')
    .replace(/\s+/g, ' ').trim();
}

function queryFromUrl(raw: string): string {
  const url = new URL(raw);
  const param = url.searchParams.get('title') || url.searchParams.get('q');
  const imdb = url.pathname.match(/\b(tt\d{5,})\b/i)?.[1];
  if (imdb) return '';
  const slug = decodePathSegment(url.pathname.split('/').filter(Boolean).pop() || '');
  return cleanQuery(param || slug);
}

function norm(value: string) { return value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim(); }

async function cinemeta(path: string): Promise<CinemetaMeta | CinemetaMeta[] | null> {
  const response = await fetch(`https://v3-cinemeta.strem.io/${path}`, {
    headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) return null;
  const data = await response.json() as { meta?: CinemetaMeta; metas?: CinemetaMeta[] };
  return data.meta || data.metas || null;
}

async function detailedMeta(meta: CinemetaMeta): Promise<CinemetaMeta> {
  if (!meta.id || !meta.type || !['movie', 'series'].includes(meta.type)) return meta;
  try {
    const details = await cinemeta(`meta/${meta.type}/${encodeURIComponent(meta.id)}.json`);
    if (details && !Array.isArray(details)) {
      return {
        ...meta,
        ...details,
        ...(details.name || meta.name ? { name: details.name || meta.name } : {}),
        ...(details.title || meta.title ? { title: details.title || meta.title } : {}),
        ...(details.description || meta.description ? { description: details.description || meta.description } : {}),
        ...(details.releaseInfo || meta.releaseInfo ? { releaseInfo: details.releaseInfo || meta.releaseInfo } : {}),
        ...(details.poster || meta.poster ? { poster: details.poster || meta.poster } : {}),
        ...(details.background || meta.background ? { background: details.background || meta.background } : {}),
        genres: details.genres || details.genre || meta.genres || meta.genre || [],
      };
    }
  } catch { /* return the search result if the detail service is unavailable */ }
  return { ...meta, genres: meta.genres || meta.genre || [] };
}

export const lookupTitleMetadata = createServerFn({ method: 'POST' })
  .middleware([requirePlumAdmin])
  .inputValidator((data: unknown) => {
    if (!data || typeof data !== 'object' || !('url' in data)) throw new Error('A content link is required.');
    const input = data as { url: unknown; title?: unknown };
    const title = typeof input.title === 'string' ? cleanQuery(input.title.trim().slice(0, 240)) : '';
    return { url: inputUrl(input.url), title };
  })
  .handler(async ({ data }) => {
    const imdbId = data.url.match(/\b(tt\d{5,})\b/i)?.[1];
    if (imdbId) {
      for (const type of ['movie', 'series']) {
        try {
          const meta = await cinemeta(`meta/${type}/${imdbId}.json`);
          if (meta && !Array.isArray(meta)) return { meta: await detailedMeta(meta), matchedBy: 'IMDb ID' };
        } catch { /* try the other type */ }
      }
      return { meta: null, matchedBy: null };
    }

    const query = data.title || queryFromUrl(data.url);
    if (query.length < 2) return { meta: null, matchedBy: null, needsTitle: true };
    const wanted = norm(query);
    const words = wanted.split(' ').filter(Boolean);
    const matches: { meta: CinemetaMeta; score: number }[] = [];
    for (const type of ['movie', 'series']) {
      try {
        const result = await cinemeta(`catalog/${type}/top/search=${encodeURIComponent(query)}.json`);
        if (!Array.isArray(result)) continue;
        for (const meta of result) {
          const candidate = norm(meta.name || meta.title || '');
          const candidateWords = new Set(candidate.split(' '));
          const overlap = words.length ? words.filter((word) => candidateWords.has(word)).length / words.length : 0;
          const score = candidate === wanted ? 1 : candidate.startsWith(wanted) || candidate.endsWith(wanted) ? 0.85 : overlap * 0.7;
          if (score >= 0.42) matches.push({ meta, score });
        }
      } catch { /* keep searching the other catalogue */ }
    }
    matches.sort((a, b) => b.score - a.score);
    const best = matches[0];
    const second = matches[1];
    if (!best || (second && second.score === best.score && norm(best.meta.name || best.meta.title || '') !== norm(second.meta.name || second.meta.title || ''))) {
      return { meta: null, matchedBy: null };
    }
    return { meta: await detailedMeta(best.meta), matchedBy: best.score === 1 ? 'Exact title' : 'Title match' };
  });
