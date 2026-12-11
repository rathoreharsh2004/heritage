const project = 'heritage-20bb8';
const googleKeys = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const imagekit = 'https://api.imagekit.io/v1/files';
const origins = new Set(['https://rathoreheritagedevelopers.com', 'https://rathoreharsh2004.github.io']);
const adminEmails = ['admin@rathoreheritage.com', 'rathoreheritagedevelopers@gmail.com'];
const mediaTypes = /^(image\/(jpeg|png|webp|gif|avif)|video\/(mp4|webm|quicktime))$/;
const encoder = new TextEncoder();
let keyCache;
let keyExpiry = 0;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function bytes(part) {
  return Uint8Array.from(atob(part.replaceAll('-', '+').replaceAll('_', '/')), character => character.charCodeAt(0));
}

function decode(part) {
  return JSON.parse(new TextDecoder().decode(bytes(part)));
}

function encode(data) {
  return btoa(String.fromCharCode(...data)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

async function authorize(request) {
  const token = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/.exec(request.headers.get('Authorization') || '')?.[1];
  const invalid = new HttpError(401, 'Sign in again to manage media.');
  if (!token || token.length > 8192) throw invalid;
  const [headerPart, claimPart, signature] = token.split('.');
  let header, claims;
  try {
    header = decode(headerPart);
    claims = decode(claimPart);
  } catch {
    throw invalid;
  }
  const now = Math.floor(Date.now() / 1000);
  if (signature.length % 4 === 1) throw invalid;
  if (header?.alg !== 'RS256' || typeof header.kid !== 'string' ||
      claims?.aud !== project || claims.iss !== 'https://securetoken.google.com/' + project ||
      typeof claims.sub !== 'string' || !claims.sub || claims.sub.length > 128 ||
      !Number.isInteger(claims.exp) || claims.exp <= now ||
      !Number.isInteger(claims.iat) || claims.iat > now ||
      !Number.isInteger(claims.auth_time) || claims.auth_time > now) throw invalid;

  if (!keyCache || Date.now() >= keyExpiry) {
    const response = await fetch(googleKeys, { signal: AbortSignal.timeout(6000) });
    if (!response.ok) throw new HttpError(503, 'Firebase verification is temporarily unavailable.');
    const { keys } = await response.json();
    if (!Array.isArray(keys)) throw new HttpError(503, 'Firebase verification is temporarily unavailable.');
    keyCache = keys;
    const maxAge = Number(/max-age=(\d+)/.exec(response.headers.get('Cache-Control'))?.[1] || 60);
    keyExpiry = Date.now() + Math.min(maxAge, 3600) * 1000;
  }
  const jwk = keyCache.find(key => key.kid === header.kid && key.kty === 'RSA');
  if (!jwk) throw invalid;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, bytes(signature), encoder.encode(headerPart + '.' + claimPart))) throw invalid;
  if (claims.sub !== 'N5qIoWgku6cbbzDMUcVUCj1jAUA2' && claims.admin !== true && claims.role !== 'admin' &&
      !(claims.email_verified === true && adminEmails.includes(claims.email))) {
    throw new HttpError(403, 'Administrator access is required.');
  }
  return claims.sub;
}

async function signUpload(request, env) {
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, 'Upload details are required.');
  const decoder = new TextDecoder();
  let bytesRead = 0;
  let body = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    bytesRead += value.byteLength;
    if (bytesRead > 2048) {
      await reader.cancel();
      throw new HttpError(413, 'Upload details are too large.');
    }
    body += decoder.decode(value, { stream: true });
  }
  let file;
  try { file = JSON.parse(body + decoder.decode()); } catch { throw new HttpError(400, 'Invalid upload details.'); }
  if (!file || typeof file.name !== 'string' || !file.name.trim() || file.name.length > 200 ||
      typeof file.type !== 'string' || !mediaTypes.test(file.type) || !Number.isInteger(file.size) || file.size < 1) {
    throw new HttpError(400, 'Choose a supported image or video.');
  }
  const maxMB = file.type.startsWith('video/') ? 100 : 25;
  if (file.size > maxMB * 1000000) throw new HttpError(413, 'The maximum upload size is ' + maxMB + ' MB.');
  const temporary = file.temporary === true;
  const fields = {
    fileName: crypto.randomUUID() + '-' + file.name.replace(/[^a-zA-Z0-9._-]/g, '_'),
    folder: temporary ? '/heritage/worker-qa-v1' : '/heritage',
    useUniqueFileName: false,
    overwriteFile: false,
    checks: `"file.mime" IN ["${file.type}"] AND "file.size" <= ${maxMB * 1000000}`,
  };
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'HS256', typ: 'JWT', kid: env.IMAGEKIT_PUBLIC_KEY };
  // ImageKit matches the exact multipart field names and their string values.
  const payload = Object.fromEntries(Object.entries(fields).map(([name, value]) => [name, String(value)]));
  const value = [header, { ...payload, iat: now, exp: now + 120 }].map(value => encode(encoder.encode(JSON.stringify(value)))).join('.');
  const key = await crypto.subtle.importKey('raw', encoder.encode(env.IMAGEKIT_PRIVATE_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(value));
  return { fields, token: value + '.' + encode(new Uint8Array(signature)) };
}

