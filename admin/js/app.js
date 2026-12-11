/**
 * Rathore Heritage Developers — Admin Portal Controller (Zero-Server Architecture)
 * Fully compatible with GitHub Pages, powered by Firebase BaaS & Local Data Store.
 */

const App = (() => {
  // Asset Path Resolver for Admin Panel (resolves root-relative static assets)
  function resolveAdminAsset(path) {
    if (!path || typeof path !== 'string') return '../logo.PNG';
    path = path.trim();
    if (!path) return '../logo.PNG';
    if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:') || path.startsWith('/')) {
      return path;
    }
    return '../' + path;
  }

  // Toast Notification System
  function escapeHtml(value) {
    const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(value ?? '').replace(/[&<>"']/g, character => entities[character]);
  }

  function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    const icon = type === 'success' ? 'circle-check' : type === 'danger' ? 'triangle-exclamation' : 'circle-info';
    toast.innerHTML = `<i class="fa-solid fa-${icon}"></i> <span>${escapeHtml(message)}</span>`;
    document.body.appendChild(toast);
    setTimeout(() => {
      toast.style.animation = 'fadeOut 0.3s forwards';
      setTimeout(() => toast.remove(), 300);
    }, 4000);
  }

  // ─────────────────────────────────────────────────────────────
  // MEDIA PICKER MODAL
  // ─────────────────────────────────────────────────────────────
  let activeMediaCallback = null;

  let mediaPickerType;

  function openMediaPicker(onSelect, type) {
    mediaPickerType = type;
    activeMediaCallback = onSelect;
    const modal = document.getElementById('mediaPickerModal');
    modal.classList.add('active');
    loadMediaPickerItems();
  }

  function closeMediaPicker() {
    const modal = document.getElementById('mediaPickerModal');
    modal.classList.remove('active');
    activeMediaCallback = null;
  }

  async function loadMediaPickerItems(search = '', category = 'all') {
    const grid = document.getElementById('mediaPickerGrid');
    grid.innerHTML = '<div style="padding:20px; color:var(--text-muted);"><i class="fa-solid fa-spinner fa-spin"></i> Loading media files...</div>';

    try {
      const media = (await Database.getMedia(search, category)).filter(item => !mediaPickerType || item.mimeType?.startsWith(mediaPickerType + '/'));
      if (!media || media.length === 0) {
        grid.innerHTML = '<div style="padding:20px; color:var(--text-muted);">No media files found. Upload a new file above.</div>';
        return;
      }

      grid.innerHTML = '';
      media.forEach(m => {
        const item = document.createElement('div');
        item.className = 'media-item';
        const isVideo = (m.mimeType && m.mimeType.startsWith('video')) || (m.filename && m.filename.endsWith('.mp4'));
        const displaySrc = resolveAdminAsset(m.url || m.filename);
        item.innerHTML = `
          ${isVideo
            ? `<video src="${escapeHtml(displaySrc)}" preload="metadata"></video>`
            : `<img src="${escapeHtml(displaySrc)}" alt="${escapeHtml(m.altText || m.filename)}">`
          }
          <div class="media-item-info">${escapeHtml(m.filename)}</div>
        `;
        item.addEventListener('click', () => {
          if (activeMediaCallback) {
            const finalVal = m.url || m.filename;
            activeMediaCallback(finalVal, displaySrc);
          }
          closeMediaPicker();
        });
        grid.appendChild(item);
      });
    } catch (err) {
      grid.innerHTML = `<div style="padding:20px; color:var(--danger);">Failed to load media: ${escapeHtml(err.message)}</div>`;
    }
  }

  async function uploadWithProgress(input, file, altText = '') {
    input.disabled = true;
    const status = document.createElement('span');
    status.setAttribute('role', 'status');
    status.textContent = 'Preparing upload…';
    const progress = document.createElement('progress');
    progress.max = 100;
    progress.setAttribute('aria-label', 'Media upload progress');
    input.parentElement.append(status, progress);
    try {
      return await Database.uploadMedia(file, 'general', altText, percent => {
        progress.value = percent;
        status.textContent = percent === 100 ? 'Verifying and saving media…' : 'Uploading ' + percent + '%';
      });
    } finally {
      status.remove();
      progress.remove();
      input.disabled = false;
    }
  }

  async function handleModalMediaUpload(input) {
    const file = input.files[0];
    if (!file) return;

    showToast(`Uploading ${file.name} to ImageKit...`, 'info');
    try {
      if (mediaPickerType && !file.type.startsWith(mediaPickerType + '/')) throw new Error('Choose an appropriate ' + mediaPickerType + ' file.');
      const selected = activeMediaCallback;
      const item = await uploadWithProgress(input, file);
      if (selected && selected === activeMediaCallback) {
        selected(item.url, item.url);
        closeMediaPicker();
      }
      showToast('Media uploaded to ImageKit successfully!', 'success');
      await loadMediaPickerItems();
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      input.value = '';
    }
  }

  if (typeof window !== 'undefined') {
    window.closeMediaPicker = closeMediaPicker;
    window.loadMediaPickerItems = loadMediaPickerItems;
  }

  // ─────────────────────────────────────────────────────────────
  // ROUTING & NAVIGATION
  // ─────────────────────────────────────────────────────────────
  const routes = {};

  function registerRoute(hash, renderFunc) {
    routes[hash] = renderFunc;
  }

  async function handleRouting() {
    if (!Auth.isAuthenticated()) {
      renderLogin();
      return;
    }

    document.getElementById('authScreen').style.display = 'none';
    document.getElementById('appContainer').style.display = 'flex';

    const hash = (window.location.hash || '#dashboard').replace('#', '');

    // Update active nav link
    document.querySelectorAll('.sidebar-nav .nav-item').forEach(el => {
      el.classList.toggle('active', el.getAttribute('href') === `#${hash}`);
    });

    // Update topbar title
    const activeNav = Array.from(document.querySelectorAll('.nav-item')).find(link => link.hash === '#' + hash);
    const topTitle = document.getElementById('pageTitle');
    if (topTitle && activeNav) {
      topTitle.textContent = activeNav.textContent.trim();
    }

    // Call handler
    const handler = routes[hash] || renderDashboard;
    const body = document.getElementById('pageBody');
    body.innerHTML = '<div style="padding:30px; text-align:center; color:var(--text-muted);"><i class="fa-solid fa-spinner fa-spin" style="font-size:24px;"></i><p style="margin-top:10px;">Loading section data...</p></div>';

    try {
      await handler(body);
    } catch (err) {
      body.innerHTML = `
        <div class="card" style="border-color:var(--danger);">
          <h3 style="color:var(--danger);"><i class="fa-solid fa-circle-exclamation"></i> Error loading view</h3>
          <p style="margin-top:8px; color:var(--text-muted);">${escapeHtml(err.message)}</p>
          <button class="btn btn-primary btn-sm" style="margin-top:16px;" onclick="window.location.reload()">Retry</button>
        </div>
      `;
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 1. LOGIN VIEW
  // ─────────────────────────────────────────────────────────────
  function renderLogin() {
    document.getElementById('appContainer').style.display = 'none';
    const authScreen = document.getElementById('authScreen');
    authScreen.style.display = 'flex';

    const isConnected = Database.isConfigured();
    const projectId = (window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.projectId) || 'None';

    authScreen.innerHTML = `
      <div class="auth-box">
        <img class="auth-logo" src="logo.PNG" onerror="this.onerror=null; this.src='../logo.PNG';" alt="Rathore Heritage Logo">
        <h1>Rathore Heritage</h1>
        <p>CMS & Administrative Control Portal</p>
        <form id="loginForm" autocomplete="off">
          <div class="form-group" style="text-align:left;">
            <label class="form-label">Admin Email</label>
            <input type="email" class="form-control" name="email" id="loginEmail" required autocomplete="username" value="" placeholder="Enter your email address">
          </div>
          <div class="form-group" style="text-align:left;">
            <label class="form-label">Admin Password</label>
            <input type="password" class="form-control" name="password" id="loginPassword" required autocomplete="current-password" value="" placeholder="Enter your password">
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%; margin-top:10px; padding:12px;">
            Secure Login <i class="fa-solid fa-shield-halved"></i>
          </button>
        </form>
        <button type="button" class="btn" id="forgotPasswordBtn" style="margin-top:12px;">Forgot Password?</button>
        <div style="margin-top:24px; padding-top:14px; border-top:1px solid var(--border-color); font-size:12px; color:var(--text-muted); display:flex; justify-content:space-between; align-items:center;">
          <span>
            ${isConnected
              ? `<span style="color:#22c55e;"><i class="fa-solid fa-cloud-bolt"></i> Firebase: ${projectId}</span>`
              : `<span style="color:var(--primary);"><i class="fa-solid fa-hard-drive"></i> Local / Demo Mode</span>`
            }
          </span>
          <button type="button" id="btnConfigFirebase" style="background:none; border:none; color:var(--text-muted); cursor:pointer; font-size:12px; text-decoration:underline;">Firebase Setup</button>
        </div>
      </div>
    `;

    const loginForm = document.getElementById('loginForm');
    const emailInput = document.getElementById('loginEmail');
    const passwordInput = document.getElementById('loginPassword');

    // Guarantee fields are completely empty on every load or reload
    if (loginForm) loginForm.reset();
    if (emailInput) emailInput.value = '';
    if (passwordInput) passwordInput.value = '';

    const btnConfig = document.getElementById('btnConfigFirebase');
    if (btnConfig) {
      btnConfig.addEventListener('click', () => {
        openFirebaseConfigModal();
      });
    }

    document.getElementById('forgotPasswordBtn').addEventListener('click', async (e) => {
      if (!emailInput.reportValidity()) return;
      e.currentTarget.disabled = true;
      const button = e.currentTarget;
      try {
        await Auth.sendPasswordReset(emailInput.value);
        showToast('If eligible, a password reset email will arrive shortly.', 'success');
      } catch (err) {
        showToast('Unable to send reset request. Please try again later.', 'danger');
      } finally { button.disabled = false; }
    });

    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const email = (fd.get('email') || '').trim();
      const password = (fd.get('password') || '');
      const btn = e.target.querySelector('button[type="submit"]');
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Authenticating...';

      try {
        await Auth.login(email, password);
        showToast('Logged in successfully', 'success');
        // Clear sensitive inputs from DOM before route transition
        if (passwordInput) passwordInput.value = '';
        window.location.hash = '#dashboard';
        handleRouting();
      } catch (err) {
        showToast(err.message, 'danger');
        btn.disabled = false;
        btn.innerHTML = 'Secure Login <i class="fa-solid fa-shield-halved"></i>';
        // Clear password field immediately upon any failure
        if (passwordInput) {
          passwordInput.value = '';
          passwordInput.focus();
        }
      }
    });
  }

  function openFirebaseConfigModal() {
    const current = JSON.stringify(window.FIREBASE_CONFIG, null, 2);
    const jsonStr = prompt('Paste your Firebase Project Configuration JSON below (or edit firebase-config.js directly):', current);
    if (jsonStr !== null && jsonStr.trim()) {
      try {
        const parsed = JSON.parse(jsonStr.trim());
        localStorage.setItem('rhd_firebase_config', JSON.stringify(parsed));
        showToast('Firebase configuration saved! Reloading...', 'success');
        setTimeout(() => window.location.reload(), 1000);
      } catch (e) {
        alert('Invalid JSON format. Please ensure valid JSON with apiKey and projectId.');
      }
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 2. DASHBOARD VIEW
  // ─────────────────────────────────────────────────────────────
  async function renderDashboard(container) {
    const res = await Database.getDashboardStats();
    const { stats, recentEnquiries, recentLogs, recentMedia } = res;
    const isCloud = Database.isConfigured();

    container.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px; flex-wrap:wrap; gap:12px;">
        <div style="font-size:13px; color:var(--text-muted);">
          Architecture: <strong style="color:var(--primary-light);">Zero-Server GitHub Pages</strong> &bull;
          Storage: <strong>${isCloud ? 'Cloud Firestore & ImageKit CDN' : 'Local / Offline Store'}</strong>
        </div>
        <div style="display:flex; gap:10px;">
          <button class="btn btn-secondary btn-sm" onclick="App.seedCloudData()">
            <i class="fa-solid fa-cloud-arrow-up"></i> Seed / Reset Cloud Content
          </button>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-icon"><i class="fa-solid fa-archway"></i></div>
          <div class="stat-info">
            <h3>${stats.projects || 0}</h3>
            <p>Signature Projects</p>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon"><i class="fa-solid fa-gem"></i></div>
          <div class="stat-info">
            <h3>${stats.craftsmanship || 0}</h3>
            <p>Craftsmanship Cards</p>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon"><i class="fa-solid fa-layer-group"></i></div>
          <div class="stat-info">
            <h3>${stats.materials || 0}</h3>
            <p>Material Elements</p>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon"><i class="fa-solid fa-images"></i></div>
          <div class="stat-info">
            <h3>${stats.mediaFiles || 0}</h3>
            <p>Cloud Media Files</p>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon"><i class="fa-solid fa-envelope-open-text"></i></div>
          <div class="stat-info">
            <h3>${stats.enquiries || 0}</h3>
            <p>Total Enquiries (${stats.newEnquiries || 0} New)</p>
          </div>
        </div>
      </div>

      <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(360px, 1fr)); gap:24px;">
        <!-- Recent Enquiries -->
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Recent Client Enquiries</h3>
            <a href="#enquiries" class="btn btn-secondary btn-sm">View All</a>
          </div>
          ${recentEnquiries && recentEnquiries.length > 0 ? `
            <div class="table-responsive">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Project</th>
                    <th>Date</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${recentEnquiries.map(e => `
                    <tr>
                      <td><strong>${escapeHtml(e.name)}</strong><br><small style="color:var(--text-muted);">${escapeHtml(e.phone)}</small></td>
                      <td><span class="badge badge-info">${escapeHtml(e.projectType || 'General')}</span></td>
                      <td><small style="color:var(--text-muted);">${new Date(e.createdAt).toLocaleDateString()}</small></td>
                      <td><span class="badge badge-${e.status === 'new' ? 'warning' : 'success'}">${escapeHtml(e.status)}</span></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          ` : '<p style="color:var(--text-muted); padding:20px 0;">No client enquiries submitted yet.</p>'}
        </div>

        <!-- Recent Audit Events -->
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Recent Activity Logs</h3>
            <a href="#audit" class="btn btn-secondary btn-sm">View All</a>
          </div>
          ${recentLogs && recentLogs.length > 0 ? `
            <div class="table-responsive">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Action</th>
                    <th>Target</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  ${recentLogs.map(l => `
                    <tr>
                      <td><span class="badge badge-${l.action === 'Create' ? 'success' : l.action === 'Delete' ? 'danger' : 'info'}">${l.action}</span></td>
                      <td><strong>${l.entity || ''}</strong><br><small style="color:var(--text-muted);">${l.details || ''}</small></td>
                      <td><small style="color:var(--text-muted);">${new Date(l.timestamp).toLocaleTimeString()}</small></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          ` : '<p style="color:var(--text-muted); padding:20px 0;">No activity logged yet.</p>'}
        </div>
      </div>
    `;
  }

  async function seedCloudData() {
    if (!confirm('This will seed the complete authentic Rathore Heritage dataset (all 12 sections, projects, crafts, materials, etc.) into Cloud Firestore. Proceed?')) {
      return;
    }
    showToast('Seeding website content to Firestore...', 'info');
    try {
      await Database.seedInitialData(true);
      showToast('Website content successfully seeded to Firestore!', 'success');
      handleRouting();
    } catch (err) {
      showToast('Seed failed: ' + err.message, 'danger');
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 3. WEBSITE SETTINGS VIEW
  // ─────────────────────────────────────────────────────────────
  function renderAccountSecurity(container) {
    container.innerHTML = `
      <div class="card">
        <div class="card-header"><h3 class="card-title">Account & Security</h3></div>
        <p>Signed in as <strong id="securityEmail"></strong></p>
        <form id="securityPasswordForm">
          <h3>Change Password</h3>
          <div class="form-group"><label class="form-label" for="securityCurrent">Current password</label><input class="form-control" id="securityCurrent" name="current" type="password" autocomplete="current-password" required></div>
          <div class="form-group"><label class="form-label" for="securityNew">New password</label><input class="form-control" id="securityNew" name="next" type="password" autocomplete="new-password" minlength="12" required></div>
          <div class="form-group"><label class="form-label" for="securityConfirm">Confirm new password</label><input class="form-control" id="securityConfirm" name="confirm" type="password" autocomplete="new-password" minlength="12" required></div>
          <button class="btn btn-primary" type="submit">Update Password</button>
        </form>
      </div>
      <div class="card">
        <div class="card-header"><h3 class="card-title">Change Email ID</h3></div>
        <p>Your current email remains active until you verify the new address.</p>
        <form id="securityEmailForm">
          <div class="form-group"><label class="form-label" for="securityNextEmail">New email</label><input class="form-control" id="securityNextEmail" name="email" type="email" autocomplete="email" required></div>
          <div class="form-group"><label class="form-label" for="securityEmailPassword">Current password</label><input class="form-control" id="securityEmailPassword" name="current" type="password" autocomplete="current-password" required></div>
          <button class="btn btn-primary" type="submit">Send Verification Link</button>
        </form>
      </div>`;
    container.querySelector('#securityEmail').textContent = Auth.getUser()?.email || '';
    function bind(id, action, message) {
      const form = container.querySelector(id);
      form.addEventListener('submit', async e => {
        e.preventDefault();
        const button = form.querySelector('button');
        button.disabled = true;
        try {
          await action(new FormData(form));
          showToast(message, 'success');
        } catch (err) {
          showToast(err.message || 'Account update failed.', 'danger');
        } finally {
          form.reset();
          button.disabled = false;
        }
      });
    }
    bind('#securityPasswordForm', async data => {
      if (data.get('next') !== data.get('confirm')) throw new Error('Passwords do not match.');
      await Auth.changePassword(data.get('next'), data.get('current'));
    }, 'Password updated successfully.');
    bind('#securityEmailForm', async data => {
      await Auth.requestEmailChange(data.get('current'), data.get('email'));
    }, 'Verification sent to your new email. Verify it before signing in again.');
  }

  async function renderSettings(container) {
    const s = (await Database.getSettings()) || {};

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">General Brand & Contact Settings</h3>
          <button class="btn btn-primary" id="saveSettingsBtn">Save Settings <i class="fa-solid fa-floppy-disk"></i></button>
        </div>
        <form id="settingsForm">
          <div class="form-grid">
            <div class="form-group">
              <label class="form-label">Company Name</label>
              <input type="text" class="form-control" name="companyName" value="${escapeHtml(s.companyName || '')}">
            </div>
            <div class="form-group">
              <label class="form-label">Brand Tagline</label>
              <input type="text" class="form-control" name="tagline" value="${escapeHtml(s.tagline || '')}">
            </div>
            <div class="form-group">
              <label class="form-label">Brand Logo</label>
              <div class="image-picker-field">
                <img src="${resolveAdminAsset(s.logo || 'logo.PNG')}" class="image-preview-thumb" id="logoPreview">
                <input type="text" class="form-control" name="logo" id="logoInput" value="${escapeHtml(s.logo || '')}">
                <button type="button" class="btn btn-secondary btn-sm" onclick="App.openMediaPicker((fn, url) => { document.getElementById('logoInput').value = fn; document.getElementById('logoPreview').src = url; })">Browse</button>
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Primary Phone (Call & Floating)</label>
              <input type="text" class="form-control" name="primaryPhone" value="${escapeHtml(s.primaryPhone || '')}">
            </div>
            <div class="form-group">
              <label class="form-label">Secondary Phone</label>
              <input type="text" class="form-control" name="secondaryPhone" value="${escapeHtml(s.secondaryPhone || '')}">
            </div>
            <div class="form-group">
              <label class="form-label">WhatsApp Number (Digits only, with country code)</label>
              <input type="text" class="form-control" name="whatsappNumber" value="${escapeHtml(s.whatsappNumber || '')}">
            </div>
            <div class="form-group">
              <label class="form-label">Official Email</label>
              <input type="email" class="form-control" name="email" value="${escapeHtml(s.email || '')}">
            </div>
            <div class="form-group">
              <label class="form-label">Instagram Profile URL</label>
              <input type="url" class="form-control" name="instagramUrl" value="${escapeHtml(s.instagramUrl || '')}">
            </div>
            <div class="form-group full-width">
              <label class="form-label">Office Address</label>
              <textarea class="form-control" name="address" rows="2">${s.address || 'Building No. 14/21, Oladar Haveli, Lake Palace Road, Kalaji Goraji, Udaipur, Rajasthan - 313001, India'}</textarea>
            </div>
            <div class="form-group full-width">
              <label class="form-label">Footer Brand Narrative</label>
              <textarea class="form-control" name="footerDescription">${escapeHtml(s.footerDescription || '')}</textarea>
            </div>
            <div class="form-group">
              <label class="form-label">Copyright Credit</label>
              <input type="text" class="form-control" name="copyrightCredit" value="${escapeHtml(s.copyrightCredit || '')}">
            </div>
            <div class="form-group">
              <label class="form-label">Preloader Title</label>
              <input type="text" class="form-control" name="preloaderTitle" value="${escapeHtml(s.preloaderTitle || '')}">
            </div>
          </div>
        </form>
      </div>
    `;

    document.getElementById('saveSettingsBtn').addEventListener('click', async () => {
      const form = document.getElementById('settingsForm');
      const formData = new FormData(form);
      const data = Object.fromEntries(formData.entries());

      try {
        await Database.saveSettings(data);
        showToast('Settings saved successfully', 'success');
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });
  }

  // ─────────────────────────────────────────────────────────────
  // 4. SECTIONS CONTENT MANAGER (Hero, Legacy, Consultancy, etc.)
  // ─────────────────────────────────────────────────────────────
  async function renderSections(container) {
    const [savedSections, page] = await Promise.all([
      Database.getSections(),
      fetch('../index.html').then(response => {
        if (!response.ok) throw new Error('Unable to load the public page fields.');
        return response.text();
      }),
    ]);
    const { siteCopy = {}, ...sectionsFromCloud } = savedSections;
    const secObj = { ...DEFAULT_DATA.sections, ...sectionsFromCloud };
    const friendlyTitles = {
      hero: 'Hero Section (Main Banner)',
      legacy: 'Raj Virasat (About / Legacy)',
      leadershipHeader: 'Leadership & Vision Header',
      craftsmanshipHeader: 'Shilp Kala (Craftsmanship Header)',
      materialsHeader: 'Material Palette Header',
      projectsHeader: 'Signature Projects Header',
      consultancy: 'Heritage Consultancy & 6 Process Steps',
      rawMaterialsHeader: 'Raw Materials Header',
      darbarGalleryHeader: 'Darbar Gallery Header',
      whyRhd: 'Why Choose RHD (Below Darbar Gallery)',
      approach: 'Approach & Principles',
      servicesHeader: 'What We Offer (Services Header)',
      reviewsHeader: 'Reviews Header',
      contactHeader: 'Contact Header'
    };
    const sections = Object.entries(secObj).map(([sectionKey, data]) => ({
      sectionKey,
      title: friendlyTitles[sectionKey] || data.title || sectionKey,
      data,
    }));

    container.innerHTML = `
      <div style="display:flex; flex-direction:column; gap:24px;">
        ${sections.map(sec => `
          <div class="card" id="secCard_${sec.sectionKey}">
            <div class="card-header">
              <div>
                <h3 class="card-title">${sec.title || sec.sectionKey}</h3>
                <small style="color:var(--text-muted); font-size:11px;">Section Key: <code>${sec.sectionKey}</code></small>
              </div>
              <button class="btn btn-primary btn-sm" onclick="App.saveSection('${sec.sectionKey}')">
                Save Changes <i class="fa-solid fa-floppy-disk"></i>
              </button>
            </div>
            <div class="form-grid">
              ${renderSectionFormFields(sec)}
            </div>
          </div>
        `).join('')}
      </div>
    `;

    const publicPage = new DOMParser().parseFromString(page, 'text/html');
    for (const [title, fields] of SiteCopy.fields(publicPage)) {
      const card = document.createElement('div');
      card.className = 'card';
      const form = document.createElement('form');
      form.className = 'form-grid';
      const heading = document.createElement('h3');
      heading.className = 'card-title';
      heading.textContent = title;
      card.append(heading, form);
      for (const { key, value, media } of fields) {
        const label = document.createElement('label');
        label.className = 'form-group';
        label.textContent = key.replaceAll('-', ' ');
        const input = document.createElement('input');
        input.className = 'form-control';
        input.name = key;
        input.value = siteCopy[key] ?? value;
        input.defaultValue = input.value;
        label.append(input);
        if (media) {
          const browse = document.createElement('button');
          browse.type = 'button';
          browse.className = 'btn btn-secondary btn-sm';
          browse.textContent = 'Browse';
          browse.onclick = () => openMediaPicker(url => { input.value = url; }, key.includes('poster') ? 'image' : 'video');
          label.append(browse);
        }
        form.append(label);
      }
      const save = document.createElement('button');
      save.className = 'btn btn-primary btn-sm';
      save.textContent = 'Save Changes';
      form.append(save);
      form.onsubmit = async event => {
        event.preventDefault();
        const changed = Object.fromEntries(Array.from(form.querySelectorAll('input')).filter(input =>
          input.value !== input.defaultValue).map(input => [input.name, input.value]));
        if (!Object.keys(changed).length) return;
        save.disabled = true;
        try {
          await Database.saveSection('siteCopy', changed);
          for (const [key, value] of Object.entries(changed)) form.elements[key].defaultValue = value;
          showToast(title + ' saved', 'success');
        } catch (error) {
          showToast(error.message, 'danger');
        } finally {
          save.disabled = false;
        }
      };
      container.firstElementChild.append(card);
    }
  }

  function renderSectionFormFields(sec) {
    const d = sec.data || {};
    let html = '';

    if (d.kicker !== undefined) {
      html += `<div class="form-group full-width"><label class="form-label">Hero Kicker</label><input type="text" class="form-control" data-key="kicker" value="${escapeHtml(d.kicker || '')}"></div>`;
    }
    if (d.eyebrow !== undefined) {
      html += `<div class="form-group"><label class="form-label">Eyebrow</label><input type="text" class="form-control" data-key="eyebrow" value="${escapeHtml(d.eyebrow || '')}"></div>`;
    }
    if (d.heading !== undefined) {
      const headingVal = (d.heading || '').replace(/"/g, '&quot;');
      html += `<div class="form-group"><label class="form-label">Heading</label><input type="text" class="form-control" data-key="heading" value="${headingVal}"></div>`;
    }
    if (d.quote !== undefined) {
      html += `<div class="form-group"><label class="form-label">Quote</label><input type="text" class="form-control" data-key="quote" value="${escapeHtml(d.quote || '')}"></div>`;
    }
    if (d.intro !== undefined) {
      html += `<div class="form-group full-width"><label class="form-label">Intro Description</label><textarea class="form-control" data-key="intro">${escapeHtml(d.intro || '')}</textarea></div>`;
    }
    if (d.description !== undefined && typeof d.description === 'string') {
      html += `<div class="form-group full-width"><label class="form-label">Description</label><textarea class="form-control" data-key="description">${escapeHtml(d.description || '')}</textarea></div>`;
    }
    if (d.signature !== undefined) {
      html += `<div class="form-group"><label class="form-label">Signature / Tagline</label><input type="text" class="form-control" data-key="signature" value="${escapeHtml(d.signature || '')}"></div>`;
    }
    if (d.image !== undefined) {
      html += `
        <div class="form-group">
          <label class="form-label">Featured Image</label>
          <div class="image-picker-field">
            <img src="${resolveAdminAsset(d.image)}" class="image-preview-thumb" id="thumb_${sec.sectionKey}">
            <input type="text" class="form-control" data-key="image" id="input_${sec.sectionKey}" value="${d.image}">
            <button type="button" class="btn btn-secondary btn-sm" onclick="App.openMediaPicker((fn, url) => { document.getElementById('input_${sec.sectionKey}').value = fn; document.getElementById('thumb_${sec.sectionKey}').src = url; })">Browse</button>
          </div>
        </div>
      `;
    }
    if (d.videoSrc !== undefined) {
      html += `<div class="form-group"><label class="form-label">Video Background File</label><input type="text" class="form-control" data-key="videoSrc" value="${escapeHtml(d.videoSrc || '')}"><button type="button" class="btn btn-secondary btn-sm" onclick="const field = this.previousElementSibling; App.openMediaPicker(url => { field.value = url; }, 'video')">Browse</button></div>`;
    }
    if (d.ctaText !== undefined) {
      html += `<div class="form-group"><label class="form-label">CTA Button Text</label><input type="text" class="form-control" data-key="ctaText" value="${escapeHtml(d.ctaText || '')}"></div>`;
    }
    if (d.ctaLink !== undefined) {
      html += `<div class="form-group"><label class="form-label">CTA Button Link</label><input type="text" class="form-control" data-key="ctaLink" value="${escapeHtml(d.ctaLink || '')}"></div>`;
    }

    if (Array.isArray(d.paragraphs)) {
      html += `
        <div class="form-group full-width">
          <label class="form-label">Story Paragraphs (Separated by newlines)</label>
          <textarea class="form-control" style="min-height:140px;" data-key="paragraphs_lines">${d.paragraphs.join('\n\n')}</textarea>
        </div>
      `;
    }

    if (Array.isArray(d.steps) && d.steps.length > 0) {
      html += `
        <div class="form-group full-width">
          <label class="form-label">Consultancy Process Steps (Numbered Track)</label>
          <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap:12px; margin-top:6px;">
            ${d.steps.map((s, idx) => `
              <div style="background:var(--bg-main); border:1px solid var(--border-color); padding:10px 12px; border-radius:6px;">
                <label style="font-size:11px; font-weight:600; color:var(--primary); display:block; margin-bottom:4px;">Step ${s.step || String(idx + 1).padStart(2, '0')}</label>
                <input type="text" class="form-control step-title-input" data-step-idx="${idx}" data-step-num="${s.step || String(idx + 1).padStart(2, '0')}" value="${(s.title || '').replace(/"/g, '&quot;')}" style="font-size:12px;">
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }

    if (Array.isArray(d.cards) && d.cards.length > 0) {
      html += `
        <div class="form-group full-width">
          <label class="form-label">Feature Cards</label>
          <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap:14px; margin-top:6px;">
            ${d.cards.map((c, idx) => `
              <div style="background:var(--bg-main); border:1px solid var(--border-color); padding:12px; border-radius:6px;">
                <div style="font-weight:600; font-size:12px; color:var(--primary); margin-bottom:6px;">Card ${c.num || String(idx + 1).padStart(2, '0')}</div>
                <input type="text" class="form-control card-title-input" data-card-idx="${idx}" data-card-num="${c.num || String(idx + 1).padStart(2, '0')}" placeholder="Card Title" value="${(c.title || '').replace(/"/g, '&quot;')}" style="margin-bottom:8px; font-size:12px; font-weight:600;">
                <textarea class="form-control card-text-input" data-card-idx="${idx}" placeholder="Card Description" style="min-height:70px; font-size:12px;">${escapeHtml(c.text || '')}</textarea>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }

    if (Array.isArray(d.principles) && d.principles.length > 0) {
      html += `
        <div class="form-group full-width">
          <label class="form-label">Guiding Principles</label>
          <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap:12px; margin-top:6px;">
            ${d.principles.map((p, idx) => `
              <div style="background:var(--bg-main); border:1px solid var(--border-color); padding:10px 12px; border-radius:6px;">
                <label style="font-size:11px; font-weight:600; color:var(--primary); display:block; margin-bottom:4px;">Principle ${p.number || String(idx + 1).padStart(2, '0')}</label>
                <input type="text" class="form-control principle-title-input" data-principle-idx="${idx}" data-principle-num="${p.number || String(idx + 1).padStart(2, '0')}" value="${(p.title || '').replace(/"/g, '&quot;')}" style="font-size:12px;">
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }

    return html || '<p style="color:var(--text-muted);">No editable fields configured for this section.</p>';
  }

  async function saveSection(sectionKey) {
    const card = document.getElementById(`secCard_${sectionKey}`);
    const inputs = card.querySelectorAll('[data-key]');
    const data = {};

    inputs.forEach(input => {
      const key = input.getAttribute('data-key');
      if (key === 'paragraphs_lines') {
        data['paragraphs'] = input.value.split('\n\n').map(p => p.trim()).filter(Boolean);
      } else {
        data[key] = input.value;
      }
    });

    // Check for process steps
    const stepInputs = card.querySelectorAll('.step-title-input');
    if (stepInputs.length > 0) {
      data.steps = Array.from(stepInputs).map(inp => ({
        step: inp.getAttribute('data-step-num') || '',
        title: inp.value.trim()
      }));
    }

    // Check for feature cards (e.g. whyRhd)
    const cardTitleInputs = card.querySelectorAll('.card-title-input');
    if (cardTitleInputs.length > 0) {
      data.cards = Array.from(cardTitleInputs).map(inp => {
        const idx = inp.getAttribute('data-card-idx');
        const textInp = card.querySelector(`.card-text-input[data-card-idx="${idx}"]`);
        return {
          num: inp.getAttribute('data-card-num') || '',
          title: inp.value.trim(),
          text: textInp ? textInp.value.trim() : ''
        };
      });
    }

    // Check for principles
    const principleInputs = card.querySelectorAll('.principle-title-input');
    if (principleInputs.length > 0) {
      data.principles = Array.from(principleInputs).map(inp => ({
        number: inp.getAttribute('data-principle-num') || '',
        title: inp.value.trim()
      }));
    }

    try {
      await Database.saveSection(sectionKey, data);
      showToast(`Section "${sectionKey}" saved successfully`, 'success');
    } catch (err) {
      showToast(err.message, 'danger');
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 5. GENERIC CRUD CONTROLLER FOR WEBSITE ENTITIES
  // ─────────────────────────────────────────────────────────────
  const entityMap = {
    'projects': 'projects',
    'craftsmanship': 'craftsmanship',
    'leaders': 'leaders',
    'materials': 'materials',
    'rawmaterials': 'rawMaterials',
    'darbar': 'darbarSlides',
    'services': 'services',
    'reviews': 'reviews',
  };

  function createCrudView({ title, endpoint, columns, fields, defaultData }) {
    return async function (container) {
      const colName = entityMap[endpoint] || endpoint;
      const items = (await Database.getCollection(colName)) || [];

      container.innerHTML = `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">${title} (${items.length})</h3>
            <button class="btn btn-primary btn-sm" id="addNewBtn">
              <i class="fa-solid fa-plus"></i> Add New
            </button>
          </div>
          <div class="table-responsive">
            <table class="data-table">
              <thead>
                <tr>
                  ${columns.map(c => `<th>${c.label}</th>`).join('')}
                  <th style="text-align:right;">Actions</th>
                </tr>
              </thead>
              <tbody>
                ${items.length === 0 ? `<tr><td colspan="${columns.length + 1}" style="text-align:center; color:var(--text-muted);">No records found.</td></tr>` : ''}
                ${items.map(item => {
                  const itemId = item.id || item._id;
                  return `
                    <tr>
                      ${columns.map(c => `<td>${c.render ? c.render(item) : (item[c.key] || '')}</td>`).join('')}
                      <td style="text-align:right;">
                        <button class="btn btn-secondary btn-sm" onclick="App.openEditModal('${endpoint}', '${itemId}')" title="Edit">
                          <i class="fa-solid fa-pen-to-square"></i>
                        </button>
                        <button class="btn btn-danger btn-sm" onclick="App.deleteCrudItem('${endpoint}', '${itemId}')" title="Delete">
                          <i class="fa-solid fa-trash"></i>
                        </button>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;

      document.getElementById('addNewBtn').addEventListener('click', () => {
        App.openCreateModal(title, endpoint, fields, defaultData);
      });
    };
  }

  function openCreateModal(title, endpoint, fields, defaultData) {
    const modalBackdrop = document.getElementById('crudModal');
    modalBackdrop.classList.add('active');
    document.getElementById('crudModalTitle').textContent = `Add New ${title.replace(/\s*\(\d+\)/, '')}`;

    const form = document.getElementById('crudForm');
    form.innerHTML = fields.map(f => renderFormField(f, defaultData[f.name] ?? '')).join('');

    const saveBtn = document.getElementById('crudSaveBtn');
    saveBtn.onclick = async () => {
      const data = extractFormData(form, fields);
      const colName = entityMap[endpoint] || endpoint;
      try {
        await Database.createDoc(colName, data);
        showToast('Created successfully', 'success');
        modalBackdrop.classList.remove('active');
        handleRouting();
      } catch (err) {
        showToast(err.message, 'danger');
      }
    };
  }

  async function openEditModal(endpoint, id) {
    const colName = entityMap[endpoint] || endpoint;
    const item = await Database.getDoc(colName, id);
    if (!item) return;

    const modalBackdrop = document.getElementById('crudModal');
    modalBackdrop.classList.add('active');
    document.getElementById('crudModalTitle').textContent = `Edit Record`;

    const fieldDef = crudRegistry[endpoint];
    if (!fieldDef) return;

    const form = document.getElementById('crudForm');
    form.innerHTML = fieldDef.map(f => renderFormField(f, (f.type === 'checkbox' && f.name === 'isActive' ? item[f.name] !== false : item[f.name]))).join('');

    const saveBtn = document.getElementById('crudSaveBtn');
    saveBtn.onclick = async () => {
      const data = extractFormData(form, fieldDef);
      try {
        await Database.updateDoc(colName, id, data);
        showToast('Updated successfully', 'success');
        modalBackdrop.classList.remove('active');
        handleRouting();
      } catch (err) {
        showToast(err.message, 'danger');
      }
    };
  }

  async function deleteCrudItem(endpoint, id) {
    if (!confirm('Are you sure you want to delete this record? This action cannot be undone.')) return;
    const colName = entityMap[endpoint] || endpoint;
    try {
      await Database.deleteDoc(colName, id);
      showToast('Deleted successfully', 'success');
      handleRouting();
    } catch (err) {
      showToast(err.message, 'danger');
    }
  }

  function renderFormField(field, val) {
    const value = val !== undefined && val !== null ? val : '';
    if (field.type === 'textarea') {
      return `<div class="form-group full-width"><label class="form-label">${field.label}</label><textarea class="form-control" name="${field.name}">${escapeHtml(value)}</textarea></div>`;
    }
    if (field.type === 'array-lines') {
      const text = Array.isArray(value) ? value.join('\n\n') : value;
      return `<div class="form-group full-width"><label class="form-label">${field.label} (Paragraphs separated by blank line)</label><textarea class="form-control" style="min-height:120px;" name="${field.name}">${escapeHtml(text)}</textarea></div>`;
    }
    if (field.type === 'array-csv') {
      const text = Array.isArray(value) ? value.join(', ') : value;
      return `<div class="form-group full-width"><label class="form-label">${field.label} (Comma-separated filenames or URLs)</label><textarea class="form-control" name="${field.name}">${escapeHtml(text)}</textarea><button type="button" class="btn btn-secondary btn-sm" onclick="const field = this.previousElementSibling; App.openMediaPicker(url => { field.value = [field.value.trim(), url].filter(Boolean).join(', '); }, 'image')">Add Image</button></div>`;
    }
    if (['image', 'video', 'media'].includes(field.type)) {
      const uid = 'img_' + Math.random().toString(36).slice(2);
      return `
        <div class="form-group">
          <label class="form-label">${field.label}</label>
          <div class="image-picker-field">
            ${field.type === 'image' ? `<img src="${escapeHtml(resolveAdminAsset(value || 'logo-header.webp'))}" class="image-preview-thumb" id="${uid}_thumb">` : ''}
            <input type="text" class="form-control" name="${field.name}" id="${uid}_input" value="${escapeHtml(value)}">
            <button type="button" class="btn btn-secondary btn-sm" onclick="App.openMediaPicker((fn, url) => { document.getElementById('${uid}_input').value = fn; const preview = document.getElementById('${uid}_thumb'); if (preview) preview.src = url; }, '${field.type === 'media' ? '' : field.type}')">Browse</button>
          </div>
        </div>
      `;
    }
    if (field.type === 'checkbox') {
      return `<div class="form-group" style="display:flex; align-items:center; gap:8px; margin-top:24px;"><input type="checkbox" name="${field.name}" ${value ? 'checked' : ''} style="width:18px; height:18px;"><label class="form-label" style="margin-bottom:0;">${field.label}</label></div>`;
    }
    if (field.type === 'select') {
      return `
        <div class="form-group">
          <label class="form-label">${field.label}</label>
          <select class="form-control" name="${field.name}">
            ${field.options.map(opt => `<option value="${opt}" ${value === opt ? 'selected' : ''}>${opt}</option>`).join('')}
          </select>
        </div>
      `;
    }
    return `<div class="form-group"><label class="form-label">${field.label}</label><input type="${field.type || 'text'}" class="form-control" name="${field.name}" value="${escapeHtml(value)}"></div>`;
  }

  function extractFormData(form, fieldDef) {
    const data = {};
    fieldDef.forEach(f => {
      const el = form.elements[f.name];
      if (!el) return;
      if (f.type === 'checkbox') {
        data[f.name] = el.checked;
      } else if (f.type === 'array-lines') {
        data[f.name] = el.value.split('\n\n').map(s => s.trim()).filter(Boolean);
      } else if (f.type === 'array-csv') {
        data[f.name] = el.value.split(',').map(s => s.trim()).filter(Boolean);
      } else if (f.type === 'number') {
        data[f.name] = Number(el.value) || 0;
      } else {
        data[f.name] = el.value;
      }
    });
    return data;
  }

  // Registry for edit modal field generation
  const crudRegistry = {};

  // ─────────────────────────────────────────────────────────────
  // 6. ENTITY CONFIGURATIONS
  // ─────────────────────────────────────────────────────────────

  // Projects (Signature Projects & Sub-pages)
  const projectFields = [
    { name: 'slug', label: 'Slug / URL ID (e.g. oladar, roopmahal)', type: 'text' },
    { name: 'title', label: 'Project Title', type: 'text' },
    { name: 'location', label: 'Location (e.g. Udaipur)', type: 'text' },
    { name: 'type', label: 'Project Type (e.g. Heritage Haveli Construction)', type: 'text' },
    { name: 'hero', label: 'Hero Image', type: 'image' },
    { name: 'summary', label: 'Card Summary Text', type: 'textarea' },
    { name: 'description', label: 'Sub-page Narrative Paragraphs', type: 'array-lines' },
    { name: 'images', label: 'Gallery Images List', type: 'array-csv' },
    { name: 'isFeatured', label: 'Top Full-Width Featured Project?', type: 'checkbox' },
    { name: 'order', label: 'Display Order', type: 'number' },
    { name: 'isActive', label: 'Active / Published', type: 'checkbox' },
  ];
  crudRegistry['projects'] = projectFields;
  registerRoute('projects', createCrudView({
    title: 'Signature Projects (Raj Nirmaan)',
    endpoint: 'projects',
    columns: [
      { label: 'Cover', render: (i) => `<img src="${resolveAdminAsset(i.hero)}" class="table-thumb">` },
      { label: 'Title', render: (i) => `<strong>${i.title}</strong><br><small style="color:var(--text-muted);">${i.location} · ${i.type}</small>` },
      { label: 'Gallery Size', render: (i) => `${(i.images || []).length} photos` },
      { label: 'Featured', render: (i) => i.isFeatured ? '<span class="badge badge-warning">Featured</span>' : '<span class="badge badge-info">Standard</span>' },
      { label: 'Order', key: 'order' },
    ],
    fields: projectFields,
    defaultData: { location: 'Udaipur', order: 1, isActive: true, isFeatured: false },
  }));

  // Craftsmanship (Shilp Kala 10 Cards)
  const craftFields = [
    { name: 'title', label: 'Craft Title', type: 'text' },
    { name: 'tagline', label: 'Tagline', type: 'text' },
    { name: 'image', label: 'Main Card Image', type: 'image' },
    { name: 'description', label: 'Craft Philosophy Narrative', type: 'textarea' },
    { name: 'subImages', label: 'Palace-Style Gallery Sub-Images', type: 'array-csv' },
    { name: 'order', label: 'Display Order', type: 'number' },
    { name: 'isActive', label: 'Active', type: 'checkbox' },
  ];
  crudRegistry['craftsmanship'] = craftFields;
  registerRoute('craftsmanship', createCrudView({
    title: 'Heritage Craftsmanship (Shilp Kala)',
    endpoint: 'craftsmanship',
    columns: [
      { label: 'Cover', render: (i) => `<img src="${resolveAdminAsset(i.image)}" class="table-thumb">` },
      { label: 'Title', render: (i) => `<strong>${i.title}</strong><br><small style="color:var(--text-muted);">${i.tagline ? i.tagline.slice(0, 45) + '...' : ''}</small>` },
      { label: 'Details', render: (i) => `${(i.subImages || []).length} Sub-images` },
      { label: 'Order', key: 'order' },
    ],
    fields: craftFields,
    defaultData: { order: 1, isActive: true },
  }));

  // Leaders (Balveer Rathore & Yashvardhan Singh Rathore)
  const leaderFields = [
    { name: 'name', label: 'Leader Full Name', type: 'text' },
    { name: 'designation', label: 'Designation / Role', type: 'text' },
    { name: 'avatar', label: 'Profile Portrait', type: 'image' },
    { name: 'company', label: 'Company / Organization', type: 'text' },
    { name: 'bio', label: 'Biography Paragraphs', type: 'array-lines' },
    { name: 'order', label: 'Display Order', type: 'number' },
    { name: 'isActive', label: 'Active', type: 'checkbox' },
  ];
  crudRegistry['leaders'] = leaderFields;
  registerRoute('leaders', createCrudView({
    title: 'Leadership & Vision Team',
    endpoint: 'leaders',
    columns: [
      { label: 'Avatar', render: (i) => `<img src="${resolveAdminAsset(i.avatar || (/balveer/i.test(i.name) ? 'ff.jpeg' : 'md.jpeg'))}" class="table-thumb" style="border-radius:50%;">` },
      { label: 'Name', render: (i) => `<strong>${i.name}</strong><br><small style="color:var(--text-muted);">${i.designation}</small>` },
      { label: 'Company', key: 'company' },
      { label: 'Order', key: 'order' },
    ],
    fields: leaderFields,
    defaultData: { company: 'Rathore Heritage Developers', order: 1, isActive: true },
  }));

  // Materials (The Royal Material Palette: Stone, Marble, Finish, Glass, Wood)
  // Materials (The Royal Material Palette: Stone, Marble, Finish, Glass, Wood, Metal)
  const materialFields = [
    { name: 'code', label: 'Element Code (e.g. M1)', type: 'text' },
    { name: 'title', label: 'Title (e.g. Stone, Marble, Finish, Glass, Wood)', type: 'text' },
    { name: 'title', label: 'Title (e.g. Stone, Marble, Finish, Glass, Wood, Metal)', type: 'text' },
    { name: 'image', label: 'Material Photo', type: 'image' },
    { name: 'order', label: 'Display Order', type: 'number' },
    { name: 'isActive', label: 'Active', type: 'checkbox' },
  ];
  crudRegistry['materials'] = materialFields;
  registerRoute('materials', createCrudView({
    title: 'The Royal Material Palette',
    endpoint: 'materials',
    columns: [
      { label: 'Image', render: (i) => `<img src="${resolveAdminAsset(i.image)}" class="table-thumb">` },
      { label: 'Code', key: 'code' },
      { label: 'Title', key: 'title' },
      { label: 'Order', key: 'order' },
    ],
    fields: materialFields,
    defaultData: { order: 1, isActive: true },
  }));

  // Foundation of Heritage (Raw Materials 11 Slides)
  const rawFields = [
    { name: 'type', label: 'Media Type', type: 'select', options: ['image', 'video'] },
    { name: 'src', label: 'Image or Video', type: 'media' },
    { name: 'tagline', label: 'Slide Headline Tagline', type: 'text' },
    { name: 'order', label: 'Display Order', type: 'number' },
    { name: 'isActive', label: 'Active', type: 'checkbox' },
  ];
  crudRegistry['rawmaterials'] = rawFields;
  registerRoute('rawmaterials', createCrudView({
    title: 'Foundation of Heritage (Raw Materials)',
    endpoint: 'rawmaterials',
    columns: [
      { label: 'Type', render: (i) => `<span class="badge badge-${i.type === 'video' ? 'warning' : 'info'}">${i.type}</span>` },
      { label: 'Source File', key: 'src' },
      { label: 'Tagline', key: 'tagline' },
      { label: 'Order', key: 'order' },
    ],
    fields: rawFields,
    defaultData: { type: 'image', order: 1, isActive: true },
  }));

  // Darbar Gallery (10 Slides)
  const darbarFields = [
    { name: 'image', label: 'Slide Image (e.g. Darbar 1.jpg)', type: 'image' },
    { name: 'tagline', label: 'Headline Tagline', type: 'text' },
    { name: 'subline', label: 'Subline Narrative', type: 'textarea' },
    { name: 'order', label: 'Display Order', type: 'number' },
    { name: 'isActive', label: 'Active', type: 'checkbox' },
  ];
  crudRegistry['darbar'] = darbarFields;
  registerRoute('darbar', createCrudView({
    title: 'Darbar Gallery Slider',
    endpoint: 'darbar',
    columns: [
      { label: 'Slide Image', render: (i) => `<img src="${resolveAdminAsset(i.image)}" class="table-thumb">` },
      { label: 'Tagline', key: 'tagline' },
      { label: 'Subline', render: (i) => `<small style="color:var(--text-muted);">${(i.subline || '').slice(0, 50)}...</small>` },
      { label: 'Order', key: 'order' },
    ],
    fields: darbarFields,
    defaultData: { order: 1, isActive: true },
  }));

  // What We Offer (5 Service Cards)
  const serviceFields = [
    { name: 'number', label: 'Number Identifier (e.g. 01, 02)', type: 'text' },
    { name: 'title', label: 'Service Offering Title', type: 'text' },
    { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'order', label: 'Display Order', type: 'number' },
    { name: 'isActive', label: 'Active', type: 'checkbox' },
  ];
  crudRegistry['services'] = serviceFields;
  registerRoute('services', createCrudView({
    title: 'What We Offer (Services)',
    endpoint: 'services',
    columns: [
      { label: 'No.', render: (i) => `<strong>${i.number}</strong>` },
      { label: 'Title', key: 'title' },
      { label: 'Description', render: (i) => `<small style="color:var(--text-muted);">${(i.description || '').slice(0, 60)}...</small>` },
      { label: 'Order', key: 'order' },
    ],
    fields: serviceFields,
    defaultData: { number: '01', order: 1, isActive: true },
  }));

  // Client Reviews (Royal Patron Testimonials)
  const reviewFields = [
    { name: 'name', label: 'Client / Patron Name', type: 'text' },
    { name: 'role', label: 'Role / Designation', type: 'text' },
    { name: 'project', label: 'Project Name', type: 'text' },
    { name: 'city', label: 'City, State', type: 'text' },
    { name: 'rating', label: 'Star Rating (1 to 5)', type: 'number' },
    { name: 'avatar', label: 'Avatar Initials (e.g. VD, GD)', type: 'text' },
    { name: 'date', label: 'Review Date (e.g. January 2026)', type: 'text' },
    { name: 'text', label: 'Review Testimonial Text', type: 'textarea' },
    { name: 'order', label: 'Display Order', type: 'number' },
  ];
  crudRegistry['reviews'] = reviewFields;
  registerRoute('reviews', createCrudView({
    title: 'Client Reviews & Testimonials',
    endpoint: 'reviews',
    columns: [
      { label: 'Name', render: (i) => `<strong>${i.name}</strong><br><small style="color:var(--text-muted);">${i.role || ''}</small>` },
      { label: 'Project', render: (i) => `${i.project || ''}<br><small style="color:var(--text-muted);">${i.city || ''}</small>` },
      { label: 'Rating', render: (i) => '★'.repeat(i.rating || 5) },
      { label: 'Date', key: 'date' },
      { label: 'Order', key: 'order' },
    ],
    fields: reviewFields,
    defaultData: { rating: 5, order: 1 },
  }));

  // ─────────────────────────────────────────────────────────────
  // 7. CLIENT ENQUIRIES MANAGER
  // ─────────────────────────────────────────────────────────────
  async function renderEnquiries(container) {
    const enquiries = (await Database.getEnquiries('all')) || [];

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Client Project Enquiries (${enquiries.length})</h3>
          <div style="display:flex; gap:10px;">
            <select class="form-control" style="width:140px; padding:6px;" id="enquiryStatusFilter">
              <option value="all">All Statuses</option>
              <option value="new">New</option>
              <option value="contacted">Contacted</option>
              <option value="in-progress">In-Progress</option>
              <option value="closed">Closed</option>
            </select>
          </div>
        </div>
        <div class="table-responsive">
          <table class="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Client</th>
                <th>Contact</th>
                <th>Project Type</th>
                <th>Vision</th>
                <th>Status</th>
                <th style="text-align:right;">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${enquiries.length === 0 ? '<tr><td colspan="7" style="text-align:center; color:var(--text-muted);">No enquiries found.</td></tr>' : ''}
              ${enquiries.map(enq => {
                const id = enq.id || enq._id;
                const status = (enq.status || 'new').toLowerCase();
                return `
                  <tr>
                    <td><small style="color:var(--text-muted);">${new Date(enq.createdAt).toLocaleDateString()}</small></td>
                    <td><strong>${escapeHtml(enq.name)}</strong></td>
                    <td>
                      <div><a href="tel:${escapeHtml(enq.phone)}" style="color:var(--primary); text-decoration:none;">${escapeHtml(enq.phone)}</a></div>
                      <small style="color:var(--text-muted);">${escapeHtml(enq.email || 'No email')}</small>
                    </td>
                    <td><span class="badge badge-info">${escapeHtml(enq.projectType || 'General')}</span></td>
                    <td><small style="display:block; max-width:240px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${escapeHtml(enq.message)}">${escapeHtml(enq.message || '—')}</small></td>
                    <td>
                      <select class="form-control" style="padding:4px 8px; font-size:12px; width:110px;" onchange="App.updateEnquiryStatus('${id}', this.value)">
                        ${['new', 'contacted', 'in-progress', 'closed'].map(st => `<option value="${st}" ${status === st ? 'selected' : ''}>${st.toUpperCase()}</option>`).join('')}
                      </select>
                    </td>
                    <td style="text-align:right;">
                      <a href="https://wa.me/${(enq.phone || '').replace(/[^0-9]/g, '')}?text=${encodeURIComponent('Hello ' + enq.name + ', Rathore Heritage Developers received your enquiry for ' + enq.projectType + '.')}" target="_blank" class="btn btn-secondary btn-sm" title="Contact on WhatsApp">
                        <i class="fa-brands fa-whatsapp"></i>
                      </a>
                      <button class="btn btn-danger btn-sm" onclick="App.deleteEnquiry('${id}')" title="Delete">
                        <i class="fa-solid fa-trash"></i>
                      </button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById('enquiryStatusFilter').addEventListener('change', async (e) => {
      const status = e.target.value;
      const filtered = await Database.getEnquiries(status);
      const tbody = document.querySelector('.data-table tbody');
      if (tbody) {
        tbody.innerHTML = filtered.length === 0
          ? '<tr><td colspan="7" style="text-align:center; color:var(--text-muted);">No enquiries found matching filter.</td></tr>'
          : filtered.map(enq => {
            const id = enq.id || enq._id;
            const st = (enq.status || 'new').toLowerCase();
            return `
              <tr>
                <td><small style="color:var(--text-muted);">${new Date(enq.createdAt).toLocaleDateString()}</small></td>
                <td><strong>${escapeHtml(enq.name)}</strong></td>
                <td>
                  <div><a href="tel:${escapeHtml(enq.phone)}" style="color:var(--primary); text-decoration:none;">${escapeHtml(enq.phone)}</a></div>
                  <small style="color:var(--text-muted);">${escapeHtml(enq.email || 'No email')}</small>
                </td>
                <td><span class="badge badge-info">${escapeHtml(enq.projectType || 'General')}</span></td>
                <td><small style="display:block; max-width:240px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(enq.message || '—')}</small></td>
                <td>
                  <select class="form-control" style="padding:4px 8px; font-size:12px; width:110px;" onchange="App.updateEnquiryStatus('${id}', this.value)">
                    ${['new', 'contacted', 'in-progress', 'closed'].map(s => `<option value="${s}" ${st === s ? 'selected' : ''}>${s.toUpperCase()}</option>`).join('')}
                  </select>
                </td>
                <td style="text-align:right;">
                  <button class="btn btn-danger btn-sm" onclick="App.deleteEnquiry('${id}')"><i class="fa-solid fa-trash"></i></button>
                </td>
              </tr>
            `;
          }).join('');
      }
    });
  }

  async function updateEnquiryStatus(id, status) {
    try {
      await Database.updateEnquiryStatus(id, status);
      showToast(`Status updated to ${status}`, 'success');
    } catch (err) {
      showToast(err.message, 'danger');
    }
  }

  async function deleteEnquiry(id) {
    if (!confirm('Are you sure you want to delete this enquiry?')) return;
    try {
      await Database.deleteEnquiry(id);
      showToast('Enquiry deleted', 'success');
      handleRouting();
    } catch (err) {
      showToast(err.message, 'danger');
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 8. CLOUD MEDIA LIBRARY (ImageKit CDN)
  // ─────────────────────────────────────────────────────────────
  async function renderMediaLibrary(container) {
    const isIkConfigured = await ImageKitService.isReady();

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">ImageKit Cloud Media Library</h3>
            <p style="font-size:12px; color:var(--text-muted); margin-top:2px;">
              Global image delivery & transformations powered by ImageKit CDN &bull;
              ${isIkConfigured
                ? '<span style="color:#22c55e;"><i class="fa-solid fa-circle-check"></i> ImageKit uploads enabled</span>'
                : '<span style="color:var(--warning);"><i class="fa-solid fa-circle-exclamation"></i> ImageKit Setup Pending</span>'
              }
            </p>
          </div>
          <div style="display:flex; gap:10px;">
            <input type="file" id="mediaUploadInput" style="display:none;" onchange="App.handleMediaUpload(this)">
            <button class="btn btn-primary btn-sm" ${isIkConfigured ? '' : 'disabled'} onclick="document.getElementById('mediaUploadInput').click()">
              <i class="fa-solid fa-cloud-arrow-up"></i> Upload Media
            </button>
          </div>
        </div>

        <div style="display:flex; gap:12px; margin-bottom:16px;">
          <input type="text" id="mediaSearchInput" class="form-control" placeholder="Search by filename or alt text..." style="max-width:320px;">
          <select id="mediaCategoryFilter" class="form-control" style="max-width:180px;">
            <option value="all">All Categories</option>
            <option value="general">General</option>
            <option value="hero">Hero</option>
            <option value="craftsmanship">Craftsmanship</option>
            <option value="projects">Projects</option>
            <option value="materials">Materials</option>
            <option value="gallery">Gallery</option>
          </select>
        </div>

        <div id="mediaLibraryGrid" class="media-grid">
          <div style="color:var(--text-muted);">Loading media items...</div>
        </div>
      </div>
    `;

    loadMediaLibraryItems();

    document.getElementById('mediaSearchInput').addEventListener('input', debounce((e) => {
      loadMediaLibraryItems(e.target.value, document.getElementById('mediaCategoryFilter').value);
    }, 300));

    document.getElementById('mediaCategoryFilter').addEventListener('change', (e) => {
      loadMediaLibraryItems(document.getElementById('mediaSearchInput').value, e.target.value);
    });
  }

  async function loadMediaLibraryItems(search = '', category = 'all') {
    const grid = document.getElementById('mediaLibraryGrid');
    if (!grid) return;

    try {
      const media = (await Database.getMedia(search, category)) || [];
      if (media.length === 0) {
        grid.innerHTML = '<p style="color:var(--text-muted); grid-column:1/-1; padding:20px 0;">No media items found. Upload images to build your library.</p>';
        return;
      }

      grid.innerHTML = '';
      media.forEach(m => {
        const item = document.createElement('div');
        item.className = 'media-item';
        const isVideo = (m.mimeType && m.mimeType.startsWith('video')) || (m.filename && m.filename.endsWith('.mp4'));
        const displaySrc = resolveAdminAsset(m.url || m.filename);

        item.innerHTML = `
          ${isVideo
            ? `<video src="${escapeHtml(displaySrc)}" preload="metadata"></video>`
            : `<img src="${escapeHtml(displaySrc)}" alt="${escapeHtml(m.altText || m.filename)}">`
          }
          <div class="media-item-info">
            <strong>${escapeHtml(m.filename)}</strong><br>
            <small>${m.size ? (m.size / 1024).toFixed(0) + ' KB' : 'Static Asset'}</small>
          </div>
        `;

        item.addEventListener('click', () => App.showMediaDetailModal(m));
        grid.appendChild(item);
      });
    } catch (err) {
      grid.innerHTML = `<p style="color:var(--danger); grid-column:1/-1;">Error loading media: ${escapeHtml(err.message)}</p>`;
    }
  }

  async function handleMediaUpload(input) {
    const file = input.files[0];
    if (!file) return;

    showToast(`Uploading ${file.name}...`, 'info');
    try {
      await uploadWithProgress(input, file, file.name.replace(/\.[^.]+$/, ''));
      showToast('Media uploaded successfully!', 'success');
      loadMediaLibraryItems();
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      input.value = '';
    }
  }

  async function showMediaDetailModal(m) {
    const isVideo = (m.mimeType && m.mimeType.startsWith('video')) || (m.filename && m.filename.endsWith('.mp4'));
    const modalBackdrop = document.getElementById('crudModal');
    modalBackdrop.classList.add('active');
    document.getElementById('crudModalTitle').textContent = `Media Details: ${escapeHtml(m.filename)}`;

    const displayUrl = resolveAdminAsset(m.url || m.filename);
    const mediaId = m.id || m._id;

    const form = document.getElementById('crudForm');
    form.innerHTML = `
      <div style="text-align:center; margin-bottom:16px;">
        ${isVideo
          ? `<video src="${escapeHtml(displayUrl)}" controls style="max-height:220px; border-radius:var(--radius-sm); max-width:100%;"></video>`
          : `<img src="${escapeHtml(displayUrl)}" style="max-height:220px; border-radius:var(--radius-sm); border:1px solid var(--border-color); max-width:100%;">`
        }
      </div>
      <div class="form-grid">
        <div class="form-group">
          <label class="form-label">Filename</label>
          <input type="text" class="form-control" value="${escapeHtml(m.filename)}" readonly>
        </div>
        <div class="form-group">
          <label class="form-label">Media URL</label>
          <div style="display:flex; gap:8px;">
            <input type="text" class="form-control" id="mediaUrlVal" value="${escapeHtml(displayUrl)}" readonly>
            <button type="button" class="btn btn-secondary btn-sm" id="copyMediaUrl">Copy</button>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Alt Text</label>
          <input type="text" class="form-control" id="mediaAltText" value="${escapeHtml(m.altText || '')}">
        </div>
      </div>
      <div style="display:flex; justify-content:space-between; margin-top:16px;">
        <button type="button" class="btn btn-danger btn-sm" onclick="App.deleteMediaFile('${mediaId}')">
          <i class="fa-solid fa-trash"></i> Remove from Library
        </button>
      </div>
    `;

    document.getElementById('copyMediaUrl').onclick = async () => {
      try {
        await navigator.clipboard.writeText(document.getElementById('mediaUrlVal').value);
        showToast('URL copied to clipboard!', 'success');
      } catch (error) { showToast(error.message, 'danger'); }
    };
    const saveBtn = document.getElementById('crudSaveBtn');
    saveBtn.textContent = 'Save Metadata';
    saveBtn.onclick = async () => {
      const altText = document.getElementById('mediaAltText').value;
      try {
        await Database.updateDoc('media', mediaId, { altText });
        showToast('Media metadata updated', 'success');
        modalBackdrop.classList.remove('active');
        loadMediaLibraryItems();
      } catch (err) {
        showToast(err.message, 'danger');
      }
    };
  }

  async function deleteMediaFile(id) {
    if (!confirm('Remove this entry from the media library? Content that uses the file will retain its URL.')) return;
    try {
      await Database.deleteMedia(id);
      showToast('Media entry removed', 'success');
      document.getElementById('crudModal').classList.remove('active');
      loadMediaLibraryItems();
    } catch (err) {
      showToast(err.message, 'danger');
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 9. AUDIT LOGS VIEW
  // ─────────────────────────────────────────────────────────────
  async function renderAuditLogs(container) {
    const logs = (await Database.getAuditLogs()) || [];

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">System Audit Log History (${logs.length})</h3>
        </div>
        <div class="table-responsive">
          <table class="data-table">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Admin</th>
                <th>Action</th>
                <th>Entity</th>
                <th>Description</th>
              </tr>
            </thead>
            <tbody>
              ${logs.length === 0 ? '<tr><td colspan="5" style="text-align:center; color:var(--text-muted);">No audit events recorded yet.</td></tr>' : ''}
              ${logs.map(log => `
                <tr>
                  <td><small style="color:var(--text-muted);">${new Date(log.timestamp).toLocaleString()}</small></td>
                  <td><strong>${log.adminEmail || 'admin'}</strong></td>
                  <td><span class="badge badge-${log.action === 'Create' ? 'success' : log.action === 'Delete' ? 'danger' : 'info'}">${log.action}</span></td>
                  <td><code>${log.entity || ''}</code></td>
                  <td>${log.details || ''}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // Utility Debounce
  function debounce(func, wait) {
    let timeout;
    return function (...args) {
      clearTimeout(timeout);
      timeout = setTimeout(() => func.apply(this, args), wait);
    };
  }

  // ─────────────────────────────────────────────────────────────
  // INITIALIZATION
  // ─────────────────────────────────────────────────────────────
  async function init() {
    registerRoute('dashboard', renderDashboard);
    registerRoute('settings', renderSettings);
    registerRoute('security', renderAccountSecurity);
    registerRoute('sections', renderSections);
    registerRoute('enquiries', renderEnquiries);
    registerRoute('media', renderMediaLibrary);
    registerRoute('audit', renderAuditLogs);

    window.addEventListener('hashchange', handleRouting);

    const isValid = await Auth.checkSession();
    if (!isValid) {
      renderLogin();
    } else {
      handleRouting();
    }
  }

  return {
    init,
    openMediaPicker,
    closeMediaPicker,
    loadMediaPickerItems,
    handleModalMediaUpload,
    saveSection,
    openEditModal,
    openCreateModal,
    deleteCrudItem,
    updateEnquiryStatus,
    deleteEnquiry,
    handleMediaUpload,
    showMediaDetailModal,
    deleteMediaFile,
    seedCloudData,
  };
})();

// Bootstrap on DOM ready
document.addEventListener('DOMContentLoaded', () => {
  App.init();
});
