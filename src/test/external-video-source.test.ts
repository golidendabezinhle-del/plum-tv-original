import { describe, expect, it } from 'vitest';
import { classifySource, sniffMediaSignature, typeFromContentType } from '@/lib/plum/source';

describe('external video source recognition', () => {
  it('recognises signed Wambia MP4 links even when the filename is URL encoded', () => {
    const url = 'https://lm93iygjpexpou6pipho.wambia.to/f/ZXhwPTE3OTY1NDUyNzYmc2lnPWNqbzVRYW8yYWViMVdLTEJWakkzZm9QMVNJcml3Q185cXFvdlphMkFkODZobEw1UXZabmFaTEE3N3luX3BhMU5OdVEyRmF6aHNhOFR6eFVacHFxNkFn/catalog/d2c37bf9-704d-4f26-a64e-315b59f8870e/video/feature/official_feature/default/v1/video.mp4/You%20Can%20See%20Everything%20%282026%29.mp4';
    expect(classifySource(url, 'https://plum.tv').type).toBe('video');
  });

  it.each([
    'https://web.facebook.com/watch/?v=123456789',
    'https://www.facebook.com/watch/?v=123456789',
    'https://m.facebook.com/somepage/videos/123456789/',
    'https://fb.watch/abc123/',
  ])('recognises public Facebook video URL %s as an embed', (url) => {
    const result = classifySource(url, 'https://plum.tv');
    expect(result.type).toBe('embed');
    expect(result.url).toContain('facebook.com/plugins/video.php?href=');
  });

  it('routes shared Google Drive videos through the custom player download URL first', () => {
    const result = classifySource('https://drive.google.com/file/d/abcdefghijk123456789/view?resourcekey=drive-key', 'https://plum.tv');
    expect(result.type).toBe('video');
    expect(result.url).toContain('/uc?');
    expect(result.url).toContain('id=abcdefghijk123456789');
    expect(result.url).toContain('resourcekey=drive-key');
  });

  it('recognises common MP4 MIME types from link probes', () => {
    expect(typeFromContentType('application/mp4')).toBe('video');
    expect(typeFromContentType('application/x-mp4')).toBe('video');
  });
});

describe('prumSport Exclusive live source selection', () => {
  it('prefers the current PLUM screen-broadcast tunnel over an old database URL', async () => {
    const { resolvePrumSportPlaybackUrl } = await import('@/lib/plum/source');
    const current = 'https://ceramic-loop-property-dinner.trycloudflare.com/plum-screen/live.m3u8';
    expect(resolvePrumSportPlaybackUrl(current, 'https://plum-rtmp-hls-ingest-production.up.railway.app/hls/live/plumtv/index.m3u8')).toBe(current);
  });

  it('keeps the active Siya Studios HLS path for PLUM Exclusive playback', async () => {
    const { resolvePrumSportPlaybackUrl } = await import('@/lib/plum/source');
    const siya = 'https://plum-rtmp-hls-ingest-production.up.railway.app/hls/live/plumtv/index.m3u8';
    expect(resolvePrumSportPlaybackUrl('', siya)).toBe(siya);
  });

  it('replaces expired phone Quick Tunnel addresses with stable Railway playback', async () => {
    const { resolvePrumSportPlaybackUrl } = await import('@/lib/plum/source');
    expect(resolvePrumSportPlaybackUrl('', 'https://expired-tunnel.trycloudflare.com/plum-screen/live.m3u8')).toBe('https://plum-rtmp-hls-ingest-production.up.railway.app/hls/live/plumtv/index.m3u8');
    expect(resolvePrumSportPlaybackUrl('', 'https://old-tunnel.app.lhr.life/plum-screen/live.m3u8')).toBe('https://plum-rtmp-hls-ingest-production.up.railway.app/hls/live/plumtv/index.m3u8');
  });
});

describe('media signature detection', () => {
  it('recognises MP4 bytes even when the host reports HTML or a generic MIME type', () => {
    const bytes = new Uint8Array(12);
    bytes.set([0, 0, 0, 24], 0);
    bytes.set([..."ftyp"].map((x) => x.charCodeAt(0)), 4);
    expect(sniffMediaSignature(bytes)).toBe("video");
  });

  it('recognises HLS manifests and refuses HTML masquerading as media', () => {
    expect(sniffMediaSignature(new TextEncoder().encode("#EXTM3U\\n#EXT-X-VERSION:3"))).toBe("hls");
    expect(sniffMediaSignature(new TextEncoder().encode("<!doctype html><html>blocked</html>"))).toBe("embed");
  });
});

describe('browser playback URL validation', () => {
  it('rejects RTMP publish paths but keeps HTTP and app media URLs', async () => {
    const { isBrowserPlayableSourceUrl } = await import('@/lib/plum/source');
    expect(isBrowserPlayableSourceUrl('rtmp://shortline.proxy.rlwy.net:59163/live/plumtv')).toBe(false);
    expect(isBrowserPlayableSourceUrl('/live/plumtv')).toBe(false);
    expect(isBrowserPlayableSourceUrl('https://cdn.example/video.m3u8')).toBe(true);
    expect(isBrowserPlayableSourceUrl('/media/videos/movie.mp4')).toBe(true);
  });
});


describe('viewer-facing channel slug validation', () => {
  it('keeps stable channel slugs and rejects ingest URLs saved as channel slugs', async () => {
    const { isValidChannelSlug } = await import('@/lib/plum/channel-utils');
    expect(isValidChannelSlug('prumsport-exclusive')).toBe(true);
    expect(isValidChannelSlug('amc-thrillers')).toBe(true);
    expect(isValidChannelSlug('rtmpshortlineproxyrlwynet59163liveplumtv')).toBe(false);
    expect(isValidChannelSlug('https64eb16b003d617applhrlifeplum-screenlivem3u8')).toBe(false);
  });
});


describe('catalogue poster recovery', () => {
  it('provides a poster override for the published Karate Kid: Legends title with no database poster', async () => {
    const { METADATA_OVERRIDES } = await import('@/lib/plum/metadata-overrides');
    const override = METADATA_OVERRIDES['833bb771-be6f-40ea-9678-24b467147fa2'];
    expect(override?.title).toBe('Karate Kid: Legends');
    expect(override?.poster_url).toContain('impawards.com');
    expect(override?.forcePoster).toBe(true);
  });
});