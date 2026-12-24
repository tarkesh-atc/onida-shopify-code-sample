(() => {
  if (window.OnidaCategory) {
    window.OnidaCategory.init(document);
    return;
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const desktopMedia = window.matchMedia('(min-width: 768px)');
  const mobileMedia = window.matchMedia('(max-width: 749px)');
  const instances = new Set();
  const carouselMap = new WeakMap();

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const pad = (value) => String(value).padStart(2, '0');
  const globalMotionEnabled = () =>
    document.body?.dataset.motionEnabled !== 'false' && !reducedMotion.matches;
  const globalMotionIsSubtle = () => document.body?.classList.contains('motion-subtle');

  if (globalMotionEnabled()) document.documentElement.classList.add('js-motion');

  class OnidaCarousel {
    constructor(root) {
      this.root = root;
      this.track = root.querySelector('[data-onida-track]');
      if (!this.track) return;
      this.abortController = new AbortController();
      this.cards = [...this.track.querySelectorAll('[data-onida-card]')];
      this.previous = root.querySelector('[data-onida-prev]');
      this.next = root.querySelector('[data-onida-next]');
      this.current = root.querySelector('[data-onida-current]');
      this.counter = root.querySelector('.onida-category-carousel__counter');
      this.autoplayButton = root.querySelector('[data-onida-autoplay-toggle]');
      this.motion = root.dataset.motion || 'full';
      this.lerp = this.motion === 'off' || reducedMotion.matches ? 1 : Number(root.dataset.lerp || 0.14);
      this.mobileSpring = Number(root.dataset.mobileSpring || 120);
      this.autoplayInterval = Math.max(3000, Number(root.dataset.mobileAutoplayInterval || 5000));
      this.autoplayDirection = 1;
      this.autoplayInView = false;
      this.autoplayPaused = false;
      this.autoplayTimer = 0;
      this.autoplayResumeTimer = 0;
      this.scrollFrame = 0;
      this.mobileSettleTimer = 0;
      this.mobileTouching = false;
      this.suppressClick = false;
      this.suppressClickTimer = 0;
      this.drag = null;
      this.track._onidaCarousel = this;
      this.syncMobileEnhancement();
      this.bind();
      this.observeReveals();
      this.observeAutoplay();
      this.update();
    }

    bind() {
      const { signal } = this.abortController;
      this.track.addEventListener(
        'scroll',
        () => {
          if (!this.track._raf) {
            this.track._target = null;
            this.track._x = this.track.scrollLeft;
          }
          this.scheduleMobileSettle();
          if (this.scrollFrame) return;
          this.scrollFrame = requestAnimationFrame(() => {
            this.scrollFrame = 0;
            this.update();
          });
        },
        { passive: true, signal },
      );

      this.track.addEventListener(
        'keydown',
        (event) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          event.preventDefault();
          this.moveBy(event.key === 'ArrowLeft' ? -1 : 1);
        },
        { signal },
      );

      this.previous?.addEventListener('click', () => this.moveBy(-1), { signal });
      this.next?.addEventListener('click', () => this.moveBy(1), { signal });

      this.track.addEventListener('scrollend', () => this.settleMobile(), { passive: true, signal });
      this.track.addEventListener('pointerdown', (event) => this.pointerDown(event), { signal });
      this.track.addEventListener('pointermove', (event) => this.pointerMove(event), { signal });
      this.track.addEventListener('pointerup', (event) => this.pointerUp(event), { signal });
      this.track.addEventListener('pointercancel', (event) => this.pointerUp(event), { signal });
      this.track.addEventListener('dragstart', (event) => event.preventDefault(), { signal });
      this.track.addEventListener(
        'click',
        (event) => {
          if (!this.suppressClick) return;
          this.suppressClick = false;
          clearTimeout(this.suppressClickTimer);
          event.preventDefault();
          event.stopPropagation();
        },
        { capture: true, signal },
      );

      this.autoplayButton?.addEventListener(
        'click',
        () => {
          this.autoplayPaused = !this.autoplayPaused;
          this.updateAutoplayButton();
          if (this.autoplayPaused) {
            this.stopAutoplay();
            this.stopAnimation();
          } else {
            this.startAutoplay();
          }
        },
        { signal },
      );

      this.root.addEventListener('focusin', () => this.stopAutoplay(), { signal });
      this.root.addEventListener('focusout', () => this.startAutoplay(), { signal });
      window.addEventListener('scroll', () => this.pauseAutoplayForPageScroll(), { passive: true, signal });
      document.addEventListener(
        'visibilitychange',
        () => {
          if (document.hidden) this.stopAutoplay();
          else this.startAutoplay();
        },
        { signal },
      );

      window.addEventListener(
        'resize',
        () => {
          this.syncMobileEnhancement();
          if (this.mobileAutoplayEnabled()) this.startAutoplay();
          else this.stopAutoplay();
          this.update();
        },
        { passive: true, signal },
      );
    }

    mobileEnhanced() {
      return (
        mobileMedia.matches &&
        this.root.dataset.mobileSnap === 'true' &&
        this.root.dataset.mobileMotion === 'true' &&
        this.motion !== 'off' &&
        !reducedMotion.matches
      );
    }

    syncMobileEnhancement() {
      this.track.classList.toggle('is-mobile-enhanced', this.mobileEnhanced());
      if (this.autoplayButton) this.autoplayButton.hidden = !this.mobileAutoplayEnabled();
    }

    mobileAutoplayEnabled() {
      return this.mobileEnhanced() && this.root.dataset.mobileAutoplay === 'true' && this.cards.length > 1;
    }

    observeAutoplay() {
      this.updateAutoplayButton();
      if (!('IntersectionObserver' in window)) {
        this.autoplayInView = true;
        this.startAutoplay();
        return;
      }
      this.autoplayObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            this.autoplayInView = entry.isIntersecting;
            if (this.autoplayInView) this.startAutoplay();
            else this.stopAutoplay();
          });
        },
        { threshold: 0.35 },
      );
      this.autoplayObserver.observe(this.root);
    }

    startAutoplay() {
      if (
        !this.mobileAutoplayEnabled() ||
        !this.autoplayInView ||
        this.autoplayPaused ||
        this.mobileTouching ||
        document.hidden ||
        (this.root.matches(':focus-within') && document.activeElement !== this.autoplayButton)
      )
        return;
      clearTimeout(this.autoplayTimer);
      this.autoplayTimer = setTimeout(() => this.advanceAutoplay(), this.autoplayInterval);
      if (this.counter) this.counter.setAttribute('aria-live', 'off');
    }

    stopAutoplay() {
      clearTimeout(this.autoplayTimer);
      this.autoplayTimer = 0;
      if (this.counter && this.autoplayPaused) this.counter.setAttribute('aria-live', 'polite');
    }

    pauseAutoplayForPageScroll() {
      if (!this.mobileAutoplayEnabled()) return;
      this.stopAutoplay();
      clearTimeout(this.autoplayResumeTimer);
      this.autoplayResumeTimer = setTimeout(() => this.startAutoplay(), 1400);
    }

    advanceAutoplay() {
      if (!this.mobileAutoplayEnabled() || !this.autoplayInView || this.autoplayPaused || this.mobileTouching)
        return;
      const max = Math.max(0, this.track.scrollWidth - this.track.clientWidth);
      const leftPadding = parseFloat(getComputedStyle(this.track).paddingLeft) || 0;
      let currentIndex = 0;
      let currentDistance = Infinity;
      this.cards.forEach((card, index) => {
        const candidate = clamp(card.offsetLeft - leftPadding, 0, max);
        const distance = Math.abs(candidate - this.track.scrollLeft);
        if (distance < currentDistance) {
          currentDistance = distance;
          currentIndex = index;
        }
      });
      let nextIndex = currentIndex + this.autoplayDirection;
      if (nextIndex >= this.cards.length) {
        this.autoplayDirection = -1;
        nextIndex = Math.max(0, this.cards.length - 2);
      } else if (nextIndex < 0) {
        this.autoplayDirection = 1;
        nextIndex = Math.min(1, this.cards.length - 1);
      }
      const target = clamp(this.cards[nextIndex].offsetLeft - leftPadding, 0, max);
      this.animateTo(target, 'spring');
      this.startAutoplay();
    }

    updateAutoplayButton() {
      if (!this.autoplayButton) return;
      this.autoplayButton.setAttribute('aria-pressed', String(this.autoplayPaused));
      this.autoplayButton.setAttribute(
        'aria-label',
        this.autoplayPaused ? this.autoplayButton.dataset.playLabel : this.autoplayButton.dataset.pauseLabel,
      );
    }

    scheduleMobileSettle(delay = 96) {
      if (!this.mobileEnhanced() || this.mobileTouching || this.track._raf) return;
      clearTimeout(this.mobileSettleTimer);
      this.mobileSettleTimer = setTimeout(() => this.settleMobile(), delay);
    }

    settleMobile(referencePosition = this.track.scrollLeft) {
      if (!this.mobileEnhanced() || this.mobileTouching || this.track._raf || !this.cards.length) return;
      clearTimeout(this.mobileSettleTimer);
      const max = Math.max(0, this.track.scrollWidth - this.track.clientWidth);
      const leftPadding = parseFloat(getComputedStyle(this.track).paddingLeft) || 0;
      let target = 0;
      let closestDistance = Infinity;
      this.cards.forEach((card) => {
        const candidate = clamp(card.offsetLeft - leftPadding, 0, max);
        const distance = Math.abs(candidate - referencePosition);
        if (distance < closestDistance) {
          closestDistance = distance;
          target = candidate;
        }
      });
      if (Math.abs(target - this.track.scrollLeft) < 0.75) return;
      this.animateTo(target, 'spring');
    }

    observeReveals() {
      const reveals = [...this.root.querySelectorAll('[data-onida-reveal]')];
      if (this.motion === 'off' || reducedMotion.matches || !('IntersectionObserver' in window)) {
        reveals.forEach((element) => element.classList.add('is-visible'));
        return;
      }
      this.observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add('is-visible');
            this.observer.unobserve(entry.target);
          });
        },
        { threshold: 0.08, rootMargin: '0px 0px -6% 0px' },
      );
      reveals.forEach((element) => this.observer.observe(element));
    }

    pointerDown(event) {
      if (event.pointerType === 'touch') {
        if (!this.mobileEnhanced()) return;
        this.stopAutoplay();
        this.stopAnimation();
        clearTimeout(this.mobileSettleTimer);
        this.mobileTouching = true;
        this.track.classList.add('is-touching');
        this.drag = {
          axis: null,
          id: event.pointerId,
          lastTime: performance.now(),
          lastX: event.clientX,
          moved: false,
          scroll: this.track.scrollLeft,
          type: 'touch',
          velocity: 0,
          x: event.clientX,
          y: event.clientY,
        };
        return;
      }
      if (event.pointerType !== 'mouse' || event.button !== 0 || this.root.dataset.drag !== 'true') return;
      this.stopAnimation();
      this.drag = {
        id: event.pointerId,
        x: event.clientX,
        scroll: this.track.scrollLeft,
        moved: false,
        type: 'mouse',
      };
    }

    pointerMove(event) {
      if (!this.drag || event.pointerId !== this.drag.id) return;
      if (this.drag.type === 'touch') {
        const deltaX = event.clientX - this.drag.x;
        const deltaY = event.clientY - this.drag.y;
        if (!this.drag.axis && Math.hypot(deltaX, deltaY) > 6) {
          this.drag.axis = Math.abs(deltaX) > Math.abs(deltaY) * 1.08 ? 'x' : 'y';
          if (this.drag.axis === 'x') this.track.setPointerCapture?.(event.pointerId);
        }
        if (this.drag.axis !== 'x') return;
        event.preventDefault();
        const now = performance.now();
        const elapsed = Math.max(1, now - this.drag.lastTime);
        const instantaneousVelocity = (this.drag.lastX - event.clientX) / elapsed;
        this.drag.velocity = this.drag.velocity * 0.65 + instantaneousVelocity * 0.35;
        this.drag.lastX = event.clientX;
        this.drag.lastTime = now;
        this.drag.moved = true;
        this.track.scrollLeft = this.drag.scroll - deltaX;
        this.track._x = this.track.scrollLeft;
        return;
      }
      const delta = event.clientX - this.drag.x;
      if (Math.abs(delta) > 6) {
        if (!this.drag.moved) this.track.setPointerCapture?.(event.pointerId);
        this.drag.moved = true;
        this.track.classList.add('is-grabbing');
      }
      if (!this.drag.moved) return;
      event.preventDefault();
      this.track.scrollLeft = this.drag.scroll - delta;
      this.track._x = this.track.scrollLeft;
    }

    pointerUp(event) {
      if (!this.drag || event.pointerId !== this.drag.id) return;
      const drag = this.drag;
      if (drag.moved) {
        this.suppressClick = true;
        clearTimeout(this.suppressClickTimer);
        this.suppressClickTimer = setTimeout(() => {
          this.suppressClick = false;
        }, 450);
      }
      this.track.classList.remove('is-grabbing');
      if (this.track.hasPointerCapture?.(event.pointerId)) this.track.releasePointerCapture(event.pointerId);
      this.drag = null;
      if (drag.type === 'touch') {
        this.mobileTouching = false;
        this.track.classList.remove('is-touching');
        if (drag.axis === 'x') {
          const projectedPosition = this.track.scrollLeft + drag.velocity * 180;
          this.settleMobile(projectedPosition);
        }
        this.startAutoplay();
      }
    }

    moveBy(direction) {
      const max = Math.max(0, this.track.scrollWidth - this.track.clientWidth);
      const current = this.track._target ?? this.track.scrollLeft;
      this.animateTo(
        clamp(current + direction * this.track.clientWidth * 0.7, 0, max),
        this.mobileEnhanced() ? 'spring' : 'lerp',
      );
    }

    animateTo(target, mode = 'lerp') {
      const max = Math.max(0, this.track.scrollWidth - this.track.clientWidth);
      this.track._target = clamp(target, 0, max);
      if (this.track._raf) return;
      this.track._x ??= this.track.scrollLeft;
      this.track.classList.add('is-animating');
      if (mode === 'spring' && this.lerp < 1) {
        this.animateSpring();
        return;
      }
      const step = () => {
        const distance = this.track._target - this.track._x;
        if (Math.abs(distance) < 0.6 || this.lerp >= 1) {
          this.track.scrollLeft = this.track._target;
          this.track._x = this.track._target;
          this.track._target = null;
          this.track._raf = 0;
          this.track.classList.remove('is-animating');
          this.update();
          return;
        }
        this.track._x += distance * this.lerp;
        this.track.scrollLeft = this.track._x;
        this.track._raf = requestAnimationFrame(step);
      };
      this.track._raf = requestAnimationFrame(step);
    }

    animateSpring() {
      let velocity = 0;
      let previousTime = performance.now();
      const stiffness = clamp(this.mobileSpring, 80, 180);
      const damping = 2 * Math.sqrt(stiffness) * 0.96;
      const step = (time) => {
        const deltaTime = Math.min((time - previousTime) / 1000, 0.032);
        previousTime = time;
        const distance = this.track._target - this.track._x;
        velocity += (distance * stiffness - velocity * damping) * deltaTime;
        this.track._x += velocity * deltaTime;
        if (Math.abs(distance) < 0.45 && Math.abs(velocity) < 4) {
          this.track.scrollLeft = this.track._target;
          this.track._x = this.track._target;
          this.track._target = null;
          this.track._raf = 0;
          this.track.classList.remove('is-animating');
          this.update();
          return;
        }
        this.track.scrollLeft = this.track._x;
        this.track._raf = requestAnimationFrame(step);
      };
      this.track._raf = requestAnimationFrame(step);
    }

    stopAnimation() {
      if (this.track._raf) cancelAnimationFrame(this.track._raf);
      this.track._raf = 0;
      this.track._target = null;
      this.track._x = this.track.scrollLeft;
      this.track.classList.remove('is-animating');
    }

    update() {
      const max = Math.max(0, this.track.scrollWidth - this.track.clientWidth);
      const progress = max > 0 ? clamp(this.track.scrollLeft / max, 0, 1) : 0;
      this.root.style.setProperty('--hp', progress.toFixed(4));
      const trackRect = this.track.getBoundingClientRect();
      const trackCenter = trackRect.left + trackRect.width / 2;
      const allowDesktopParallax = this.motion === 'full' && !reducedMotion.matches;
      const allowMobileParallax = this.root.dataset.mobileParallax === 'true';
      const allowParallax = allowDesktopParallax && (window.innerWidth >= 750 || allowMobileParallax);
      const leftPadding = parseFloat(getComputedStyle(this.track).paddingLeft) || 0;
      let activeIndex = 0;
      this.cards.forEach((card, index) => {
        const rect = card.getBoundingClientRect();
        const cardCenter = rect.left + rect.width / 2;
        const x = allowParallax ? clamp((cardCenter - trackCenter) / trackRect.width, -1.5, 1.5) : 0;
        card.style.setProperty('--x', x.toFixed(4));
        if (rect.left <= trackRect.left + leftPadding + 60) activeIndex = index;
      });
      if (progress > 0.995 && this.cards.length) activeIndex = this.cards.length - 1;
      if (this.current) this.current.textContent = pad(activeIndex + 1);
      if (this.previous) this.previous.disabled = progress < 0.005 || max <= 0;
      if (this.next) this.next.disabled = progress > 0.995 || max <= 0;
    }

    destroy() {
      this.stopAnimation();
      if (this.scrollFrame) cancelAnimationFrame(this.scrollFrame);
      clearTimeout(this.mobileSettleTimer);
      clearTimeout(this.suppressClickTimer);
      clearTimeout(this.autoplayTimer);
      clearTimeout(this.autoplayResumeTimer);
      this.observer?.disconnect();
      this.autoplayObserver?.disconnect();
      this.abortController.abort();
      this.track.classList.remove('is-mobile-enhanced', 'is-touching');
      delete this.track._onidaCarousel;
      instances.delete(this);
    }
  }

  const onWheel = (event) => {
    if (!finePointer.matches || event.ctrlKey || !(event.target instanceof Element)) return;
    const track = event.target.closest('[data-onida-track]');
    if (!track || track.closest('[data-onida-carousel]')?.dataset.wheel !== 'true') return;
    const carousel = track._onidaCarousel;
    if (!carousel) return;
    const root = carousel.root;
    const horizontalIntent = Math.abs(event.deltaX) > Math.abs(event.deltaY) || event.shiftKey;
    if (!horizontalIntent) {
      const rect = track.getBoundingClientRect();
      const center = rect.top + rect.height / 2;
      const viewportHeight = window.innerHeight;
      const zoneTop = Number(root.dataset.zoneTop || 0.18);
      const zoneBottom = Number(root.dataset.zoneBottom || 0.82);
      if (center < viewportHeight * zoneTop || center > viewportHeight * zoneBottom) return;
    }
    const max = track.scrollWidth - track.clientWidth;
    const current = track._target ?? track.scrollLeft;
    const rawDelta = horizontalIntent && Math.abs(event.deltaX) > 0 ? event.deltaX : event.deltaY;
    const delta = event.deltaMode === 1 ? rawDelta * 32 : rawDelta;
    if ((delta > 0 && current >= max - 1) || (delta < 0 && current <= 1)) return;
    event.preventDefault();
    const speed = horizontalIntent ? 1 : Number(root.dataset.wheelSpeed || 1.15);
    carousel.animateTo(clamp(current + delta * speed, 0, max));
  };

  window.addEventListener('wheel', onWheel, { passive: false });

  const init = (scope = document) => {
    const roots = [];
    if (scope instanceof Element && scope.matches('[data-onida-carousel]')) roots.push(scope);
    scope.querySelectorAll?.('[data-onida-carousel]').forEach((root) => roots.push(root));
    roots.forEach((root) => {
      if (carouselMap.has(root)) return;
      const instance = new OnidaCarousel(root);
      carouselMap.set(root, instance);
      instances.add(instance);
    });
  };

  const unload = (scope) => {
    scope.querySelectorAll?.('[data-onida-carousel]').forEach((root) => {
      carouselMap.get(root)?.destroy();
      carouselMap.delete(root);
    });
  };

  document.addEventListener('shopify:section:load', (event) => init(event.target));
  document.addEventListener('shopify:section:select', (event) => {
    unload(event.target);
    init(event.target);
  });
  document.addEventListener('shopify:section:unload', (event) => unload(event.target));

  window.OnidaCategory = { init, unload };
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', () => init(document), { once: true });
  else init(document);
})();
