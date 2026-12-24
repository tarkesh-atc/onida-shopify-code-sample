(() => {
  if (window.__onidaShopLoaded) return;
  window.__onidaShopLoaded = true;
  const instances = new Map();
  const money = (cents, currency = 'INR') => {
    try {
      return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 2 }).format(
        (Number(cents) || 0) / 100,
      );
    } catch (_) {
      return `₹${((Number(cents) || 0) / 100).toFixed(2)}`;
    }
  };
  const debounce = (fn, wait) => {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), wait);
    };
  };

  class OnidaShop {
    constructor(root) {
      this.root = root;
      this.id = root.dataset.sectionId;
      this.abort = new AbortController();
      this.fetchAbort = null;
      this.searchAbort = null;
      this.searchGeneration = 0;
      this.searchCache = new Map();
      this.cart = null;
      this.boundHeaderUpdate = () => this.updateHeaderOffset();
      this.onClick = (event) => this.handleClick(event);
      this.onChange = (event) => this.handleChange(event);
      this.onKeydown = (event) => this.handleKeydown(event);
      root.addEventListener('click', this.onClick, { signal: this.abort.signal });
      root.addEventListener('change', this.onChange, { signal: this.abort.signal });
      root.addEventListener('keydown', this.onKeydown, { signal: this.abort.signal });
      this.setupHeader();
      this.setupRail();
      this.setupSearch();
      this.setupInfinite();
      this.syncEnquiryUI();
      window.addEventListener('onida:enquiry:change', () => this.syncEnquiryUI(), {
        signal: this.abort.signal,
      });
      document.addEventListener('shopify:block:select', (event) => this.selectBlock(event), {
        signal: this.abort.signal,
      });
      window.addEventListener(
        'popstate',
        () => {
          if (this.root.dataset.instantNav === 'true') this.navigateRail(location.href, false);
          else this.refreshFromURL();
        },
        { signal: this.abort.signal },
      );
    }

    destroy() {
      this.abort.abort();
      if (this.fetchAbort) this.fetchAbort.abort();
      if (this.searchAbort) this.searchAbort.abort();
      if (this.headerObserver) this.headerObserver.disconnect();
      if (this.infiniteObserver) this.infiniteObserver.disconnect();
    }

    setupHeader() {
      this.header = document.querySelector('.site-header');
      this.updateHeaderOffset();
      if (!this.header) return;
      this.headerObserver = new MutationObserver(this.boundHeaderUpdate);
      this.headerObserver.observe(this.header, { attributes: true, attributeFilter: ['class', 'style'] });
      window.addEventListener('resize', this.boundHeaderUpdate, { passive: true, signal: this.abort.signal });
      window.addEventListener('scroll', this.boundHeaderUpdate, { passive: true, signal: this.abort.signal });
    }

    updateHeaderOffset() {
      const visible = this.header && !this.header.classList.contains('is-hidden');
      const height = visible ? Math.max(0, Math.round(this.header.getBoundingClientRect().height)) : 0;
      this.root.style.setProperty('--shop-header-offset', `${height}px`);
    }

    setupRail() {
      const desktopKey = 'onida-shop-rail';
      const mobileKey = 'onida-shop-rail-mobile';
      let desktop = this.root.dataset.railDefault || 'expanded';
      let mobile = this.root.dataset.mobileRailDefault || 'shown';
      try {
        desktop = localStorage.getItem(desktopKey) || desktop;
        mobile = localStorage.getItem(mobileKey) || mobile;
      } catch (_) {}
      this.root.classList.toggle('is-rail-collapsed', desktop === 'collapsed');
      this.root.classList.toggle('is-rail-hidden', mobile === 'hidden');
      this.updateRailButtons();
      requestAnimationFrame(() => {
        this.centerActiveRail(false);
        this.setupMobileRailFlow();
      });
    }

    setupMobileRailFlow() {
      this.mobileRail = this.root.querySelector('[data-shop-rail]');
      this.shopShell = this.root.querySelector('.onida-shop__shell');
      if (!this.mobileRail || !this.shopShell) return;
      this.mobileRailStart = Math.max(0, this.mobileRail.scrollTop);
      const schedule = () => {
        if (this.railFrame) return;
        this.railFrame = requestAnimationFrame(() => {
          this.railFrame = null;
          this.updateMobileRailFlow();
        });
      };
      window.addEventListener('scroll', schedule, { passive: true, signal: this.abort.signal });
      window.addEventListener(
        'resize',
        () => {
          this.mobileRailStart = Math.min(
            this.mobileRail.scrollTop,
            Math.max(0, this.mobileRail.scrollHeight - this.mobileRail.clientHeight),
          );
          schedule();
        },
        { passive: true, signal: this.abort.signal },
      );
      this.updateMobileRailFlow();
      requestAnimationFrame(() => this.updateMobileRailFlow());
    }

    updateMobileRailFlow() {
      const rail = this.mobileRail;
      const shell = this.shopShell;
      const breakpoint = Number(this.root.dataset.breakpoint || 990);
      if (
        !rail ||
        !shell ||
        window.innerWidth >= breakpoint ||
        this.root.classList.contains('is-rail-hidden')
      ) {
        this.root.style.setProperty('--shop-rail-scroll-room', '0px');
        return;
      }
      const maxScroll = Math.max(0, rail.scrollHeight - rail.clientHeight);
      const startScroll = Math.min(this.mobileRailStart || 0, maxScroll);
      const remaining = Math.max(0, maxScroll - startScroll);
      this.root.style.setProperty('--shop-rail-scroll-room', '0px');
      if (!remaining) return;
      const header =
        Number.parseFloat(getComputedStyle(this.root).getPropertyValue('--shop-header-offset')) || 0;
      const viewport = Math.max(1, window.innerHeight - header);
      const maximumTravel = Math.max(0, shell.offsetHeight - viewport);
      const handoffStart = Math.max(0, maximumTravel - remaining);
      const travelled = Math.max(0, header - shell.getBoundingClientRect().top);
      const railTravel = Math.min(remaining, Math.max(0, travelled - handoffStart + 8));
      rail.scrollTop = startScroll + railTravel;
    }

    updateRailButtons() {
      const collapsed = this.root.classList.contains('is-rail-collapsed');
      const hidden = this.root.classList.contains('is-rail-hidden');
      const collapse = this.root.querySelector('[data-rail-collapse]');
      const hide = this.root.querySelector('[data-rail-hide]');
      const reopen = this.root.querySelector('[data-rail-reopen]');
      if (collapse) collapse.setAttribute('aria-expanded', String(!collapsed));
      if (hide) hide.setAttribute('aria-expanded', String(!hidden));
      if (reopen) {
        reopen.hidden = !hidden;
        reopen.setAttribute('aria-expanded', String(!hidden));
      }
    }

    centerActiveRail(smooth = true) {
      const rail = this.root.querySelector('[data-shop-rail]');
      const active = rail ? rail.querySelector('[data-rail-item].is-active') : null;
      if (!rail || !active) return;
      const top = active.offsetTop - (rail.clientHeight - active.offsetHeight) / 2;
      rail.scrollTo({
        top: Math.max(0, top),
        behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto',
      });
    }

    setupSearch() {
      this.searchInput = this.root.querySelector('[data-shop-search]');
      if (!this.searchInput) return;
      this.searchNow = debounce(
        () => this.runSearch(this.searchInput.value.trim()),
        Number(this.root.dataset.searchDebounce || 200),
      );
      this.searchInput.addEventListener(
        'input',
        () => {
          const clear = this.root.querySelector('[data-search-clear]');
          if (clear) clear.hidden = !this.searchInput.value;
          this.searchNow();
        },
        { signal: this.abort.signal },
      );
      if (this.searchInput.form)
        this.searchInput.form.addEventListener(
          'submit',
          (event) => {
            event.preventDefault();
            this.runSearch(this.searchInput.value.trim(), true);
          },
          { signal: this.abort.signal },
        );
    }

    async runSearch(term, immediate = false) {
      const minimum = Number(this.root.dataset.searchMin || 2);
      if (!term || term.length < minimum) {
        this.resetSearchResults();
        return;
      }
      const generation = ++this.searchGeneration;
      this.syncSearchChip(term);
      const target = this.root.querySelector('[data-search-results]');
      if (!target) return;
      target.hidden = false;
      target.innerHTML = '<div class="onida-shop-empty"><p>Searching…</p></div>';
      this.hideNativeResults(true);
      const key = term.toLowerCase();
      try {
        let html = this.searchCache.get(key);
        if (!html) {
          if (this.searchAbort) this.searchAbort.abort();
          this.searchAbort = new AbortController();
          const rootPath = window.Shopify && window.Shopify.routes ? window.Shopify.routes.root : '/';
          const url = `${rootPath}search?q=${encodeURIComponent(term)}&type=product&options%5Bprefix%5D=last&view=onida-shop`;
          const response = await fetch(url, {
            signal: this.searchAbort.signal,
            headers: { 'X-Requested-With': 'XMLHttpRequest' },
          });
          if (!response.ok) throw new Error('Search unavailable');
          html = await response.text();
          this.searchCache.set(key, html);
        }
        if (generation !== this.searchGeneration || this.searchInput.value.trim() !== term) return;
        const doc = new DOMParser().parseFromString(html, 'text/html');
        let cards = [...doc.querySelectorAll('[data-global-search-fragment] [data-product-card]')];
        cards.sort((a, b) => Number(b.dataset.sku === key) - Number(a.dataset.sku === key));
        const colls = [...doc.querySelectorAll('[data-global-search-fragment] [data-search-collection]')];
        this.renderSearch(target, cards, term, colls);
      } catch (error) {
        if (error.name === 'AbortError') return;
        target.innerHTML =
          '<div class="onida-shop-empty"><h2>Search is temporarily unavailable</h2><p>Please try again.</p></div>';
      }
      if (immediate) this.announce(`Search results for ${term}`);
    }

    renderSearch(target, cards, term, colls = []) {
      if (this.root.dataset.template === 'header-search') {
        target.innerHTML = '';
        if (!cards.length && !colls.length) {
          target.innerHTML = `<div class="onida-shop-empty"><h2>Nothing matches “${this.escape(term)}”</h2><p>Try a series name, a Cat. No. or a simpler word.</p><button class="onida-shop-button" type="button" data-search-clear>Clear search</button></div>`;
        } else {
          if (colls.length) target.append(this.makeCollectionGroup(colls, term));
          if (cards.length) target.append(this.makeSearchGroup(`Results for “${term}”`, cards, term));
        }
        this.syncEnquiryUI();
        this.announce(`${cards.length} results for ${term}`);
        return;
      }
      const scopeHandles = new Set(
        (this.root.dataset.categoryCollections || this.root.dataset.collectionHandle || '')
          .split(',')
          .filter(Boolean),
      );
      const local = cards.filter((card) =>
        (card.dataset.collections || '').split(',').some((handle) => scopeHandles.has(handle)),
      );
      const other = cards.filter((card) => !local.includes(card));
      const categoryMatches = [...this.root.querySelectorAll('[data-collection-card]')].filter((card) =>
        (card.dataset.title || '').includes(term.toLowerCase()),
      );
      const localPaths = new Set(
        categoryMatches.map((card) => {
          const a = card.querySelector('a');
          return a ? new URL(a.href, location.href).pathname : '';
        }),
      );
      colls = colls.filter((c) => !localPaths.has(new URL(c.href, location.href).pathname));
      target.innerHTML = '';
      if (!cards.length && !categoryMatches.length && !colls.length) {
        target.innerHTML = `<div class="onida-shop-empty"><h2>Nothing matches “${this.escape(term)}”</h2><p>Try a series name, a Cat. No. or a simpler word.</p><button class="onida-shop-button" type="button" data-search-clear>Clear search &amp; filters</button></div>`;
        return;
      }
      if (colls.length) target.append(this.makeCollectionGroup(colls, term));
      if (local.length) target.append(this.makeSearchGroup(`In ${this.collectionTitle()}`, local, term));
      if (categoryMatches.length && this.root.dataset.template === 'category') {
        const group = document.createElement('section');
        group.className = 'onida-shop-search-results__group';
        group.innerHTML = `<header><h2>Collections</h2><p>${categoryMatches.length}</p></header><div class="onida-shop-category-grid"></div>`;
        const grid = group.querySelector('.onida-shop-category-grid');
        categoryMatches.forEach((card) => {
          const clone = card.cloneNode(true);
          this.highlight(clone, term);
          grid.append(clone);
        });
        target.append(group);
      }
      if (other.length)
        target.append(
          this.makeSearchGroup(
            this.root.dataset.template === 'category' ? 'From other categories' : 'From other collections',
            other,
            term,
          ),
        );
      this.syncEnquiryUI();
      this.announce(`${cards.length + categoryMatches.length} results for ${term}`);
    }

    makeCollectionGroup(colls, term) {
      const group = document.createElement('section');
      group.className = 'onida-shop-search-results__group onida-shop-search-results__group--collections';
      group.innerHTML = `<header><h2>Categories &amp; collections</h2><p>${colls.length} ${colls.length === 1 ? 'match' : 'matches'}</p></header><div class="onida-search-coll-grid"></div>`;
      const grid = group.querySelector('.onida-search-coll-grid');
      colls.forEach((c) => {
        const clone = c.cloneNode(true);
        this.highlight(clone, term);
        grid.append(clone);
      });
      return group;
    }

    makeSearchGroup(title, cards, term) {
      const group = document.createElement('section');
      group.className = 'onida-shop-search-results__group';
      group.innerHTML = `<header><h2>${this.escape(title)}</h2><p>${cards.length} results</p></header><div class="onida-shop-product-grid"></div>`;
      const grid = group.querySelector('.onida-shop-product-grid');
      cards.forEach((card) => {
        const clone = card.cloneNode(true);
        this.highlight(clone, term);
        grid.append(clone);
      });
      return group;
    }

    collectionTitle() {
      const heading = this.root.querySelector('h1');
      return heading ? heading.textContent.trim() : 'this collection';
    }
    escape(value) {
      const span = document.createElement('span');
      span.textContent = value;
      return span.innerHTML;
    }
    highlight(scope, term) {
      const node = scope.querySelector('[data-card-title], [data-highlight]');
      if (!node || !term) return;
      const text = node.textContent;
      const start = text.toLowerCase().indexOf(term.toLowerCase());
      if (start < 0) return;
      node.textContent = '';
      node.append(document.createTextNode(text.slice(0, start)));
      const mark = document.createElement('mark');
      mark.textContent = text.slice(start, start + term.length);
      node.append(mark, document.createTextNode(text.slice(start + term.length)));
    }

    resetSearchResults(clearInput = false) {
      this.searchGeneration += 1;
      if (this.searchAbort) this.searchAbort.abort();
      if (clearInput && this.searchInput) this.searchInput.value = '';
      const target = this.root.querySelector('[data-search-results]');
      if (target) {
        target.hidden = true;
        target.innerHTML = '';
      }
      const term = this.searchInput ? this.searchInput.value.trim() : '';
      const clear = this.root.querySelector('[data-search-clear]');
      if (clear) clear.hidden = !term;
      this.syncSearchChip(term.length >= Number(this.root.dataset.searchMin || 2) ? term : '');
      this.hideNativeResults(false);
    }

    clearSearch() {
      this.resetSearchResults(true);
    }

    syncSearchChip(term) {
      const chip = this.root.querySelector('[data-search-chip]');
      const tray = this.root.querySelector('[data-shop-chips]');
      if (!chip || !tray) return;
      chip.hidden = !term;
      const label = chip.querySelector('span');
      if (label) label.textContent = term ? `“${term}”` : '';
      const hasFilterChips = !!tray.querySelector('a.onida-shop-chip');
      tray.hidden = !term && !hasFilterChips;
    }

    hideNativeResults(hidden) {
      const fragment = this.root.querySelector('[data-shop-fragment]');
      if (fragment) fragment.toggleAttribute('hidden', hidden);
      const category = this.root.querySelector('[data-category-results]');
      if (category) category.toggleAttribute('hidden', hidden);
    }

    handleClick(event) {
      const button = event.target.closest('button,a');
      if (!button || !this.root.contains(button)) return;
      if (button.matches('[data-debug-dismiss]')) {
        event.preventDefault();
        const panel = button.closest('[data-shop-debug]');
        if (panel) panel.remove();
        return;
      }
      if (button.matches('[data-rail-collapse]')) {
        event.preventDefault();
        this.root.classList.toggle('is-rail-collapsed');
        try {
          localStorage.setItem(
            'onida-shop-rail',
            this.root.classList.contains('is-rail-collapsed') ? 'collapsed' : 'expanded',
          );
        } catch (_) {}
        this.updateRailButtons();
        this.centerActiveRail();
        return;
      }
      if (button.matches('[data-rail-hide]')) {
        event.preventDefault();
        this.root.classList.add('is-rail-hidden');
        try {
          localStorage.setItem('onida-shop-rail-mobile', 'hidden');
        } catch (_) {}
        this.updateRailButtons();
        return;
      }
      if (button.matches('[data-rail-reopen]')) {
        event.preventDefault();
        this.root.classList.remove('is-rail-hidden');
        try {
          localStorage.setItem('onida-shop-rail-mobile', 'shown');
        } catch (_) {}
        this.updateRailButtons();
        this.centerActiveRail();
        return;
      }
      if (
        button.matches('[data-rail-item]') &&
        this.root.dataset.instantNav === 'true' &&
        !event.metaKey &&
        !event.ctrlKey
      ) {
        event.preventDefault();
        this.navigateRail(button.href);
        return;
      }
      if (button.matches('[data-search-clear]')) {
        event.preventDefault();
        this.clearSearch();
        if (this.searchInput) this.searchInput.focus();
        return;
      }
      if (button.matches('[data-quick-open]')) {
        event.preventDefault();
        this.toggleQuick(button);
        return;
      }
      if (button.matches('[data-dialog-open]')) {
        event.preventDefault();
        this.openDialog(button.dataset.dialogOpen, button);
        return;
      }
      if (button.matches('[data-sort-open]')) {
        event.preventDefault();
        this.openDialog('sort', button);
        return;
      }
      if (button.matches('[data-dialog-close],[data-dialog-apply]')) {
        event.preventDefault();
        this.closeDialog();
        return;
      }
      if (button.matches('[data-sort-value]')) {
        event.preventDefault();
        this.applySort(button.dataset.sortValue);
        return;
      }
      if (button.matches('[data-price-preset]')) {
        event.preventDefault();
        this.applyPrice(button);
        return;
      }
      if (button.matches('[data-local-price]')) {
        event.preventDefault();
        this.setLocalPrice(button);
        return;
      }
      if (button.matches('[data-load-more]')) {
        event.preventDefault();
        this.loadMore(button);
        return;
      }
      if (button.matches('[data-category-sort-toggle]')) {
        event.preventDefault();
        const active = this.root.querySelector('[data-category-sort].is-active');
        const nextType = active && active.dataset.categorySort === 'count' ? 'alpha' : 'count';
        const target = this.root.querySelector(`[data-category-sort="${nextType}"]`);
        if (target) this.sortCategories(nextType, target);
        return;
      }
      if (button.matches('[data-category-sort]')) {
        event.preventDefault();
        this.sortCategories(button.dataset.categorySort, button);
        return;
      }
      if (button.matches('[data-swatch-value]')) {
        event.preventDefault();
        event.stopPropagation();
        this.selectSwatch(button);
        return;
      }
      if (button.matches('[data-enquiry-card-add]')) {
        event.preventDefault();
        event.stopPropagation();
        this.addCardToEnquiry(button.closest('[data-product-card]'));
        return;
      }
      if (button.matches('[data-enquiry-card-increase]')) {
        event.preventDefault();
        event.stopPropagation();
        this.changeEnquiryQuantity(button.closest('[data-product-card]'), 1);
        return;
      }
      if (button.matches('[data-enquiry-card-decrease]')) {
        event.preventDefault();
        event.stopPropagation();
        this.changeEnquiryQuantity(button.closest('[data-product-card]'), -1);
        return;
      }
      if (button.matches('[data-shop-cart-pill]')) {
        event.preventDefault();
        if (window.OnidaEnquiry) window.OnidaEnquiry.open({ topic: 'Enquiry list' });
        return;
      }
      if (
        button.matches('[data-shop-link],[data-clear-all]') &&
        this.root.dataset.template === 'collection'
      ) {
        event.preventDefault();
        this.updateCollection(new URL(button.href));
      }
    }

    handleChange(event) {
      if (event.target.matches('[data-sort-select]')) {
        this.applySort(event.target.value);
        return;
      }
      if (event.target.matches('[data-local-colour]')) {
        this.root.dataset.localColours = [...this.root.querySelectorAll('[data-local-colour]:checked')]
          .map((input) => input.value)
          .join('|');
        this.applyLocalFilters();
        return;
      }
      if (event.target.matches('[data-filter-form] input,[data-filter-form] select')) {
        this.syncDuplicateControl(event.target);
        this.updateFromControls();
      }
    }

    handleKeydown(event) {
      if (event.key === 'Escape') {
        if (this.openedDialog) this.closeDialog();
        else if (this.searchInput && this.searchInput.value) this.clearSearch();
      }
      if (event.key === 'Tab' && this.openedDialog) this.trapFocus(event);
    }

    toggleQuick(button) {
      const menu = button.nextElementSibling;
      const opening = menu.hidden;
      this.root.querySelectorAll('.onida-shop-quick__popover').forEach((item) => {
        if (item !== menu) item.hidden = true;
      });
      menu.hidden = !opening;
      button.setAttribute('aria-expanded', String(opening));
    }

    openDialog(name, trigger) {
      const dialog = this.root.querySelector(`[data-shop-dialog="${name}"]`);
      if (!dialog) return;
      this.openedDialog = dialog;
      this.dialogTrigger = trigger;
      dialog.hidden = false;
      const backdrop = this.root.querySelector('[data-dialog-backdrop]');
      if (backdrop) backdrop.hidden = false;
      document.documentElement.classList.add('is-shop-scroll-locked');
      requestAnimationFrame(() => {
        dialog.classList.add('is-open');
        if (backdrop) backdrop.classList.add('is-open');
        const focusTarget = dialog.querySelector('button,input,a');
        if (focusTarget) focusTarget.focus();
      });
      if (backdrop) backdrop.addEventListener('click', () => this.closeDialog(), { once: true });
    }

    closeDialog() {
      if (!this.openedDialog) return;
      const dialog = this.openedDialog;
      const backdrop = this.root.querySelector('[data-dialog-backdrop]');
      dialog.classList.remove('is-open');
      if (backdrop) backdrop.classList.remove('is-open');
      document.documentElement.classList.remove('is-shop-scroll-locked');
      setTimeout(() => {
        dialog.hidden = true;
        if (backdrop) backdrop.hidden = true;
      }, 700);
      if (this.dialogTrigger) this.dialogTrigger.focus();
      this.openedDialog = null;
    }

    trapFocus(event) {
      const focusable = [
        ...this.openedDialog.querySelectorAll(
          'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled])',
        ),
      ].filter((item) => item.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    updateFromControls() {
      const form = this.root.querySelector('[data-filter-form]');
      const url = new URL(this.root.dataset.collectionUrl, location.origin);
      const added = new Set();
      new FormData(form).forEach((value, key) => {
        if (value === '') return;
        const signature = `${key}\u0000${value}`;
        if (added.has(signature)) return;
        added.add(signature);
        url.searchParams.append(key, value);
      });
      this.updateCollection(url);
    }

    syncDuplicateControl(control) {
      if (!control.name) return;
      this.root.querySelectorAll('[data-filter-form] input, [data-filter-form] select').forEach((item) => {
        if (item === control || item.name !== control.name) return;
        if (control.type === 'checkbox' || control.type === 'radio') {
          if (item.value === control.value) item.checked = control.checked;
        } else item.value = control.value;
      });
    }

    applySort(value) {
      const url = new URL(location.href);
      url.pathname = this.root.dataset.collectionUrl;
      url.searchParams.set('sort_by', value);
      url.searchParams.delete('page');
      this.closeDialog();
      this.updateCollection(url);
    }

    applyPrice(button) {
      const form = this.root.querySelector('[data-filter-form]');
      const min = form ? form.querySelector('[name="filter.v.price.gte"]') : null;
      const max = form ? form.querySelector('[name="filter.v.price.lte"]') : null;
      if (min) min.value = button.dataset.min || '';
      if (max) max.value = button.dataset.max || '';
      this.updateFromControls();
    }

    async updateCollection(url, push = false) {
      if (this.root.dataset.template !== 'collection') return;
      if (this.fetchAbort) this.fetchAbort.abort();
      this.fetchAbort = new AbortController();
      url.searchParams.delete('section_id');
      const request = new URL(url);
      request.searchParams.set('section_id', this.id);
      this.root.classList.add('is-loading');
      try {
        const response = await fetch(request, {
          signal: this.fetchAbort.signal,
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
        });
        if (!response.ok) throw new Error('Update failed');
        const html = await response.text();
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const next = doc.querySelector('[data-onida-shop]');
        if (!next) throw new Error('Invalid section response');
        [
          '[data-shop-fragment]',
          '.onida-shop-quick',
          '.onida-shop-quick-mobile',
          '.onida-shop-filter-sheet',
          '.onida-shop-sort-sheet',
        ].forEach((selector) => {
          const oldNode = this.root.querySelector(selector);
          const newNode = next.querySelector(selector);
          if (oldNode && newNode) oldNode.replaceWith(newNode);
        });
        const nextCount = next.querySelector('[data-result-count]');
        const count = nextCount ? nextCount.textContent : '';
        if (count)
          this.root.querySelectorAll('[data-result-count]').forEach((item) => {
            item.textContent = count;
          });
        history[push ? 'pushState' : 'replaceState']({ onidaShop: true }, '', url.pathname + url.search);
        this.setupInfinite();
        this.syncEnquiryUI();
        this.applyLocalFilters();
        this.updateMobileRailFlow();
        this.announce(`${count || ''} results updated`);
      } catch (error) {
        if (error.name !== 'AbortError') this.toast('Could not update products. Please try again.');
      } finally {
        this.root.classList.remove('is-loading');
      }
    }

    refreshFromURL() {
      if (this.root.dataset.template === 'collection') this.updateCollection(new URL(location.href));
    }

    async loadMore(link) {
      if (link.dataset.loading) return;
      link.dataset.loading = 'true';
      const original = link.textContent;
      link.textContent = 'Loading…';
      try {
        const url = new URL(link.href);
        url.searchParams.set('section_id', this.id);
        const response = await fetch(url);
        if (!response.ok) throw new Error();
        const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
        const nextGrid = doc.querySelector('[data-product-grid]');
        const grid = this.root.querySelector('[data-product-grid]');
        [...nextGrid.children].forEach((card) => grid.append(card));
        const nextWrap = doc.querySelector('[data-load-more-wrap]');
        const oldWrap = this.root.querySelector('[data-load-more-wrap]');
        if (nextWrap && oldWrap) oldWrap.replaceWith(nextWrap);
        else if (oldWrap) oldWrap.remove();
        history.replaceState({ onidaShop: true }, '', link.href);
        this.setupInfinite();
        this.syncEnquiryUI();
        this.applyLocalFilters(false);
        this.updateMobileRailFlow();
        this.announce('More products loaded');
      } catch (_) {
        link.textContent = original;
        delete link.dataset.loading;
        this.toast('Could not load more products.');
      }
    }

    setupInfinite() {
      if (this.infiniteObserver) this.infiniteObserver.disconnect();
      if (this.root.dataset.pagination !== 'infinite') return;
      const sentinel = this.root.querySelector('[data-infinite-sentinel]');
      if (!sentinel) return;
      this.infiniteObserver = new IntersectionObserver(
        (entries) => {
          const link = this.root.querySelector('[data-load-more]');
          if (entries[0].isIntersecting && link) link.click();
        },
        { rootMargin: '400px' },
      );
      this.infiniteObserver.observe(sentinel);
    }

    setLocalPrice(button) {
      const wasActive = button.classList.contains('is-active');
      this.root.querySelectorAll('[data-local-price]').forEach((item) => {
        item.classList.remove('is-active');
        item.setAttribute('aria-pressed', 'false');
      });
      if (wasActive) {
        delete this.root.dataset.localPriceMin;
        delete this.root.dataset.localPriceMax;
      } else {
        button.classList.add('is-active');
        button.setAttribute('aria-pressed', 'true');
        this.root.dataset.localPriceMin = button.dataset.min || '';
        this.root.dataset.localPriceMax = button.dataset.max || '';
      }
      this.applyLocalFilters();
    }

    async loadAllProducts() {
      if (this.loadingAllProducts) return this.loadingAllProducts;
      this.loadingAllProducts = (async () => {
        let link = this.root.querySelector('[data-load-more]');
        const grid = this.root.querySelector('[data-product-grid]');
        let guard = 0;
        while (link && grid && guard < 25) {
          guard += 1;
          const url = new URL(link.href);
          url.searchParams.set('section_id', this.id);
          const response = await fetch(url, { headers: { 'X-Requested-With': 'XMLHttpRequest' } });
          if (!response.ok) throw new Error('Could not load all products');
          const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
          const nextGrid = doc.querySelector('[data-product-grid]');
          if (!nextGrid) break;
          [...nextGrid.children].forEach((card) => grid.append(card));
          link = doc.querySelector('[data-load-more]');
        }
        const wrap = this.root.querySelector('[data-load-more-wrap]');
        if (wrap) wrap.remove();
        this.syncEnquiryUI();
      })()
        .catch(() => this.toast('Could not load every product for this filter.'))
        .finally(() => {
          this.loadingAllProducts = null;
        });
      return this.loadingAllProducts;
    }

    async applyLocalFilters(loadAll = true) {
      const min = Number(this.root.dataset.localPriceMin || 0) * 100;
      const max = Number(this.root.dataset.localPriceMax || 0) * 100;
      const colours = (this.root.dataset.localColours || '')
        .split('|')
        .map((value) => value.trim().toLowerCase())
        .filter(Boolean);
      this.root.querySelectorAll('[data-local-colour]').forEach((input) => {
        input.checked = colours.includes(input.value.toLowerCase());
      });
      this.root.querySelectorAll('[data-local-price]').forEach((button) => {
        const selected =
          Number(button.dataset.min || 0) * 100 === min &&
          Number(button.dataset.max || 0) * 100 === max &&
          (min > 0 || max > 0);
        button.classList.toggle('is-active', selected);
        button.setAttribute('aria-pressed', String(selected));
      });
      const active = min > 0 || max > 0 || colours.length > 0;
      if (active) this.root.dataset.localFiltersUsed = 'true';
      if (active && loadAll && this.root.querySelector('[data-load-more]')) await this.loadAllProducts();
      let visible = 0;
      this.root.querySelectorAll('[data-product-grid] > [data-product-card]').forEach((card) => {
        const price = Number(card.dataset.price || 0);
        const cardColours = (card.dataset.colours || '')
          .split('|')
          .map((value) => value.trim().toLowerCase())
          .filter(Boolean);
        const priceMatch = (!min || price >= min) && (!max || price <= max);
        const colourMatch = !colours.length || colours.some((value) => cardColours.includes(value));
        card.hidden = active && !(priceMatch && colourMatch);
        if (!card.hidden) visible += 1;
      });
      this.root.querySelectorAll('[data-result-count]').forEach((node) => {
        if (active || this.root.dataset.localFiltersUsed === 'true') node.textContent = visible;
      });
      this.root.querySelectorAll('[data-local-filter-trigger]').forEach((trigger) => {
        const type = trigger.dataset.localFilterTrigger;
        const selected = type === 'price' ? min > 0 || max > 0 : colours.length > 0;
        trigger.classList.toggle('is-active', selected);
      });
    }

    sortCategories(type, button) {
      const grid = this.root.querySelector('[data-category-grid]');
      if (!grid) return;
      const cards = [...grid.children];
      cards.sort((a, b) => {
        const ca = a.querySelector('[data-collection-card]') || a;
        const cb = b.querySelector('[data-collection-card]') || b;
        if (type === 'alpha') return (ca.dataset.title || '').localeCompare(cb.dataset.title || '');
        const smallA = ca.querySelector('small');
        const smallB = cb.querySelector('small');
        const matchA = smallA ? smallA.textContent.match(/\d+/) : null;
        const matchB = smallB ? smallB.textContent.match(/\d+/) : null;
        const an = Number(matchA ? matchA[0] : 0);
        const bn = Number(matchB ? matchB[0] : 0);
        return bn - an;
      });
      cards.forEach((card) => grid.append(card));
      this.root
        .querySelectorAll('[data-category-sort]')
        .forEach((item) => item.classList.toggle('is-active', item === button));
      const toggle = this.root.querySelector('[data-category-sort-toggle]');
      if (toggle)
        toggle.setAttribute(
          'aria-label',
          type === 'count' ? 'Sort collections A to Z' : 'Sort collections by most products',
        );
    }

    selectSwatch(button) {
      const card = button.closest('[data-product-card]');
      const group = button.closest('[data-swatch-group]');
      const data = JSON.parse(card.querySelector('[data-variant-json]').textContent);
      const index = Number(group.dataset.optionIndex);
      const selected = button.dataset.swatchValue;
      const current =
        data.variants.find((item) => String(item.id) === card.dataset.selectedVariant) || data.variants[0];
      const options = [...current.options];
      options[index] = selected;
      const variant =
        data.variants.find((item) => item.options.every((option, i) => option === options[i])) ||
        data.variants.find((item) => item.options[index] === selected && item.available);
      if (!variant) return;
      card.dataset.selectedVariant = String(variant.id);
      group
        .querySelectorAll('[role=radio]')
        .forEach((item) => item.setAttribute('aria-checked', String(item === button)));
      card.dataset.price = String(variant.price || 0);
      const sku = card.querySelector('[data-card-sku]');
      if (sku) sku.textContent = `${sku.dataset.label || 'Cat. No.'} ${variant.sku || ''}`.trim();
      const price = card.querySelector('[data-card-price]');
      if (price && price.dataset.requestPrice !== 'true')
        price.innerHTML = `<span>${money(variant.price)}</span>${variant.compare_at_price > variant.price ? `<s>${money(variant.compare_at_price)}</s>` : ''}`;
      const image = card.querySelector('.onida-shop-product-card__image--primary');
      if (image && variant.image) {
        image.style.opacity = '0';
        setTimeout(() => {
          image.src = variant.image;
          image.srcset = '';
          image.style.opacity = '';
        }, 180);
      }
      card.querySelectorAll('[data-card-link]').forEach((link) => {
        const url = new URL(link.href);
        url.searchParams.set('variant', variant.id);
        link.href = url;
      });
      const add = card.querySelector('[data-enquiry-card-add]');
      if (add) add.disabled = !variant.available;
      const enquiry = card.querySelector('[data-enquiry-product]');
      if (enquiry) {
        try {
          const product = JSON.parse(enquiry.textContent);
          product.variantId = variant.id;
          product.sku = variant.sku || product.sku;
          product.price = variant.price;
          product.finish = button.dataset.swatchLabel || selected;
          product.url = variant.url || product.url;
          if (variant.image) product.image = variant.image;
          enquiry.textContent = JSON.stringify(product);
        } catch (_) {}
      }
      this.syncEnquiryUI();
    }

    productForCard(card) {
      const script = card ? card.querySelector('[data-enquiry-product]') : null;
      if (!script) return null;
      try {
        return JSON.parse(script.textContent);
      } catch (_) {
        return null;
      }
    }

    addCardToEnquiry(card) {
      const product = this.productForCard(card);
      if (!product || !window.OnidaEnquiry) return;
      window.OnidaEnquiry.add(product, { open: false });
    }

    changeEnquiryQuantity(card, delta) {
      const product = this.productForCard(card);
      if (!product || !window.OnidaEnquiry) return;
      window.OnidaEnquiry.increment(product.id, delta);
    }

    syncEnquiryUI() {
      const items = window.OnidaEnquiry ? window.OnidaEnquiry.items() : [];
      this.root.querySelectorAll('[data-product-card]').forEach((card) => {
        const product = this.productForCard(card);
        const item = product ? items.find((entry) => String(entry.id) === String(product.id)) : null;
        const quantity = item ? Number(item.qty) || 1 : 0;
        const add = card.querySelector('[data-enquiry-card-add]');
        const stepper = card.querySelector('[data-enquiry-card-stepper]');
        if (!add || !stepper) return;
        add.hidden = quantity > 0;
        stepper.hidden = quantity === 0;
        const count = stepper.querySelector('[data-enquiry-card-quantity]');
        if (count) count.textContent = quantity;
      });
      const pill = this.root.querySelector('[data-shop-cart-pill]');
      if (pill) {
        const totalUnits = items.reduce((sum, item) => sum + (Number(item.qty) || 1), 0);
        const estimate = items.reduce(
          (sum, item) => sum + (Number(item.price) || 0) * (Number(item.qty) || 1),
          0,
        );
        pill.hidden = items.length === 0;
        const summary = pill.querySelector('[data-list-summary]');
        if (summary)
          summary.textContent = `${totalUnits} ${totalUnits === 1 ? 'unit' : 'units'}${estimate ? ` · ${money(estimate, 'INR')}` : ''}`;
      }
    }

    async navigateRail(href, push = true) {
      const url = new URL(href, location.href);
      if (url.origin !== location.origin) {
        location.assign(url.href);
        return;
      }
      this.root.classList.add('is-loading');
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      try {
        const response = await fetch(url, {
          credentials: 'same-origin',
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
        });
        if (!response.ok) throw new Error();
        const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
        const nextMain = doc.querySelector('#MainContent');
        const next = nextMain ? nextMain.querySelector('[data-onida-shop]') : null;
        if (!next || next.dataset.template === 'header-search') throw new Error();
        const oldSection = this.root.closest('.shopify-section');
        const nextSection = next.closest('.shopify-section');
        if (!oldSection || !nextSection) throw new Error();
        const importedSection = document.importNode(nextSection, true);
        this.destroy();
        instances.delete(this.root);
        oldSection.replaceWith(importedSection);
        const importedRoot = importedSection.querySelector('[data-onida-shop]');
        if (!importedRoot) throw new Error();
        if (doc.title) document.title = doc.title;
        if (push) history.pushState({ onidaShop: true }, '', url.pathname + url.search + url.hash);
        init(importedRoot);
        importedRoot
          .querySelectorAll('[data-reveal]')
          .forEach((item) => item.classList.add('is-visible', 'is-revealed'));
        requestAnimationFrame(() =>
          requestAnimationFrame(() => window.scrollTo({ top: 0, left: 0, behavior: 'auto' })),
        );
      } catch (_) {
        try {
          sessionStorage.setItem('onida-shop-reset-scroll', 'true');
        } catch (_) {}
        location.assign(url.href);
      }
    }

    selectBlock(event) {
      const blockId =
        event.detail && event.detail.blockId
          ? event.detail.blockId
          : event.target && event.target.dataset
            ? event.target.dataset.blockId
            : '';
      const item = this.root.querySelector(`[data-block-id="${blockId}"]`);
      if (item) item.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    announce(message) {
      const live = this.root.querySelector('[data-shop-live]');
      if (live) live.textContent = message;
    }
    toast(message) {
      const toast = this.root.querySelector('[data-shop-toast]');
      if (!toast) return;
      toast.textContent = message;
      toast.classList.add('is-visible');
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 2600);
    }
  }

  const init = (root) => {
    if (!root || instances.has(root)) return;
    const instance = new OnidaShop(root);
    instances.set(root, instance);
  };
  const initAll = (scope = document) => scope.querySelectorAll('[data-onida-shop]').forEach(init);
  const boot = () => {
    initAll();
    try {
      if (sessionStorage.getItem('onida-shop-reset-scroll') === 'true') {
        sessionStorage.removeItem('onida-shop-reset-scroll');
        requestAnimationFrame(() =>
          requestAnimationFrame(() => window.scrollTo({ top: 0, left: 0, behavior: 'auto' })),
        );
      }
    } catch (_) {}
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
  document.addEventListener('shopify:section:load', (event) => initAll(event.target));
  document.addEventListener('shopify:section:unload', (event) => {
    const root = event.target.querySelector('[data-onida-shop]');
    if (root && instances.has(root)) {
      instances.get(root).destroy();
      instances.delete(root);
    }
  });
})();
