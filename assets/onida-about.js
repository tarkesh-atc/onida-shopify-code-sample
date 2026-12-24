/* OnidaIbibo About page motion. Kept deliberately small:
   one soft entrance per element, a one-time count for the hero facts,
   the timeline filling as you scroll through the years, and the mission line reading itself. */
(function () {
  'use strict';
  if (window.OnidaAbout) {
    window.OnidaAbout.scan(document);
    return;
  }
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  var root = document.documentElement;
  var io = null;
  var frame = 0;
  var lines = [];
  var words = [];

  function on() {
    return !reduced.matches && root.classList.contains('oa-motion');
  }
  function clamp(v) {
    return Math.max(0, Math.min(1, v));
  }
  function alive(list) {
    return list.filter(function (n, i) {
      return list.indexOf(n) === i && root.contains(n);
    });
  }

  function countUp(node) {
    if (node.dataset.oaDone) return;
    node.dataset.oaDone = '1';
    var m = node.textContent.trim().match(/^([^\d]*)([\d,]+)(.*)$/);
    if (!m || !on()) return;
    var target = parseInt(m[2].replace(/,/g, ''), 10);
    var commas = m[2].indexOf(',') > -1;
    var t0 = null;
    function fmt(v) {
      return m[1] + (commas ? v.toLocaleString('en-IN') : String(v)) + m[3];
    }
    function step(t) {
      if (t0 === null) t0 = t;
      var p = clamp((t - t0) / 1200);
      node.textContent = fmt(Math.round(target * (1 - Math.pow(1 - p, 4))));
      if (p < 1) requestAnimationFrame(step);
    }
    node.textContent = fmt(0);
    requestAnimationFrame(step);
  }

  function show(node) {
    node.classList.add('is-in');
    if (io) io.unobserve(node);
    if (node.hasAttribute('data-oa-count')) countUp(node);
  }

  function update() {
    frame = 0;
    var vh = window.innerHeight || 1;
    var motion = on();
    lines = alive(lines);
    lines.forEach(function (n) {
      var r = n.getBoundingClientRect();
      var p = motion ? clamp((vh * 0.6 - r.top) / Math.max(1, r.height)) : 1;
      n.style.setProperty('--p', p.toFixed(4));
      var items = n.children;
      Array.prototype.forEach.call(items, function (li) {
        var lr = li.getBoundingClientRect();
        li.classList.toggle('is-on', !motion || lr.top < vh * 0.6);
      });
    });
    words = alive(words);
    words.forEach(function (n) {
      var r = n.getBoundingClientRect();
      var p = motion ? clamp((vh * 0.85 - r.top) / (vh * 0.55)) : 1;
      n.style.setProperty('--p', p.toFixed(4));
    });
  }
  function request() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  function scan(scope) {
    scope = scope || document;
    Array.prototype.forEach.call(scope.querySelectorAll('[data-oa-stagger]'), function (parent) {
      Array.prototype.forEach.call(parent.children, function (child, i) {
        child.setAttribute('data-oa-in', '');
        child.style.setProperty('--d', (Math.min(i, 5) * 0.07).toFixed(2) + 's');
      });
    });
    Array.prototype.forEach.call(
      scope.querySelectorAll('[data-oa-in]:not(.is-in), [data-oa-count]'),
      function (n) {
        if (!on() || !io) {
          n.classList.add('is-in');
          return;
        }
        io.observe(n);
      },
    );
    lines = lines.concat(Array.prototype.slice.call(scope.querySelectorAll('[data-oa-line]')));
    words = words.concat(Array.prototype.slice.call(scope.querySelectorAll('[data-oa-words]')));
    request();
  }

  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (e) {
          if (e.isIntersecting) show(e.target);
        });
      },
      { rootMargin: '0px 0px -10% 0px', threshold: 0.15 },
    );
  }
  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', request, { passive: true });
  if (reduced.addEventListener)
    reduced.addEventListener('change', function () {
      if (reduced.matches) root.classList.remove('oa-motion');
      Array.prototype.forEach.call(document.querySelectorAll('[data-oa-in]'), function (n) {
        n.classList.add('is-in');
      });
      request();
    });
  document.addEventListener('shopify:section:load', function (e) {
    scan(e.target);
  });
  window.OnidaAbout = { scan: scan, update: request };
  scan(document);
})();

