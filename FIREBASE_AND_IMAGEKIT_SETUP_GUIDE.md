# Firebase and ImageKit setup

Firebase project `heritage-20bb8` uses Email/Password authentication. The login screen, Firestore rules, and ImageKit signing function recognize the existing administrator UID, the `admin: true` or `role: admin` custom claim, or a verified email on the administrator allowlist. Grant admin privileges from a trusted Firebase environment. Verify the allowlisted email before relying on email-based access.

Public visitors can read published content and submit a bounded enquiry. Administrator access is required for private enquiries, media library metadata, and audit logs.

## ImageKit uploads

The admin browser requests a two-minute ImageKit signature from the Firebase callable function in `asia-south1`. The ImageKit private API key lives in Firebase Secret Manager. Rotate the old key if it was entered into the previous admin UI, then store the new key using the Firebase CLI prompt.

Enable the Blaze plan for the project before provisioning and deploying the function.

```sh
npm ci --prefix functions
firebase functions:secrets:set IMAGEKIT_PRIVATE_KEY --project heritage-20bb8
firebase deploy --only firestore:rules,functions:signImageKitUpload --project heritage-20bb8
```

Confirm that the public key in `imagekit-config.js` belongs to the same ImageKit account. After deploying, sign in on the production admin URL, upload a small image and a short MP4, select each in an existing content field, save, and verify on the public page. Uploads get unique CDN URLs so a failed save leaves the previously published file in place.
