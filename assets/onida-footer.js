/* OnidaIbibo footer: water line scene. Wall-mounted chrome spout, arc stream, 1D wave surface, droplets, bubbles, caustics. */
(function () {
  function boot() {
    var root = document.querySelector('[data-of]');
    if (!root || root._ofInit) return;
    root._ofInit = true;
    var cScene = root.querySelector('[data-of-scene]'),
      cLight = root.querySelector('[data-of-light]'),
      cFx = root.querySelector('[data-of-fx]');
    var waterEl = root.querySelector('[data-of-water]'),
      markEl = root.querySelector('[data-of-mark]'),
      ctasEl = root.querySelector('.of-ctas');
    var gS = cScene.getContext('2d'),
      gL = cLight.getContext('2d'),
      gF = cFx.getContext('2d');
    var reduced =
      window.matchMedia('(prefers-reduced-motion: reduce)').matches || root.dataset.ofAnimate === 'false';

    var W = 0,
      H = 0,
      DPR = 1,
      SURF = 0,
      U = 1,
      MOBILE = false;
    var STEP = 4,
      N = 0,
      hgt,
      vel;
    var tap = {},
      faucet = null,
      wall = null,
      logoTint = null;
    var drops = [],
      bubbles = [],
      tails = [];
    var stream = { connected: true, front: 0, blockT: null };
    var pointer = { x: -1, y: -1, px: -1, py: -1, inside: false, dwell: 0 };
    var time = 0,
      last = 0,
      running = false,
      frameCount = 0;
    var caustic = document.createElement('canvas'),
      cg = caustic.getContext('2d'),
      CW = 200,
      CH = 90;
    caustic.width = CW;
    caustic.height = CH;
    var cImg = cg.createImageData(CW, CH);
    var logoImg = new Image();
    logoImg.crossOrigin = 'anonymous';
    if (root.dataset.ofLogo) logoImg.src = root.dataset.ofLogo;

    /* ---------- layout ---------- */
    function layout() {
      W = root.clientWidth;
      H = root.offsetHeight;
      DPR = Math.min(window.devicePixelRatio || 1, 1.5);
      [cScene, cFx].forEach(function (c) {
        c.width = Math.round(W * DPR);
        c.height = Math.round(H * DPR);
      });
      [gS, gF].forEach(function (g) {
        g.setTransform(DPR, 0, 0, DPR, 0, 0);
      });
      cLight.width = Math.round(W * 0.5);
      cLight.height = Math.round(H * 0.5);
      gL.setTransform(0.5, 0, 0, 0.5, 0, 0);
      SURF = waterEl.offsetTop;
      MOBILE = W < 768;
      U = MOBILE ? Math.max(0.6, W / 600) : Math.max(0.62, Math.min(1.1, W / 1440));
      var n = Math.ceil(W / STEP) + 3;
      if (n !== N) {
        N = n;
        hgt = new Float32Array(N);
        vel = new Float32Array(N);
      }
      tap.tipX = W - 12 * U - (MOBILE ? 270 : 340) * U;
      tap.top = SURF - (MOBILE ? 270 : 340) * U;
      if (MOBILE && ctasEl) {
        var cb = ctasEl.getBoundingClientRect().bottom - root.getBoundingClientRect().top;
        tap.top = Math.max(tap.top, cb + 44 * U);
      }
      tap.ox = W - 60 * U;
      tap.oy = tap.top;
      tap.T0 = 30 * U;
      tap.T1 = 38 * U;
      tap.outX = tap.tipX + 6 * U;
      tap.outY = tap.top + tap.T0;
      tap.vx = 1.45 * U;
      tap.w0 = 9.5 * U;
      buildWall();
      buildFaucet();
      buildLogo();
      stream.connected = true;
      tails.length = 0;
    }

    function surfaceAt(x) {
      var f = x / STEP,
        i = Math.floor(f),
        t = f - i;
      if (i < 0) return SURF + hgt[0];
      if (i >= N - 1) return SURF + hgt[N - 1];
      return SURF + hgt[i] * (1 - t) + hgt[i + 1] * t;
    }
    function slopeAt(x) {
      var i = Math.max(1, Math.min(N - 2, Math.round(x / STEP)));
      return (hgt[i + 1] - hgt[i - 1]) / (2 * STEP);
    }
    function push(x, amount, radius) {
      var c = x / STEP,
        r = Math.max(1, (radius || 16) / STEP);
      for (var i = Math.max(1, Math.floor(c - r)); i <= Math.min(N - 2, Math.ceil(c + r)); i++) {
        var d = Math.abs(i - c) / r;
        if (d > 1) continue;
        vel[i] += amount * (0.5 + 0.5 * Math.cos(Math.PI * d));
      }
    }

    /* ---------- the wall: dark honed stone with fine grain ---------- */
    function buildWall() {
      wall = wall || document.createElement('canvas');
      wall.width = Math.ceil(W * DPR);
      wall.height = Math.ceil((SURF + 80) * DPR);
      var g = wall.getContext('2d');
      g.setTransform(DPR, 0, 0, DPR, 0, 0);
      var F =
        root.style.getPropertyValue('--fade').trim() === '0px'
          ? 0
          : Math.min(420, Math.max(220, window.innerWidth * 0.26));
      var f = Math.min(0.9, F / Math.max(1, SURF));
      var base = g.createLinearGradient(0, 0, 0, SURF);
      base.addColorStop(0, F ? '#2f6db0' : '#0b1a2f');
      base.addColorStop(f * 0.45, F ? '#1a4475' : '#0b1a2f');
      base.addColorStop(f, '#0d2240');
      base.addColorStop(Math.min(0.97, f + (1 - f) * 0.45), '#0a1a31');
      base.addColorStop(1, '#10233d');
      g.fillStyle = base;
      g.fillRect(0, 0, W, SURF + 80);
      var t = document.createElement('canvas');
      t.width = 220;
      t.height = 220;
      var tg = t.getContext('2d'),
        id = tg.createImageData(220, 220);
      for (var i = 0; i < id.data.length; i += 4) {
        var v = Math.random() * 255;
        id.data[i] = id.data[i + 1] = id.data[i + 2] = v;
        id.data[i + 3] = 255;
      }
      tg.putImageData(id, 0, 0);
      g.globalAlpha = 0.035;
      g.globalCompositeOperation = 'overlay';
      g.fillStyle = g.createPattern(t, 'repeat');
      g.fillRect(0, 0, W, SURF + 80);
      g.globalAlpha = 0.05;
      g.globalCompositeOperation = 'soft-light';
      g.filter = 'blur(18px)';
      g.drawImage(t, 0, 0, W, SURF + 80);
      g.filter = 'none';
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      var key = g.createRadialGradient(
        tap.ox - 220 * U,
        tap.oy - 160 * U,
        0,
        tap.ox - 220 * U,
        tap.oy - 160 * U,
        720 * U,
      );
      key.addColorStop(0, 'rgba(150,170,200,0.10)');
      key.addColorStop(1, 'rgba(150,170,200,0)');
      g.fillStyle = key;
      g.fillRect(0, 0, W, SURF + 80);
      var text = g.createRadialGradient(W * 0.18, SURF * 0.62, 0, W * 0.18, SURF * 0.62, W * 0.5);
      text.addColorStop(0, 'rgba(2,8,20,0.28)');
      text.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = text;
      g.fillRect(0, 0, W, SURF + 80);
    }

    /* ---------- polished chrome wall mixer, side view (studio-lit) ---------- */
    function chromeFace(g, x, y, w, h, opts) {
      opts = opts || {};
      var v = g.createLinearGradient(0, y, 0, y + h);
      v.addColorStop(0, '#ffffff');
      v.addColorStop(0.05, '#e3e9f1');
      v.addColorStop(0.1, '#a7b2c0');
      v.addColorStop(0.24, '#5b6573');
      v.addColorStop(0.36, '#2a313b');
      v.addColorStop(0.5, '#151a21');
      v.addColorStop(0.62, '#1d2633');
      v.addColorStop(0.76, '#2a4469');
      v.addColorStop(0.9, '#5d8fd6');
      v.addColorStop(1, '#b9d5fa');
      g.fillStyle = v;
      g.fill();
      /* softbox reflection: a soft rectangle of light on the flat face */
      g.save();
      g.clip();
      var sx = x + w * (opts.box || 0.18),
        sw = w * (opts.boxW || 0.22);
      var sb = g.createLinearGradient(sx, 0, sx + sw, 0);
      sb.addColorStop(0, 'rgba(255,255,255,0)');
      sb.addColorStop(0.25, 'rgba(255,255,255,0.20)');
      sb.addColorStop(0.75, 'rgba(255,255,255,0.20)');
      sb.addColorStop(1, 'rgba(255,255,255,0)');
      g.globalAlpha = 0.45;
      g.fillStyle = sb;
      g.fillRect(sx, y, sw, h);
      g.globalAlpha = 1;
      /* darker toward the wall, a touch brighter toward the light */
      var hz = g.createLinearGradient(x, 0, x + w, 0);
      hz.addColorStop(0, 'rgba(255,255,255,0.05)');
      hz.addColorStop(0.7, 'rgba(0,0,0,0)');
      hz.addColorStop(1, 'rgba(0,0,0,0.35)');
      g.fillStyle = hz;
      g.fillRect(x, y, w, h);
      g.restore();
    }
    function rr(g, x, y, w, h, r) {
      roundRect(g, x, y, w, h, r);
    }
    function roundRect(g, x, y, w, h, r) {
      r = Math.min(r, h / 2, w / 2);
      g.beginPath();
      g.moveTo(x + r, y);
      g.lineTo(x + w - r, y);
      g.quadraticCurveTo(x + w, y, x + w, y + r);
      g.lineTo(x + w, y + h - r);
      g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      g.lineTo(x + r, y + h);
      g.quadraticCurveTo(x, y + h, x, y + h - r);
      g.lineTo(x, y + r);
      g.quadraticCurveTo(x, y, x + r, y);
      g.closePath();
    }
    function edgeLight(g, x0, x1, y, color, width, blur) {
      g.save();
      if (blur) g.filter = 'blur(' + blur + 'px)';
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(x0, y);
      g.lineTo(x1, y);
      g.stroke();
      g.restore();
    }

    function buildFaucet() {
      faucet = faucet || document.createElement('canvas');
      faucet.width = Math.ceil(W * DPR);
      faucet.height = Math.ceil((SURF + 80) * DPR);
      var g = faucet.getContext('2d');
      g.setTransform(DPR, 0, 0, DPR, 0, 0);
      var plateW = 13 * U,
        plateH = 176 * U;
      var wallX = W - plateW;
      var y0 = tap.top,
        T0 = tap.T0,
        T1 = tap.T1,
        x0 = tap.tipX;
      var colW = 15 * U,
        spoutX1 = wallX - colW;
      var plateY = y0 + T1 / 2 - plateH / 2;
      var rake = 13 * U,
        rTop = 3 * U;
      function bottomAt(x) {
        return y0 + T0 + (T1 - T0) * ((x - x0) / (wallX - x0));
      }
      var lipX = x0 + rake,
        lipY = y0 + T0 - 4 * U;
      tap.outX = x0 + rake + 10 * U;
      tap.outY = bottomAt(tap.outX) - 2.2 * U;

      function spoutPath() {
        g.beginPath();
        g.moveTo(x0, y0 + rTop);
        g.quadraticCurveTo(x0, y0, x0 + rTop, y0);
        g.lineTo(spoutX1 + 2, y0);
        g.lineTo(spoutX1 + 2, y0 + T1);
        g.lineTo(x0 + 46 * U, bottomAt(x0 + 46 * U));
        g.bezierCurveTo(x0 + 28 * U, bottomAt(x0 + 28 * U) + 0.5, x0 + 20 * U, lipY + 3 * U, lipX, lipY);
        g.lineTo(x0, y0 + rTop);
        g.closePath();
      }

      /* soft shadow on the back wall (key light from the upper left) */
      g.save();
      g.shadowColor = 'rgba(0,0,0,0.55)';
      g.shadowBlur = 22 * U * DPR;
      g.shadowOffsetX = (18 * U + 10000) * DPR;
      g.shadowOffsetY = 34 * U * DPR;
      g.translate(-10000, 0);
      g.fillStyle = '#000';
      spoutPath();
      g.fill();
      g.restore();

      /* wall plate, edge-on */
      rr(g, wallX, plateY, plateW + 6, plateH, 3 * U);
      var pg = g.createLinearGradient(wallX, 0, W, 0);
      pg.addColorStop(0, '#0b0f14');
      pg.addColorStop(0.25, '#9aa6b5');
      pg.addColorStop(0.45, '#eef3f9');
      pg.addColorStop(0.7, '#3b4552');
      pg.addColorStop(1, '#0c1016');
      g.fillStyle = pg;
      g.fill();
      g.save();
      rr(g, wallX, plateY, plateW + 6, plateH, 3 * U);
      g.clip();
      var pv = g.createLinearGradient(0, plateY, 0, plateY + plateH);
      pv.addColorStop(0, 'rgba(255,255,255,0.18)');
      pv.addColorStop(0.3, 'rgba(0,0,0,0)');
      pv.addColorStop(0.8, 'rgba(60,110,200,0.12)');
      pv.addColorStop(1, 'rgba(120,170,240,0.35)');
      g.fillStyle = pv;
      g.fillRect(wallX, plateY, plateW + 6, plateH);
      g.restore();

      /* blade spout */
      spoutPath();
      chromeFace(g, x0, y0, spoutX1 - x0, T1, { box: 0.2, boxW: 0.18 });
      edgeLight(g, x0 + rTop, spoutX1, y0 + 0.6, 'rgba(255,255,255,0.95)', 1);
      edgeLight(g, x0 + rTop, x0 + (spoutX1 - x0) * 0.45, y0 + 1.6, 'rgba(255,255,255,0.3)', 3, 1.5);
      g.save();
      g.strokeStyle = 'rgba(150,195,255,0.7)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x0 + 46 * U, bottomAt(x0 + 46 * U) - 0.6);
      g.lineTo(spoutX1, y0 + T1 - 0.6);
      g.stroke();
      g.restore();

      /* top face, seen from slightly above: it catches the room light */
      var dz = 8 * U;
      g.beginPath();
      g.moveTo(x0 + rTop * 0.6, y0 + 0.5);
      g.lineTo(spoutX1 + 2, y0 + 0.5);
      g.lineTo(spoutX1 + 2, y0 - dz);
      g.lineTo(x0 + 6 * U, y0 - dz);
      g.quadraticCurveTo(x0 + 2 * U, y0 - dz, x0 + rTop * 0.6, y0 + 0.5);
      g.closePath();
      var tfv = g.createLinearGradient(0, y0 - dz, 0, y0);
      tfv.addColorStop(0, '#5f6a78');
      tfv.addColorStop(0.6, '#aeb9c7');
      tfv.addColorStop(1, '#e7edf5');
      g.fillStyle = tfv;
      g.fill();
      g.save();
      g.clip();
      var tfh = g.createLinearGradient(x0, 0, spoutX1, 0);
      tfh.addColorStop(0, 'rgba(255,255,255,0.25)');
      tfh.addColorStop(0.2, 'rgba(255,255,255,0.05)');
      tfh.addColorStop(0.32, 'rgba(255,255,255,0.35)');
      tfh.addColorStop(0.42, 'rgba(255,255,255,0.02)');
      tfh.addColorStop(1, 'rgba(0,0,0,0.35)');
      g.fillStyle = tfh;
      g.fillRect(x0, y0 - dz, spoutX1 - x0, dz + 1);
      g.restore();
      g.strokeStyle = 'rgba(20,26,34,0.6)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x0 + 6 * U, y0 - dz + 0.5);
      g.lineTo(spoutX1, y0 - dz + 0.5);
      g.stroke();
      /* raked front face, angled down and back, reflecting the lit water */
      g.beginPath();
      g.moveTo(x0, y0 + rTop);
      g.lineTo(lipX, lipY);
      g.lineTo(lipX + 5 * U, lipY - 1 * U);
      g.lineTo(x0 + 4 * U, y0 + rTop + 0.5);
      g.closePath();
      var rf = g.createLinearGradient(x0, y0, lipX, lipY);
      rf.addColorStop(0, '#d9e2ee');
      rf.addColorStop(0.25, '#4b5664');
      rf.addColorStop(0.6, '#121821');
      rf.addColorStop(1, '#6f9ee6');
      g.fillStyle = rf;
      g.fill();
      g.strokeStyle = 'rgba(235,242,252,0.7)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x0 + 0.5, y0 + rTop);
      g.lineTo(lipX, lipY);
      g.stroke();

      /* waterfall slot: a dark recess with a polished lip in front */
      var sx0 = lipX + 2 * U,
        sx1 = x0 + 34 * U;
      g.beginPath();
      g.moveTo(sx0, bottomAt(sx0) - 2.4 * U);
      g.lineTo(sx1, bottomAt(sx1) - 1.6 * U);
      g.lineTo(sx1, bottomAt(sx1) + 0.2);
      g.lineTo(sx0, lipY + 2 * U);
      g.closePath();
      g.fillStyle = '#030508';
      g.fill();
      var inner = g.createRadialGradient(tap.outX, tap.outY, 0, tap.outX, tap.outY, 16 * U);
      inner.addColorStop(0, 'rgba(140,195,255,0.35)');
      inner.addColorStop(1, 'rgba(140,195,255,0)');
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = inner;
      g.fillRect(tap.outX - 16 * U, tap.outY - 10 * U, 32 * U, 26 * U);
      g.restore();

      /* brushed brass collar where the spout meets the wall */
      var cy = y0 - 3 * U,
        ch = T1 + 6 * U;
      rr(g, spoutX1, cy, colW + 1, ch, 2 * U);
      var bv = g.createLinearGradient(0, cy, 0, cy + ch);
      bv.addColorStop(0, '#fff3d6');
      bv.addColorStop(0.08, '#e9cf98');
      bv.addColorStop(0.24, '#b98f52');
      bv.addColorStop(0.45, '#5d4320');
      bv.addColorStop(0.6, '#2d200e');
      bv.addColorStop(0.78, '#6b5330');
      bv.addColorStop(0.92, '#c6a46c');
      bv.addColorStop(1, '#f2dcae');
      g.fillStyle = bv;
      g.fill();
      g.save();
      rr(g, spoutX1, cy, colW + 1, ch, 2 * U);
      g.clip();
      for (var i = 0; i < ch; i += 1.5) {
        g.fillStyle = 'rgba(255,240,210,' + (0.02 + Math.random() * 0.05) + ')';
        g.fillRect(spoutX1, cy + i, colW + 1, 0.6);
      }
      var bh = g.createLinearGradient(spoutX1, 0, spoutX1 + colW, 0);
      bh.addColorStop(0, 'rgba(0,0,0,0.25)');
      bh.addColorStop(0.35, 'rgba(255,255,255,0.12)');
      bh.addColorStop(1, 'rgba(0,0,0,0.35)');
      g.fillStyle = bh;
      g.fillRect(spoutX1, cy, colW + 1, ch);
      g.restore();
      g.strokeStyle = 'rgba(0,0,0,0.55)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(spoutX1 + 0.5, cy + 1);
      g.lineTo(spoutX1 + 0.5, cy + ch - 1);
      g.stroke();
      g.beginPath();
      g.moveTo(spoutX1, cy + 0.5);
      g.lineTo(spoutX1 + colW + 1, cy + 0.5);
      g.lineTo(spoutX1 + colW + 1, cy - 8 * U);
      g.lineTo(spoutX1 + 2 * U, cy - 8 * U);
      g.closePath();
      var bt = g.createLinearGradient(0, cy - 8 * U, 0, cy);
      bt.addColorStop(0, '#6b5330');
      bt.addColorStop(1, '#f6e4bb');
      g.fillStyle = bt;
      g.fill();
    }

    function buildLogo() {
      if (!logoImg.complete || !logoImg.naturalWidth) return;
      if (!markEl) return;
      var r = markEl.getBoundingClientRect(),
        fr = root.getBoundingClientRect();
      var mh = r.height,
        mw = Math.min(W - 40, mh * (748 / 294));
      logoTint = logoTint || document.createElement('canvas');
      logoTint.width = Math.ceil(mw * DPR);
      logoTint.height = Math.ceil(mh * DPR);
      var g = logoTint.getContext('2d');
      g.filter = 'blur(' + 0.7 * DPR + 'px)';
      g.drawImage(logoImg, 0, 0, logoTint.width, logoTint.height);
      g.filter = 'none';
      g.globalCompositeOperation = 'source-in';
      var tint = g.createLinearGradient(0, 0, 0, logoTint.height);
      tint.addColorStop(0, 'rgba(140,190,255,1)');
      tint.addColorStop(1, 'rgba(70,120,220,1)');
      g.fillStyle = tint;
      g.fillRect(0, 0, logoTint.width, logoTint.height);
      logoTint.dx = (W - mw) / 2;
      logoTint.dy = r.top - fr.top;
      logoTint.w = mw;
      logoTint.h = mh;
    }
    logoImg.onload = function () {
      if (W) buildLogo();
    };

    /* ---------- the stream: water leaves the blade with forward speed and falls in an arc ---------- */
    var G = 0.42;
    function arcPt(t) {
      return [tap.outX - tap.vx * t, tap.outY + 0.5 * G * t * t];
    }
    function landT() {
      var lo = 0,
        hi = 120;
      for (var k = 0; k < 26; k++) {
        var m = (lo + hi) / 2,
          p = arcPt(m);
        if (p[1] < surfaceAt(p[0])) lo = m;
        else hi = m;
      }
      return hi;
    }
    function nearestT(x, y) {
      var best = -1,
        bd = 1e9,
        tl = landT();
      for (var t = 0; t <= tl; t += 0.5) {
        var p = arcPt(t),
          d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
        if (d < bd) {
          bd = d;
          best = t;
        }
      }
      return { t: best, d: Math.sqrt(bd) };
    }

    function physics(dt) {
      var i,
        sub = 2,
        h = dt / sub;
      for (var s = 0; s < sub; s++) {
        for (i = 1; i < N - 1; i++) {
          var a =
            0.3 * (hgt[i - 1] + hgt[i + 1] - 2 * hgt[i]) -
            0.0035 * hgt[i] -
            0.024 * vel[i] +
            0.12 * (vel[i - 1] + vel[i + 1] - 2 * vel[i]);
          vel[i] += a * h;
        }
        for (i = 1; i < N - 1; i++) hgt[i] += vel[i] * h;
        hgt[0] = hgt[1];
        hgt[N - 1] = hgt[N - 2];
      }
      for (i = 1; i < N - 1; i++) {
        if (hgt[i] > 24) hgt[i] = 24;
        if (hgt[i] < -24) hgt[i] = -24;
      }
      if (Math.random() < 0.02 * dt) push(Math.random() * W, (Math.random() - 0.5) * 0.4, 140 * U);

      var tl = landT();
      tap.sx = arcPt(tl)[0];

      /* finger in the stream: hold to block, never right above the water */
      var near = pointer.inside ? nearestT(pointer.x, pointer.y) : { t: -1, d: 1e9 };
      var onCol = near.t > 2 && near.d < tap.w0 * 1.6 && pointer.y < surfaceAt(pointer.x) - 70 * U;
      pointer.dwell = onCol ? pointer.dwell + dt : 0;
      var blockT = null;
      if (onCol && pointer.dwell > 6) blockT = near.t;
      else if (onCol && Math.random() < 0.5 * dt) splashOffFinger(pointer.x, pointer.y);
      if (blockT !== null) {
        if (stream.connected || stream.front > blockT) {
          var endT = stream.connected ? tl : stream.front;
          if (endT > blockT + 1) tails.push({ a: blockT, b: endT });
          stream.connected = false;
        }
        stream.front = blockT;
        if (Math.random() < 0.8 * dt) splashOffFinger(pointer.x, pointer.y);
      } else if (!stream.connected) {
        stream.front += dt;
        if (stream.front >= tl) stream.connected = true;
      }
      stream.blockT = blockT;
      if (blockT !== null) {
        var bp = arcPt(blockT);
        [-1, 1].forEach(function (sd) {
          push(bp[0] + sd * 13 * U, (Math.random() - 0.47) * 0.3 * dt, 10 * U);
        });
      }
      for (i = tails.length - 1; i >= 0; i--) {
        var tt = tails[i];
        tt.a += dt;
        tt.b = Math.min(tt.b + dt, tl);
        if (tt.a >= tl) tails.splice(i, 1);
      }
      var touching =
        stream.connected ||
        tails.some(function (q) {
          return q.b >= tl - 0.01;
        });
      if (touching) {
        push(tap.sx + (Math.random() - 0.5) * 6 * U, (Math.random() - 0.47) * 0.6 * dt, 20 * U);
        if (Math.random() < 0.12 * dt) spawnSplash(tap.sx, 1);
        if (Math.random() < 0.4 * dt)
          bubbles.push(
            makeBubble(
              tap.sx + (Math.random() - 0.5) * 10 * U,
              surfaceAt(tap.sx) + 4 + Math.random() * 10,
              0.9 + Math.random() * 1.8,
              1.2 + Math.random() * 2,
            ),
          );
      }

      for (i = drops.length - 1; i >= 0; i--) {
        var d = drops[i];
        d.vy += G * dt;
        d.vx *= 0.998;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        var sY = surfaceAt(d.x);
        if (d.vy > 0 && d.y >= sY) {
          push(d.x, Math.min(3.5, d.vy * d.r * 0.11), (6 + d.r * 3) * U);
          if (d.r > 2.2 && d.vy > 5) spawnCrown(d.x, sY, Math.min(6, d.r));
          if (Math.random() < 0.35)
            bubbles.push(makeBubble(d.x, sY + 3, 0.8 + Math.random() * d.r * 0.5, 0.6));
          drops.splice(i, 1);
          continue;
        }
        if (d.x < -20 || d.x > W + 20 || d.y > H) drops.splice(i, 1);
      }
      for (i = bubbles.length - 1; i >= 0; i--) {
        var b = bubbles[i];
        b.vy += (-0.06 - b.r * 0.012) * dt;
        b.vy *= Math.pow(0.95, dt);
        b.vx *= Math.pow(0.95, dt);
        b.phase += 0.12 * dt;
        b.x += (b.vx + Math.sin(b.phase) * 0.1 * b.r) * dt;
        b.y += b.vy * dt;
        if (b.y - b.r <= surfaceAt(b.x)) {
          push(b.x, -0.45 * b.r, (4 + b.r * 2) * U);
          bubbles.splice(i, 1);
        }
      }
      if (drops.length > 220) drops.splice(0, drops.length - 220);
      if (bubbles.length > 180) bubbles.splice(0, bubbles.length - 180);
    }

    function makeBubble(x, y, r, down) {
      return {
        x: x,
        y: y,
        r: r * U,
        vx: (Math.random() - 0.5) * 0.6,
        vy: down || 0,
        phase: Math.random() * 6.28,
      };
    }
    function spawnSplash(x, k) {
      if (Math.random() > k) return;
      drops.push({
        x: x + (Math.random() - 0.5) * 6 * U,
        y: surfaceAt(x) - 2,
        vx: (Math.random() - 0.6) * 1.6 * U,
        vy: -(0.8 + Math.random() * 1.8) * U,
        r: (0.6 + Math.random() * 0.9) * U,
      });
    }
    function spawnCrown(x, y, r) {
      for (var i = 0; i < 7; i++) {
        var a = (i / 7) * Math.PI + Math.random() * 0.3;
        drops.push({
          x: x,
          y: y - 2,
          vx: Math.cos(a) * (1.1 + Math.random() * 1.8) * U,
          vy: -(1.3 + Math.random() * 2.4) * U * (r / 4),
          r: (0.7 + Math.random()) * U,
        });
      }
    }
    function splashOffFinger(x, y) {
      if (Math.random() < 0.55) return;
      var side = Math.random() < 0.5 ? -1 : 1;
      drops.push({
        x: x + side * (7 + Math.random() * 3) * U,
        y: y + 4 * U,
        vx: side * (0.2 + Math.random() * 0.9) * U - tap.vx * 0.4,
        vy: (0.2 + Math.random() * 0.8) * U,
        r: (1.3 + Math.random() * 1.3) * U,
      });
    }

    /* ---------- rendering ---------- */
    function surfacePath(g, close) {
      g.beginPath();
      g.moveTo(-STEP, SURF + hgt[0]);
      for (var i = 0; i < N; i++) g.lineTo(i * STEP, SURF + hgt[i]);
      if (close) {
        g.lineTo(W + STEP, H);
        g.lineTo(-STEP, H);
        g.closePath();
      }
    }

    function drawScene() {
      var g = gS;
      g.clearRect(0, 0, W, H);
      g.drawImage(wall, 0, 0, W, SURF + 80);
      /* light bounced off the water, rippling on the wall just above the basin */
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.02;
      g.translate(0, SURF);
      g.scale(1, -0.5);
      g.drawImage(caustic, 0, 0, W, 200 * U);
      g.restore();
      var lift = g.createLinearGradient(0, SURF - 220 * U, 0, SURF + 80);
      var kk = (220 * U) / (220 * U + 80);
      lift.addColorStop(0, 'rgba(40,90,200,0)');
      lift.addColorStop(kk, 'rgba(50,110,230,0.14)');
      lift.addColorStop(1, 'rgba(50,110,230,0.16)');
      g.fillStyle = lift;
      g.fillRect(0, SURF - 220 * U, W, 220 * U + 80);

      g.drawImage(faucet, 0, 0, W, SURF + 80);

      surfacePath(g, true);
      var body = g.createLinearGradient(0, SURF - 20, 0, H);
      body.addColorStop(0, '#0d3a86');
      body.addColorStop(0.05, '#0a2a66');
      body.addColorStop(0.22, '#061a45');
      body.addColorStop(0.6, '#030f2c');
      body.addColorStop(1, '#020818');
      g.fillStyle = body;
      g.fill();

      g.save();
      surfacePath(g, true);
      g.clip();
      var band = g.createLinearGradient(0, SURF - 10, 0, SURF + 90 * U);
      band.addColorStop(0, 'rgba(110,175,255,0.14)');
      band.addColorStop(1, 'rgba(110,175,255,0)');
      g.fillStyle = band;
      g.fillRect(0, SURF - 30, W, 130 * U);
      g.globalCompositeOperation = 'lighter';
      var lit = g.createRadialGradient(tap.sx, SURF + 30, 0, tap.sx, SURF + 30, 560 * U);
      lit.addColorStop(0, 'rgba(90,170,255,0.18)');
      lit.addColorStop(0.3, 'rgba(60,130,255,0.06)');
      lit.addColorStop(1, 'rgba(40,100,255,0)');
      g.fillStyle = lit;
      g.fillRect(0, SURF - 60, W, H);
      for (var k = 0; k < 6; k++) {
        var bx = ((W * (0.12 + k * 0.17) + Math.sin(time * 0.004 + k * 1.7) * 60) % (W + 200)) - 100;
        var bw = (60 + 50 * Math.sin(k * 2.1)) * U;
        var shaft = g.createLinearGradient(0, SURF, 0, SURF + 520 * U);
        shaft.addColorStop(0, 'rgba(120,180,255,' + (0.012 + 0.005 * Math.sin(time * 0.004 + k)) + ')');
        shaft.addColorStop(1, 'rgba(120,180,255,0)');
        g.fillStyle = shaft;
        g.beginPath();
        g.moveTo(bx, SURF);
        g.lineTo(bx + bw, SURF);
        g.lineTo(bx + bw + 180 * U, SURF + 520 * U);
        g.lineTo(bx + 140 * U, SURF + 520 * U);
        g.closePath();
        g.fill();
      }
      g.globalCompositeOperation = 'source-over';
      /* the logo resting under the water, wavering with refraction */
      if (logoTint) {
        /* refraction through gently moving water: small, irregular, slowly drifting */
        var lh = logoTint.h,
          lw = logoTint.w,
          step = 3,
          tt = time;
        g.globalAlpha = 0.17;
        for (var y = 0; y < lh; y += step) {
          var surfSlope = slopeAt(logoTint.dx + lw * 0.5 + Math.sin(y * 0.01) * lw * 0.4) * 6;
          var dx =
            0.3 * Math.sin(y * 0.031 + tt * 0.011 + 1.7 * Math.sin(tt * 0.0023)) +
            0.18 * Math.sin(y * 0.083 - tt * 0.017 + 0.9 * Math.sin(tt * 0.0031 + 1.3)) +
            0.08 * Math.sin(y * 0.19 + tt * 0.029) +
            surfSlope * 0.5;
          var sy = (y / lh) * logoTint.height,
            sh = (Math.min(step, lh - y) / lh) * logoTint.height;
          g.drawImage(
            logoTint,
            0,
            sy,
            logoTint.width,
            sh,
            logoTint.dx + dx,
            logoTint.dy + y,
            lw,
            Math.min(step, lh - y),
          );
        }
        g.globalAlpha = 1;
      }
      g.restore();

      g.save();
      surfacePath(g, false);
      g.strokeStyle = 'rgba(120,180,255,0.05)';
      g.lineWidth = 8;
      g.stroke();
      g.lineWidth = 4;
      g.strokeStyle = 'rgba(120,180,255,0.06)';
      g.stroke();
      g.restore();
      for (var i = 1; i < N; i++) {
        var x0 = (i - 1) * STEP,
          x1 = i * STEP,
          sl = Math.abs(hgt[i] - hgt[i - 1]) / STEP,
          dist = Math.abs(x1 - tap.sx) / W;
        var al = 0.16 + Math.min(0.14, sl * 1.2) + Math.max(0, 0.16 - dist * 1.2);
        g.strokeStyle = 'rgba(210,232,255,' + Math.min(1, al) + ')';
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(x0, SURF + hgt[i - 1]);
        g.lineTo(x1, SURF + hgt[i]);
        g.stroke();
      }
    }

    function drawCaustics() {
      var d = cImg.data,
        t = time * 0.004 + 23;
      for (var y = 0; y < CH; y++)
        for (var x = 0; x < CW; x++) {
          var px = (x / CW) * 12.566 - 250,
            py = (y / CH) * 5.65 - 250,
            ix = px,
            iy = py,
            c = 1;
          for (var n = 0; n < 4; n++) {
            var tt = t * (1 - 3.5 / (n + 1));
            var nx = px + Math.cos(tt - ix) + Math.sin(tt + iy),
              ny = py + Math.sin(tt - iy) + Math.cos(tt + ix);
            ix = nx;
            iy = ny;
            var qx = px / (Math.sin(ix + tt) / 0.005),
              qy = py / (Math.cos(iy + tt) / 0.005);
            c += 1 / Math.sqrt(qx * qx + qy * qy);
          }
          c = 1.17 - Math.pow(c / 4, 1.4);
          var v = Math.pow(Math.abs(c), 8) * 255,
            o = (y * CW + x) * 4;
          d[o] = v * 0.55;
          d[o + 1] = v * 0.8;
          d[o + 2] = v;
          d[o + 3] = 255;
        }
      cg.putImageData(cImg, 0, 0);
      var g = gL;
      g.clearRect(0, 0, W * 2, H * 2);
      g.save();
      surfacePath(g, true);
      g.clip();
      g.globalAlpha = 0.14;
      g.drawImage(caustic, 0, SURF, W, Math.max(200, H - SURF));
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'destination-in';
      var f = g.createLinearGradient(0, SURF, 0, H);
      f.addColorStop(0, 'rgba(0,0,0,1)');
      f.addColorStop(0.45, 'rgba(0,0,0,0.35)');
      f.addColorStop(0.75, 'rgba(0,0,0,0.8)');
      f.addColorStop(1, 'rgba(0,0,0,0.25)');
      g.fillStyle = f;
      g.fillRect(0, SURF - 80, W, H);
      g.restore();
    }

    /* draw a stretch of the arc between two flow times, with tapered free ends */
    function drawArc(g, ta, tb, taperA, taperB) {
      if (tb - ta < 0.4) return;
      var n = Math.max(6, Math.ceil((tb - ta) / 0.8)),
        L = [],
        R = [],
        C = [];
      for (var k = 0; k <= n; k++) {
        var t = ta + ((tb - ta) * k) / n,
          p = arcPt(t);
        var vy = G * t,
          sp = Math.sqrt(tap.vx * tap.vx + vy * vy),
          nx = vy / sp,
          ny = -tap.vx / sp;
        var w =
          tap.w0 *
          (0.55 + 0.45 / Math.sqrt(1 + t / 10)) *
          (1 + 0.07 * Math.sin(t * 0.55 - time * 0.55) * Math.min(1, t / 8));
        var e1 = taperA ? Math.min(1, (t - ta) / 3) : 1,
          e2 = taperB ? Math.min(1, (tb - t) / 2) : 1;
        w *= Math.sqrt(Math.max(0.04, Math.min(e1, e2)));
        L.push([p[0] - nx * w, p[1] - ny * w]);
        R.push([p[0] + nx * w, p[1] + ny * w]);
        C.push(p);
      }
      g.save();
      g.beginPath();
      g.moveTo(L[0][0], L[0][1]);
      for (k = 1; k < L.length; k++) g.lineTo(L[k][0], L[k][1]);
      for (k = R.length - 1; k >= 0; k--) g.lineTo(R[k][0], R[k][1]);
      g.closePath();
      var body = g.createLinearGradient(0, C[0][1], 0, C[C.length - 1][1]);
      body.addColorStop(0, 'rgba(200,225,255,0.30)');
      body.addColorStop(1, 'rgba(150,195,250,0.20)');
      g.fillStyle = body;
      g.fill();
      g.clip();
      /* a soft inner highlight running the length of the column */
      g.beginPath();
      for (var k2 = 0; k2 < C.length; k2++) {
        var hx = C[k2][0] + (R[k2][0] - C[k2][0]) * 0.45,
          hy = C[k2][1] + (R[k2][1] - C[k2][1]) * 0.45;
        if (k2) g.lineTo(hx, hy);
        else g.moveTo(hx, hy);
      }
      var hl = g.createLinearGradient(0, C[0][1], 0, C[C.length - 1][1]);
      hl.addColorStop(0, 'rgba(240,248,255,0.55)');
      hl.addColorStop(0.5, 'rgba(230,242,255,0.25)');
      hl.addColorStop(1, 'rgba(230,242,255,0.4)');
      g.strokeStyle = hl;
      g.lineWidth = Math.max(1, 1.6 * U);
      g.filter = 'blur(0.6px)';
      g.stroke();
      g.filter = 'none';
      g.restore();
      /* one crisp edge facing the light, a soft one on the far side */
      g.beginPath();
      g.moveTo(R[0][0], R[0][1]);
      for (k = 1; k < R.length; k++) g.lineTo(R[k][0], R[k][1]);
      g.strokeStyle = 'rgba(240,247,255,0.75)';
      g.lineWidth = 1;
      g.stroke();
      g.beginPath();
      g.moveTo(L[0][0], L[0][1]);
      for (k = 1; k < L.length; k++) g.lineTo(L[k][0], L[k][1]);
      g.strokeStyle = 'rgba(160,200,250,0.35)';
      g.lineWidth = 1;
      g.stroke();
    }

    function drawGlints(g) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      var span = 300 * U;
      for (var x = Math.max(0, tap.sx - span); x < Math.min(W, tap.sx + span); x += STEP) {
        var dist = Math.abs(x - tap.sx) / span,
          sl = slopeAt(x),
          face = x < tap.sx ? -sl : sl;
        var a = Math.max(0, (1 - dist) * (0.03 + face * 1.6)) * (1 - dist);
        if (a < 0.02) continue;
        g.strokeStyle = 'rgba(200,230,255,' + Math.min(0.22, a) + ')';
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(x, surfaceAt(x) + 1);
        g.lineTo(x + STEP, surfaceAt(x + STEP) + 1);
        g.stroke();
      }
      g.restore();
    }

    function drawFx() {
      var g = gF;
      g.clearRect(0, 0, W, H);
      drawGlints(g);
      var tl = landT();
      drawArc(g, 0, stream.connected ? tl : stream.front, false, !stream.connected);
      tails.forEach(function (q) {
        drawArc(g, q.a, q.b, true, false);
      });
      if (stream.blockT !== null && stream.blockT !== undefined) {
        var p = arcPt(stream.blockT);
        /* a thin film wrapping the finger */
        var film = g.createRadialGradient(p[0], p[1] + 2 * U, 0, p[0], p[1] + 2 * U, 11 * U);
        film.addColorStop(0, 'rgba(200,228,255,0.35)');
        film.addColorStop(0.7, 'rgba(170,210,255,0.18)');
        film.addColorStop(1, 'rgba(160,210,255,0)');
        g.fillStyle = film;
        g.beginPath();
        g.ellipse(p[0], p[1] + 2 * U, 11 * U, 6 * U, 0, 0, Math.PI * 2);
        g.fill();
        /* the flow parts and keeps falling as two trickles */
        [-1, 1].forEach(function (side) {
          var sx = p[0] + side * 8 * U,
            sy = p[1] + 3 * U,
            bottom = surfaceAt(sx),
            wob = Math.sin(time * 0.3 + side) * 0.6;
          var tr = g.createLinearGradient(0, sy, 0, bottom);
          tr.addColorStop(0, 'rgba(225,240,255,0.65)');
          tr.addColorStop(1, 'rgba(180,215,255,0.35)');
          g.strokeStyle = tr;
          g.lineWidth = Math.max(1, 2.2 * U);
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(sx, sy);
          g.bezierCurveTo(
            sx + side * 3 * U,
            sy + 20 * U,
            sx + side * 4 * U + wob,
            sy + (bottom - sy) * 0.6,
            sx + side * 5 * U + wob,
            bottom,
          );
          g.stroke();
        });
      }
      if (stream.connected || tails.length) {
        var sy = surfaceAt(tap.sx),
          foam = g.createRadialGradient(tap.sx, sy, 0, tap.sx, sy, 20 * U);
        foam.addColorStop(0, 'rgba(225,242,255,' + (0.32 + Math.random() * 0.08) + ')');
        foam.addColorStop(1, 'rgba(160,210,255,0)');
        g.fillStyle = foam;
        g.beginPath();
        g.ellipse(tap.sx, sy, 20 * U, 5 * U, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.lineCap = 'round';
      drops.forEach(function (d) {
        var spd = Math.hypot(d.vx, d.vy),
          ang = Math.atan2(d.vy, d.vx),
          st = 1 + Math.min(0.6, spd * 0.06);
        g.save();
        g.translate(d.x, d.y);
        g.rotate(ang);
        var bead = g.createRadialGradient(-d.r * 0.25, -d.r * 0.3, 0, 0, 0, d.r * st);
        bead.addColorStop(0, 'rgba(240,248,255,0.75)');
        bead.addColorStop(0.55, 'rgba(170,210,255,0.28)');
        bead.addColorStop(1, 'rgba(150,200,255,0.45)');
        g.fillStyle = bead;
        g.beginPath();
        g.ellipse(0, 0, d.r * st, d.r, 0, 0, 6.283);
        g.fill();
        g.restore();
        g.fillStyle = 'rgba(255,255,255,0.8)';
        g.beginPath();
        g.arc(d.x - d.r * 0.3, d.y - d.r * 0.35, Math.max(0.45, d.r * 0.22), 0, 6.283);
        g.fill();
      });
      bubbles.forEach(function (b) {
        g.strokeStyle = 'rgba(190,225,255,0.42)';
        g.lineWidth = Math.max(0.7, b.r * 0.2);
        g.beginPath();
        g.arc(b.x, b.y, b.r, 0, 6.283);
        g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.7)';
        g.beginPath();
        g.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, Math.max(0.5, b.r * 0.22), 0, 6.283);
        g.fill();
      });
    }

    /* ---------- interaction ---------- */
    function local(e) {
      var r = root.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }
    root.addEventListener('pointermove', function (e) {
      var p = local(e);
      pointer.px = pointer.inside ? pointer.x : p.x;
      pointer.py = pointer.inside ? pointer.y : p.y;
      pointer.x = p.x;
      pointer.y = p.y;
      pointer.inside = true;
      if (reduced) return;
      var vx = pointer.x - pointer.px,
        vy = pointer.y - pointer.py;
      var sy = surfaceAt(p.x),
        was = pointer.py - surfaceAt(pointer.px),
        now = p.y - sy;
      if (Math.abs(now) < 34)
        push(p.x, Math.max(-3, Math.min(3, vy * 0.14 + Math.abs(vx) * 0.02 * Math.sign(now || 1))), 22 * U);
      if (was < 0 !== now < 0 && Math.abs(vy) > 1) {
        push(p.x, Math.max(-6, Math.min(6, vy * 0.3)), 26 * U);
        for (var i = 0; i < Math.min(8, 2 + Math.abs(vy) * 0.5); i++)
          drops.push({
            x: p.x + (Math.random() - 0.5) * 10,
            y: sy - 2,
            vx: vx * 0.15 + (Math.random() - 0.5) * 3 * U,
            vy: -(1 + Math.random() * Math.min(5, Math.abs(vy) * 0.35)) * U,
            r: (0.8 + Math.random() * 1.4) * U,
          });
        if (now > 0)
          for (var j = 0; j < 4; j++)
            bubbles.push(
              makeBubble(
                p.x + (Math.random() - 0.5) * 14,
                sy + 6 + Math.random() * 16,
                1 + Math.random() * 2.2,
                0.8,
              ),
            );
      }
      if (now > 40 && Math.hypot(vx, vy) > 6 && Math.random() < 0.3)
        bubbles.push(makeBubble(p.x, p.y, 0.8 + Math.random() * 1.6, 0));
    });
    root.addEventListener('pointerleave', function () {
      pointer.inside = false;
    });
    root.addEventListener('pointerdown', function (e) {
      if (reduced || e.target.closest('a,button')) return;
      var p = local(e),
        sy = surfaceAt(p.x);
      if (p.y < sy - 8) drops.push({ x: p.x, y: p.y, vx: 0, vy: 0, r: 3.4 * U });
      else
        for (var i = 0; i < 12; i++)
          bubbles.push(
            makeBubble(
              p.x + (Math.random() - 0.5) * 18,
              p.y + Math.random() * 10,
              0.8 + Math.random() * 3,
              0,
            ),
          );
    });
    root.querySelectorAll('.of-links a, .of-big').forEach(function (a) {
      a.addEventListener('pointerenter', function () {
        if (reduced) return;
        var r = a.getBoundingClientRect(),
          fr = root.getBoundingClientRect();
        for (var i = 0; i < 3; i++)
          bubbles.push(
            makeBubble(
              r.left - fr.left + Math.random() * Math.min(r.width, 60),
              r.top - fr.top + r.height * 0.5 + Math.random() * 6,
              0.8 + Math.random() * 1.4,
              0,
            ),
          );
      });
    });
    var topLink = root.querySelector('[data-of-top]');
    if (topLink)
      topLink.addEventListener('click', function (e) {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
      });

    function stop() {
      running = false;
    }

    /* reveal: the deep water rises over the section above as the footer scrolls in */
    var rq = 0;
    function reveal() {
      rq = 0;
      var r = root.getBoundingClientRect(),
        vh = window.innerHeight || 800;
      if (r.top > vh * 1.2 || r.bottom < 0) return;
      var rv = reduced ? 1 : Math.max(0, Math.min(1, (vh - r.top) / (vh * 0.65)));
      root.style.setProperty('--rv', rv.toFixed(3));
      if (rv > 0.35) root.classList.add('is-in');
    }
    root.classList.add('of--js');
    window.addEventListener(
      'scroll',
      function () {
        if (!rq) rq = requestAnimationFrame(reveal);
      },
      { passive: true },
    );
    reveal();

    var navs = root.querySelectorAll('.of-nav');
    function syncNav(initial) {
      var m = root.clientWidth < 768;
      navs.forEach(function (d) {
        if (!m) d.open = true;
        else if (initial) d.open = false;
      });
    }
    /* Robust start-up: wait for a real size, rebuild on any size change, never let one bad frame stop the loop. */
    var ready = false,
      rt,
      lastH = 0,
      lastW = 0,
      visible = false;
    function safe(fn) {
      try {
        fn();
      } catch (e) {
        if (window.console) console.warn('footer scene:', e);
      }
    }
    function sized() {
      return root.clientWidth > 40 && root.offsetHeight > 40;
    }
    function build() {
      if (!sized()) return false;
      safe(function () {
        syncNav(!ready);
      });
      safe(layout);
      if (!ready)
        for (var w = 0; w < 120; w++)
          safe(function () {
            physics(1);
          });
      safe(drawCaustics);
      safe(drawScene);
      safe(drawFx);
      lastH = root.offsetHeight;
      lastW = root.clientWidth;
      ready = true;
      if (visible) start();
      return true;
    }
    function relayout() {
      clearTimeout(rt);
      rt = setTimeout(function () {
        reveal();
        if (root.clientWidth !== lastW || root.offsetHeight !== lastH || !ready) build();
      }, 120);
    }

    var frame = function (now) {
      if (!running) return;
      var dt = last ? Math.min((now - last) / 16.667, 2.2) : 1;
      last = now;
      time += dt;
      safe(function () {
        physics(dt);
      });
      if ((frameCount++ & 1) === 0) safe(drawCaustics);
      safe(drawScene);
      safe(drawFx);
      requestAnimationFrame(frame);
    };
    var start = function () {
      if (running || !ready || reduced) return;
      running = true;
      last = 0;
      requestAnimationFrame(frame);
    };

    if ('ResizeObserver' in window) new ResizeObserver(relayout).observe(root);
    window.addEventListener('resize', relayout);
    window.addEventListener('load', relayout);
    navs.forEach(function (d) {
      d.addEventListener('toggle', relayout);
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) {
        visible = en[0].isIntersecting;
        if (visible) start();
        else stop();
      }).observe(root);
    } else visible = true;
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop();
      else if (visible) start();
    });
    build();
    var poll = 0,
      pt = setInterval(function () {
        if (ready || ++poll > 40) {
          clearInterval(pt);
          return;
        }
        build();
      }, 250);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
