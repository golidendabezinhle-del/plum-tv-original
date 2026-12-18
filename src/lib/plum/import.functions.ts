import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { IMPORT_CHUNK_BYTES, importUrlSchema, transferSchema, videoFormat } from './import-policy';
import { sourcePart, storageConfig, storageRequest, transferOffset, uploadAddress } from './import.server';

export const startVideoImport = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => importUrlSchema.parse(data))
  .handler(async ({ data, context }) => {
    const role = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
    if (role.error || !role.data) throw new Error('Only the administrator can import videos.');
    const sample = await sourcePart(data.url, 0, 65535);
    const format = videoFormat(sample.bytes);
    const path = `imports/${crypto.randomUUID()}.${format.extension}`;
    const config = storageConfig(getRequestHeader('authorization') ?? null);
    const metadata = { bucketName: 'videos', objectName: path, contentType: format.contentType, cacheControl: '3600' };
    const response = await storageRequest(`${config.base}/storage/v1/upload/resumable`, {
      method: 'POST', headers: { ...config.headers, 'Upload-Length': String(sample.size),
        'Upload-Metadata': Object.entries(metadata).map(([key, value]) => `${key} ${btoa(value)}`).join(','), 'x-upsert': 'false' },
    });
    const location = response.headers.get('location');
    if (!location) throw new Error('Storage did not start the transfer.');
    return transferSchema.parse({ url: data.url, uploadUrl: uploadAddress(new URL(location, config.base).href, config.base),
      path, size: sample.size, contentType: format.contentType, validator: sample.validator });
  });

export const copyVideoImportPart = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => transferSchema.parse(data))
  .handler(async ({ data, context }) => {
    const role = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
    if (role.error || !role.data) throw new Error('Only the administrator can import videos.');
    const config = storageConfig(getRequestHeader('authorization') ?? null);
    const offset = await transferOffset(data, config);
    if (offset === data.size) return { offset, complete: true, mediaUrl: `/media/videos/${data.path}` };
    const part = await sourcePart(data.url, offset, Math.min(offset + IMPORT_CHUNK_BYTES, data.size) - 1, data.validator);
    if (part.size !== data.size || (data.validator && part.validator !== data.validator)) throw new Error('The source video changed. Import it again using a fresh link.');
    const response = await storageRequest(uploadAddress(data.uploadUrl, config.base), {
      method: 'PATCH', headers: { ...config.headers, 'Upload-Offset': String(offset), 'Content-Type': 'application/offset+octet-stream' },
      body: new Blob([part.bytes as Uint8Array<ArrayBuffer>]),
    });
    const next = Number(response.headers.get('upload-offset'));
    if (next !== offset + part.bytes.length) throw new Error('Storage did not confirm the video part. Retry the import.');
    return { offset: next, complete: next === data.size, mediaUrl: next === data.size ? `/media/videos/${data.path}` : null };
  });

export const cancelVideoImport = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => transferSchema.parse(data))
  .handler(async ({ data, context }) => {
    const role = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
    if (role.error || !role.data) throw new Error('Only the administrator can cancel video imports.');
    const config = storageConfig(getRequestHeader('authorization') ?? null);
    await transferOffset(data, config);
    // TUS termination removes incomplete uploads; remove a completed object if cancellation raced the last part.
    await fetch(uploadAddress(data.uploadUrl, config.base), { method: 'DELETE', headers: config.headers,
      redirect: 'manual', signal: AbortSignal.timeout(15000) }).then((r) => r.body?.cancel()).catch(() => {});
    const { error } = await context.supabase.storage.from('videos').remove([data.path]);
    if (error) throw new Error('The import stopped, but its partial file could not be removed.');
    return { cancelled: true };
  });