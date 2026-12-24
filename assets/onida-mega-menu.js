/* OnidaIbibo mega menu. Menu data, images and finishes all come from Shopify at run time. */
(() => {
  const root = document.querySelector('[data-mega]');
  if (!root) return;
  const header = root.closest('.site-header');
  const scrim = document.querySelector('[data-mega-scrim]');
  const desktopMQ = window.matchMedia('(min-width: 1024px)');
  const triggers = [...document.querySelectorAll('[data-mega-trigger]')];
  const $ = (s, r = root) => r.querySelector(s);
  const $$ = (s, r = root) => [...r.querySelectorAll(s)];
  const s = { open: false, mode: 'cat', cat: 0, stage: 'pick', fin: null };
  let loaded = false,
    loading = null,
    hoverT = 0,
    subT = 0,
    nudgeT = 0;
  const finCache = {};
  const STATE_KEY = 'onida-mega-state';

  const KEY = 'onida-mega:v9:' + (root.dataset.src || '');
  const apply = (html) => {
    const d = new DOMParser().parseFromString(html, 'text/html');
    const dt = d.querySelector('[data-mega-desktop]');
    const mb = d.querySelector('[data-mega-mobile-content]');
    if (!dt || !dt.querySelector('.omega__row')) return false;
    root.replaceChildren(...dt.childNodes);
    const host = document.querySelector('[data-mega-mobile-host]');
    if (mb && host) host.replaceChildren(...mb.childNodes);
    loaded = true;
    setMode('cat');
    showCat(0, false);
    markHere();
    return true;
  };
  const load = () => {
    if (loaded) return Promise.resolve();
    if (loading) return loading;
    let cached = null;
    try {
      cached = sessionStorage.getItem(KEY);
    } catch (e) {}
    if (cached && apply(cached)) {
      loading = Promise.resolve();
      fetch(root.dataset.src, { credentials: 'same-origin' })
        .then((r) => r.text())
        .then((h) => {
          if (h.indexOf('omega__row') > -1) {
            try {
              sessionStorage.setItem(KEY, h);
            } catch (e) {}
          }
        })
        .catch(() => {});
      return loading;
    }
    loading = fetch(root.dataset.src, { credentials: 'same-origin' })
      .then((r) => r.text())
      .then((html) => {
        if (apply(html)) {
          try {
            sessionStorage.setItem(KEY, html);
          } catch (e) {}
        }
      })
      .catch(() => {
        loading = null;
      });
    return loading;
  };
  const warm = () => {
    if (!loaded && !loading) load();
  };
  if ('requestIdleCallback' in window) requestIdleCallback(warm, { timeout: 2500 });
  else setTimeout(warm, 1800);

  /* ---------- sub-collection hover hero: main image + two product previews ---------- */
  const subImgCache = {};
  const subImgUrls = (base) => {
    if (!subImgCache[base]) {
      const u = base + (base.includes('?') ? '&' : '?') + 'section_id=onida-mega-subimg';
      subImgCache[base] = fetch(u, { credentials: 'same-origin' })
        .then((r) => r.text())
        .then((h) => {
          const d = new DOMParser().parseFromString(h, 'text/html');
          const el = d.querySelector('[data-url]');
          return el
            ? [
                el.getAttribute('data-url'),
                el.getAttribute('data-url2'),
                el.getAttribute('data-url3'),
              ].filter(Boolean)
            : [];
        })
        .catch(() => []);
    }
    return subImgCache[base];
  };
  /* builds the (hidden) 3-image collage for a sub-collection once; images start loading straight away */
  const ensureSub = (sub) => {
    const panel = sub.closest('.omega__panel');
    if (!panel) return Promise.resolve(null);
    const hero = panel.querySelector('[data-hero]');
    const i = sub.dataset.sub;
    const have = hero.querySelector('[data-subimg="' + i + '"]');
    if (have) return Promise.resolve(have);
    return subImgUrls((sub.dataset.base || sub.getAttribute('href')).split('?')[0]).then((urls) => {
      const again = hero.querySelector('[data-subimg="' + i + '"]');
      if (again) return again;
      if (!urls.length) return null;
      const d = document.createElement('div');
      d.className = 'omega__subimg omega__tri';
      d.dataset.subimg = i;
      d.hidden = true;
      urls.forEach((u) => {
        const c = document.createElement('div');
        const im = new Image();
        im.alt = '';
        im.decoding = 'async';
        im.src = u;
        c.appendChild(im);
        d.appendChild(c);
      });
      const sp = document.createElement('div');
      sp.className = 'omega__trilabel';
      sp.textContent = sub.textContent.trim();
      d.appendChild(sp);
      hero.appendChild(d);
      return d;
    });
  };
  const showSubImg = (sub) => {
    const panel = sub.closest('.omega__panel');
    if (!panel) return;
    const hero = panel.querySelector('[data-hero]');
    const i = sub.dataset.sub;
    hero.querySelectorAll('[data-subimg]').forEach((x) => {
      x.hidden = x.dataset.subimg !== i;
    });
    ensureSub(sub).then((d) => {
      if (d && (sub.matches(':hover') || document.activeElement === sub)) {
        hero.querySelectorAll('[data-subimg]').forEach((x) => {
          x.hidden = x !== d;
        });
      }
    });
  };
  /* as soon as a category is shown, load every sub-collection collage in the background so hovering is instant */
  const prefetchPanel = (i) => {
    const panel = $(`[data-panel="${i}"]`);
    if (!panel || panel.dataset.prefetched) return;
    panel.dataset.prefetched = '1';
    panel.querySelectorAll('[data-sub]').forEach((a) => {
      ensureSub(a);
    });
  };

  /* ---------- desktop ---------- */
  const moveInd = () => {
    const tab = $('[data-tabs] [aria-selected="true"]'),
      ind = $('[data-ind]');
    if (!tab || !ind) return;
    ind.style.width = tab.offsetWidth + 'px';
    ind.style.transform = `translateX(${tab.offsetLeft}px)`;
  };
  const setMode = (m) => {
    s.mode = m;
    $$('[data-mode]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.mode === m)));
    $$('[data-view]').forEach((v) => {
      v.hidden = v.dataset.view !== m;
    });
    requestAnimationFrame(moveInd);
  };
  const stage = (name) => {
    s.stage = name;
    $$('[data-stage]').forEach((e) => {
      e.hidden = e.dataset.stage !== name;
    });
  };
  /* sub-menu pages get their own history entry, so the browser Back button returns to the main menu instead of leaving the page */
  const HS = 'onidaMegaSub';
  const inSub = (k) => !!(history.state && history.state[HS] === k);
  const pushSub = (k) => {
    if (inSub(k)) return;
    try {
      history.pushState(Object.assign({}, history.state, { [HS]: k }), '');
    } catch (e) {}
  };
  const showCat = (i, openBrowse = true) => {
    s.cat = i;
    $$('[data-cat]').forEach((b) => b.setAttribute('aria-selected', String(Number(b.dataset.cat) === i)));
    $$('[data-panel]').forEach((p) => {
      p.hidden = Number(p.dataset.panel) !== i;
    });
    if (openBrowse) stage('browse');
    loadFinishes($(`[data-panel="${i}"] [data-fin]`));
    if (openBrowse || s.open) prefetchPanel(i);
  };
  const hoverPreview = (i) => {
    $$('.omega__row').forEach((r) => r.classList.toggle('is-on', Number(r.dataset.pick) === i));
  };
  /* every open starts clean: no leftover search, a visible category list, and rows never stuck invisible */
  let settleT = 0;
  const heal = () => {
    if (!root.querySelector('.omega__row')) {
      try {
        sessionStorage.removeItem(KEY);
      } catch (e) {}
      loaded = false;
      loading = null;
      load();
      return;
    }
    const inp = root.querySelector('[data-msearch]');
    if (inp && inp.value) {
      inp.value = '';
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    }
    root.querySelectorAll('.is-msearching').forEach((el) => el.classList.remove('is-msearching'));
    const box = root.querySelector('[data-msearch-results]');
    if (box) box.hidden = true;
    root.querySelectorAll('[data-view]').forEach((v) => {
      v.hidden = v.dataset.view !== 'cat';
    });
    s.mode = 'cat';
    const stages = [...root.querySelectorAll('[data-stage]')];
    if (!stages.some((e) => !e.hidden)) stage('pick');
    if (s.stage === 'browse' && ![...root.querySelectorAll('[data-panel]')].some((p) => !p.hidden))
      stage('pick');
    root.classList.remove('is-settled');
    clearTimeout(settleT);
    settleT = setTimeout(() => root.classList.add('is-settled'), 900);
  };
  const open = async () => {
    if (!desktopMQ.matches) return;
    await load();
    if (s.open) return;
    s.open = true;
    root.hidden = false;
    heal();
    goHere();
    header.classList.add('is-mega-open');
    scrim?.classList.add('is-on');
    if (scrim) scrim.hidden = false;
    triggers.forEach((t) => t.setAttribute('aria-expanded', 'true'));
    requestAnimationFrame(moveInd);
  };

  /* the menu only closes with the X; clicking elsewhere draws attention to it instead */
  const nudgeClose = () => {
    const x = $('[data-mega-close]');
    if (!x) return;
    x.classList.remove('is-nudge');
    void x.offsetWidth;
    x.classList.add('is-nudge');
    clearTimeout(nudgeT);
    nudgeT = setTimeout(() => x.classList.remove('is-nudge'), 1100);
  };

  /* ---------- remember where the menu was when a link is followed, restore it on Back ---------- */
  /* state is kept per page URL, so Back to any page that had the menu open brings the menu back */
  const readStates = () => {
    try {
      return JSON.parse(sessionStorage.getItem(STATE_KEY) || '{}') || {};
    } catch (e) {
      return {};
    }
  };
  const writeStates = (m) => {
    try {
      sessionStorage.setItem(STATE_KEY, JSON.stringify(m));
    } catch (e) {}
  };
  const mState = { cat: 0, level: 0 };
  const saveState = (mobile) => {
    const m = readStates();
    m[location.href] = { cat: mobile ? mState.cat : s.cat, stage: s.stage, mobile: !!mobile };
    writeStates(m);
  };
  const forgetState = () => {
    const m = readStates();
    if (m[location.href]) {
      delete m[location.href];
      writeStates(m);
    }
  };
  const close = () => {
    if (!s.open) return;
    s.open = false;
    root.hidden = true;
    header.classList.remove('is-mega-open');
    scrim?.classList.remove('is-on');
    triggers.forEach((t) => t.setAttribute('aria-expanded', 'false'));
    if (inSub('d')) history.back();
    stage('pick');
    setMode('cat');
    forgetState();
  };
  const restore = () => {
    const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    if (!nav || nav.type !== 'back_forward') return;
    const st = readStates()[location.href];
    if (!st) return;
    skipHere = true;
    forgetState();
    if (!st.mobile && desktopMQ.matches) {
      load()
        .then(() => open())
        .then(() => {
          if (st.stage === 'browse') {
            showCat(Number(st.cat) || 0, true);
            pushSub('d');
          } else {
            showCat(Number(st.cat) || 0, false);
            stage('pick');
          }
        });
    } else if (st.mobile && !desktopMQ.matches) {
      const btn = document.querySelector('[data-drawer-open]');
      if (btn) {
        btn.click();
        load().then(() => {
          mLevel(2);
          mCat(Number(st.cat) || 0);
          pushSub('m');
        });
      }
    }
  };

  /* ---------- finishes (read from the collection's own filters) ---------- */
  const swatch = (name) => {
    const m = {
      'chrome plated': '#C3C8CD',
      'pvd gold': '#CBA55A',
      'pvd rose gold': '#C8927E',
      'pvd black chrome': '#3A3E44',
      'pvd gold matte': '#B39761',
      'pvd rose gold matte': '#B2887A',
      'pvd bronze matte': '#6C5241',
      'black matte': '#232426',
      'stainless steel': '#B4B9BE',
    };
    return m[name.toLowerCase()] || '#CFC7B8';
  };
  const fetchFin = (url) => {
    const u = url + (url.includes('?') ? '&' : '?') + 'section_id=onida-mega-finishes';
    return fetch(u, { credentials: 'same-origin' })
      .then((r) => r.text())
      .then((h) => {
        const d = new DOMParser().parseFromString(h, 'text/html');
        const box = d.querySelector('[data-mega-finishes]');
        let data = {};
        try {
          data = JSON.parse(d.querySelector('[data-finish-json]').textContent) || {};
        } catch (e) {}
        const raw = data && data.values;
        const values = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? Object.values(raw) : [];
        return { count: Number(box?.dataset.count || 0), param: data && data.param, values };
      })
      .catch(() => ({ count: 0, param: null, values: [] }));
  };
  const loadFinishes = async (box) => {
    if (!box || box.dataset.ready) return;
    box.dataset.ready = '1';
    const url = box.dataset.catUrl;
    finCache[url] = finCache[url] || fetchFin(url);
    const data = await finCache[url];
    const vals = data.values.filter((v) => v && v.c > 0);
    if (vals.length < 2 || !data.param) return;
    const list = $('[data-fin-list]', box) || box.querySelector('[data-fin-list]');
    if (!list) return;
    const mobile = box.classList.contains('omm__fin');
    list.innerHTML = vals
      .map(
        (v) =>
          `<button type="button" class="${mobile ? 'omm__fp' : 'omega__fp'}" aria-pressed="false" data-fin-val="${String(v.v).replace(/"/g, '&quot;')}" data-param="${data.param}"><i style="--sw:${swatch(String(v.v))}"></i>${v.v}</button>`,
      )
      .join('');
    box.hidden = false;
  };
  const applyFinish = (panel, param, val) => {
    const links = [...panel.querySelectorAll('[data-sub], .omm__sub, [data-viewall]')];
    links.forEach((a) => {
      const base = a.dataset.base || a.getAttribute('href');
      a.dataset.base = base;
      a.href = val ? base + (base.includes('?') ? '&' : '?') + param + '=' + encodeURIComponent(val) : base;
      a.classList.remove('is-dim');
    });
    panel.querySelectorAll('[data-viewall-label]').forEach((l) => {
      l.textContent = val ? 'View all in ' + val : 'View all';
    });
    if (!val) return;
    panel.querySelectorAll('[data-sub], .omm__sub').forEach((a) => {
      const u =
        a.dataset.base + (a.dataset.base.includes('?') ? '&' : '?') + param + '=' + encodeURIComponent(val);
      fetchFin(u).then((r) => {
        if (r.count === 0) a.classList.add('is-dim');
      });
    });
  };

  /* ---------- events ---------- */
  document.addEventListener('click', (e) => {
    const t = e.target;
    const trig = t.closest('[data-mega-trigger]');
    if (trig && desktopMQ.matches) {
      e.preventDefault();
      open();
      return;
    }
    if (t.closest('[data-mega-close]')) {
      close();
      return;
    }
    /* click on the dimmed page or an empty part of the header while the menu is open: point at the X */
    if (
      s.open &&
      desktopMQ.matches &&
      !root.contains(t) &&
      (t.closest('[data-mega-scrim]') ||
        t === header ||
        t.classList.contains('site-header__inner') ||
        t.classList.contains('site-header__nav'))
    ) {
      nudgeClose();
      return;
    }
    /* a link inside the menu: remember the menu state so Back brings the menu back */
    const link = t.closest('a[href]');
    if (link && root.contains(link)) saveState(false);
    else if (link && link.closest('[data-mega-mobile]') && link.closest('.omm__lvl')) saveState(true);
    const mode = t.closest('[data-mode]');
    if (mode) {
      setMode(mode.dataset.mode);
      return;
    }
    const pick = t.closest('[data-pick]');
    if (pick) {
      showCat(Number(pick.dataset.pick));
      pushSub('d');
      return;
    }
    if (t.closest('[data-back]')) {
      if (inSub('d')) history.back();
      else stage('pick');
      return;
    }
    const rt = t.closest('[data-cat]');
    if (rt && root.contains(rt)) {
      showCat(Number(rt.dataset.cat), false);
      return;
    }
    const fp = t.closest('[data-fin-val]');
    if (fp) {
      const panel = fp.closest('[data-panel], [data-m-panel]');
      const on = fp.getAttribute('aria-pressed') === 'true';
      panel.querySelectorAll('[data-fin-val]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
      if (!on) fp.setAttribute('aria-pressed', 'true');
      applyFinish(panel, fp.dataset.param, on ? null : fp.dataset.finVal);
      return;
    }
    /* mobile drawer */
    if (t.closest('[data-m-open-products]')) {
      load().then(() => mLevel(1));
      return;
    }
    const mb = t.closest('[data-m-back]');
    if (mb) {
      if (mb.dataset.mBack === '1' && inSub('m')) history.back();
      else mLevel(Number(mb.dataset.mBack));
      return;
    }
    const mc = t.closest('[data-m-cat]');
    if (mc) {
      mCat(Number(mc.dataset.mCat));
      mLevel(2);
      pushSub('m');
      return;
    }
    const mr = t.closest('[data-m-rail]');
    if (mr) {
      mCat(Number(mr.dataset.mRail));
      return;
    }
    if (t.closest('[data-drawer-open]')) load();
  });
  /* Escape closes the menu (keyboard accessibility); moving the pointer away or clicking outside does not */
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });
  document.addEventListener('pointerover', (e) => {
    if (!desktopMQ.matches) return;
    const row = e.target.closest?.('.omega__row');
    if (row && root.contains(row)) {
      hoverPreview(Number(row.dataset.pick));
      return;
    }
    const sub = e.target.closest?.('[data-sub]');
    if (sub && root.contains(sub)) {
      clearTimeout(subT);
      showSubImg(sub);
    }
  });
  document.addEventListener('pointerout', (e) => {
    if (!desktopMQ.matches) return;
    const sub = e.target.closest?.('[data-sub]');
    if (sub && root.contains(sub)) {
      subT = setTimeout(
        () =>
          $$('[data-subimg]').forEach((x) => {
            x.hidden = true;
          }),
        160,
      );
    }
  });
  triggers.forEach((t) => {
    t.addEventListener('pointerenter', () => {
      if (!desktopMQ.matches) return;
      hoverT = setTimeout(open, 120);
    });
    t.addEventListener('pointerleave', () => {
      clearTimeout(hoverT);
    });
    t.addEventListener('keydown', (e) => {
      if ((e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') && desktopMQ.matches) {
        e.preventDefault();
        open();
      }
    });
  });
  header.addEventListener('pointerenter', warm, { once: true });
  desktopMQ.addEventListener('change', close);

  /* ---------- mobile ---------- */
  const mHost = () => document.querySelector('[data-mega-mobile]');
  const mLevel = (n) => {
    const h = mHost();
    if (!h) return;
    mState.level = n;
    h.querySelector('.mega-m__l0').hidden = n !== 0;
    h.querySelectorAll('[data-m-level]').forEach((l) => {
      l.hidden = Number(l.dataset.mLevel) !== n;
    });
  };
  const mCat = (i) => {
    mState.cat = i;
    document
      .querySelectorAll('[data-m-rail]')
      .forEach((b) => b.setAttribute('aria-selected', String(Number(b.dataset.mRail) === i)));
    document.querySelectorAll('[data-m-panel]').forEach((p) => {
      p.hidden = Number(p.dataset.mPanel) !== i;
    });
    loadFinishes(document.querySelector(`[data-m-panel="${i}"] [data-fin]`));
  };
  document.querySelectorAll('.mobile-drawer').forEach((d) =>
    d.addEventListener('close', () => {
      if (inSub('m')) history.back();
      mLevel(0);
    }),
  );
  window.addEventListener('popstate', () => {
    if (s.open && s.stage === 'browse' && !inSub('d')) stage('pick');
    if (mState.level === 2 && !inSub('m')) mLevel(1);
  });
  document.querySelectorAll('[data-drawer-open]').forEach((b) =>
    b.addEventListener('click', () => {
      mLevel(0);
      load().then(goHereM);
    }),
  );

  /* ---------- "you are here": the menu opens at the collection being viewed, with its link highlighted ---------- */
  /* works from the page URL (collection pages) and, on product pages, from the product's sub-category and collections (data-here-* on the menu root) */
  const handleOf = (u) => {
    const m = String(u || '').match(/\/collections\/([^/?#]+)/i);
    if (!m) return '';
    try {
      return decodeURIComponent(m[1]).toLowerCase();
    } catch (e) {
      return m[1].toLowerCase();
    }
  };
  const urlHandle = handleOf(location.pathname);
  const hereColls = String(root.dataset.hereColls || '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  const hereSubName = String(root.dataset.hereSub || '')
    .trim()
    .toUpperCase();
  let here = null,
    mHere = null,
    skipHere = false;
  const locate = (subEls, cats) => {
    const S = subEls.map((el) => ({
      el,
      h: handleOf(el.dataset.base || el.getAttribute('href')),
      t: el.textContent.trim().toUpperCase(),
    }));
    const C = cats.map((c) => Object.assign({}, c, { h: handleOf(c.url) })).filter((c) => c.h);
    const bySub = (h) => S.find((x) => x.h === h);
    const byCat = (h) => C.find((x) => x.h === h);
    if (urlHandle) {
      const a = bySub(urlHandle);
      if (a) return { sub: a.el };
      const c = byCat(urlHandle);
      if (c) return { cat: c };
    }
    if (hereSubName) {
      const a = S.find((x) => hereColls.includes(x.h) && x.t === hereSubName);
      if (a) return { sub: a.el };
    }
    for (const h of hereColls) {
      const a = bySub(h);
      if (a) return { sub: a.el };
    }
    for (const h of hereColls) {
      const c = byCat(h);
      if (c) return { cat: c };
    }
    return null;
  };
  const clearHere = (scope) =>
    scope.querySelectorAll('.is-here').forEach((x) => {
      x.classList.remove('is-here');
      x.removeAttribute('aria-current');
    });
  const pinHere = (el) => {
    el.classList.add('is-here');
    el.setAttribute('aria-current', 'page');
  };
  /* shared by desktop and mobile: highlight the link, its category row and rail tab; returns { i, sub } */
  const markIn = (scope, o) => {
    clearHere(scope);
    const cats = [...scope.querySelectorAll(o.linkRow)]
      .map((a) => ({ i: null, url: a.getAttribute('href'), el: a }))
      .concat(
        [...scope.querySelectorAll(o.panel)].map((p) => ({
          i: Number(p.getAttribute(o.panelAttr)),
          url: p.querySelector('[data-viewall]')?.dataset.base,
        })),
      );
    const hit = locate([...scope.querySelectorAll(o.sub)], cats);
    if (!hit) return null;
    if (hit.sub) pinHere(hit.sub);
    const pnl = hit.sub ? hit.sub.closest(o.panel) : null;
    const i = hit.sub ? (pnl ? Number(pnl.getAttribute(o.panelAttr)) : null) : hit.cat.i;
    if (i !== null && !Number.isNaN(i)) {
      scope.querySelectorAll(o.rowSel(i)).forEach((x) => x.classList.add('is-here'));
    } else if (hit.cat && hit.cat.el) {
      pinHere(hit.cat.el);
      scope.querySelectorAll(o.linkTab).forEach((a) => {
        if (handleOf(a.getAttribute('href')) === hit.cat.h) a.classList.add('is-here');
      });
    }
    return { i: Number.isNaN(i) ? null : i, sub: !!hit.sub };
  };
  const markHereM = () => {
    const h = mHost();
    if (!h) return;
    mHere = markIn(h, {
      panel: '[data-m-panel]',
      panelAttr: 'data-m-panel',
      sub: '.omm__sub',
      linkRow: 'a.omm__row--link',
      linkTab: 'a.omm__rtab',
      rowSel: (i) => `[data-m-cat="${i}"], [data-m-rail="${i}"]`,
    });
  };
  function markHere() {
    here = markIn(root, {
      panel: '[data-panel]',
      panelAttr: 'data-panel',
      sub: '[data-sub]',
      linkRow: 'a.omega__row--link',
      linkTab: 'a.omega__rtab',
      rowSel: (i) => `[data-pick="${i}"], [data-cat="${i}"]`,
    });
    markHereM();
  }
  /* desktop: a sub-collection opens its category's sub-menu; a category page stays on the list with its row highlighted */
  function goHere() {
    if (skipHere) {
      skipHere = false;
      return;
    }
    if (!here || !here.sub || here.i === null) return;
    showCat(here.i, true);
    pushSub('d');
    const a = root.querySelector('[data-sub].is-here');
    if (a) requestAnimationFrame(() => a.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  }
  /* mobile drawer: same idea, one level deeper (sub-menu) or the category list */
  function goHereM() {
    if (skipHere) {
      skipHere = false;
      return;
    }
    if (!mHere) return;
    if (mHere.sub && mHere.i !== null) {
      mCat(mHere.i);
      mLevel(2);
      pushSub('m');
      const a = document.querySelector('[data-mega-mobile] .omm__sub.is-here');
      if (a) requestAnimationFrame(() => a.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
    } else {
      mLevel(1);
    }
  }

  restore();
})();

/* ---------- mega menu search: typo-tolerant, understands other words (Theme settings > Mega menu search) ---------- */
(() => {
  let IDX = null;
  const STOP = new Set(['and', 'with', 'for', 'the', 'of', 'in', 'a', 'to']);
  const norm = (s) =>
    (s || '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  const stem = (w) =>
    w.length > 3 && w.endsWith('ies')
      ? w.slice(0, -3) + 'y'
      : w.length > 3 && w.endsWith('s') && !w.endsWith('ss')
        ? w.slice(0, -1)
        : w;
  const toks = (s) =>
    norm(s)
      .split(' ')
      .filter((w) => w && !STOP.has(w))
      .map(stem);
  const osa = (a, b) => {
    const m = a.length,
      n = b.length;
    if (!m) return n;
    if (!n) return m;
    const d = [];
    for (let i = 0; i <= m; i++) d[i] = [i];
    for (let j = 0; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++)
      for (let j = 1; j <= n; j++) {
        const c = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
          d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    return d[m][n];
  };
  const build = () => {
    if (IDX) return IDX;
    const el = document.querySelector('[data-mega-index]');
    if (!el) return null;
    let data;
    try {
      data = JSON.parse(el.textContent);
    } catch (e) {
      return null;
    }
    const syn = {};
    String(data.syn || '')
      .split(/\r?\n/)
      .forEach((line) => {
        const i = line.lastIndexOf('=');
        if (i < 0) return;
        const target = norm(line.slice(i + 1));
        if (!target) return;
        syn[target] = (syn[target] || []).concat(
          line
            .slice(0, i)
            .split(',')
            .map((w) => w.trim())
            .filter(Boolean),
        );
      });
    IDX = (data.items || []).map((it) => {
      const nt = norm(it.t);
      const words = syn[nt] || [];
      return {
        t: it.t,
        u: it.u,
        p: it.p,
        nt,
        tt: toks(it.t),
        pt: toks(it.p),
        kt: [...new Set(words.flatMap(toks))],
        kp: words.map(norm),
      };
    });
    return IDX;
  };
  const tokScore = (q, list) => {
    let best = 0;
    for (const t of list) {
      let s = 0;
      if (t === q) s = 3;
      else if (q.length >= 2 && t.startsWith(q)) s = q.length <= 3 && t.length > q.length ? 1.1 : 2.6;
      else if (t.length >= 3 && q.startsWith(t) && q.length - t.length <= 2) s = 2;
      else {
        const lim = q.length >= 7 ? 2 : q.length >= 4 ? 1 : 0;
        if (lim) {
          let d = osa(q, t);
          if (t.length > q.length) d = Math.min(d, osa(q, t.slice(0, q.length)));
          if (d <= lim) s = 2 - 0.5 * d;
        }
      }
      if (s > best) best = s;
    }
    return best;
  };
  const run = (query) => {
    const idx = build();
    if (!idx) return { items: [], exact: false };
    const qt = toks(query);
    if (!qt.length) return { items: [], exact: false };
    const nq = norm(query);
    const scored = idx
      .map((it) => {
        let sum = 0,
          hit = 0,
          direct = 0;
        qt.forEach((q) => {
          const a = tokScore(q, it.tt),
            k = tokScore(q, it.kt) * 0.92,
            p = tokScore(q, it.pt) * 0.45;
          const s = Math.max(a, k, p);
          if (s > 0) hit += 1;
          if (Math.max(a, k) > 0) direct += 1;
          sum += s;
        });
        if (nq && ((' ' + it.nt + ' ').includes(' ' + nq + ' ') || (nq.length >= 4 && it.nt.includes(nq))))
          sum += 2;
        if (nq && it.kp.includes(nq)) sum += 2;
        if (!it.p) sum += 0.3;
        return { it, sum, hit, full: hit === qt.length, direct: direct === qt.length };
      })
      .filter((r) => r.hit > 0);
    const direct = scored.filter((r) => r.direct).sort((a, b) => b.sum - a.sum);
    if (direct.length) return { items: direct.slice(0, 12).map((r) => r.it), exact: true };
    const full = scored.filter((r) => r.full).sort((a, b) => b.sum - a.sum);
    if (full.length) return { items: full.slice(0, 12).map((r) => r.it), exact: true };
    return {
      items: scored
        .sort((a, b) => b.hit - a.hit || b.sum - a.sum)
        .slice(0, 6)
        .map((r) => r.it),
      exact: false,
    };
  };
  const esc = (s) =>
    String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const mark = (title, query) => {
    let html = esc(title);
    toks(query)
      .filter((q) => q.length > 1)
      .forEach((q) => {
        const re = new RegExp('\\b(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[a-z]*)', 'i');
        html = html.replace(re, '<mark>$1</mark>');
      });
    return html;
  };
  const arrow = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  const boxFor = (input) => document.querySelector(`[data-msearch-results="${input.dataset.msearch}"]`);
  const render = (input) => {
    const box = boxFor(input);
    if (!box) return;
    const host = box.parentElement;
    const q = input.value.trim();
    if (!q) {
      box.hidden = true;
      box.innerHTML = '';
      host.classList.remove('is-msearching');
      return;
    }
    host.classList.add('is-msearching');
    box.hidden = false;
    const res = run(q);
    const head = res.items.length
      ? res.exact
        ? `<p class="msr__head">${res.items.length} ${res.items.length === 1 ? 'match' : 'matches'}</p>`
        : `<p class="msr__head">No exact match for “${esc(q)}”. Closest results:</p>`
      : `<p class="msr__head">Nothing matches “${esc(q)}”. Try another word, e.g. tap, shower or drain.</p>`;
    box.innerHTML =
      head +
      '<div class="msr__list">' +
      res.items
        .map(
          (it, i) =>
            `<a class="msr__item${i === 0 ? ' is-active' : ''}" href="${esc(it.u)}" data-msr-item><span class="msr__txt"><span class="msr__t">${mark(it.t, q)}</span><span class="msr__p">${it.p ? 'in ' + esc(it.p) : 'Category'}</span></span>${arrow}</a>`,
        )
        .join('') +
      '</div>';
  };
  const move = (input, dir) => {
    const box = boxFor(input);
    if (!box) return;
    const items = [...box.querySelectorAll('[data-msr-item]')];
    if (!items.length) return;
    let i = items.findIndex((a) => a.classList.contains('is-active'));
    items.forEach((a) => a.classList.remove('is-active'));
    i = (i + dir + items.length) % items.length;
    items[i].classList.add('is-active');
    items[i].scrollIntoView({ block: 'nearest' });
  };
  window.OnidaMegaSearch = { run };
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t && t.matches && t.matches('[data-msearch]')) render(t);
  });
  document.addEventListener(
    'keydown',
    (e) => {
      const t = e.target;
      if (!t || !t.matches || !t.matches('[data-msearch]')) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        move(t, 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        move(t, -1);
      } else if (e.key === 'Enter') {
        const box = boxFor(t);
        const a = box && (box.querySelector('.is-active') || box.querySelector('[data-msr-item]'));
        if (a) {
          e.preventDefault();
          a.click();
        }
      } else if (e.key === 'Escape' && t.value) {
        e.preventDefault();
        e.stopPropagation();
        t.value = '';
        render(t);
      }
    },
    true,
  );
})();
