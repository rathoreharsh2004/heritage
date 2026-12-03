# Rathore Heritage CMS release setup

The public website and Admin Panel are static GitHub Pages files. Both use the root Firebase web configuration and the same Firestore client. The ImageKit upload Worker is a separate service. Legacy Express and MongoDB code is retained until historical data, GridFS objects, and any external callers have been checked by the operator.

## Isolated verification

1. Use Firebase Auth and Firestore emulators with project ID `demo-heritage`. Start from fresh emulators for each browser smoke run. Serve the checkout on port 3000.
2. Use Node.js 22 or newer for `node --test tests/media-worker.test.mjs`. That suite mocks Firestore and ImageKit responses.
3. With Playwright installed and Chromium available, run `node tests/browser-smoke.cjs`. Set `CHROMIUM_PATH` if using a system Chromium executable. This test injects the emulator configuration before the application starts and keeps requests local, apart from downloading the pinned Firebase SDK files. It creates only local test accounts and data. Do not point the test at a live project.
4. Repeat browser testing against an isolated Firebase staging project and a separate ImageKit environment before production. Verify that the staging project has the rules from this PR. Grant the staging administrator an `admin: true` Firebase custom claim and use a second ordinary Firebase account to verify denial. Reauthenticate after changing a claim.

## ImageKit Worker

Create a staging Worker first. Configure its `ADMIN_ORIGIN` to the exact allowed website origin and `FIREBASE_PROJECT_ID` to the staging Firebase project. Bind `IMAGEKIT_PRIVATE_KEY` using the Cloudflare Worker secret store. Add the Worker’s HTTPS `/upload` URL to `admin/imagekit-config.js` for the matching environment. The Worker checks Firebase administrator access using the same Firestore rule that gates the Admin Panel, then uploads to ImageKit using a unique filename under `/heritage`.

Test JPEG, PNG, WebP, and MP4 uploads, selection from the media browser, replacement, failure recovery, and media previews. If ImageKit accepts an upload but Firestore fails to register it, the Admin Panel reports the uploaded asset ID for reconciliation. Keep old entries through verification. ImageKit file deletion and Firestore media-record deletion are disabled pending server-side reference accounting and a tested cleanup process. Rotate any ImageKit private key previously entered into the old Admin Panel.

## Before merging to the Pages branch

- Back up Firestore, inventory ImageKit and any legacy GridFS data, and confirm that the backup can be read. Keep exports out of GitHub.
- Verify that production administrators retain access through a UID, a custom claim, or a verified email in the existing allowlist. Deploy and verify the proposed rules in staging before updating production; the new Admin Panel uses the `cmsAccess` rule for its session check.
- Compare the baseline records with the live public site. The project, materials, raw materials, Darbar, services, and reviews collections were empty during a read-only check. Their static sections remain in place until they have Firestore records or a publication marker. Each empty, uninitialized collection has a baseline import in the admin view. Import compares against current cloud state and refuses to rerun after initialization. Compare copy, media, and order in staging before importing any baseline in production.
- Check each live section’s layout and breakpoints, and verify every image, gallery, and both enquiry forms. Verify that review submissions remain private until moderated. Test any direct API consumers or integrations before decommissioning Express or MongoDB.
- After staging approval, configure the production Worker with its own secret and exact site origin, coordinate the Firestore rules and Pages rollout, and verify the real origin. GitHub Pages is configured to publish the root of `main`.