async function provider(env, path, method = 'GET') {
  const response = await fetch(imagekit + path, {
    method,
    headers: { Authorization: 'Basic ' + btoa(env.IMAGEKIT_PRIVATE_KEY + ':') },
    signal: AbortSignal.timeout(10000),
    redirect: 'manual',
  });
  if (response.status === 404) throw new HttpError(404, 'The ImageKit asset was not found.');
  if (response.status === 429) throw new HttpError(429, 'ImageKit is rate limiting requests. Try again later.');
  if (!response.ok) throw new HttpError(502, 'ImageKit could not complete the request.');
  return response;
}

async function metadata(env, id, deleting) {
  const asset = await (await provider(env, '/' + id + '/details')).json();
  if (asset.fileId !== id || typeof asset.filePath !== 'string' || !asset.filePath.startsWith('/heritage/')) {
    throw new HttpError(404, 'The Heritage asset was not found.');
  }
  if (!deleting && (typeof asset.url !== 'string' || !asset.url.startsWith(env.IMAGEKIT_URL_ENDPOINT + '/'))) {
    const url = new URL(asset.url);
    console.warn('ImageKit delivery endpoint differs from configuration', url.origin, url.pathname.split('/')[1]);
    throw new HttpError(409, 'ImageKit returned a different delivery endpoint.');
  }
  return asset;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' };
    if (origins.has(origin)) headers['Access-Control-Allow-Origin'] = origin;
    const json = (data, status = 200) => Response.json(data, { status, headers });
    if (origin && !origins.has(origin)) return json({ error: 'Origin is not allowed.' }, 403);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: {
        ...headers, 'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '600',
      } });
    }
    const path = new URL(request.url).pathname;
    if (path === '/health' && request.method === 'GET') return json({ ready: !!env.IMAGEKIT_PRIVATE_KEY });
    try {
      const asset = /^\/media\/([0-9a-f]{24})$/.exec(path);
      const signing = path === '/upload' && request.method === 'POST';
      if (!signing && !(asset && ['GET', 'DELETE'].includes(request.method))) throw new HttpError(404, 'Media route not found.');
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      if (!(await env.MEDIA_RATE.limit({ key: 'ip:' + ip })).success) throw new HttpError(429, 'Too many requests. Try again shortly.');
      const uid = await authorize(request);
      if (!(await env.MEDIA_RATE.limit({ key: 'uid:' + uid })).success) throw new HttpError(429, 'Too many requests. Try again shortly.');
      if (!env.IMAGEKIT_PRIVATE_KEY) throw new HttpError(503, 'ImageKit credentials have not been configured.');
      if (signing) return json(await signUpload(request, env));
      const item = await metadata(env, asset[1], request.method === 'DELETE');
      if (request.method === 'GET') {
        const { fileId, name, url, filePath, size, width, height, fileType, thumbnailUrl } = item;
        return json({ fileId, name, url, filePath, size, width, height, fileType, thumbnailUrl });
      }
      // The public CMS accepts URLs. Retain any asset that could already be published.
      if (!/^\/heritage\/worker-qa-v1\/[0-9a-f-]{36}-[^/]+$/.test(item.filePath)) throw new HttpError(409, 'Published media can be removed from the library while keeping its delivery URL.');
      await provider(env, '/' + asset[1], 'DELETE');
      return new Response(null, { status: 204, headers });
    } catch (error) {
      if (!(error instanceof HttpError)) console.warn('Media operation failed', request.method, error?.name || 'Error');
      return error instanceof HttpError ? json({ error: error.message }, error.status) :
        json({ error: 'The media service is temporarily unavailable. Try again shortly.' }, 503);
    }
  },
};
