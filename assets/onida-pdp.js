/**
 * Product page behaviour: gallery, variant picker, copy-to-clipboard,
 * sticky enquiry bar, dealer search and related products.
 *
 * Markup: sections/onida-pdp-main.liquid, onida-pdp-dealers.liquid and
 * onida-pdp-related.liquid.
 */
(() => {
  'use strict';

  const find = (selector, scope = document) => scope.querySelector(selector);
  const findAll = (selector, scope = document) => [...scope.querySelectorAll(selector)];
  const twoDigits = (number) => String(number).padStart(2, '0');

  /* ---------- Gallery ---------- */

  function initGallery(root) {
    const slides = findAll('[data-gallery-slide]', root);
    if (!slides.length) return;

    const thumbs = findAll('[data-gallery-thumb]', root);
    const dots = findAll('[data-gallery-dot]', root);
    const track = find('[data-gallery-track]', root);
    const counter = find('[data-gallery-counter]', root);
    const label = find('[data-gallery-label]', root);
    let current = 0;

    const show = (index, scrollToSlide = false) => {
      current = (index + slides.length) % slides.length;

      slides.forEach((slide, i) => slide.classList.toggle('is-active', i === current));
      dots.forEach((dot, i) => dot.classList.toggle('is-active', i === current));
      thumbs.forEach((thumb, i) => {
        thumb.classList.toggle('is-active', i === current);
        thumb.setAttribute('aria-selected', i === current);
      });

      if (counter) counter.textContent = `${twoDigits(current + 1)} / ${twoDigits(slides.length)}`;

      if (label) {
        const { alt } = slides[current].dataset;
        label.hidden = !alt;
        if (alt) label.lastChild.textContent = alt;
      }

      if (scrollToSlide && window.innerWidth < 750) {
        track.scrollTo({ left: track.clientWidth * current, behavior: 'smooth' });
      }
    };

    thumbs.forEach((thumb) => {
      thumb.addEventListener('click', () => show(Number(thumb.dataset.galleryThumb)));
    });
    find('[data-gallery-prev]', root)?.addEventListener('click', () => show(current - 1));
    find('[data-gallery-next]', root)?.addEventListener('click', () => show(current + 1));

    root.addEventListener('keydown', (event) => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (!step) return;
      event.preventDefault();
      show(current + step, true);
    });

    // Desktop zoom: move the enlarged background with the pointer.
    findAll('[data-gallery-zoom]', root).forEach((zoom) => {
      const frame = zoom.parentElement;
      frame.addEventListener('pointermove', (event) => {
        const box = frame.getBoundingClientRect();
        const x = ((event.clientX - box.left) / box.width) * 100;
        const y = ((event.clientY - box.top) / box.height) * 100;
        zoom.style.backgroundPosition = `${x}% ${y}%`;
      });
    });

    // Mobile: keep the counter and dots in step with the native scroll position.
    if (!track) return;
    let ticking = false;
    track.addEventListener(
      'scroll',
      () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
          show(Math.round(track.scrollLeft / track.clientWidth));
          ticking = false;
        });
      },
      { passive: true },
    );
  }

  /* ---------- Variant picker ---------- */

  function formatPrice(cents) {
    const amount = (Number(cents) || 0) / 100;
    try {
      return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 2,
      }).format(amount);
    } catch {
      return `₹${amount.toFixed(2)}`;
    }
  }

  function initVariantPicker(root) {
    const picker = find('[data-pdp-variants]', root);
    const json = find('[data-pdp-variant-json]', root);
    if (!picker || !json) return;

    let variants = [];
    try {
      variants = JSON.parse(json.textContent).variants || [];
    } catch {
      return;
    }

    const groups = findAll('[data-pdp-option]', picker);
    const selectedOptions = () =>
      groups.map((group) => find('[data-pdp-option-value]:checked', group)?.value ?? '');
    const findVariant = (options) =>
      variants.find((variant) => variant.options.every((value, i) => value === options[i]));

    // Not every combination exists. When the shopper picks a value that has no
    // variant with the rest of the selection, find the variant that keeps the
    // most of it. Earlier options count slightly more than later ones.
    const closestVariant = (options, changedIndex) => {
      let best = null;
      let bestScore = -1;
      variants.forEach((variant) => {
        if (variant.options[changedIndex] !== options[changedIndex]) return;
        const score = variant.options.reduce(
          (total, value, i) =>
            i !== changedIndex && value === options[i] ? total + 10 + (groups.length - i) : total,
          0,
        );
        if (score > bestScore) {
          best = variant;
          bestScore = score;
        }
      });
      return best;
    };

    const selectVariant = (variant) => {
      groups.forEach((group, i) => {
        findAll('[data-pdp-option-value]', group).forEach((input) => {
          input.checked = input.value === variant.options[i];
        });
      });
    };

    // Dim values that do not combine with the current selection and disable
    // values that no variant uses.
    const paintAvailability = () => {
      const options = selectedOptions();
      groups.forEach((group, groupIndex) => {
        findAll('label', group).forEach((label) => {
          const input = find('input', label);
          const matching = variants.filter((variant) => variant.options[groupIndex] === input.value);
          const exists = matching.length > 0;
          const combines = matching.some((variant) =>
            options.every((value, i) => i === groupIndex || variant.options[i] === value),
          );
          input.disabled = !exists;
          label.classList.toggle('is-missing', !exists);
          label.classList.toggle('is-unavailable', exists && !combines);
          label.classList.toggle('is-selected', input.checked);
        });
      });
    };

    const updateDetails = (variant) => {
      const sku = find('[data-pdp-sku]', root);
      const copyButton = find('[data-copy-sku]', root);
      const price = find('[data-pdp-price]', root);
      if (sku) sku.textContent = variant.sku || '';
      if (copyButton) copyButton.dataset.copySku = variant.sku || '';
      if (price) price.textContent = formatPrice(variant.price);

      groups.forEach((group) => {
        const checked = find('[data-pdp-option-value]:checked', group);
        const output = find('[data-option-selection]', group);
        if (output && checked) output.textContent = checked.value;
      });
    };

    // The enquiry list reads the product to add from this JSON.
    const updateEnquiryItem = (variant) => {
      const enquiry = find('[data-enquiry-product]', root);
      if (!enquiry) return;
      try {
        const item = JSON.parse(enquiry.textContent);
        item.variantId = variant.id;
        item.sku = variant.sku || item.sku;
        item.price = variant.price;
        item.finish = selectedOptions().join(' · ');
        item.url = variant.url || item.url;
        if (variant.image) item.image = variant.image;
        enquiry.textContent = JSON.stringify(item);
      } catch {
        // Leave the previous product data in place if it cannot be parsed.
      }
    };

    const updateImage = (variant) => {
      if (!variant.image) return;
      const image = find('[data-gallery-slide].is-active .onida-gallery__image', root);
      if (image) {
        image.src = variant.image;
        image.srcset = '';
      }
      const zoom = find('[data-gallery-slide].is-active [data-gallery-zoom]', root);
      if (zoom) zoom.style.backgroundImage = `url("${variant.image.replace(/"/g, '')}")`;
    };

    const updateUrl = (variant) => {
      const url = new URL(window.location.href);
      url.searchParams.set('variant', variant.id);
      history.replaceState(history.state, '', url);
    };

    picker.addEventListener('change', (event) => {
      if (!event.target.matches('[data-pdp-option-value]')) return;

      const options = selectedOptions();
      let variant = findVariant(options);
      if (!variant) {
        const changedIndex = groups.indexOf(event.target.closest('[data-pdp-option]'));
        variant = closestVariant(options, changedIndex);
        if (variant) selectVariant(variant);
      }

      paintAvailability();
      if (!variant) return;
      updateDetails(variant);
      updateEnquiryItem(variant);
      updateImage(variant);
      updateUrl(variant);
    });

    paintAvailability();
  }

  /* ---------- Copy catalogue number ---------- */

  function copyWithTextarea(value) {
    return new Promise((resolve, reject) => {
      const field = document.createElement('textarea');
      field.value = value;
      field.setAttribute('readonly', '');
      field.style.position = 'fixed';
      field.style.opacity = '0';
      document.body.appendChild(field);
      field.select();
      field.setSelectionRange(0, field.value.length);
      try {
        if (document.execCommand('copy')) resolve();
        else reject(new Error('copy'));
      } catch (error) {
        reject(error);
      } finally {
        field.remove();
      }
    });
  }

  function copyText(value) {
    if (!navigator.clipboard || !window.isSecureContext) return copyWithTextarea(value);
    return navigator.clipboard.writeText(value).catch(() => copyWithTextarea(value));
  }

  function initCopyButton(button) {
    const text = find('span', button);
    button.addEventListener('click', () => {
      const original = text.textContent;
      const flash = (message, duration) => {
        text.textContent = message;
        setTimeout(() => {
          text.textContent = original;
        }, duration);
      };
      copyText(button.dataset.copySku)
        .then(() => flash('Copied', 1600))
        .catch(() => flash('Select Cat. No.', 1800));
    });
  }

  /* ---------- Sticky enquiry bar ---------- */

  function initStickyBar(root) {
    const actions = find('[data-pdp-cta]', root);
    const bar = find('[data-pdp-sticky]', root);
    if (!actions || !bar || !('IntersectionObserver' in window)) return;

    new IntersectionObserver(([entry]) => {
      bar.classList.toggle('is-visible', !entry.isIntersecting);
      bar.setAttribute('aria-hidden', String(entry.isIntersecting));
    }).observe(actions);
  }

  /* ---------- Dealers ---------- */

  const HTML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
  const escapeHtml = (value) => String(value || '').replace(/[&<>"']/g, (char) => HTML_ENTITIES[char]);

  function dealerMapUrl(dealer) {
    if (dealer.map_url) return dealer.map_url;
    if (dealer.latitude && dealer.longitude) {
      return `https://maps.google.com/?q=${dealer.latitude},${dealer.longitude}`;
    }
    const query = [dealer.name, dealer.address, dealer.city, dealer.pincode].filter(Boolean).join(' ');
    return `https://maps.google.com/?q=${encodeURIComponent(query)}`;
  }

  function dealerCard(dealer) {
    const address = [dealer.address, dealer.city, dealer.state, dealer.pincode].filter(Boolean).join(', ');
    const type = dealer.type ? `<span>${escapeHtml(dealer.type)}</span>` : '';
    const call = dealer.phone ? `<a href="tel:${escapeHtml(dealer.phone)}">Call</a>` : '';
    return `
      <article class="onida-dealer-card">
        <h3>${escapeHtml(dealer.name)}</h3>
        <p>${escapeHtml(address)}</p>
        ${type}
        <div class="onida-dealer-card__actions">
          ${call}<a href="${escapeHtml(dealerMapUrl(dealer))}" target="_blank" rel="noopener">Directions</a>
        </div>
      </article>`;
  }

  // Great-circle distance in kilometres. Dealers without coordinates sort last.
  function distanceTo(dealer, coords) {
    if (!dealer.latitude || !dealer.longitude) return Infinity;
    const toRadians = (degrees) => (degrees * Math.PI) / 180;
    const latA = toRadians(coords.latitude);
    const latB = toRadians(Number(dealer.latitude));
    const deltaLat = latB - latA;
    const deltaLng = toRadians(Number(dealer.longitude) - coords.longitude);
    const a = Math.sin(deltaLat / 2) ** 2 + Math.cos(latA) * Math.cos(latB) * Math.sin(deltaLng / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(a));
  }

  function initDealers(root) {
    const json = find('[data-dealers-json]', root);
    if (!json) return;

    let dealers = [];
    try {
      dealers = JSON.parse(json.textContent);
    } catch {
      return;
    }

    const results = find('[data-dealer-results]', root);
    const status = find('[data-dealer-status]', root);
    const moreButton = find('[data-dealer-more]', root);
    const form = find('[data-dealer-search]', root);
    const pageSize = Number(find('[data-dealer-limit]', root).textContent) || 3;
    let matches = dealers;
    let visible = pageSize;

    const render = (place) => {
      results.innerHTML = matches.slice(0, visible).map(dealerCard).join('');
      status.textContent = place ? `${matches.length} dealers near ${place}` : 'Nearest to you';
      moreButton.hidden = visible >= matches.length;
    };

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const term = find('input', form).value.trim().toLowerCase();
      matches = term
        ? dealers.filter((dealer) =>
            [dealer.city, dealer.state, dealer.pincode].join(' ').toLowerCase().includes(term),
          )
        : dealers;
      visible = pageSize;
      render(term);
    });

    moreButton.addEventListener('click', () => {
      visible += pageSize;
      render('');
    });

    find('[data-dealer-location]', root)?.addEventListener('click', () => {
      navigator.geolocation?.getCurrentPosition(({ coords }) => {
        matches = dealers
          .map((dealer) => ({ dealer, distance: distanceTo(dealer, coords) }))
          .sort((a, b) => (a.distance === b.distance ? 0 : a.distance - b.distance))
          .map(({ dealer }) => dealer);
        visible = pageSize;
        render('you');
      });
    });

    render('');
  }

  /* ---------- Related products ---------- */

  const useNativeScroll = (scope) => {
    findAll('.onida-pdp-related__rail', scope).forEach((rail) => {
      rail.dataset.nativeScroll = 'true';
    });
  };

  // Recommendations are fetched only when the shopper gets close to them.
  function initRelated(root) {
    if (!root.dataset.recommendationsUrl || root.dataset.loaded) return;

    const load = async () => {
      try {
        const response = await fetch(root.dataset.recommendationsUrl);
        const page = new DOMParser().parseFromString(await response.text(), 'text/html');
        const loaded = find('[data-pdp-related]', page);
        const inner = loaded && find('.onida-pdp-related__inner', loaded);

        if (inner?.children.length) {
          root.innerHTML = loaded.innerHTML;
          root.classList.remove('is-pending');
          useNativeScroll(root);
        } else {
          root.hidden = true;
          root.innerHTML = '';
        }
        root.dataset.loaded = 'true';
      } catch {
        root.hidden = true;
      }
    };

    new IntersectionObserver(
      ([entry], observer) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        load();
      },
      { rootMargin: '600px' },
    ).observe(root);
  }

  /* ---------- Start ---------- */

  function initProduct(root) {
    if (root.dataset.pdpReady) return;
    root.dataset.pdpReady = 'true';

    const gallery = find('[data-pdp-gallery]', root);
    if (gallery) initGallery(gallery);
    initVariantPicker(root);
    findAll('[data-copy-sku]', root).forEach(initCopyButton);
    initStickyBar(root);
  }

  function init(scope) {
    findAll('[data-onida-pdp]', scope).forEach(initProduct);
    findAll('[data-pdp-related]', scope).forEach(initRelated);
    findAll('[data-pdp-dealers]', scope).forEach(initDealers);
    useNativeScroll(scope);
  }

  init(document);
  document.addEventListener('shopify:section:load', (event) => init(event.target));
})();
