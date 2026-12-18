import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

type CinemetaMeta = {
  id?: string; name?: string; title?: string; type?: string; releaseInfo?: string;
  year?: number; description?: string; poster?: string; background?: string;
  genres?: string[]; imdbRating?: string;
};

function inputUrl(value: unknown): string {
  // Signed CDN links can contain long path tokens. Keep the same 8 KB limit
  // used by the direct video importer and never trim or rebuild the URL.
  if (typeof value !== 'string' || value.length > 8000) throw new Error('Paste a valid content link (maximum 8 KB).');
  let url: URL;
  try { url = new URL(value.trim()); } catch { throw new Error('Paste a valid HTTP or HTTPS content link.'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('Use a public HTTP or HTTPS link.');
  return url.href;
}

function decodePathSegment(value: string): string {
  try { return decodeURIComponent(value); } catch { return value; }
}

function queryFromUrl(raw: string): string {
  const url = new URL(raw);
  const param = url.searchParams.get('title') || url.searchParams.get('q');
  const imdb = url.pathname.match(/\b(tt\d{5,})\b/i)?.[1];
  if (imdb) return '';
  // Signed media providers commonly put the real filename after a nested
  // /video/.../video.mp4/ path. Use the final path segment, not the token.
  const slug = decodePathSegment(url.pathname.split('/').filter(Boolean).pop() || '');
  return (param || slug)
    .replace(/\.(mp4|mkv|webm|m3u8|mov|avi|m4v)$/i, '')
    .replace(/[._+\-]+/g, ' ')
    .replace(/\b(19|20|21)\d{2}\b/g, ' ')
    .replace(/\b(480p|720p|1080p|2160p|4k|8k|bluray|web[- ]?dl|webrip|x264|x265|h264|h265)\b/gi, ' ')
    .replace(/\s+/g, ' ').trim();
}

function norm(value: string) { return value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim(); }
function yearOf(meta: CinemetaMeta): number | undefined {
  const found = String(meta.releaseInfo || meta.year || '').match(/\b(18|19|20|21)\d{2}\b/)?.[0];
  return found ? Number(found) : undefined;
}

async function cinemeta(path: string): Promise<CinemetaMeta | CinemetaMeta[] | null> {
  const response = await fetch(`https://v3-cinemeta.strem.io/${path}`, {
    headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) return null;
  const data = await response.json() as { meta?: CinemetaMeta; metas?: CinemetaMeta[] };
  return data.meta || data.metas || null;
}

export const lookupTitleMetadata = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => {
    if (!data || typeof data !== 'object' || !('url' in data)) throw new Error('A content link is required.');
    return { url: inputUrl((data as { url: unknown }).url) };
  })
  .handler(async ({ data, context }) => {
    const role = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
    if (role.error || !role.data) throw new Error('Only the administrator can look up content metadata.');

    const imdbId = data.url.match(/\b(tt\d{5,})\b/i)?.[1];
    if (imdbId) {
      for (const type of ['movie', 'series']) {
        try {
          const meta = await cinemeta(`meta/${type}/${imdbId}.json`);
          if (meta && !Array.isArray(meta)) return { meta, matchedBy: 'IMDb ID' };
        } catch { /* try the other type */ }
      }
      return { meta: null, matchedBy: null };
    }

    const query = queryFromUrl(data.url);
    if (query.length < 2) return { meta: null, matchedBy: null };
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
          const score = candidate === wanted ? 1 : overlap;
          if (score >= 0.6) matches.push({ meta, score });
        }
      } catch { /* keep searching the other catalogue */ }
    }
    matches.sort((a, b) => b.score - a.score);
    const best = matches[0];
    const second = matches[1];
    if (!best || (second && second.score === best.score && norm(best.meta.name || '') !== norm(second.meta.name || ''))) {
      return { meta: null, matchedBy: null };
    }
    return { meta: best.meta, matchedBy: best.score === 1 ? 'Exact title' : 'Title match' };
  });