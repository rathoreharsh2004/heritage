const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { createHmac } = require('node:crypto');
const { runInNewContext } = require('node:vm');
const test = require('node:test');

function load(file, binding, globals) {
  return runInNewContext(readFileSync(file, 'utf8') + '\n' + binding, globals);
}

test('admin login requires a trusted Firebase identity', async () => {
  const user = {
    uid: 'some-firebase-user',
    email: 'admin@rathoreheritage.com',
    getIdTokenResult: async () => ({ claims: { email: user.email, email_verified: false } }),
  };
  const firebaseAuth = {
    signInWithEmailAndPassword: async () => {
      firebaseAuth.currentUser = user;
      return { user };
    },
    signOut: async () => { firebaseAuth.currentUser = null; },
  };
  const auth = load('admin/js/auth.js', 'Auth', {
    Database: { isConfigured: () => true },
    firebase: { auth: () => firebaseAuth },
  });
  await assert.rejects(auth.login(user.email, 'password'), /administrator access/);
  assert.equal(firebaseAuth.currentUser, null);
  assert.equal(auth.isAuthenticated(), false);

  user.getIdTokenResult = async () => ({ claims: { email: user.email, email_verified: true } });
  await auth.login(user.email, 'password');
  assert.equal(auth.getUser().uid, user.uid);
  assert.equal(auth.isAuthenticated(), true);
});

test('the ImageKit signer checks Firebase roles and emits a short-lived signature', () => {
  class HttpsError extends Error {
    constructor(code, message) {
      super(message);
      this.code = code;
    }
  }
  const modules = {
    'node:crypto': { createHmac, randomUUID: () => 'test-token' },
    'firebase-functions/v2/https': { HttpsError, onCall: (options, handler) => handler },
    'firebase-functions/params': { defineSecret: () => ({ value: () => 'test-key' }) },
  };
  const sign = load('functions/index.js', 'exports.signImageKitUpload', {
    exports: {},
    require: name => modules[name],
  });
  assert.throws(() => sign({}), { code: 'unauthenticated' });
  assert.throws(() => sign({ auth: { uid: 'ordinary-user', token: {} } }), { code: 'permission-denied' });
  const result = sign({ auth: { uid: 'test-admin', token: { admin: true } } });
  assert.ok(result.expire - Math.floor(Date.now() / 1000) <= 120);
  assert.equal(result.signature, createHmac('sha1', 'test-key').update(result.token + result.expire).digest('hex'));
});

test('ImageKit uploads carry only public credentials and a file', async () => {
  let fields;
  const removed = [];
  const service = load('js/imagekit-service.js', 'ImageKitService', {
    localStorage: { removeItem: key => removed.push(key) },
    window: { IMAGEKIT_CONFIG: { publicKey: 'public_test' } },
    firebase: {
      functions() {},
      app: () => ({
        functions: region => {
          assert.equal(region, 'asia-south1');
          return { httpsCallable: () => async () => ({ data: { token: 'once', expire: 42, signature: 'signed' } }) };
        },
      }),
    },
    FormData,
    fetch: async (url, options) => {
      assert.equal(url, 'https://upload.imagekit.io/api/v1/files/upload');
      fields = Object.fromEntries(options.body);
      return { ok: true, json: async () => ({ fileId: 'asset', url: 'https://ik.imagekit.io/test/image.png' }) };
    },
  });
  await assert.rejects(service.uploadFile(new File(['text'], 'notes.txt', { type: 'text/plain' })), /Choose a/);
  const result = await service.uploadFile(new File(['image'], 'name with spaces.png', { type: 'image/png' }));
  assert.equal(result.fileId, 'asset');
  assert.equal(fields.fileName, 'name_with_spaces.png');
  assert.equal(fields.signature, 'signed');
  assert.equal(fields.folder, '/heritage');
  assert.deepEqual(Object.keys(fields).sort(), ['expire', 'file', 'fileName', 'folder', 'publicKey', 'signature', 'token', 'useUniqueFileName']);
  assert.ok(removed.includes('rhd_ik_private_key'));
});