/* Journey chart: plays once through the years when it comes into view; visitors can pick any year. */
(function () {
  'use strict';
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  function fmt(n) {
    return Number(n).toLocaleString('en-IN');
  }
  function init(root) {
    if (root.dataset.jyReady) return;
    root.dataset.jyReady = '1';
    var section = root.closest('section') || root;
    var bars = Array.prototype.slice.call(root.querySelectorAll('[data-jy-step]'));
    var btns = Array.prototype.slice.call(root.querySelectorAll('[data-jy-go]'));
    var caps = Array.prototype.slice.call(section.querySelectorAll('[data-since]'));
    var countEl = section.querySelector('[data-jy="count"]');
    var replay = section.querySelector('[data-jy-replay]');
    var read = root.querySelector('[data-jy-read]');
    function q(k) {
      return root.querySelector('[data-jy="' + k + '"]');
    }
    if (!bars.length) return;
    var unit = root.dataset.unit || '';
    var max =
      Math.max.apply(
        null,
        bars.map(function (b) {
          return Number(b.dataset.area) || 0;
        }),
      ) || 1;
    bars.forEach(function (b) {
      var a = Number(b.dataset.area) || 0;
      b.style.setProperty('--h', Math.max(0.03, Math.sqrt(a / max)).toFixed(4));
      b.querySelector('.oa-jy__val').textContent =
        fmt(a) + (b.dataset.plus === 'true' ? '+' : '') + (unit ? ' ' + unit : '');
    });
    var cur = bars.length - 1,
      timer = null,
      raf = 0,
      shown = Number(bars[cur].dataset.area) || 0;
    function setArea(to, plus, animate) {
      var el = q('area');
      cancelAnimationFrame(raf);
      if (!animate) {
        el.textContent = fmt(to) + (plus ? '+' : '');
        shown = to;
        return;
      }
      var from = shown,
        t0 = null;
      function step(t) {
        if (t0 === null) t0 = t;
        var k = Math.min((t - t0) / 900, 1),
          e = 1 - Math.pow(1 - k, 3);
        shown = Math.round(from + (to - from) * e);
        el.textContent = fmt(shown) + (k === 1 && plus ? '+' : '');
        if (k < 1) raf = requestAnimationFrame(step);
      }
      raf = requestAnimationFrame(step);
    }
    function show(i, animate) {
      var b = bars[i];
      bars.forEach(function (x, j) {
        x.classList.toggle('is-on', j <= i);
        x.classList.toggle('is-act', j === i);
      });
      btns.forEach(function (x, j) {
        x.setAttribute('aria-pressed', j === i ? 'true' : 'false');
      });
      q('year').textContent = b.dataset.year;
      q('title').textContent = b.dataset.title;
      q('desc').textContent = b.dataset.desc;
      var p = q('people');
      p.hidden = !b.dataset.people;
      p.textContent = b.dataset.people ? b.dataset.people + ' ' + (root.dataset.peopleLabel || '') : '';
      setArea(Number(b.dataset.area) || 0, b.dataset.plus === 'true', animate);
      var year = parseInt(b.dataset.year, 10),
        n = 0;
      caps.forEach(function (c) {
        var y = parseInt(c.dataset.since, 10),
          on = !(y > year);
        c.classList.toggle('is-on', on);
        c.classList.toggle('is-new', on && y === year && animate);
        if (on) n++;
      });
      if (countEl) countEl.textContent = n;
      cur = i;
      if (animate) follow();
    }
    var list = section.querySelector('.oa-caps__list');
    var stripPaused = false,
      pauseTimer = null,
      inView = false;
    function scrollable() {
      return list && list.scrollWidth > list.clientWidth + 4;
    }
    function stripTo(left) {
      if (list) list.scrollTo({ left: Math.max(0, left), behavior: reduced.matches ? 'auto' : 'smooth' });
    }
    function follow() {
      if (!scrollable() || stripPaused) return;
      var on = caps.filter(function (c) {
        return c.classList.contains('is-on');
      });
      var tile = on[on.length - 1];
      if (tile) stripTo(tile.offsetLeft - parseFloat(getComputedStyle(list).paddingLeft || 0));
    }
    function pauseStrip() {
      stripPaused = true;
      clearTimeout(pauseTimer);
      pauseTimer = setTimeout(function () {
        stripPaused = false;
      }, 6000);
    }
    if (list)
      ['pointerdown', 'touchstart', 'wheel'].forEach(function (ev) {
        list.addEventListener(ev, pauseStrip, { passive: true });
      });
    function startIdle() {
      if (!list || reduced.matches || !document.documentElement.classList.contains('oa-motion')) return;
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(
          function (entries) {
            inView = entries[0].isIntersecting;
          },
          { threshold: 0.5 },
        ).observe(section);
      }
      setInterval(function () {
        if (!inView || stripPaused || timer || document.hidden || !scrollable() || !caps.length) return;
        var step = caps[0].offsetWidth + 8;
        var next = list.scrollLeft + step;
        if (list.scrollLeft >= list.scrollWidth - list.clientWidth - 2) next = 0;
        stripTo(next);
      }, 2600);
    }
    function stop() {
      clearInterval(timer);
      timer = null;
    }
    function play() {
      stop();
      shown = 0;
      bars.forEach(function (x) {
        x.classList.remove('is-on', 'is-act');
      });
      var i = 0;
      requestAnimationFrame(function () {
        show(0, true);
      });
      timer = setInterval(function () {
        i++;
        if (i >= bars.length) {
          stop();
          caps.forEach(function (c) {
            c.classList.remove('is-new');
          });
          return;
        }
        show(i, true);
      }, 1600);
    }
    btns.forEach(function (btn, i) {
      btn.addEventListener('click', function () {
        stop();
        if (read) read.setAttribute('aria-live', 'polite');
        show(i, !reduced.matches);
      });
    });
    show(cur, false);
    var motion = !reduced.matches && document.documentElement.classList.contains('oa-motion');
    if (!motion) return;
    if (replay) {
      replay.hidden = false;
      replay.addEventListener('click', play);
    }
    startIdle();
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(
        function (entries) {
          if (entries[0].isIntersecting) {
            io.disconnect();
            play();
          }
        },
        { threshold: 0.35 },
      );
      io.observe(root);
    }
  }
  function scan(scope) {
    Array.prototype.forEach.call((scope || document).querySelectorAll('[data-oa-journey]'), init);
  }
  scan(document);
  document.addEventListener('shopify:section:load', function (e) {
    scan(e.target);
  });
})();

