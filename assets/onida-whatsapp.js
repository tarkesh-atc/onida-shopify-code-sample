/* OnidaIbibo floating WhatsApp button: message with page link, drag to place, keeps clear of sticky bars. */
(function () {
  'use strict';
  var el = document.querySelector('[data-onida-wa]');
  if (!el || el.__onidaWa) return;
  el.__onidaWa = true;

  var cfg = {};
  try {
    cfg = JSON.parse(document.getElementById('OnidaWaConfig').textContent) || {};
  } catch (e) {}
  var design = !!(window.Shopify && window.Shopify.designMode);
  var mq = window.matchMedia('(max-width: 749px)');
  var KEY = 'onida-wa-pos:v1';
  var PAD = 8;
  var shift = 0;

  function dev() {
    return mq.matches ? 'm' : 'd';
  }
  function vw() {
    return document.documentElement.clientWidth || window.innerWidth;
  }
  function vh() {
    return window.innerHeight;
  }

  /* ---------- message ---------- */
  function currentSku() {
    var m = /[?&]variant=(\d+)/.exec(location.search);
    if (m && cfg.variants && cfg.variants[m[1]] != null) return cfg.variants[m[1]];
    return cfg.sku || '';
  }
  function message() {
    var url = location.href.split('#')[0];
    var t = String(cfg.isProduct && cfg.productMessage ? cfg.productMessage : cfg.message || '');
    var sku = currentSku();
    var vals = {
      page_title: cfg.pageTitle || document.title,
      page_url: url,
      product: cfg.product || cfg.pageTitle || document.title,
      sku: sku,
    };
    var hasUrl = /\{\s*page_url\s*\}/i.test(t);
    t = t.replace(/\{\s*(page_title|page_url|product|sku)\s*\}/gi, function (_, k) {
      return vals[k.toLowerCase()] || '';
    });
    if (!sku) t = t.replace(/\s*\(\s*(cat\.?\s*no\.?|sku)\s*:?\s*\)/gi, '');
    t = t
      .replace(/\r/g, '')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (!hasUrl && cfg.addUrl) t = (t ? t + '\n\n' : '') + url;
    return t;
  }
  function refreshHref() {
    var t = message();
    el.href = 'https://wa.me/' + cfg.number + (t ? '?text=' + encodeURIComponent(t) : '');
  }
  refreshHref();
  ['pointerenter', 'pointerdown', 'focus'].forEach(function (ev) {
    el.addEventListener(ev, refreshHref, { passive: true });
  });

  /* ---------- saved position ---------- */
  var store = {};
  var session = {};
  var persist = !!cfg.remember && !design;
  if (persist) {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s && s.h === cfg.posHash) store = s;
    } catch (e) {}
  }
  function saved() {
    return (persist ? store[dev()] : session[dev()]) || null;
  }
  function save(p) {
    if (persist) {
      store.h = cfg.posHash;
      store[dev()] = p;
      try {
        localStorage.setItem(KEY, JSON.stringify(store));
      } catch (e) {}
    } else {
      session[dev()] = p;
    }
  }
  function clampX(x, w) {
    return Math.min(Math.max(x, PAD), Math.max(PAD, vw() - w - PAD));
  }
  function clampY(y, h) {
    return Math.min(Math.max(y, PAD), Math.max(PAD, vh() - h - PAD));
  }
  function place(x, y) {
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.style.right = 'auto';
    el.style.bottom = 'auto';
    el.classList.add('is-placed');
  }
  function unplace() {
    ['left', 'top', 'right', 'bottom'].forEach(function (p) {
      el.style.removeProperty(p);
    });
    el.classList.remove('is-placed');
  }
  function applySaved() {
    var p = saved();
    if (!p) {
      unplace();
      return;
    }
    var w = el.offsetWidth,
      h = el.offsetHeight;
    place(clampX(p.rx * (vw() - w), w), clampY(p.ry * (vh() - h), h));
  }
  function edgeX() {
    var v = getComputedStyle(el).getPropertyValue(dev() === 'm' ? '--wa-x-m' : '--wa-x-d');
    var n = parseFloat(v);
    return isNaN(n) ? 16 : Math.max(n, PAD);
  }
  function setShift(v, force) {
    if (!force && Math.abs(v - shift) < 0.5) return;
    shift = v;
    el.style.setProperty('--wa-shift', v.toFixed(1) + 'px');
  }

  /* ---------- dragging ---------- */
  var drag = null;
  var suppressClick = false;
  if (cfg.drag) {
    el.setAttribute('draggable', 'false');
    el.addEventListener('dragstart', function (e) {
      e.preventDefault();
    });
    el.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      var r = el.getBoundingClientRect();
      var cx = r.left + r.width / 2,
        cy = r.top + r.height / 2;
      drag = {
        id: e.pointerId,
        sx: e.clientX,
        sy: e.clientY,
        x: cx - el.offsetWidth / 2,
        y: cy - el.offsetHeight / 2,
        moved: false,
      };
      try {
        el.setPointerCapture(e.pointerId);
      } catch (_) {}
    });
    el.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.sx,
        dy = e.clientY - drag.sy;
      if (!drag.moved) {
        if (Math.abs(dx) + Math.abs(dy) < 7) return;
        drag.moved = true;
        el.classList.add('is-dragging');
        setShift(0, true);
      }
      e.preventDefault();
      place(clampX(drag.x + dx, el.offsetWidth), clampY(drag.y + dy, el.offsetHeight));
    });
    var endDrag = function (e) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      var d = drag;
      drag = null;
      try {
        el.releasePointerCapture(d.id);
      } catch (_) {}
      if (!d.moved) return;
      suppressClick = true;
      setTimeout(function () {
        suppressClick = false;
      }, 400);
      el.classList.remove('is-dragging');
      var w = el.offsetWidth,
        h = el.offsetHeight;
      var x = parseFloat(el.style.left) || 0,
        y = parseFloat(el.style.top) || 0;
      if (cfg.snap) {
        var edge = edgeX();
        x = clampX(x + w / 2 < vw() / 2 ? edge : vw() - w - edge, w);
        el.classList.add('is-snapping');
        place(x, y);
        setTimeout(function () {
          el.classList.remove('is-snapping');
        }, 480);
      }
      save({ rx: x / Math.max(1, vw() - w), ry: y / Math.max(1, vh() - h) });
      kick(1200);
    };
    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', endDrag);
    el.addEventListener(
      'click',
      function (e) {
        if (suppressClick) {
          e.preventDefault();
          e.stopPropagation();
          suppressClick = false;
        }
      },
      true,
    );
  }

  /* ---------- smart positioning ---------- */
  var cands = [];
  var extra = String(cfg.selectors || '')
    .split(/[\n,]+/)
    .map(function (s) {
      return s.trim();
    })
    .filter(Boolean)
    .join(',');

  function scan() {
    if (!cfg.avoid) return;
    var list = [];
    var all = document.body.getElementsByTagName('*');
    for (var i = 0; i < all.length; i++) {
      var n = all[i];
      if (
        n === el ||
        n.ownerSVGElement ||
        n.tagName === 'SCRIPT' ||
        n.tagName === 'STYLE' ||
        n.tagName === 'LINK'
      )
        continue;
      var cs = getComputedStyle(n);
      if (cs.position === 'fixed' || cs.position === 'sticky') {
        if (el.contains(n) || n.contains(el)) continue;
        list.push({
          n: n,
          sticky: cs.position === 'sticky',
          top: parseFloat(cs.top),
          bottom: parseFloat(cs.bottom),
        });
      }
    }
    if (extra) {
      try {
        document.querySelectorAll(extra).forEach(function (n) {
          if (n === el || n.contains(el)) return;
          for (var j = 0; j < list.length; j++)
            if (list[j].n === n) {
              list[j].forced = true;
              return;
            }
          list.push({ n: n, forced: true });
        });
      } catch (e) {}
    }
    cands = list;
    kick();
  }
  var scanTimer = 0;
  function scheduleScan() {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(function () {
      if ('requestIdleCallback' in window) window.requestIdleCallback(scan, { timeout: 1500 });
      else scan();
    }, 900);
  }

  function blocks(c, r, H) {
    if (r.width < 2 || r.height < 2) return false;
    if (r.bottom <= 0 || r.top >= H) return false;
    if (!c.forced && r.height > H * 0.6) return false; /* drawers, overlays, side rails */
    if (c.sticky && !c.forced) {
      var stuck =
        (!isNaN(c.bottom) && r.bottom >= H - c.bottom - 1.5) ||
        (!isNaN(c.top) && Math.abs(r.top - c.top) < 1.5);
      if (!stuck) return false;
    }
    var cs = getComputedStyle(c.n);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return false;
    return true;
  }

  function compute() {
    if (!cfg.avoid) return;
    if (drag && drag.moved) return;
    var H = vh();
    var r = el.getBoundingClientRect();
    if (!r.width) return;
    var w = el.offsetWidth,
      h = el.offsetHeight;
    var cx = r.left + r.width / 2;
    var left = cx - w / 2,
      right = cx + w / 2;
    var base = r.top + r.height / 2 - h / 2 - shift;
    var safe = cfg.safe || 0;
    var rects = [];
    for (var i = 0; i < cands.length; i++) {
      var c = cands[i];
      if (!c.n.isConnected) continue;
      var cr = c.n.getBoundingClientRect();
      if (cr.right <= left - 2 || cr.left >= right + 2) continue;
      if (blocks(c, cr, H)) rects.push(cr);
    }
    var top = base;
    for (var k = 0; k < 5; k++) {
      var moved = false;
      for (var j = 0; j < rects.length; j++) {
        var o = rects[j];
        if (o.top >= top + h + safe || o.bottom <= top - safe) continue;
        if ((o.top + o.bottom) / 2 >= base + h / 2) top = o.top - safe - h;
        else top = o.bottom + safe;
        moved = true;
      }
      if (!moved) break;
    }
    top = Math.min(Math.max(top, PAD), Math.max(PAD, H - h - PAD));
    setShift(top - base);
  }

  var until = 0,
    raf = 0;
  function tick() {
    raf = 0;
    compute();
    if (performance.now() < until) raf = requestAnimationFrame(tick);
  }
  function kick(ms) {
    until = Math.max(until, performance.now() + (ms || 900));
    if (!raf) raf = requestAnimationFrame(tick);
  }

  window.addEventListener(
    'scroll',
    function () {
      kick();
    },
    { passive: true },
  );
  window.addEventListener('resize', function () {
    applySaved();
    kick();
  });
  if (mq.addEventListener)
    mq.addEventListener('change', function () {
      applySaved();
      kick();
    });
  ['transitionstart', 'transitionend', 'animationstart', 'animationend'].forEach(function (ev) {
    document.addEventListener(
      ev,
      function (e) {
        if (e.target !== el) kick(1100);
      },
      true,
    );
  });
  if (cfg.avoid && 'MutationObserver' in window) {
    new MutationObserver(function (muts) {
      var added = false,
        other = false;
      for (var i = 0; i < muts.length; i++) {
        if (muts[i].target === el) continue;
        other = true;
        if (muts[i].addedNodes && muts[i].addedNodes.length) added = true;
      }
      if (other) kick();
      if (added) scheduleScan();
    }).observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'hidden', 'aria-hidden', 'open'],
    });
  }
  setInterval(function () {
    if (!document.hidden && !raf) compute();
  }, 1500);
  window.addEventListener('load', scheduleScan);

  /* ---------- start ---------- */
  applySaved();
  scan();
  setTimeout(
    function () {
      el.classList.add('is-ready');
      kick(1200);
    },
    design ? 0 : Math.max(0, (cfg.delay || 0) * 1000),
  );
})();
