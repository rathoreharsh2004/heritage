const assert = require('node:assert/strict');
const { generateKeyPairSync, sign, createHmac } = require('node:crypto');
const test = require('node:test');

test('Worker authenticates Firebase tokens and protects signed upload and deletion', async t => {
  const { default: worker } = await import('../worker/index.mjs');
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const project = 'heritage-20bb8';
  const origin = 'https://rathoreheritagedevelopers.com';
  const id = '1234567890abcdef12345678';
  const now = Math.floor(Date.now() / 1000);
  const encode = data => Buffer.from(JSON.stringify(data)).toString('base64url');
  const token = (claims = {}, key = privateKey) => {
    const parts = encode({ alg: 'RS256', kid: 'test' }) + '.' + encode({
      aud: project, iss: 'https://securetoken.google.com/' + project, sub: 'test-user',
      exp: now + 300, iat: now, auth_time: now, admin: true, ...claims,
    });
    return parts + '.' + sign('sha256', Buffer.from(parts), key).toString('base64url');
  };
  const env = {
    IMAGEKIT_PUBLIC_KEY: 'public_test',
    IMAGEKIT_PRIVATE_KEY: 'test-only-signing-key',
    IMAGEKIT_URL_ENDPOINT: 'https://ik.imagekit.io/heritage-test',
    MEDIA_RATE: { limit: async () => ({ success: true }) },
  };
  let path = '/heritage/cover.png';
  let deliveryEndpoint = env.IMAGEKIT_URL_ENDPOINT;
  let deleted = false;
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async (url, options) => {
    if (url.startsWith('https://www.googleapis.com/')) return Response.json({
      keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'test' }],
    });
    assert.match(url, /^https:\/\/api\.imagekit\.io\/v1\/files\//);
    assert.equal(options.headers.Authorization, 'Basic ' + btoa(env.IMAGEKIT_PRIVATE_KEY + ':'));
    if (options.method === 'DELETE') {
      deleted = true;
      return new Response(null, { status: 204 });
    }
    return Response.json({
      fileId: id, filePath: path, url: deliveryEndpoint + path, name: 'cover.png',
    });
  };
  const send = (path, method = 'GET', accessToken = null, body = undefined, requestOrigin = origin, bindings = env) =>
    worker.fetch(new Request('https://media.example' + path, {
      method,
      headers: { Origin: requestOrigin, ...(accessToken ? { Authorization: 'Bearer ' + accessToken } : {}) },
      body: body && JSON.stringify(body),
    }), bindings);
  const file = { name: 'test file.png', type: 'image/png', size: 200 };

  assert.equal((await send('/health')).status, 200);
  assert.equal((await send('/upload', 'OPTIONS')).headers.get('Access-Control-Allow-Origin'), origin);
  assert.equal((await send('/upload', 'POST', null, file)).status, 401);
  assert.equal((await send('/upload', 'POST', token({ exp: now - 1 }), file)).status, 401);
  assert.equal((await send('/upload', 'POST', token({ aud: 'different-project' }), file)).status, 401);
  const forged = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
  assert.equal((await send('/upload', 'POST', token({}, forged), file)).status, 401);
  assert.equal((await send('/upload', 'POST', token({ admin: false }), file)).status, 403);
  assert.equal((await send('/upload', 'POST', token(), file, 'https://untrusted.example')).status, 403);
  assert.equal((await send('/upload', 'POST', token(), file, origin, {
    ...env, MEDIA_RATE: { limit: async () => ({ success: false }) },
  })).status, 429);
  assert.equal((await send('/upload', 'POST', token(), file, origin, { ...env, IMAGEKIT_PRIVATE_KEY: '' })).status, 503);
  assert.equal((await send('/upload', 'POST', token(), { ...file, type: 'text/html' })).status, 400);
  assert.equal((await send('/upload', 'POST', token(), { ...file, size: 25000001 })).status, 413);

  for (const media of [file, { name: 'test.mp4', size: 43000000, type: 'video/mp4' }]) {
    const response = await send('/upload', 'POST', token(), media);
    assert.equal(response.status, 200);
    const result = await response.json();
    const [header, body, signature] = result.token.split('.');
    const signed = JSON.parse(Buffer.from(body, 'base64url'));
    assert.equal(signed.fileName, result.fields.fileName);
    assert.equal(signed.folder, '/heritage');
    assert.equal(signed.useUniqueFileName, 'false');
    assert.equal(signed.overwriteFile, 'false');
    assert.equal(signed.exp - signed.iat, 120);
    assert.equal(signed.checks, `"file.mime" IN ["${media.type}"] AND "file.size" <= ${media.type.startsWith('video/') ? 100000000 : 25000000}`);
    assert.equal(signature, createHmac('sha256', env.IMAGEKIT_PRIVATE_KEY).update(header + '.' + body).digest('base64url'));
    assert.equal(JSON.stringify(result).includes(env.IMAGEKIT_PRIVATE_KEY), false);
  }

  assert.equal((await send('/media/' + id, 'GET', token())).status, 200);
  assert.equal((await send('/media/' + id, 'DELETE', token())).status, 409);
  assert.equal(deleted, false);
  path = '/heritage/worker-qa-v1/672d1457-ee97-4c2b-99f4-f80d3da75e59-test.png';
  deliveryEndpoint = 'https://ik.imagekit.io/another-endpoint';
  assert.equal((await send('/media/' + id, 'DELETE', token())).status, 204);
  assert.equal(deleted, true);
});
