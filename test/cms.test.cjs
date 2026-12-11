const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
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
    window: { location: {}, dispatchEvent() {} },
    Event,
  });
  await assert.rejects(auth.login(user.email, 'password'), /administrator access/);
  assert.equal(firebaseAuth.currentUser, null);
  assert.equal(auth.isAuthenticated(), false);

  user.getIdTokenResult = async () => ({ claims: { email: user.email, email_verified: true } });
  await auth.login(user.email, 'password');
  assert.equal(auth.getUser().uid, user.uid);
  assert.equal(auth.isAuthenticated(), true);
  await auth.logout();
  assert.equal(auth.isAuthenticated(), false);
});

test('an upload retries metadata persistence without sending a duplicate file', async () => {
  let uploads = 0;
  let saves = 0;
  const id = '1234567890abcdef12345678';
  const db = {
    collection(name) {
      if (name === 'auditLogs') return { add: async () => {} };
      assert.equal(name, 'media');
      return { doc(key) {
        assert.equal(key, id);
        return { id, set: async (record, options) => {
          assert.equal(record.fileId, id);
          assert.equal(options.merge, true);
          if (++saves === 1) throw new Error('Firestore unavailable');
        } };
      } };
    },
  };
  const database = load('js/database.js', 'Database', {
    window: { FIREBASE_CONFIG: { projectId: 'test', apiKey: 'public-config' } },
    firebase: {
      apps: [{}],
      firestore: Object.assign(() => db, { FieldValue: { serverTimestamp: () => 'now' } }),
      auth: () => ({ currentUser: { uid: 'admin' } }),
    },
    ImageKitService: {
      uploadFile: async () => { uploads++; return id; },
      metadata: async () => ({ fileId: id, url: 'https://ik.imagekit.io/test/image.png' }),
    },
    localStorage: { getItem() {}, setItem() {}, removeItem() {} },
    console: { log() {}, warn() {} },
  });
  const file = new File(['image'], 'image.png', { type: 'image/png' });
  await assert.rejects(database.uploadMedia(file), /Firestore unavailable/);
  assert.equal((await database.uploadMedia(file)).id, id);
  assert.equal(uploads, 1);
  assert.equal(saves, 2);
});