/* About bento: vertical tile video. Muted loop that plays only while it is on screen (nothing downloads until then)
   and pauses when scrolled away or the tab is hidden. The sound button turns the sound on and off.
   With reduced motion it does not start on its own; the sound button starts it. */
(function () {
  var boxes = document.querySelectorAll('[data-oa-video]');
  if (!boxes.length) return;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  boxes.forEach(function (box) {
    var v = box.querySelector('video');
    var btn = box.querySelector('[data-oa-sound]');
    if (!v || box.dataset.ready) return;
    box.dataset.ready = '1';
    v.muted = true;
    v.defaultMuted = true;
    var visible = false;
    var play = function () {
      var p = v.play();
      if (p && p.catch) p.catch(function () {});
    };
    var sync = function () {
      var may = visible && !document.hidden && !(reduced.matches && v.muted);
      if (may) play();
      else if (!v.paused) v.pause();
    };
    if (btn)
      btn.addEventListener('click', function () {
        var turnOn = v.muted;
        v.muted = !turnOn;
        btn.setAttribute('aria-pressed', String(turnOn));
        btn.setAttribute('aria-label', turnOn ? 'Mute video' : 'Unmute video');
        box.classList.toggle('is-sound', turnOn);
        if (turnOn) {
          visible = true;
          play();
        } else {
          sync();
        }
      });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(
        function (entries) {
          visible = entries[0].isIntersecting;
          sync();
        },
        { rootMargin: '150px 0px' },
      ).observe(box);
    } else {
      visible = true;
      sync();
    }
    document.addEventListener('visibilitychange', sync);
  });
})();
