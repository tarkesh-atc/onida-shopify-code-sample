(function () {
  'use strict';
  if (window.OnidaVideoSlides) {
    window.OnidaVideoSlides.scan(document);
    return;
  }

  var reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  var conn = navigator.connection || {};
  var saver = !!conn.saveData || /(^|-)2g$/.test(conn.effectiveType || '');
  var noop = function () {};

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function ease(x) {
    return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  }
  function pad(n) {
    return (n < 10 ? '0' : '') + n;
  }
  /* write a style value only when it changed (keeps the scroll loop cheap) */
  function put(el, prop, val) {
    if (!el) return;
    var c = el._c || (el._c = {});
    if (c[prop] === val) return;
    c[prop] = val;
    el.style[prop] = val;
  }

  function Deck(root) {
    var self = this;
    this.root = root;
    root.setAttribute('data-ovs-init', '');
    this.cfg = JSON.parse(root.querySelector('[data-ovs-config]').textContent);
    this.track = root.querySelector('[data-ovs-track]');
    this.stage = root.querySelector('[data-ovs-stage]');
    this.rail = [].slice.call(root.querySelectorAll('[data-ovs-go]'));
    this.count = root.querySelector('[data-ovs-count]');
    this.bar = root.querySelector('[data-ovs-bar]');
    this.hint = root.querySelector('[data-ovs-hint]');
    this.slides = [].slice.call(root.querySelectorAll('[data-ovs-slide]')).map(function (el) {
      var video = el.querySelector('video');
      var s = {
        el: el,
        media: el.querySelector('.ovs__media'),
        shade: el.querySelector('.ovs__shade'),
        wrap: el.querySelector('.ovs__wrap'),
        cover: el.querySelector('.ovs__cover'),
        kids: [].slice.call(el.querySelector('.ovs__copy').children),
        video: video,
        visible: false,
      };
      if (video) {
        video.muted = true;
        video.addEventListener('playing', function () {
          el.classList.add('is-playing');
        });
      }
      return s;
    });
    this.N = this.slides.length;
    this.mq = window.matchMedia('(max-width: ' + this.cfg.bp + 'px)');
    this.dev = this.mq.matches ? 'm' : 'd';
    this.near = false;
    this.inView = false;
    this.cur = -1;
    this.i = 0;
    this.local = 0;
    this.total = 1;
    this.ticking = false;

    if (reduceMQ.matches) {
      root.classList.add('is-static');
      return;
    }

    this.onScroll = function () {
      self.request();
    };
    this.onResize = function () {
      self.measure();
      self.request();
    };
    this.onMQ = function () {
      self.dev = self.mq.matches ? 'm' : 'd';
      self.unloadAll();
      self.measure();
      self.request();
    };
    this.onVis = function () {
      self.sync();
    };

    this.measure();
    window.addEventListener('scroll', this.onScroll, { passive: true });
    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVis);
    if (this.mq.addEventListener) this.mq.addEventListener('change', this.onMQ);
    else this.mq.addListener(this.onMQ);
    if ('ResizeObserver' in window) {
      this.ro = new ResizeObserver(function () {
        self.measure();
        self.request();
      });
      this.ro.observe(this.stage);
    }

    if ('IntersectionObserver' in window) {
      this.ioNear = new IntersectionObserver(
        function (e) {
          self.near = e[0].isIntersecting;
          if (self.near) {
            self.measure();
            self.request();
          }
        },
        { rootMargin: '100% 0px 100% 0px' },
      );
      this.ioNear.observe(this.track);
      this.ioView = new IntersectionObserver(
        function (e) {
          self.inView = e[0].isIntersecting;
          self.sync();
        },
        { rootMargin: '0px' },
      );
      this.ioView.observe(this.stage);
    } else {
      this.near = true;
      this.inView = true;
    }

    root.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-ovs-go]');
      if (b) self.goTo(+b.getAttribute('data-ovs-go'));
    });
    this.apply();
  }

  Deck.prototype.measure = function () {
    var header = document.querySelector('.site-header');
    this.root.style.setProperty('--ovs-header', (header ? header.offsetHeight : 0) + 'px');
    this.total = Math.max(1, this.track.offsetHeight - this.stage.offsetHeight);
  };

  Deck.prototype.request = function () {
    var self = this;
    if (this.ticking || !this.near) return;
    this.ticking = true;
    requestAnimationFrame(function () {
      self.ticking = false;
      self.apply();
    });
  };

  Deck.prototype.goTo = function (k) {
    var top =
      this.track.getBoundingClientRect().top + window.pageYOffset + ((k + 0.25) / this.N) * this.total;
    window.scrollTo({ top: top, behavior: reduceMQ.matches ? 'auto' : 'smooth' });
  };

  Deck.prototype.apply = function () {
    var cfg = this.cfg[this.dev],
      N = this.N,
      slides = this.slides;
    var rect = this.track.getBoundingClientRect();
    var p = clamp(-rect.top / this.total, 0, 1);
    var t = p * N,
      i = Math.min(N - 1, Math.floor(t)),
      local = p >= 1 ? 1 : t - i;
    var share = cfg.share,
      tp = i < N - 1 ? ease(clamp((local - (1 - share)) / share, 0, 1)) : 0;
    var mode = cfg.t;
    /* entry: while the section scrolls up into view, the first slide stays fixed to the screen,
       so the video is revealed by the rising edge instead of sliding in with the page */
    var T = this.cfg.ep !== false ? clamp(Math.round(rect.top), 0, this.stage.offsetHeight) : 0;
    var pin = T > 0 ? 'translate3d(0,' + -T + 'px,0)' : '';

    for (var k = 0; k < N; k++) {
      var s = slides[k];
      var enter = k === 0 ? 1 : i === k - 1 ? tp : i >= k ? 1 : 0;
      var exit = k === N - 1 ? 0 : i === k ? tp : i > k ? 1 : 0;
      var active = k < i ? 1 : k === i ? local : 0;
      var kb = cfg.kb ? 1.03 + active * 0.07 : 1;
      var vis = k === i || (k === i + 1 && enter > 0) || (enter > 0 && exit < 1);
      s.visible = vis;
      put(s.el, 'zIndex', String(k + 1));
      put(s.el, 'visibility', vis ? 'visible' : 'hidden');

      var clip = 'none',
        op = '1',
        tr = '',
        mt;
      if (mode === 'wipe') {
        clip = 'inset(' + ((1 - enter) * 100).toFixed(2) + '% 0 0 0)';
        mt = 'translate3d(0,' + (-exit * 6).toFixed(2) + '%,0) scale(' + kb.toFixed(4) + ')';
      } else if (mode === 'fade') {
        op = enter.toFixed(3);
        mt = 'scale(' + kb.toFixed(4) + ')';
      } else if (mode === 'zoom') {
        op = enter.toFixed(3);
        mt = 'scale(' + (kb * (1 + (1 - enter) * 0.22) * (1 + exit * 0.1)).toFixed(4) + ')';
      } else {
        /* slide */
        tr = 'translate3d(0,' + ((1 - enter) * 100).toFixed(2) + '%,0)';
        mt = 'translate3d(0,' + (-exit * 18).toFixed(2) + '%,0) scale(' + kb.toFixed(4) + ')';
      }
      var first = k === 0;
      put(s.el, 'clipPath', clip);
      put(s.el, 'opacity', op);
      put(s.el, 'transform', tr);
      put(s.media, 'transform', (first && pin ? pin + ' ' : '') + mt);
      if (first) {
        put(s.shade, 'transform', pin);
        put(s.wrap, 'transform', pin);
        put(s.cover, 'transform', pin);
      }

      var inn = ease(clamp((enter - 0.3) / 0.7, 0, 1));
      var out = clamp(exit / 0.55, 0, 1);
      for (var j = 0; j < s.kids.length; j++) {
        var lag = clamp(inn * 1.7 - j * 0.22, 0, 1);
        var o, y;
        if (cfg.cm === 'none') {
          o = inn > 0.5 && out < 0.5 ? 1 : 0;
          y = 0;
        } else if (cfg.cm === 'fade') {
          o = lag * (1 - out);
          y = 0;
        } else {
          o = lag * (1 - out);
          y = (1 - lag) * 34 - out * 26;
        }
        put(s.kids[j], 'opacity', o.toFixed(3));
        put(s.kids[j], 'transform', y ? 'translate3d(0,' + y.toFixed(1) + 'px,0)' : '');
      }
    }

    var cur = i < N - 1 && tp > 0.5 ? i + 1 : i;
    if (cur !== this.cur) {
      this.cur = cur;
      for (var r = 0; r < this.rail.length; r++)
        this.rail[r].setAttribute('aria-current', r === cur ? 'true' : 'false');
      if (this.count) this.count.textContent = pad(cur + 1) + ' / ' + pad(N);
    }
    if (this.bar) put(this.bar, 'transform', 'scaleX(' + p.toFixed(3) + ')');
    if (this.hint) put(this.hint, 'opacity', p > 0.04 ? '0' : '1');
    this.i = i;
    this.local = local;
    this.sync();
  };

  /* video policy: only the visible slide plays; the next one is fetched once the
     current one is a third of the way through; anything two slides away is released */
  Deck.prototype.videoOn = function () {
    return !reduceMQ.matches && !saver && this.cfg[this.dev].vm === 'play';
  };

  Deck.prototype.sync = function () {
    var slides = this.slides,
      i = this.i,
      on = this.videoOn(),
      live = this.inView && !document.hidden;
    for (var k = 0; k < slides.length; k++) {
      var s = slides[k],
        v = s.video;
      s.el.classList.toggle('is-live', live && s.visible);
      if (!v) continue;
      if (!on || Math.abs(k - i) > 1 || (!this.near && !this.inView)) {
        this.unload(s);
        continue;
      }
      var warm = k === i || (k === i + 1 && this.local > 0.33);
      if (live && s.visible) {
        this.load(s, 'auto');
        var pr = v.play();
        if (pr && pr.catch) pr.catch(noop);
      } else {
        if (warm) this.load(s, 'auto');
        v.pause();
      }
    }
  };

  Deck.prototype.load = function (s, preload) {
    var v = s.video,
      src =
        v.getAttribute(this.dev === 'm' ? 'data-src-m' : 'data-src-d') ||
        v.getAttribute('data-src-d') ||
        v.getAttribute('data-src-m');
    if (!src || v._src === src) return;
    v._src = src;
    v.preload = preload;
    v.src = src;
  };

  Deck.prototype.unload = function (s) {
    var v = s.video;
    if (!v || !v._src) return;
    v.pause();
    v.removeAttribute('src');
    v.load();
    v._src = null;
    s.el.classList.remove('is-playing');
  };

  Deck.prototype.unloadAll = function () {
    for (var k = 0; k < this.slides.length; k++) this.unload(this.slides[k]);
  };

  Deck.prototype.destroy = function () {
    window.removeEventListener('scroll', this.onScroll);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVis);
    if (this.mq.removeEventListener) this.mq.removeEventListener('change', this.onMQ);
    else this.mq.removeListener(this.onMQ);
    this.ro && this.ro.disconnect();
    this.ioNear && this.ioNear.disconnect();
    this.ioView && this.ioView.disconnect();
    this.unloadAll();
  };

  function scan(scope) {
    [].slice
      .call((scope || document).querySelectorAll('[data-ovs]:not([data-ovs-init])'))
      .forEach(function (root) {
        root._ovs = new Deck(root);
      });
  }

  document.addEventListener('shopify:section:load', function (e) {
    scan(e.target);
  });
  document.addEventListener('shopify:section:unload', function (e) {
    var root = e.target.querySelector('[data-ovs]');
    if (root && root._ovs) root._ovs.destroy();
  });
  document.addEventListener('shopify:block:select', function (e) {
    var el = e.target.closest('[data-ovs-slide]'),
      root = e.target.closest('[data-ovs]');
    if (!el || !root || !root._ovs) return;
    root._ovs.goTo(
      root._ovs.slides
        .map(function (s) {
          return s.el;
        })
        .indexOf(el),
    );
  });

  window.OnidaVideoSlides = { scan: scan };
  scan(document);
})();
