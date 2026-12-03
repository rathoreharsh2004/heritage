const maxBytes = 40 * 1024 * 1024;
const maxBodyBytes = maxBytes + 65536;
const mediaTypes = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif',
  'video/mp4', 'video/webm', 'video/quicktime',
]);

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const headers = { 'Cache-Control': 'no-store', Vary: 'Origin' };
    if (!origin || origin !== env.ADMIN_ORIGIN) {
      return Response.json({ message: 'Origin denied.' }, { status: 403, headers });
    }
    headers['Access-Control-Allow-Origin'] = origin;
    const respond = (message, status) => Response.json({ message }, { status, headers });

    if (new URL(request.url).pathname !== '/upload') return respond('Route not found.', 404);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: {
        ...headers,
        'Access-Control-Allow-Methods': 'POST',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      } });
    }
    if (request.method !== 'POST') return respond('Method not allowed.', 405);

    const authorization = request.headers.get('Authorization');
    if (!authorization?.startsWith('Bearer ')) return respond('Sign in first.', 401);
    if (!env.FIREBASE_PROJECT_ID || !env.IMAGEKIT_PRIVATE_KEY) return respond('Upload service setup is incomplete.', 503);

    try {
      // Firestore verifies the Firebase ID token and applies the same administrator rule as the CMS.
      const accessUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(env.FIREBASE_PROJECT_ID)}/databases/(default)/documents/cmsAccess?pageSize=1`;
      const access = await fetch(accessUrl, { headers: { Authorization: authorization } });
      if (access.status === 401 || access.status === 403) return respond('Administrator access required.', 403);
      if (!access.ok) return respond('Could not verify administrator access.', 503);

      if (Number(request.headers.get('Content-Length')) > maxBodyBytes) {
        return respond('Maximum upload size is 40 MiB.', 413);
      }
      const contentType = request.headers.get('Content-Type');
      if (!contentType?.startsWith('multipart/form-data;') || !request.body) {
        return respond('Choose a supported image or video.', 400);
      }
      let bytesRead = 0;
      const boundedBody = request.body.pipeThrough(new TransformStream({
        transform(chunk, controller) {
          bytesRead += chunk.byteLength;
          if (bytesRead > maxBodyBytes) controller.error(new RangeError('Upload too large'));
          else controller.enqueue(chunk);
        },
      }));
      const input = await new Response(boundedBody, {
        headers: { 'Content-Type': contentType },
      }).formData().catch(() => null);
      if (bytesRead > maxBodyBytes) return respond('Maximum upload size is 40 MiB.', 413);
      const file = input?.get('file');
      if (!(file instanceof File) || !file.size || !mediaTypes.has(file.type)) {
        return respond('Choose a supported image or video.', 400);
      }
      if (file.size > maxBytes) return respond('Maximum upload size is 40 MiB.', 413);

      const body = new FormData();
      body.set('file', file);
      body.set('fileName', file.name.replace(/[^A-Za-z0-9._-]/g, '_'));
      body.set('folder', '/heritage');
      body.set('useUniqueFileName', 'true');
      const upload = await fetch('https://upload.imagekit.io/api/v1/files/upload', {
        method: 'POST',
        headers: { Authorization: 'Basic ' + btoa(env.IMAGEKIT_PRIVATE_KEY + ':') },
        body,
      });
      if (!upload.ok) return respond('ImageKit rejected the upload.', 502);
      const { fileId, url, name, thumbnailUrl, size } = await upload.json();
      if (!fileId || !url) return respond('ImageKit returned an incomplete upload receipt.', 502);
      return Response.json({ fileId, url, name, thumbnailUrl, size }, { headers, status: 201 });
    } catch (error) {
      console.error({ event: 'media-upload-failed', errorType: error.name });
      return respond('The upload service could not complete the request.', 502);
    }
  },
};
