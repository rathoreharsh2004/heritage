const ImageKitService = (() => {
  const endpoint = 'https://upload.imagekit.io/api/v2/files/upload';
  const allowedTypes = /^(image\/(jpeg|png|webp|gif|avif)|video\/(mp4|webm|quicktime))$/;
  try {
    localStorage.removeItem('rhd_ik_private_key');
    localStorage.removeItem('rhd_imagekit_config');
  } catch {}

  function isConfigured() {
    return !!window.IMAGEKIT_CONFIG?.apiEndpoint;
  }

  async function isReady() {
    if (!isConfigured()) return false;
    try {
      const response = await fetch(window.IMAGEKIT_CONFIG.apiEndpoint + '/health', { signal: AbortSignal.timeout(4000) });
      return response.ok && (await response.json()).ready === true;
    } catch {
      return false;
    }
  }

  async function request(path, options = {}, refresh = false) {
    const user = firebase.auth().currentUser;
    if (!user) throw new Error('Sign in again to manage media.');
    const token = await user.getIdToken(refresh);
    const response = await fetch(window.IMAGEKIT_CONFIG.apiEndpoint + path, {
      ...options,
      headers: { Authorization: 'Bearer ' + token, ...(options.body ? { 'Content-Type': 'application/json' } : {}) },
      signal: AbortSignal.timeout(15000),
    });
    if (response.status === 401 && !refresh) return request(path, options, true);
    if (response.status === 204) return null;
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Media service unavailable (HTTP ' + response.status + ').');
    return data;
  }

  async function uploadFile(file, progress) {
    if (!file?.size || !allowedTypes.test(file.type)) throw new Error('Choose a JPEG, PNG, WebP, GIF, AVIF, MP4, WebM or QuickTime file.');
    const maxMB = file.type.startsWith('video/') ? 100 : 25;
    if (file.size > maxMB * 1000000) throw new Error('The maximum upload size is ' + maxMB + ' MB.');
    const { token, fields } = await request('/upload', {
      method: 'POST', body: JSON.stringify({ name: file.name, type: file.type, size: file.size }),
    });
    const form = new FormData();
    form.append('file', file);
    form.append('token', token);
    for (const [name, value] of Object.entries(fields)) form.append(name, String(value));
    const assetId = await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', endpoint);
      xhr.timeout = 180000;
      xhr.responseType = 'json';
      xhr.upload.onprogress = event => {
        if (event.lengthComputable) progress?.(Math.round(event.loaded / event.total * 100));
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300 && /^[0-9a-f]{24}$/.test(xhr.response?.fileId)) resolve(xhr.response.fileId);
        else reject(new Error(xhr.response?.message || 'ImageKit upload failed (HTTP ' + xhr.status + ').'));
      };
      xhr.onerror = xhr.ontimeout = () => reject(new Error('The upload connection was interrupted. Check ImageKit before retrying.'));
      xhr.send(form);
    });
    return assetId;
  }

  function metadata(id) {
    return request('/media/' + encodeURIComponent(id));
  }

  return { isReady, uploadFile, metadata };
})();
