const SiteCopy = (() => {
  const groups = [
    ['Header and navigation', [
      ['document-title', 'title'], ['description', 'meta[name="description"]', 'content'],
      ['menu-button-label', '#menuTrigger span'],
      ...['home', 'legacy', 'craftsmanship', 'offer', 'projects', 'heritageproj', 'reviews'].map(id =>
        ['menu-' + id, '.menu-links a[href="#' + id + '"]']),
      ['menu-consultation', '.menu-links a:nth-last-child(2)'], ['menu-contact', '.menu-links a:last-child'],
    ]],
    ['Hero and media', [
      ['legacy-image-alt', '.legacy-image', 'alt'],
      ['header-logo-alt', '.brand-symbol img', 'alt'],
      ['footer-logo-alt', '.footer-logo', 'alt'],
      ['hero-poster', '.hero-video', 'poster'],
      ['mobile-hero-video', '.hero-video source[media]', 'data-src'],
      ...Array.from({ length: 7 }, (_, index) => {
        const number = index + 1;
        const slide = '#consultancySlider .consultancy-video-slide:nth-child(' + number + ') ';
        return [
          ['consultancy-video-' + number, slide + 'source', 'data-src'],
          ['consultancy-poster-' + number, slide + 'video', 'data-poster'],
        ];
      }).flat(),
    ]],
    ['Project and craftsmanship details', [
      ['open-project-label', null, 'View Project'],
      ['project-back-label', null, '← BACK TO SIGNATURE PROJECTS'],
      ['project-story-eyebrow', null, 'Project Narrative'],
      ['project-story-heading', null, 'A STORY OF'],
      ['project-story-accent', null, 'HERITAGE.'],
      ['project-gallery-eyebrow', null, 'Complete Gallery Collection'],
      ['project-gallery-heading', null, 'EXCLUSIVE PROJECT'],
      ['project-gallery-accent', null, 'PREVIEW.'],
      ['craft-back-label', null, '← BACK TO CRAFTSMANSHIP'],
      ['craft-brand', null, 'Rathore Heritage Craftsmanship'],
      ['craft-story-eyebrow', null, 'Our Craft Philosophy'],
      ['craft-story-heading', null, 'HERITAGE'],
      ['craft-story-accent', null, 'PHILOSOPHY.'],
      ['craft-gallery-eyebrow', null, 'Craft Details & Imagery'],
      ['craft-gallery-heading', null, 'PALACE-STYLE'],
      ['craft-gallery-accent', null, 'ELEMENTS.'],
    ]],
    ['Forms and footer', [
      ['consultancy-form-heading', '#consultancyForm h3'],
      ['patron-form-heading', '#patronReviewForm h3'],
      ['patron-form-intro', '#patronReviewForm > p'],
      ['patron-cta', '.reviews-cta-wrap a'],
      ['patron-form-button', '#openReviewModalBtn'],
      ['raw-materials-banner', '#rawmaterials .raw-material-kicker'],
      ['footer-copyright-name', '.footer-bottom > span', 'trailing-text'],

      ...['enquiryForm', 'consultancyForm', 'patronReviewForm'].flatMap(id => [
        [id + '-submit', '#' + id + ' button[type="submit"]'],
        ...['name', 'phone', 'email', 'message', 'projectType', 'project', 'role', 'city'].map(name => [
          id + '-' + name + '-label', '#' + id + ' .field:has([name="' + name + '"]) label',
        ]),
        ...Array.from({ length: 7 }, (_, i) => [id + '-option-' + i, '#' + id + ' select option:nth-child(' + (i + 1) + ')']),

        ...['name', 'phone', 'email', 'message', 'role', 'city'].map(name => [id + '-' + name, '#' + id + ' [name="' + name + '"]', 'placeholder']),
      ]),
      ...Array.from({ length: 2 }, (_, index) => {
        const column = '.footer-col:nth-of-type(' + (index + 2) + ')';
        return [
          ['footer-heading-' + index, column + ' h3'],
          ...Array.from({ length: index ? 4 : 9 }, (_, link) => ['footer-link-' + index + '-' + link, column + ' a:nth-of-type(' + (link + 1) + ')']),
        ];
      }).flat(),
    ]],
  ];

  const copy = Object.create(null);
  const entity = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function textHtml(key, fallback) {
    const value = typeof copy[key] === 'string' ? copy[key] : fallback;
    return value.replace(/[&<>"']/g, character => entity[character]);
  }

  function fields(root) {
    return groups.map(([title, entries]) => [title, entries.flatMap(([key, selector, attribute]) => {
      if (!selector) return [{ key, value: attribute }];
      const element = root.querySelector(selector);
      if (!element) return [];
      const nodes = Array.from(element.childNodes).filter(node => node.nodeType === 3 && node.textContent.trim());
      const text = attribute === 'trailing-text' ? nodes.at(-1) : nodes[0];
      const value = attribute && attribute !== 'trailing-text' ? (element.getAttribute(attribute) || (attribute === 'data-src' && element.getAttribute('src')) || '') : text?.textContent.trim();
      if (value === undefined) return [];
      return [{ key, value, element, text, attribute, media: ['poster', 'data-poster', 'data-src'].includes(attribute) }];
    })]);
  }

  function apply(root, values) {
    Object.assign(copy, values);
    for (const [, entries] of fields(root)) {
      for (const { key, element, text, attribute, media } of entries) {
        const value = values?.[key];
        if (!element || typeof value !== 'string') continue;
        if (media) {
          let url;
          try { url = new URL(value, root.baseURI); } catch { continue; }
          if (!['http:', 'https:'].includes(url.protocol)) continue;
          if (attribute === 'data-src' && element.hasAttribute('src')) {
            if (element.getAttribute('src') === value) continue;
            element.setAttribute('src', value);
            const video = element.closest('video');
            const wasPlaying = !video.paused;
            video.load();
            if (wasPlaying) video.play().catch(() => {});
          } else {
            element.setAttribute(attribute, value);
            if (attribute === 'data-poster' && element.hasAttribute('poster')) element.poster = value;
          }
        } else if (attribute && attribute !== 'trailing-text') {
          element.setAttribute(attribute, value);
        } else {
          if (text) {
            const original = text.textContent;
            text.textContent = (original.match(/^\s*/)?.[0] || '') + value + (original.match(/\s*$/)?.[0] || '');
          }
        }
      }
    }
  }

  return { fields, apply, textHtml };
})();
