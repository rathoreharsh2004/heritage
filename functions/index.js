const { createHmac, randomUUID } = require('node:crypto');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');

const privateKey = defineSecret('IMAGEKIT_PRIVATE_KEY');
const adminUid = 'N5qIoWgku6cbbzDMUcVUCj1jAUA2';
const approvedEmails = ['admin@rathoreheritage.com', 'rathoreheritagedevelopers@gmail.com'];

exports.signImageKitUpload = onCall({ region: 'asia-south1', secrets: [privateKey], maxInstances: 3 }, request => {
  const auth = request.auth;
  if (!auth) throw new HttpsError('unauthenticated', 'Sign in to upload media.');
  const tokenClaims = auth.token;
  if (auth.uid !== adminUid && tokenClaims.admin !== true && tokenClaims.role !== 'admin' &&
      !(tokenClaims.email_verified === true && approvedEmails.includes(tokenClaims.email))) {
    throw new HttpsError('permission-denied', 'Administrator access is required.');
  }

  const token = randomUUID();
  const expire = Math.floor(Date.now() / 1000) + 120;
  const signature = createHmac('sha1', privateKey.value()).update(token + expire).digest('hex');
  return { token, expire, signature };
});
