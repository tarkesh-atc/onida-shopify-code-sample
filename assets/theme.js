class ThemeDrawer extends HTMLElement {
  connectedCallback() {
    this.dialog = this.querySelector('dialog');
    this.querySelectorAll('[data-drawer-open]').forEach((button) =>
      button.addEventListener('click', () => this.open(button)),
    );
    this.querySelectorAll('[data-drawer-close]').forEach((button) =>
      button.addEventListener('click', () => this.close()),
    );
    this.dialog?.addEventListener('click', (event) => {
      if (event.target === this.dialog) this.close();
    });
    this.dialog?.addEventListener('cancel', () => this.close());
  }
  open(trigger) {
    if (!this.dialog) return;
    this.trigger = trigger;
    this.classList.remove('is-hidden');
    this.dialog.showModal();
    document.body.classList.add('is-scroll-locked');
    this.dialog.querySelector('a,button,input,select,textarea')?.focus();
  }
  close() {
    this.dialog?.close();
    document.body.classList.remove('is-scroll-locked');
    this.trigger?.focus();
  }
}
customElements.define('theme-drawer', ThemeDrawer);

class OnidaHeaderSearch extends HTMLElement {
  connectedCallback() {
    this.abortController?.abort();
    this.abortController = new AbortController();
    const { signal } = this.abortController;
    this.dialog = this.querySelector('dialog');
    document.addEventListener(
      'click',
      (event) => {
        const trigger = event.target.closest?.('[data-header-search-open]');
        if (!trigger || !this.dialog) return;
        event.preventDefault();
        this.open(trigger);
      },
      { signal },
    );
    this.querySelectorAll('[data-header-search-close]').forEach((button) =>
      button.addEventListener('click', () => this.close(), { signal }),
    );
    this.dialog?.addEventListener(
      'click',
      (event) => {
        if (event.target === this.dialog) this.close();
      },
      { signal },
    );
    this.dialog?.addEventListener(
      'cancel',
      (event) => {
        event.preventDefault();
        this.close();
      },
      { signal },
    );
  }

  disconnectedCallback() {
    this.abortController?.abort();
  }

  open(trigger) {
    if (!this.dialog) return;
    this.trigger = trigger;
    this.dialog.showModal();
    document.body.classList.add('is-scroll-locked');
    requestAnimationFrame(() => this.querySelector('[data-shop-search]')?.focus());
  }

  close() {
    if (!this.dialog?.open) return;
    this.dialog.close();
    document.body.classList.remove('is-scroll-locked');
    this.trigger?.focus();
  }
}
customElements.define('onida-header-search', OnidaHeaderSearch);

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const motionEnabled = document.body.dataset.motionEnabled === 'true' && !reducedMotion;
if (document.body.dataset.smoothScroll === 'true' && !reducedMotion)
  document.documentElement.dataset.scrollBehavior = 'smooth';

document.querySelectorAll('.site-header--sticky').forEach((header) => {
  const canHide = header.dataset.hideOnScroll === 'true';
  let previousPosition = window.scrollY;
  let directionAnchor = previousPosition;
  let previousDirection = 0;
  let frame;
  const updateHeader = () => {
    frame = undefined;
    const position = window.scrollY;
    const delta = position - previousPosition;
    const direction = Math.sign(delta);
    const drawerOpen = Boolean(header.querySelector('.mobile-drawer[open]'));
    header.classList.toggle('is-solid', position > 12);
    if (direction && direction !== previousDirection) directionAnchor = position;
    if (position <= 12 || drawerOpen || reducedMotion) {
      header.classList.remove('is-hidden');
    } else if (
      canHide &&
      direction > 0 &&
      position > header.offsetHeight + 96 &&
      position - directionAnchor > 24
    ) {
      header.classList.add('is-hidden');
    } else if (direction < 0 && directionAnchor - position > 12) {
      header.classList.remove('is-hidden');
    }
    if (direction) previousDirection = direction;
    previousPosition = position;
  };
  const requestHeaderUpdate = () => {
    if (!frame) frame = requestAnimationFrame(updateHeader);
  };
  window.addEventListener('scroll', requestHeaderUpdate, { passive: true });
  updateHeader();
});

if (motionEnabled) {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const delay = Number(entry.target.dataset.delay || 0);
        entry.target.style.transitionDelay = `${delay}s`;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    },
    { threshold: 0.08, rootMargin: '0px 0px -6% 0px' },
  );
  document.querySelectorAll('[data-reveal]').forEach((element) => observer.observe(element));

  const scrollText = document.querySelectorAll('[data-scroll-text]');
  let raf = 0;
  const update = () => {
    raf = 0;
    scrollText.forEach((element) => {
      const bounds = element.getBoundingClientRect();
      const progress = Math.min(
        1,
        Math.max(0, (window.innerHeight * 0.88 - bounds.top) / (window.innerHeight * 0.55)),
      );
      element.style.setProperty('--scroll-text-progress', progress.toFixed(3));
    });
  };
  const requestUpdate = () => {
    if (!raf) raf = requestAnimationFrame(update);
  };
  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate, { passive: true });
  requestUpdate();
}
