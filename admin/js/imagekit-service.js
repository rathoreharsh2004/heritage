/** Sends new media to the authenticated upload service. */
const ImageKitService = (() => {
  try {
    localStorage.removeItem('rhd_ik_private_key');
    localStorage.removeItem('rhd_imagekit_config');
  } catch {
    // Browsers may block storage access.
  }

  const isConfigured = () => /^https:\/\//.test(window.IMAGEKIT_UPLOAD_URL || '');

  async function uploadFile(file, user) {
    if (!isConfigured()) throw new Error('The ImageKit upload endpoint has not been configured.');
    if (!file.size || file.size > 40 * 1024 * 1024) throw new Error('Choose an image or video up to 40 MiB.');
    const body = new FormData();
    body.set('file', file);
    const token = await user.getIdToken();
    const response = await fetch(window.IMAGEKIT_UPLOAD_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body,
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || 'ImageKit upload failed.');
    if (!result.fileId || !result.url) throw new Error('ImageKit returned an incomplete upload receipt.');
    return result;
  }

  return { isConfigured, uploadFile };
})();
