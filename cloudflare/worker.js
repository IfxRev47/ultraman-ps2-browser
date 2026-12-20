const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Range, If-Range',
  'Access-Control-Expose-Headers': 'Content-Range, Content-Length, Accept-Ranges, ETag, Last-Modified',
  'Access-Control-Max-Age': '86400',
};
const CHUNK_SIZE = 1024 * 1024;
const ALLOWED = /^(?:fe0|fe3|nexus)\/(?:manifest\.json|[0-9a-f]{24}\.pack)$/;

function parseRange(value, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(value || '');
  if (!match || (!match[1] && !match[2])) return null;
  let start, end;
  if (!match[1]) {
    const suffix = Number(match[2]);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return null;
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  }
  if (!Number.isSafeInteger(start) || start < 0 || start >= size || start > end) return null;
  return { start, end };
}

function baseHeaders(contentType, cacheControl) {
  const headers = new Headers(CORS);
  headers.set('Content-Type', contentType || 'application/octet-stream');
  headers.set('Accept-Ranges', 'bytes');
  if (cacheControl) headers.set('Cache-Control', cacheControl);
  return headers;
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method Not Allowed', { status: 405, headers: CORS });
    const url = new URL(request.url);
    let key;
    try { key = decodeURIComponent(url.pathname.slice(1)); } catch { return new Response('Bad Request', { status: 400, headers: CORS }); }
    if (!ALLOWED.test(key)) return new Response('Not Found', { status: 404, headers: CORS });

    // Fixed-size immutable chunks are cacheable at the edge (206 responses are not).
    // The viewer's service worker stitches these chunks back into logical file slices.
    if (url.searchParams.has('chunk')) {
      const index = Number(url.searchParams.get('chunk'));
      if (!Number.isSafeInteger(index) || index < 0) return new Response('Bad Request', { status: 400, headers: CORS });
      const head = await env.ASSETS.head(key);
      if (!head) return new Response('Not Found', { status: 404, headers: CORS });
      const start = index * CHUNK_SIZE;
      if (start >= head.size) return new Response('Not Found', { status: 404, headers: CORS });
      const length = Math.min(CHUNK_SIZE, head.size - start);
      const origin = new URL(request.url).origin;
      const cacheKey = new Request(`${origin}/__r2_chunk/${key}?size=${CHUNK_SIZE}&index=${index}`, { method: 'GET' });
      const cache = caches.default;
      const hit = await cache.match(cacheKey);
      if (hit) return request.method === 'HEAD' ? new Response(null, { status: 200, headers: hit.headers }) : hit;
      const object = await env.ASSETS.get(key, { range: { offset: start, length } });
      if (!object) return new Response('Not Found', { status: 404, headers: CORS });
      const headers = baseHeaders(head.httpMetadata?.contentType, 'public, max-age=31536000, immutable');
      headers.set('Content-Length', String(length));
      headers.set('ETag', `"${String(head.etag || head.httpEtag).replace(/["W/]/g, '')}-${index}"`);
      headers.set('X-R2-Chunk', String(index));
      const response = new Response(object.body, { status: 200, headers });
      if (request.method === 'GET') ctx.waitUntil(cache.put(cacheKey, response.clone()));
      return request.method === 'HEAD' ? new Response(null, { status: 200, headers }) : response;
    }

    const head = await env.ASSETS.head(key);
    if (!head) return new Response('Not Found', { status: 404, headers: CORS });
    const contentType = head.httpMetadata?.contentType || 'application/octet-stream';
    const cacheControl = head.httpMetadata?.cacheControl;
    const etag = head.httpEtag;
    const lastModified = head.uploaded?.toUTCString();
    const rangeHeader = request.headers.get('Range');
    if (rangeHeader) {
      const range = parseRange(rangeHeader, head.size);
      if (!range) return new Response(null, { status: 416, headers: { ...CORS, 'Content-Range': 'bytes */' + head.size } });
      const object = await env.ASSETS.get(key, { range: { offset: range.start, length: range.end - range.start + 1 } });
      if (!object) return new Response('Not Found', { status: 404, headers: CORS });
      const headers = baseHeaders(contentType, cacheControl);
      headers.set('Content-Length', String(range.end - range.start + 1));
      headers.set('Content-Range', `bytes ${range.start}-${range.end}/${head.size}`);
      headers.set('ETag', etag);
      if (lastModified) headers.set('Last-Modified', lastModified);
      return new Response(request.method === 'HEAD' ? null : object.body, { status: 206, headers });
    }
    const object = await env.ASSETS.get(key);
    if (!object) return new Response('Not Found', { status: 404, headers: CORS });
    const headers = baseHeaders(contentType, cacheControl);
    headers.set('Content-Length', String(head.size));
    headers.set('ETag', etag);
    if (lastModified) headers.set('Last-Modified', lastModified);
    return new Response(request.method === 'HEAD' ? null : object.body, { status: 200, headers });
  },
};
