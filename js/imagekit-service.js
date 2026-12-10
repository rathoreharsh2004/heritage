const ImageKitService = (() => {
  const uploadEndpoint = 'https://upload.imagekit.io/api/v1/files/upload';
  const allowedTypes = /^(image\/(jpeg|png|webp|gif|avif)|video\/(mp4|webm|quicktime))$/;

  try {
    localStorage.removeItem('rhd_ik_private_key');
    localStorage.removeItem('rhd_imagekit_config');
  } catch {}

  function getPublicKey() {
    return window.IMAGEKIT_CONFIG?.publicKey;
  }

  function isConfigured() {
    return !!getPublicKey() && typeof firebase !== 'undefined' && typeof firebase.functions === 'function';
  }

  async function uploadFile(file) {
    if (!isConfigured()) throw new Error('ImageKit upload signing is unavailable.');
    if (!file || !file.size || !allowedTypes.test(file.type)) {
      throw new Error('Choose a JPEG, PNG, WebP, GIF, AVIF, MP4, WebM or QuickTime file.');
    }

    const signUpload = firebase.app().functions('asia-south1').httpsCallable('signImageKitUpload', { timeout: 15000 });
    const { data: credentials } = await signUpload();
    const body = new FormData();
    body.append('file', file);
    body.append('fileName', file.name.replace(/[^a-zA-Z0-9._-]/g, '_'));
    body.append('publicKey', getPublicKey());
    body.append('folder', '/heritage');
    body.append('useUniqueFileName', 'true');
    for (const key of ['token', 'expire', 'signature']) body.append(key, credentials[key]);

    const response = await fetch(uploadEndpoint, { method: 'POST', body });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.url || !data.fileId) {
      throw new Error(data.message || 'ImageKit upload failed (HTTP ' + response.status + ').');
    }
    return data;
  }

  return { getPublicKey, isConfigured, uploadFile };
})();
