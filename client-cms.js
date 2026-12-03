/**
 * Rathore Heritage Developers — Public Website Dynamic CMS Synchronizer
 * Synchronizes published content from Firebase Cloud Firestore.
 * Includes Firestore onSnapshot() realtime listeners for live instantaneous updates
 * without requiring manual page reload or code redeployment.
 */

(function () {
  'use strict';

  const escapeHtml = window.escapeCMSHtml;
  let whatsappNumber = '917850015839';
  function safeLink(value) {
    if (!value) return '';
    try {
      const url = new URL(value, document.baseURI);
      return ['https:', 'http:'].includes(url.protocol) ? value : '';
    } catch {
      return '';
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 1. BRAND & WEBSITE SETTINGS RENDERER
  // ─────────────────────────────────────────────────────────────
  function renderSettings(settings) {
    if (!settings) return;

    for (const [links, selector] of [
      [settings.navLinks, '.menu-links'],
      [settings.footerLinks, '.footer-col'],
    ]) {
      if (!Array.isArray(links)) continue;
      const container = document.querySelector(selector);
      if (!container) continue;
      container.querySelectorAll(':scope > a').forEach(link => link.remove());
      links.forEach(({ label, href }) => {
        if (!safeLink(href)) return;
        const anchor = document.createElement('a');
        anchor.textContent = label;
        anchor.href = href;
        container.append(anchor);
      });
    }

    if (settings.logo) {
      const isDefaultLogo = /^\.?\/?logo\.png$/i.test(settings.logo);
      const logoSrc = isDefaultLogo ? 'logo-header.webp' : settings.logo;
      document.querySelectorAll('.brand-symbol img, .preloader-logo, .footer-logo').forEach(img => {
        img.src = logoSrc;
      });
    }

    if (settings.companyName) {
      const brandText = document.querySelector('.brand-text strong');
      if (brandText) brandText.textContent = settings.companyName;
      const footerTitle = document.querySelector('.footer-brand h2');
      if (footerTitle) footerTitle.textContent = settings.companyName;
      const company = document.getElementById('footerCopyrightName');
      if (company) company.textContent = settings.companyName;
    }

    if (settings.footerDescription) {
      const footerP = document.querySelector('.footer-brand p');
      if (footerP) footerP.textContent = settings.footerDescription;
    }

    if (settings.primaryPhone) {
      const callBtn = document.querySelector('.floating-actions a[aria-label="Call"]');
      if (callBtn) callBtn.href = `tel:${escapeHtml(settings.primaryPhone.replace(/\s+/g, ''))}`;
      const footerCallBtn = document.querySelector('.footer-col a[href^="tel:"]');
      if (footerCallBtn) footerCallBtn.href = `tel:${escapeHtml(settings.primaryPhone.replace(/\s+/g, ''))}`;
    }

    if (settings.instagramUrl !== undefined) {
      const instagram = document.querySelector('.footer-col a[aria-label=Instagram]');
      const link = safeLink(settings.instagramUrl);
      if (instagram) {
        instagram.classList.toggle('cms-hidden', !link);
        if (link) instagram.href = link;
      }
    }

    if (settings.email) {
      const email = document.querySelector(`.footer-col a[href^="mailto:"]`);
      if (email) email.href = `mailto:${escapeHtml(settings.email)}`;
    }

    if (settings.whatsappNumber) {
      whatsappNumber = settings.whatsappNumber.replace(/[^0-9]/g, '');
      const waBtn = document.querySelector('.floating-actions a[aria-label="WhatsApp"]');
      if (waBtn) waBtn.href = `https://wa.me/${settings.whatsappNumber.replace(/[^0-9]/g, '')}`;
      const footerWaBtn = document.querySelector('.footer-col a[href*="wa.me"]');
      if (footerWaBtn) footerWaBtn.href = `https://wa.me/${settings.whatsappNumber.replace(/[^0-9]/g, '')}`;
    }

    const credit = document.getElementById('footerCredit');
    if (credit) {
      credit.textContent = settings.copyrightCredit || '';
      credit.classList.toggle('cms-hidden', !settings.copyrightCredit);
    }
    if (settings.preloaderTitle) {
      document.querySelector('.preloader-logo')?.setAttribute('alt', settings.preloaderTitle);
    }

    const yearEl = document.getElementById('year');
    if (yearEl) yearEl.textContent = new Date().getFullYear();

    // Clean address format
    let cleanAddress = settings.address || '';
    if (cleanAddress && /Ground Floor & First Floor,\s*/i.test(cleanAddress)) {
      cleanAddress = cleanAddress.replace(/Ground Floor & First Floor,\s*/gi, '');
    }

    // Update contact details in Sampark section
    const contactDetails = document.querySelector('.contact-details');
    const baselineAddress = 'Building No. 14/21, Oladar Haveli, Lake Palace Road, Kalaji Goraji, Udaipur, Rajasthan - 313001, India';
    const customAddress = cleanAddress && cleanAddress !== baselineAddress;
    if (contactDetails && (settings.primaryPhone || settings.secondaryPhone || settings.email || cleanAddress)) {
      contactDetails.innerHTML = `
        ${settings.primaryPhone ? `
          <a class="contact-item" href="tel:${escapeHtml(settings.primaryPhone.replace(/\s+/g, ''))}">
            <div class="contact-icon"><i class="fa-solid fa-phone"></i></div>
            <div><strong>${escapeHtml(settings.primaryPhone)}</strong></div>
          </a>
        ` : ''}
        ${settings.secondaryPhone && settings.secondaryPhone.trim() && settings.secondaryPhone.replace(/\s+/g, '') !== (settings.primaryPhone || '').replace(/\s+/g, '') ? `
          <a class="contact-item" href="tel:${escapeHtml(settings.secondaryPhone.replace(/\s+/g, ''))}">
            <div class="contact-icon"><i class="fa-solid fa-phone"></i></div>
            <div><strong>${escapeHtml(settings.secondaryPhone)}</strong></div>
          </a>
        ` : ''}
        ${settings.email ? `
          <a class="contact-item" href="mailto:${escapeHtml(settings.email)}">
            <div class="contact-icon"><i class="fa-solid fa-envelope"></i></div>
            <div><strong>${escapeHtml(settings.email)}</strong></div>
          </a>
        ` : ''}
        <a class="contact-item contact-address" href="https://maps.google.com/?q=${encodeURIComponent(cleanAddress || baselineAddress)}" target="_blank" rel="noopener">
          <div class="contact-icon" aria-hidden="true"><i class="fa-solid fa-location-dot"></i></div>
          <div class="contact-address-text">
            <span class="addr-desktop">${customAddress ? escapeHtml(cleanAddress) : 'Building No. 14/21,<br>Oladar Haveli, Lake Palace Road,<br>Kalaji Goraji, Udaipur, Rajasthan - 313001, India'}</span>
            <span class="addr-mobile">${customAddress ? escapeHtml(cleanAddress) : 'Building No. 14/21, Oladar Haveli,<br>Lake Palace Road, Kalaji Goraji,<br>Udaipur, Rajasthan - 313001, India'}</span>
          </div>
        </a>
      `;
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 2. PAGE SECTIONS & EDITABLE COPY RENDERER
  // ─────────────────────────────────────────────────────────────
  const sectionIds = {
    hero: 'home', legacy: 'legacy', leadershipHeader: 'leadership',
    craftsmanshipHeader: 'craftsmanship', materialsHeader: 'materialboard',
    projectsHeader: 'projects', consultancy: 'consultancy', rawMaterialsHeader: 'rawmaterials',
    darbarGalleryHeader: 'heritageproj', whyRhd: 'whyrhd', approach: 'approach',
    servicesHeader: 'offer', reviewsHeader: 'reviews', contactHeader: 'contact',
  };
  let preview;
  if (window.parent !== window && new URLSearchParams(location.search).has('cmsPreview')) {
    window.addEventListener('message', event => {
      if (event.origin !== location.origin || event.source !== window.parent ||
          event.data?.type !== 'heritage:preview' ||
          !Object.hasOwn(sectionIds, event.data.sectionKey)) return;
      preview = event.data;
      renderSections({ [preview.sectionKey]: preview.content });
      document.getElementById(sectionIds[preview.sectionKey])?.scrollIntoView();
    });
  }

  function renderSections(sections) {
    if (!sections) return;
    if (preview) sections = { ...sections, [preview.sectionKey]: preview.content };
    for (const [key, content] of Object.entries(sections)) {
      if (Object.hasOwn(sectionIds, key)) {
        document.getElementById(sectionIds[key])?.classList.toggle('cms-section-hidden', content.isActive === false);
      }
    }

    // Hero
    if (sections.hero) {
      const h = sections.hero;
      const kicker = document.querySelector('.hero-kicker');
      if (kicker && h.kicker) kicker.textContent = h.kicker;
      const heading = document.querySelector('.hero h1');
      if (heading && h.heading) {
        // Preserve the existing heading styling; never inject CMS HTML.
        const template = document.createElement('template');
        template.innerHTML = h.heading;
        const plain = template.content.textContent.trim();
        const original = heading.textContent.replace(/\s+/g, ' ').trim();
        if (plain.replace(/\s+/g, ' ') !== original) {
          const lines = plain.split(/\n+/).filter(Boolean);
          const nodes = [];
          const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) if (walker.currentNode.textContent.trim()) nodes.push(walker.currentNode);
          const words = lines.join(' ').split(/\s+/);
          nodes.forEach((node, index) => {
            const count = index === nodes.length - 1 ? words.length : Math.min(words.length, node.textContent.trim().split(/\s+/).length);
            const value = words.splice(0, count).join(' ');
            node.textContent = (index ? ' ' : '') + value;
          });
        }
      }
      const desc = document.querySelector('.hero-description');
      if (desc && h.description) desc.textContent = h.description;
      const cta = document.querySelector('.hero-bottom a.luxury-btn');
      if (cta) {
        if (h.ctaText) cta.innerHTML = `${escapeHtml(h.ctaText)} <i class="fa-solid fa-arrow-right"></i>`;
        if (safeLink(h.ctaLink)) cta.href = h.ctaLink;
      }
      const video = document.querySelector('.hero-video');
      if (video) {
        if (h.poster !== undefined) video.poster = safeLink(h.poster) || 'hero-poster.webp';
        const src = safeLink(h.videoSrc);
        if (src && !['hero.mp4', 'hero_optimized.mp4'].includes(src)) {
          if (video.getAttribute('src') !== src) {
            video.src = src;
            video.load();
          }
        } else if (video.hasAttribute('src')) {
          video.removeAttribute('src');
          video.load();
        }
        if (h.videoSrc === '' && video.dataset.imageOnly !== 'true') {
          video.dataset.imageOnly = 'true';
          video.pause();
          video.querySelectorAll('source').forEach(source => {
            source.dataset.originalSrc = source.getAttribute('src');
            source.removeAttribute('src');
          });
          video.load();
        } else if (h.videoSrc !== '' && video.dataset.imageOnly === 'true') {
          delete video.dataset.imageOnly;
          video.querySelectorAll('source').forEach(source => { source.src = source.dataset.originalSrc; });
          video.load();
        }
      }
    }

    // Legacy / About
    if (sections.legacy) {
      const l = sections.legacy;
      const eyebrow = document.querySelector('#legacy .eyebrow');
      if (eyebrow && l.eyebrow) eyebrow.textContent = l.eyebrow;
      const heading = document.querySelector('#legacy .section-title');
      if (heading && l.heading) heading.textContent = l.heading;
      const img = document.querySelector('#legacy .legacy-image');
      if (img && l.image) img.src = l.image;
      if (l.paragraphs && l.paragraphs.length > 0) {
        const copyDiv = document.querySelector('#legacy .legacy-copy');
        if (copyDiv) {
          copyDiv.innerHTML = `
            <div class="eyebrow">${escapeHtml(l.eyebrow || 'Raj Virasat')}</div>
            <h2 class="section-title">${escapeHtml(l.heading || 'A Legacy Rooted in Royal Craftsmanship.')}</h2>
            <div class="gold-line"></div>
            ${l.paragraphs.map(p => `<p>${escapeHtml(p)}</p>`).join('')}
            <div class="signature">${escapeHtml(l.signature || 'Royal spaces. Timeless legacy.')}</div>
          `;
        }
      }
    }

    // Leadership Header
    if (sections.leadershipHeader) {
      const lh = sections.leadershipHeader;
      const eye = document.querySelector('#leadership .eyebrow');
      if (eye && lh.eyebrow) eye.textContent = lh.eyebrow;
      const heading = document.querySelector('#leadership .section-title');
      if (heading && lh.heading) heading.textContent = lh.heading;
      const intro = document.querySelector('#leadership .section-intro');
      if (intro && lh.intro) intro.textContent = lh.intro;
    }

    // Craftsmanship Header
    if (sections.craftsmanshipHeader) {
      const ch = sections.craftsmanshipHeader;
      const eye = document.querySelector('#craftsmanship .eyebrow');
      if (eye && ch.eyebrow) eye.textContent = ch.eyebrow;
      const heading = document.querySelector('#craftsmanship .section-title');
      if (heading && ch.heading) heading.textContent = ch.heading;
      const intro = document.querySelector('#craftsmanship .section-intro');
      if (intro && ch.intro) intro.textContent = ch.intro;
    }

    // Material Palette Header
    if (sections.materialsHeader) {
      const mh = sections.materialsHeader;
      const eye = document.querySelector('#materialboard .eyebrow');
      if (eye && mh.eyebrow) eye.textContent = mh.eyebrow;
      const heading = document.querySelector('#materialboard .section-title');
      if (heading && mh.heading) heading.textContent = mh.heading;
      const intro = document.querySelector('#materialboard .section-intro');
      if (intro && mh.intro) intro.textContent = mh.intro;
    }

    // Projects Header
    if (sections.projectsHeader) {
      const ph = sections.projectsHeader;
      const eye = document.querySelector('#projects .eyebrow');
      if (eye && ph.eyebrow) eye.textContent = ph.eyebrow;
      const heading = document.querySelector('#projects .section-title');
      if (heading && ph.heading) heading.textContent = ph.heading;
      const intro = document.querySelector('#projects .section-intro');
      if (intro && ph.intro) intro.textContent = ph.intro;
    }

    // Consultancy
    if (sections.consultancy) {
      const c = sections.consultancy;
      const eye = document.querySelector('#consultancy .eyebrow');
      if (eye) eye.textContent = c.eyebrow || 'Heritage Consultancy';
      const heading = document.querySelector('#consultancy .section-title');
      if (heading) heading.textContent = c.heading || 'Authentic guidance in heritage architecture, traditional craftsmanship, and timeless design.';
      if (c.paragraphs && c.paragraphs.length > 0) {
        const container = document.querySelector('#consultancy .consultancy-grid > div:first-child');
        if (container) {
          container.innerHTML = `
            <div class="eyebrow">${escapeHtml(c.eyebrow || 'Heritage Consultancy')}</div>
            <h2 class="section-title">${escapeHtml(c.heading || 'Authentic guidance in heritage architecture, traditional craftsmanship, and timeless design.')}</h2>
            <div class="gold-line"></div>
            ${c.paragraphs.map((p, idx) => `<p class="section-intro" ${idx > 0 ? 'style="margin-top: 15px;"' : ''}>${escapeHtml(p)}</p>`).join('')}
            <a id="consultancyFormBtn" href="${escapeHtml(safeLink(c.ctaLink) || '#consultancyModal')}" class="luxury-btn consultancy-open-btn">
              ${escapeHtml(c.ctaText || 'Book Consultancy')} <i class="fa-solid fa-arrow-right"></i>
            </a>
          `;
        }
      }
      if (Array.isArray(c.videos)) {
        document.querySelectorAll('#consultancySlider video').forEach((video, index) => {
          const src = safeLink(c.videos[index]?.src);
          const next = src && src !== `cons${index + 1}.mp4` ? src : '';
          if (video.getAttribute('src') === (next || null)) return;
          if (next) video.src = next;
          else video.removeAttribute('src');
          video.load();
        });
      }
      if (c.steps && Array.isArray(c.steps) && c.steps.length > 0) {
        const track = document.querySelector('.consultancy-process-track');
        if (track) {
          track.innerHTML = c.steps.map((s, idx) => `
            <div class="consultancy-step-box">
              <span class="consultancy-step-num">${s.step || String(idx + 1).padStart(2, '0')}</span>
              <span class="consultancy-step-title">${s.title || ''}</span>
            </div>
            ${idx < c.steps.length - 1 ? `
              <div class="consultancy-step-arrow" aria-hidden="true">
                <svg viewBox="0 0 16 10" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M1 5H15M15 5L11 1M15 5L11 9" stroke="var(--gold)" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </div>
            ` : ''}
          `).join('');
        }
      }
    }

    // Raw Materials Header
    if (sections.rawMaterialsHeader) {
      const rm = sections.rawMaterialsHeader;
      const eye = document.querySelector('#rawmaterials .raw-material-copy .eyebrow');
      if (eye && (rm.subEyebrow || rm.eyebrow)) eye.textContent = rm.subEyebrow || rm.eyebrow;
      const h2 = document.querySelector('#rawmaterials .raw-material-copy h2');
      if (h2 && rm.heading) h2.textContent = rm.heading;
      const tag = document.querySelector('#rawmaterials .raw-material-main-tagline');
      if (tag && rm.mainTagline) tag.textContent = rm.mainTagline;
      const desc = document.querySelector('#rawmaterials .raw-material-copy p');
      if (desc && rm.description) desc.textContent = rm.description;
    }

    // Darbar Gallery Header
    if (sections.darbarGalleryHeader) {
      const dg = sections.darbarGalleryHeader;
      const eye = document.querySelector('#heritageproj .eyebrow');
      if (eye && dg.eyebrow) eye.textContent = dg.eyebrow;
      const heading = document.querySelector('#heritageproj .section-title');
      if (heading && dg.heading) heading.textContent = dg.heading;
      const intro = document.querySelector('#heritageproj .section-intro');
      if (intro && dg.intro) intro.textContent = dg.intro;
    }

    // Why RHD Section (Below Darbar Gallery)
    if (sections.whyRhd) {
      const w = sections.whyRhd;
      const eyebrow = document.querySelector('.why-rhd-eyebrow span:nth-child(2)');
      if (eyebrow && w.eyebrow) eyebrow.textContent = w.eyebrow;
      const title = document.querySelector('.why-rhd-title');
      if (title && w.heading) title.textContent = w.heading;
      const intro = document.querySelector('.why-rhd-intro');
      if (intro && w.intro) intro.textContent = w.intro;
      if (w.cards && Array.isArray(w.cards) && w.cards.length > 0) {
        const grid = document.querySelector('.why-rhd-grid');
        if (grid) {
          grid.innerHTML = w.cards.map((c, idx) => `
            <div class="why-rhd-card">
              <div class="why-card-number">${c.num || String(idx + 1).padStart(2, '0')}</div>
              <h3 class="why-card-title">${(c.title || '').replace(/\n/g, '<br>')}</h3>
              <p class="why-card-text">${c.text || ''}</p>
            </div>
          `).join('');
        }
      }
    }

    // Approach & Principles
    if (sections.approach) {
      const a = sections.approach;
      const eye = document.querySelector('#approach .eyebrow');
      if (eye && a.eyebrow) eye.textContent = a.eyebrow;
      const quote = document.querySelector('#approach .approach-quote');
      if (quote && a.quote) quote.innerHTML = escapeHtml(a.quote).replace(/to Art/i, 'to <em>Art.</em>');
      const intro = document.querySelector('#approach .section-intro');
      if (intro && a.intro) intro.textContent = a.intro;
      if (a.principles && Array.isArray(a.principles) && a.principles.length > 0) {
        const princContainer = document.querySelector('#approach .principles');
        if (princContainer) {
          princContainer.innerHTML = a.principles.map(p => `
            <div class="principle">
              <div class="principle-number">${escapeHtml(p.number)}</div>
              <h4>${escapeHtml(p.title)}</h4>
            </div>
          `).join('');
        }
      }
    }

    // What We Offer Header
    if (sections.servicesHeader) {
      const sh = sections.servicesHeader;
      const eye = document.querySelector('#offer .eyebrow');
      if (eye && sh.eyebrow) eye.textContent = sh.eyebrow;
      const heading = document.querySelector('#offer .section-title');
      if (heading && sh.heading) heading.textContent = sh.heading;
    }

    // Reviews Header
    if (sections.reviewsHeader) {
      const rh = sections.reviewsHeader;
      const eye = document.querySelector('#reviews .eyebrow');
      if (eye && rh.eyebrow) eye.textContent = rh.eyebrow;
      const heading = document.querySelector('#reviews .section-title');
      if (heading && rh.heading) heading.textContent = rh.heading;
      const intro = document.querySelector('#reviews .section-intro');
      if (intro && rh.intro) intro.textContent = rh.intro;
    }

    // Contact Header
    if (sections.contactHeader) {
      const ch = sections.contactHeader;
      const eye = document.querySelector('#contact .eyebrow');
      if (eye && ch.eyebrow) eye.textContent = ch.eyebrow;
      const heading = document.querySelector('#contact .section-title');
      if (heading && ch.heading) heading.textContent = ch.heading;
      const intro = document.querySelector('#contact .section-intro');
      if (intro && ch.intro) intro.textContent = ch.intro;
      const formH3 = document.querySelector('#enquiryForm h3');
      if (formH3 && ch.formTitle) formH3.textContent = ch.formTitle;
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 3. REPEATED ENTITIES: LEADERSHIP TEAM RENDERER
  // ─────────────────────────────────────────────────────────────
  function renderLeaders(leaders) {
    const leadGrid = document.querySelector('.leadership-grid');
    if (leadGrid) {
      leadGrid.innerHTML = leaders.map(leader => {
        let avatar = (leader.avatar && typeof leader.avatar === 'string' && leader.avatar.trim()) ? leader.avatar.trim() : '';
        if (!avatar) {
          if (/balveer/i.test(leader.name)) avatar = 'ff.jpeg';
          else if (/yashvardhan/i.test(leader.name)) avatar = 'md.jpeg';
          else avatar = 'ff.jpeg';
        }
        const webpAvatar = avatar.replace(/\.(jpeg|jpg)$/i, '.webp');
        return `
        <div class="leader-card">
          <div class="leader-header">
            <div class="leader-avatar">
              <picture>
                <source srcset="${escapeHtml(webpAvatar)}" type="image/webp">
                <img src="${escapeHtml(avatar)}" alt="${escapeHtml(leader.name)}" loading="lazy" decoding="async" ${/md\.(jpeg|webp)/i.test(avatar) ? 'style="object-position: top center;"' : ''} onerror="if(this.src!=='ff.jpeg'&&this.src!=='founder.jpeg'){this.src='ff.jpeg';}">
              </picture>
            </div>
            <div class="leader-titles">
              <h3>${escapeHtml(leader.name)}</h3>
              <span>${escapeHtml(leader.designation)}</span>
            </div>
          </div>
          <div class="leader-body">
            ${(leader.bio || []).map((p, idx) => `<p ${idx > 0 ? 'style="margin-top: 12px;"' : ''}>${escapeHtml(p)}</p>`).join('')}
          </div>
          <div class="leader-footer">
            ${escapeHtml(leader.company || 'Rathore Heritage Developers')}
          </div>
        </div>
      `;
      }).join('');
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 4. REPEATED ENTITIES: CRAFTSMANSHIP CARDS (10 CARDS) RENDERER
  // ─────────────────────────────────────────────────────────────
  function renderCraftsmanship(craftsmanship) {

    if (typeof craftCardsData !== 'undefined') {
      craftCardsData.length = 0;
      craftsmanship.forEach(c => craftCardsData.push(c));
    }

    const craftGrid = document.getElementById('craftCardsGrid');
    if (craftGrid) {
      craftGrid.innerHTML = '';
      craftsmanship.forEach((card, index) => {
        const shapeClass = (index % 2 === 0) ? "shape-square" : "shape-dome";
        const div = document.createElement("div");
        div.className = `craft-card-item ${shapeClass}`;
        const imgSrc = (typeof card.image === 'string' && /^card([1-9]|10)\.(jpeg|jpg)$/i.test(card.image)) ? card.image.replace(/\.(jpeg|jpg)$/i, '.webp') : card.image;
        div.innerHTML = `
          <div class="beige-card-wrap" style="height:100%; display:flex; flex-direction:column; justify-content:space-between; cursor:pointer;">
            <div>
              <div class="craft-card-img-wrap">
                <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(card.title)}" loading="lazy" decoding="async">
              </div>
              <div class="craft-card-info">
                <h3>${escapeHtml(card.title)}</h3>
                <p>${escapeHtml(card.tagline)}</p>
              </div>
            </div>
            <button class="luxury-btn" style="border-color:var(--gold-dark); color:var(--ink); margin-top:10px; width:100%; justify-content:center;">
              View More <i class="fa-solid fa-arrow-right"></i>
            </button>
          </div>
        `;
        div.addEventListener("click", () => {
          if (typeof renderCraftsmanshipDetail === 'function') {
            renderCraftsmanshipDetail(card);
          }
        });
        craftGrid.appendChild(div);
      });
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 5. REPEATED ENTITIES: THE ROYAL MATERIAL PALETTE RENDERER
  // ─────────────────────────────────────────────────────────────
  function renderMaterials(materials) {
    if (typeof window.initMaterialCarousel === 'function') {
      window.initMaterialCarousel(materials);
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 6. REPEATED ENTITIES: SIGNATURE PROJECTS RENDERER
  // ─────────────────────────────────────────────────────────────
  function renderProjects(projects) {

    if (typeof window.projects !== 'undefined') {
      Object.keys(window.projects).forEach(slug => delete window.projects[slug]);
      projects.forEach(p => {
        if (Array.isArray(p.images)) {
          p = { ...p, images: p.images.filter(img => typeof img === 'string' && img.trim()) };
        }
        window.projects[p.slug] = p;
      });
    }

    const featured = projects.find(p => p.isFeatured) || projects[0];
    const others = projects.filter(p => p !== featured);

    const sigLayout = document.querySelector('.signature-layout');
    if (sigLayout && !featured) sigLayout.replaceChildren();
    if (sigLayout && featured) {
      sigLayout.innerHTML = `
        <!-- Top Full Width Featured Project Card -->
        <div class="project-featured-card oladar-featured-card" data-project-slug="${escapeHtml(featured.slug)}">
          <div class="project-featured-image">
            <img src="${escapeHtml(featured.hero)}" alt="${escapeHtml(featured.title)}" loading="lazy" decoding="async">
          </div>
          <div class="project-featured-content">
            <div class="eyebrow">${escapeHtml(featured.location)} · ${escapeHtml(featured.type)}</div>
            <h3>${escapeHtml(featured.title)}</h3>
            <p>${escapeHtml(featured.summary || (featured.description ? featured.description[0] : ''))}</p>
            <span class="luxury-btn" style="width:fit-content; border-color:var(--gold-dark); color:var(--ink);">
              View Project <i class="fa-solid fa-arrow-right"></i>
            </span>
          </div>
        </div>

        <!-- Bottom Project Row Grid -->
        <div class="project-row-grid">
          ${others.map((proj, idx) => `
            <div class="project-card-box" data-project-slug="${escapeHtml(proj.slug)}">
              <div class="beige-card-wrap">
                <div class="project-card-img ${idx % 2 === 0 ? 'shape-dome' : ''}">
                  <img src="${escapeHtml(proj.hero)}" alt="${escapeHtml(proj.title)}" loading="lazy" decoding="async">
                </div>
                <div class="project-card-info">
                  <div class="eyebrow">${escapeHtml(proj.location)} · ${escapeHtml(proj.type)}</div>
                  <h3>${escapeHtml(proj.title)}</h3>
                  <p>${escapeHtml(proj.summary || (proj.description ? proj.description[0] : ''))}</p>
                  <span class="luxury-btn" style="border-color:var(--gold-dark); color:var(--ink);">
                    View Project <i class="fa-solid fa-arrow-right"></i>
                  </span>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      `;
      sigLayout.querySelectorAll('[data-project-slug]').forEach(card => {
        card.addEventListener('click', () => openProject(card.dataset.projectSlug));
      });
    }
    if (location.hash.startsWith('#project/')) {
      const slug = location.hash.slice('#project/'.length);
      if (window.projects[slug]) handleRoute();
      else if (document.getElementById('projectDetail')?.classList.contains('active')) goHome();
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 7. REPEATED ENTITIES: RAW MATERIALS (FOUNDATION OF HERITAGE)
  // ─────────────────────────────────────────────────────────────
  function renderRawMaterials(rawMaterials) {
    if (typeof rawMaterialSlides !== 'undefined') {
      rawMaterialSlides.length = 0;
      rawMaterials.forEach(rm => {
        rawMaterialSlides.push(rm);
      });
      if (typeof showRawMaterial === 'function') {
        showRawMaterial(0);
      }
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 8. REPEATED ENTITIES: DARBAR GALLERY SLIDES RENDERER
  // ─────────────────────────────────────────────────────────────
  function renderDarbarSlides(darbarSlides) {
    if (typeof heritageSlides !== 'undefined') {
      heritageSlides.length = 0;
      darbarSlides.forEach((ds, idx) => {
        heritageSlides.push(ds);
      });

      const dotsContainer = document.getElementById("heritageSliderDots");
      if (dotsContainer) {
        dotsContainer.innerHTML = '';
        heritageSlides.forEach((slide, index) => {
          const dot = document.createElement("button");
          dot.className = "heritage-slider-dot" + (index === 0 ? " active" : "");
          dot.setAttribute("aria-label", `Go to slide ${index + 1}`);
          dot.addEventListener("click", () => {
            if (typeof heritageCurrent !== 'undefined') {
              heritageCurrent = index;
            }
            if (typeof renderHeritageSlide === 'function') renderHeritageSlide();
            if (typeof restartHeritageTimer === 'function') restartHeritageTimer();
          });
          dotsContainer.appendChild(dot);
        });
      }
      heritageCurrent = 0;
      if (typeof renderHeritageSlide === 'function' && heritageSlides.length) renderHeritageSlide();
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 9. REPEATED ENTITIES: WHAT WE OFFER (SERVICES) RENDERER
  // ─────────────────────────────────────────────────────────────
  function renderServices(services) {
    const offerGrid = document.querySelector('.offer-grid');
    if (offerGrid) {
      offerGrid.innerHTML = services.map(srv => `
        <article class="offer-card">
          <div class="offer-number">${escapeHtml(srv.number)}</div>
          <h3>${escapeHtml(srv.title)}</h3>
          <p>${escapeHtml(srv.description)}</p>
        </article>
      `).join('');
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 10. REPEATED ENTITIES: ROYAL PATRON REVIEWS RENDERER
  // ─────────────────────────────────────────────────────────────
  function renderReviews(reviews) {
    const track = document.getElementById('reviewsSliderTrack');
    if (track) {
      track.innerHTML = reviews.map(rev => {
        const rating = Math.min(5, Math.max(1, Math.trunc(Number(rev.rating)) || 5));
        const stars = Array(rating).fill('<i class="fa-solid fa-star"></i>').join('');
        const initials = rev.avatar || (rev.name ? rev.name.split(' ').map(n=>n[0]).join('').slice(0,2).toUpperCase() : 'RP');
        return `
          <div class="review-card">
            <div class="review-card-top">
              <i class="fa-solid fa-quote-left review-quote-icon"></i>
              <div class="review-stars">
                ${stars}
              </div>
            </div>
            <p class="review-text">"${escapeHtml(rev.text || '')}"</p>
            <div class="review-author-wrap">
              <div class="review-avatar-seal">${escapeHtml(initials)}</div>
              <div class="review-author-info">
                <h3>${escapeHtml(rev.name || '')}</h3>
                <div class="review-author-role">${escapeHtml(rev.role || '')}</div>
                <div class="review-project-badge"><i class="fa-solid fa-circle-check"></i> ${escapeHtml(rev.project || 'Verified Heritage Project')}</div>
                <div class="review-location"><i class="fa-solid fa-location-dot"></i> ${escapeHtml(rev.city || 'Rajasthan')}</div>
              </div>
            </div>
          </div>
        `;
      }).join('');

      if (typeof window.refreshReviewsCarousel === 'function') {
        window.refreshReviewsCarousel();
      }
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 11. INITIAL SYNCHRONIZATION AND REALTIME SUBSCRIPTIONS
  // ─────────────────────────────────────────────────────────────
  function syncWithCMS() {
    if (typeof Database === 'undefined' || !Database.isConfigured()) return;
    const showError = error => console.warn('[CMS sync]', error.message);
    Database.onSettingsChange(renderSettings, showError);
    Database.onSectionsChange(renderSections, showError);
    const renderers = {
      leaders: [renderLeaders, '#leadership'],
      craftsmanship: [renderCraftsmanship, '#craftsmanship'],
      materials: [renderMaterials, '#materialboard'],
      projects: [renderProjects, '#projects'],
      rawMaterials: [renderRawMaterials, '#rawmaterials'],
      darbarSlides: [renderDarbarSlides, '#heritageproj'],
      services: [renderServices, '#offer'],
      reviews: [renderReviews, null],
    };
    const delivered = new Map();
    const recordsByCollection = new Map();
    let managed = new Set();

    function renderCollection(name) {
      const records = recordsByCollection.get(name);
      if (!records || (!records.length && !managed.has(name) && !delivered.has(name))) return;
      const visible = records.filter(record => record.isActive !== false);
      const version = JSON.stringify(visible);
      if (version === delivered.get(name)) return;
      delivered.set(name, version);
      const [render, selector] = renderers[name];
      if (selector) document.querySelector(selector)?.classList.toggle('cms-hidden', !visible.length);
      render(visible);
    }

    Database.onCollectionChange('cmsPublication', markers => {
      managed = new Set(markers.filter(marker => marker.managed).map(marker => marker.id));
      Object.keys(renderers).forEach(renderCollection);
    }, showError);
    for (const name of Object.keys(renderers)) {
      Database.onCollectionChange(name, records => {
        recordsByCollection.set(name, records);
        renderCollection(name);
      }, showError);
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 12. ENQUIRY & CONSULTANCY FORM SUBMISSION
  // ─────────────────────────────────────────────────────────────
  function setupForms() {
    const enquiryForm = document.getElementById('enquiryForm');
    const consultancyForm = document.getElementById('consultancyForm');

    function bindSubmit(form, isConsultancy) {
      if (!form) return;
      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        const fd = new FormData(this);
        const payload = {
          name: fd.get('name') || '',
          phone: fd.get('phone') || '',
          email: fd.get('email') || '',
          projectType: fd.get('projectType') || '',
          message: fd.get('message') || '',
          source: isConsultancy ? 'Consultancy Form' : 'Enquiry Form',
        };

        const submitBtn = form.querySelector('button[type="submit"]');
        const originalText = submitBtn ? submitBtn.innerHTML : 'Send Enquiry';

        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.innerHTML = 'Sending Enquiry... <i class="fa-solid fa-spinner fa-spin"></i>';
        }

        try {
          if (typeof Database === 'undefined') throw new Error('Enquiries are unavailable.');
          await Database.createEnquiry(payload);
        } catch (error) {
          console.warn('[Enquiry submission]', error.message);
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Send failed. Try again.';
          }
          return;
        }

        // 2. Open WhatsApp for instant royal client engagement
        const greeting = isConsultancy
          ? 'Hello Rathore Heritage Developers,\n\nI would like to book a consultancy for a heritage project.'
          : 'Hello Rathore Heritage Developers,\n\nI would like to discuss a heritage project.';
        const txt = `${greeting}\n\nName: ${payload.name}\nPhone: ${payload.phone}\nEmail: ${payload.email}\nType: ${payload.projectType}\nVision: ${payload.message}`;
        const waNum = whatsappNumber;
        window.open(`https://wa.me/${waNum}?text=` + encodeURIComponent(txt), "_blank", "noopener");

        // 3. Reset form and show success
        form.reset();
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = 'Enquiry Sent! <i class="fa-solid fa-check"></i>';
          setTimeout(() => {
            submitBtn.innerHTML = originalText;
          }, 4000);
        }

        if (isConsultancy) {
          setTimeout(() => {
            window.closeConsultancyModal?.();
          }, 1500);
        }
      });
    }

    bindSubmit(enquiryForm, false);
    bindSubmit(consultancyForm, true);
  }

  function scheduleCMSInit() {
    if (!new URLSearchParams(location.search).has('cmsPreview')) setupForms();
    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(() => {
        syncWithCMS();
      }, { timeout: 1500 });
    } else {
      setTimeout(() => {
        syncWithCMS();
      }, 250);
    }
  }

  // Execute on DOM ready / idle
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scheduleCMSInit);
  } else {
    scheduleCMSInit();
  }
})();
