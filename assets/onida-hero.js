(function () {
  if (customElements.get('onida-hero')) return;
  var mod = function (a, n) {
    return ((a % n) + n) % n;
  };
  var wrapN = function (v, n) {
    v = mod(v, n);
    return v > n / 2 ? v - n : v;
  };
  var clamp = function (v, a, b) {
    return Math.max(a, Math.min(b, v));
  };
  var GLOW = [
    [-120, 120, 180, 330],
    [150, 40, -140, 300],
    [-60, 260, 200, 120],
    [170, 200, -150, 40],
    [-140, 20, 120, 280],
    [60, 300, -160, 160],
  ];
  var EASE = 'cubic-bezier(.22,1.25,.36,1)';
  class OnidaHero extends HTMLElement {
    connectedCallback() {
      if (this._init) return;
      this._init = true;
      var self = this,
        d = this.dataset;
      var n = (this.n = +d.count || 0);
      if (!n) return;
      this.slot = +d.slot || 60;
      this.interval = (+d.interval || 5.2) * 1000;
      this.auto =
        d.autorotate === 'true' &&
        !(window.Shopify && Shopify.designMode) &&
        !matchMedia('(prefers-reduced-motion:reduce)').matches;
      if (d.glowWarm) this.style.setProperty('--gw', d.glowWarm);
      if (d.glowCool) this.style.setProperty('--gc', d.glowCool);
      var qa = function (s) {
        return [].slice.call(self.querySelectorAll(s));
      };
      var q = function (s) {
        return self.querySelector(s);
      };
      this.q = q;
      this.qa = qa;
      this.dbg = qa('.oh-d__bg');
      this.dslides = qa('.oh-d__slide');
      this.dcards = qa('.oh-d__card');
      this.mbg = qa('.oh-m__bg');
      this.meyes = qa('.oh-m__eyebrows span');
      this.mtitles = qa('.oh-m__title');
      this.mctas = qa('.oh-m__ctalabels span');
      this.mpv = qa('.oh-m__pv');
      this.labels = qa('.oh-m__label');
      this.wheel = q('[data-wheel]');
      this.rotor = q('[data-rotor]');
      this.numEl = q('[data-num]');
      this.cta = q('[data-cta]');
      this.imglink = q('[data-imglink]');
      this.card = q('.oh-m__card');
      this.fill = q('.oh-m__fill');
      this.live = q('[data-live]');
      this.row = q('[data-row]');
      this.par = q('[data-par]');
      this.ga = q('[data-orb-a]');
      this.gb = q('[data-orb-b]');
      this.active = 0;
      this.pos = 0;
      this.visible = true;
      this.hover = false;
      this.down = false;
      this.mq = matchMedia('(min-width:990px)');
      this.buildTicks();
      this.bind();
      this.fitTitles();
      this.go(0, { silent: true });
      this.preloadAll();
      new IntersectionObserver(function (e) {
        self.visible = e[0].isIntersecting;
        self.schedule();
      }).observe(this);
      document.addEventListener('visibilitychange', function () {
        self.schedule();
      });
      var onmq = function () {
        self.preloadAll();
        self.fitTitles();
        self.schedule();
      };
      if (this.mq.addEventListener) this.mq.addEventListener('change', onmq);
      else this.mq.addListener(onmq);
      window.addEventListener('resize', function () {
        self.fitTitles();
        self.fades();
      });
      window.addEventListener('load', function () {
        self.fitTitles();
        self.fades();
      });
      if (document.fonts && document.fonts.ready)
        document.fonts.ready.then(function () {
          self.fitTitles();
        });
      this.addEventListener('shopify:block:select', function (e) {
        var i = +(e.target && e.target.dataset.i);
        if (!isNaN(i)) {
          self.auto = false;
          self.go(i, { user: 1 });
        }
      });
    }
    disconnectedCallback() {
      clearTimeout(this.timer);
    }
    buildTicks() {
      if (!this.rotor) return;
      var h = '';
      for (var i = 0; i < 72; i++) {
        var c =
          'oh-m__tick' +
          (i % 6 === 0 ? ' oh-m__tick--major' : '') +
          (i % 12 === 6 ? ' oh-m__tick--edge' : '');
        h += '<span class="' + c + '" style="transform:rotate(' + i * 5 + 'deg)"></span>';
      }
      this.rotor.innerHTML = h;
    }
    fitTitles() {
      var box = this.q('.oh-m__titles');
      if (!box || !box.clientWidth) return;
      var av = box.clientWidth;
      this.mtitles.forEach(function (t) {
        t.style.fontSize = '';
        var w = t.scrollWidth;
        if (w > av) {
          var f = Math.floor(((36 * av) / w) * 10) / 10;
          t.style.fontSize = f + 'px';
        }
      });
    }
    loadAt(k) {
      var desk = this.mq.matches;
      var el = (desk ? this.dbg : this.mbg)[mod(k, this.n)];
      if (!el) return;
      [].forEach.call(el.querySelectorAll('img[data-src]'), function (im) {
        if (im.dataset.srcset) im.srcset = im.dataset.srcset;
        im.src = im.dataset.src;
        im.removeAttribute('data-src');
        im.removeAttribute('data-srcset');
      });
    }
    preloadAll() {
      var self = this,
        n = this.n;
      var run = function () {
        for (var k = 0; k < n; k++) self.loadAt(k);
      };
      if (document.readyState === 'complete') setTimeout(run, 300);
      else
        window.addEventListener(
          'load',
          function () {
            setTimeout(run, 300);
          },
          { once: true },
        );
    }
    fades() {
      var r = this.row;
      if (!r) return;
      r.style.setProperty('--fl', r.scrollLeft > 2 ? '0' : '1');
      r.style.setProperty('--fr', r.scrollLeft < r.scrollWidth - r.clientWidth - 2 ? '0' : '1');
    }
    bind() {
      var self = this,
        n = this.n;
      var hov = matchMedia('(hover:hover) and (pointer:fine)').matches;
      var rowSup = false;
      this.dcards.forEach(function (c, i) {
        if (hov)
          c.addEventListener('mouseenter', function () {
            if (self.active !== i) self.go(i, { user: 1, hover: 1 });
          });
        c.addEventListener('click', function (e) {
          if (rowSup) {
            e.preventDefault();
            return;
          }
          if (self.active !== i) {
            e.preventDefault();
            self.go(i, { user: 1 });
          }
        });
        c.addEventListener('dragstart', function (e) {
          e.preventDefault();
        });
      });
      var pv = this.q('[data-prev-btn]'),
        nx = this.q('[data-next-btn]');
      if (pv)
        pv.addEventListener('click', function () {
          self.go(self.active - 1, { user: 1 });
        });
      if (nx)
        nx.addEventListener('click', function () {
          self.go(self.active + 1, { user: 1 });
        });
      if (this.row) {
        var r = this.row;
        r.addEventListener(
          'scroll',
          function () {
            self.fades();
          },
          { passive: true },
        );
        r.addEventListener('pointerenter', function () {
          self.hover = true;
          clearTimeout(self.timer);
        });
        r.addEventListener('pointerleave', function () {
          self.hover = false;
          self.schedule();
        });
        r.addEventListener('keydown', function (e) {
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            self.go(self.active + 1, { user: 1 });
            self.dcards[self.active].focus();
          }
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            self.go(self.active - 1, { user: 1 });
            self.dcards[self.active].focus();
          }
        });
        var rd = null;
        r.addEventListener('pointerdown', function (e) {
          if (e.pointerType !== 'mouse' || e.button !== 0) return;
          rd = { x: e.clientX, s: r.scrollLeft, m: false };
        });
        window.addEventListener('pointermove', function (e) {
          if (!rd) return;
          var dx = e.clientX - rd.x;
          if (!rd.m && Math.abs(dx) > 6) {
            rd.m = true;
            self.hover = true;
            clearTimeout(self.timer);
          }
          if (rd.m) r.scrollLeft = rd.s - dx;
        });
        window.addEventListener('pointerup', function () {
          if (rd && rd.m) {
            rowSup = true;
            setTimeout(function () {
              rowSup = false;
            }, 0);
          }
          rd = null;
        });
        this.fades();
      }
      if (this.par) {
        var dsk = this.q('.oh-d');
        window.addEventListener(
          'scroll',
          function () {
            if (!self.visible || !self.mq.matches) return;
            var rc = dsk.getBoundingClientRect();
            self.par.style.transform = 'translate3d(0,' + (-rc.top * 0.2).toFixed(1) + 'px,0)';
          },
          { passive: true },
        );
      }
      var w = this.wheel,
        dr = null,
        sup = false;
      var ang = function (e) {
        var b = w.getBoundingClientRect();
        return (
          (Math.atan2(e.clientY - (b.top + b.height / 2), e.clientX - (b.left + b.width / 2)) * 180) / Math.PI
        );
      };
      w.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        self.down = true;
        clearTimeout(self.timer);
        dr = {
          id: e.pointerId,
          last: ang(e),
          sum: 0,
          moved: false,
          v: 0,
          t: performance.now(),
          base: self.pos,
        };
      });
      w.addEventListener('pointermove', function (e) {
        if (!dr || e.pointerId !== dr.id) return;
        var a = ang(e),
          step = ((a - dr.last + 540) % 360) - 180;
        dr.last = a;
        dr.sum += step;
        var now = performance.now(),
          dt = Math.max(1, now - dr.t);
        dr.t = now;
        dr.v = dr.v * 0.6 + (step / dt) * 0.4;
        if (!dr.moved) {
          if (Math.abs(dr.sum) <= 4) return;
          dr.moved = true;
          try {
            w.setPointerCapture(e.pointerId);
          } catch (x) {}
          w.classList.add('is-drag');
        }
        self.pos = dr.base - dr.sum / self.slot;
        self.renderWheel();
      });
      var end = function (e) {
        if (!dr || e.pointerId !== dr.id) return;
        var m = dr.moved,
          sum = dr.sum,
          v = dr.v,
          base = dr.base;
        dr = null;
        self.down = false;
        if (!m) {
          self.schedule();
          return;
        }
        sup = true;
        setTimeout(function () {
          sup = false;
        }, 0);
        var steps = -Math.round((sum + v * 160) / self.slot);
        var dur = steps === 0 ? '.5s' : '.9s';
        w.classList.remove('is-drag');
        self.rotor.style.transition = 'transform ' + dur + ' ' + EASE;
        self.labels.forEach(function (l) {
          l.style.transition = 'transform ' + dur + ' ' + EASE + ',opacity 1s ease';
        });
        self.go(base + steps, { user: 1, abs: 1 });
        setTimeout(function () {
          self.rotor.style.transition = '';
          self.labels.forEach(function (l) {
            l.style.transition = '';
          });
        }, 950);
      };
      w.addEventListener('pointerup', end);
      w.addEventListener('pointercancel', end);
      this.labels.forEach(function (l, i) {
        l.addEventListener('click', function (e) {
          if (sup) {
            e.preventDefault();
            return;
          }
          if (self.active !== i) {
            e.preventDefault();
            self.go(i, { user: 1 });
          }
        });
        l.addEventListener('dragstart', function (e) {
          e.preventDefault();
        });
      });
      if (this.imglink)
        this.imglink.addEventListener('click', function (e) {
          if (sup) e.preventDefault();
        });
      var m = this.q('.oh-m'),
        sw = null;
      m.addEventListener('pointerdown', function (e) {
        if (w.contains(e.target) || e.target.closest('a')) return;
        self.down = true;
        clearTimeout(self.timer);
        sw = { x: e.clientX, y: e.clientY };
      });
      var swEnd = function (e) {
        if (!sw) return;
        var dx = e.clientX - sw.x,
          dy = e.clientY - sw.y;
        sw = null;
        self.down = false;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy))
          self.go(self.active + (dx < 0 ? 1 : -1), { user: 1 });
        else self.schedule();
      };
      m.addEventListener('pointerup', swEnd);
      m.addEventListener('pointercancel', function () {
        sw = null;
        self.down = false;
        self.schedule();
      });
    }
    go(i, o) {
      o = o || {};
      var n = this.n;
      var prev = this.active,
        next = mod(i, n);
      if (o.abs) {
        this.pos = i;
      } else {
        this.pos = this.pos + wrapN(next - this.pos, n);
      }
      this.active = next;
      this.loadAt(next);
      this.loadAt(next + 1);
      var changed = prev !== next || o.silent;
      if (changed) {
        var set = function (arr, usePrev) {
          arr.forEach(function (el, k) {
            if (k === next) el.setAttribute('data-active', '');
            else el.removeAttribute('data-active');
            if (usePrev && k === prev && prev !== next) el.setAttribute('data-prev', '');
            else el.removeAttribute('data-prev');
          });
        };
        set(this.dbg);
        set(this.dslides);
        set(this.dcards);
        set(this.mbg, true);
        set(this.meyes);
        set(this.mtitles, true);
        set(this.mctas);
        set(this.mpv);
        var self = this;
        clearTimeout(this._pt);
        this._pt = setTimeout(function () {
          self.mbg.concat(self.mtitles).forEach(function (el) {
            el.removeAttribute('data-prev');
          });
        }, 1700);
        var g = GLOW[next % 6];
        if (this.ga) {
          this.ga.style.setProperty('--x', g[0] + 'px');
          this.ga.style.setProperty('--y', g[1] + 'px');
        }
        if (this.gb) {
          this.gb.style.setProperty('--x', g[2] + 'px');
          this.gb.style.setProperty('--y', g[3] + 'px');
        }
      }
      this.dcards.forEach(function (c, k) {
        c.setAttribute('aria-selected', k === next ? 'true' : 'false');
      });
      this.labels.forEach(function (c, k) {
        c.setAttribute('aria-selected', k === next ? 'true' : 'false');
      });
      var L = this.mbg[next];
      if (this.numEl) this.numEl.textContent = String(next + 1).padStart(2, '0');
      if (L) {
        var url = L.dataset.url || '#';
        if (this.cta) this.cta.href = url;
        if (this.imglink) this.imglink.href = url;
        if (this.card) this.card.setAttribute('data-contrast', L.dataset.contrast || 'dark');
        if (this.live && !o.silent) this.live.textContent = L.dataset.name || '';
      }
      this.renderWheel();
      if (this.row && !o.hover && this.mq.matches && this.row.scrollWidth > this.row.clientWidth + 2) {
        var c = this.dcards[next],
          r = this.row;
        var left = c.offsetLeft - (r.clientWidth - c.offsetWidth) / 2;
        r.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
      }
      this.restartProgress();
      this.schedule();
    }
    restartProgress() {
      var run = function (el) {
        if (!el) return;
        el.classList.remove('is-running');
        void el.offsetWidth;
      };
      this.dcards.forEach(function (c) {
        run(c.querySelector('.oh-d__prog'));
      });
      run(this.fill);
      if (!this.auto) return;
      if (this.fill) this.fill.classList.add('is-running');
      var p = this.dcards[this.active] && this.dcards[this.active].querySelector('.oh-d__prog');
      if (p) p.classList.add('is-running');
    }
    renderWheel() {
      var n = this.n,
        slot = this.slot,
        pos = this.pos;
      for (var i = 0; i < this.labels.length; i++) {
        var d = wrapN(i - pos, n),
          ad = Math.abs(d),
          c = clamp(d, -2, 2);
        var op = ad <= 1 ? 1 - 0.5 * ad : ad < 2 ? 0.5 * (2 - ad) : 0;
        var l = this.labels[i];
        l.style.transform =
          'translate(-50%,-50%) rotate(' +
          (c * slot).toFixed(2) +
          'deg) translateY(calc(-1 * var(--label-r,158px)))';
        l.style.opacity = op.toFixed(3);
        l.style.pointerEvents = ad <= 1 ? 'auto' : 'none';
        if (ad < 0.5) l.setAttribute('data-active', '');
        else l.removeAttribute('data-active');
      }
      if (this.rotor) this.rotor.style.transform = 'rotate(' + (-pos * slot).toFixed(2) + 'deg)';
    }
    schedule() {
      clearTimeout(this.timer);
      if (!this.auto || this.down || this.hover || !this.visible || document.hidden) return;
      var self = this;
      this.timer = setTimeout(function () {
        self.go(self.active + 1);
      }, this.interval);
    }
  }
  customElements.define('onida-hero', OnidaHero);
})();
