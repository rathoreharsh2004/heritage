# Heritage media deployment

The frontend stays on its existing static host. Firebase Spark provides email/password authentication and Firestore. The admin sends its Firebase ID token to a Cloudflare Worker. The Worker validates Google's signature and the existing Heritage admin policy, then creates a two-minute ImageKit V2 token. File bytes go directly from the browser to ImageKit. The Worker looks up the resulting asset, and the admin saves verified metadata to Firestore under the ImageKit file ID.

## Configure the Worker

The deployment uses `wrangler.jsonc` and the account's existing `workers.dev` subdomain. The production audience is `heritage-20bb8`. Browser origins are restricted to the existing custom domain and GitHub Pages host. Rate limiting is approximate and local to each Cloudflare location, with allowances of 30 requests per minute per IP and per verified administrator.

From the repository, using your existing Cloudflare account:

```sh
npx wrangler whoami
npx wrangler deploy --dry-run
npx wrangler deploy
npx wrangler secret put IMAGEKIT_PRIVATE_KEY --name heritage-media
```

Enter the matching ImageKit private API key at Wrangler's hidden prompt. The committed configuration contains only public values. Keep Firebase on Spark. The previous callable function is absent from the deployment configuration. Firestore rules should be deployed separately only if they change.

Check `https://heritage-media.harshrathore1640.workers.dev/health` for readiness before releasing the admin frontend. A successful health response confirms secret presence. A real, authorized upload verifies the key.

## Media lifecycle

Upload and choose a new asset in the relevant CMS field, then save the content. Each upload creates a distinct URL. The old URL remains usable during and after the change, including when saving fails. If metadata lookup or Firestore persistence fails after upload, select the same file again in the same tab to retry finalization using its existing asset ID. If the browser loses the connection while sending media, check ImageKit for the resulting file before uploading again.

Removing an entry from Media Library deletes its Firestore library record. It retains the delivery URL because the CMS allows references in multiple content records and arbitrary editor fields. The Worker permits physical deletion only for isolated disposable verification uploads in its dedicated QA folder. Keep verification uploads out of public content. Review legacy or published files separately before any permanent deletion.

## Free-tier capacity

Expected incremental infrastructure cost is ₹0 per month within the provider quotas, excluding the existing domain. Workers Free allows 100,000 daily requests and 10 ms of CPU time per HTTP request. Firestore Spark includes 1 GiB of data, 50,000 daily document reads, 20,000 daily writes, and 20,000 daily deletes. ImageKit Free includes 20 GB monthly bandwidth, 3 GB DAM storage, and 500 monthly video processing units. The upload policy permits up to 25 MB for an image and 100 MB for a video.

- [Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
- [Firestore quotas](https://firebase.google.com/docs/firestore/quotas)
- [ImageKit plans](https://imagekit.io/plans/)
- [ImageKit V2 signing guide](https://imagekit.io/docs/integration/android)

## Release and rollback

Before merging the migration branch, verify the Worker responds to the approved browser origins and run upload, replacement, refresh, and removal with temporary assets using a securely authenticated admin session. Leave the existing production domain and Firebase rules in place.

The frontend rollback point is `c5866bad800d67b419e9cb41319c14aa82ab1c7a`. Revert the frontend migration commit through the existing release process if needed. For subsequent Worker releases, use `npx wrangler deployments list --name heritage-media` and `npx wrangler rollback --name heritage-media` to select a previously verified Worker version. Rollback does not require editing Firestore or changing DNS.
