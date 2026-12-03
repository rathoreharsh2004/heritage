import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from '../media-worker/index.mjs';

const origin = 'https://admin.example.test';
const env = {
  ADMIN_ORIGIN: origin,
  FIREBASE_PROJECT_ID: 'demo-heritage',
  IMAGEKIT_PRIVATE_KEY: 'test-secret',
};

function request({ site = origin, token = 'Bearer test-token', type = 'image/png', method = 'POST' } = {}) {
  const body = new FormData();
  body.set('file', new File(['fixture'], 'file name', { type }));
  const headers = { Origin: site };
  if (token) headers.Authorization = token;
  return new Request('https://worker.example.test/upload', {
    method, headers, body: method === 'POST' ? body : undefined,
  });
}

test('rejects other origins and missing session tokens', async () => {
  assert.equal((await worker.fetch(request({ site: 'https://other.example.test' }), env)).status, 403);
  assert.equal((await worker.fetch(request({ token: '' }), env)).status, 401);
  assert.equal((await worker.fetch(request({ method: 'OPTIONS' }), env)).status, 204);
});

test('uses Firestore permission checks before contacting ImageKit', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.match(url, /demo-heritage\/databases\/\(default\)\/documents\/cmsAccess/);
    assert.equal(options.headers.Authorization, 'Bearer test-token');
    return new Response(null, { status: 403 });
  });
  assert.equal((await worker.fetch(request(), env)).status, 403);
  assert.equal(mock.mock.callCount(), 1);
});

test('accepts images and videos using server credentials and unique names', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.startsWith('https://firestore.googleapis.com')) return Response.json({});
    assert.equal(url, 'https://upload.imagekit.io/api/v1/files/upload');
    assert.equal(options.headers.Authorization, 'Basic ' + btoa('test-secret:'));
    assert.equal(options.body.get('fileName'), 'file_name');
    assert.equal(options.body.get('folder'), '/heritage');
    assert.equal(options.body.get('useUniqueFileName'), 'true');
    return Response.json({ fileId: 'fixture-id', url: 'https://assets.example.test/fixture', ignored: 'extra' });
  });
  for (const type of ['image/png', 'video/mp4']) {
    const result = await worker.fetch(request({ type }), env);
    assert.equal(result.status, 201);
    assert.equal(result.headers.get('Access-Control-Allow-Origin'), origin);
    assert.deepEqual(await result.json(), { fileId: 'fixture-id', url: 'https://assets.example.test/fixture' });
  }
  assert.equal(mock.mock.callCount(), 4);
});

test('blocks unsupported media and reports upload failure', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async url => url.startsWith('https://firestore.googleapis.com')
    ? Response.json({})
    : new Response(null, { status: 500 }));
  assert.equal((await worker.fetch(request({ type: 'text/html' }), env)).status, 400);
  assert.equal(mock.mock.callCount(), 1);
  assert.equal((await worker.fetch(request(), env)).status, 502);
});
