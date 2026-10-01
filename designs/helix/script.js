/* Helix — Mohamed Mostafa
   Vanilla JS: DNA helix canvas, drifting sequences, nav, reveals, count-ups. */
(function () {
  'use strict';

  window.HELIX_READY = true;
  var root = document.documentElement;
  root.classList.add('js');

  var reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  var reduced = reduceMQ.matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  var BASES = 'ACGT';
  var NT = { A: '#5ef2c4', C: '#6fd3ff', G: '#b49cff', T: '#ffb27a' };
  var COMP = { A: 'T', T: 'A', C: 'G', G: 'C' };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smoothstep(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

  // Small deterministic PRNG so decorative sequences are stable between loads.
  function prng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function offsetWithin(el, ancestor) {
    var x = 0, y = 0, n = el;
    while (n && n !== ancestor) {
      x += n.offsetLeft;
      y += n.offsetTop;
      n = n.offsetParent;
    }
    return { x: x, y: y, w: el.offsetWidth, h: el.offsetHeight };
  }

  /* ------------------------------------------------------------------
     Barcodes (decorative nucleotide strips)
     ------------------------------------------------------------------ */
  Array.prototype.forEach.call(document.querySelectorAll('.barcode'), function (el) {
    var rnd = prng(parseInt(el.getAttribute('data-seed'), 10) || 1);
    var n = parseInt(el.getAttribute('data-count'), 10) || 34;
    var frag = document.createDocumentFragment();
    for (var i = 0; i < n; i++) {
      var b = BASES[Math.floor(rnd() * 4)];
      var bar = document.createElement('i');
      bar.style.setProperty('--c', NT[b]);
      bar.style.setProperty('--o', (0.3 + rnd() * 0.6).toFixed(2));
      bar.style.setProperty('--i', i);
      frag.appendChild(bar);
    }
    el.appendChild(frag);
  });

  /* ------------------------------------------------------------------
     Drifting sequence field in the hero background
     ------------------------------------------------------------------ */
  var hero = document.querySelector('.hero');
  var field = document.querySelector('.seq-field');
  if (field && hero) {
    var rndS = prng(20240901);
    var rows = clamp(Math.round(hero.offsetHeight / 50), 10, 30);
    var html = '';
    for (var r = 0; r < rows; r++) {
      var s = '';
      for (var c = 0; c < 150; c++) {
        var ch = BASES[Math.floor(rndS() * 4)];
        s += rndS() < 0.035 ? '<b>' + ch + '</b>' : ch;
      }
      var dur = (110 + rndS() * 120).toFixed(0);
      html += '<div class="seq-row" style="--dur:' + dur + 's;--dir:' + (r % 2 ? 'reverse' : 'normal') + '">' +
        '<span>' + s + '</span><span>' + s + '</span></div>';
    }
    field.innerHTML = html;
  }

  /* ------------------------------------------------------------------
     Role "decode" — letters resolve out of A/C/G/T
     ------------------------------------------------------------------ */
  var roleEl = document.querySelector('[data-decode]');
  if (roleEl && !reduced) {
    var finalText = roleEl.textContent.trim();
    roleEl.textContent = '';
    var srSpan = document.createElement('span');
    srSpan.className = 'sr-only';
    srSpan.textContent = finalText;
    var visSpan = document.createElement('span');
    visSpan.setAttribute('aria-hidden', 'true');
    roleEl.appendChild(srSpan);
    roleEl.appendChild(visSpan);

    var scramble = function (from) {
      var out = '';
      for (var i = from; i < finalText.length; i++) {
        out += finalText[i] === ' ' ? ' ' : BASES[Math.floor(Math.random() * 4)];
      }
      return out;
    };
    var t0 = null, lastSwap = 0, DELAY = 650, DUR = 1300;
    var decodeFrame = function (t) {
      if (t0 === null) t0 = t;
      var p = clamp((t - t0 - DELAY) / DUR, 0, 1);
      var n = Math.floor(p * finalText.length);
      if (t - lastSwap > 55 || p >= 1) {
        lastSwap = t;
        visSpan.innerHTML = '';
        visSpan.appendChild(document.createTextNode(finalText.slice(0, n)));
        if (n < finalText.length) {
          var tail = document.createElement('span');
          tail.className = 'decoding';
          tail.textContent = scramble(n);
          visSpan.appendChild(tail);
        }
      }
      if (p < 1) requestAnimationFrame(decodeFrame);
      else visSpan.textContent = finalText;
    };
    visSpan.textContent = finalText;
    requestAnimationFrame(decodeFrame);
  }

  /* ------------------------------------------------------------------
     Navigation: scrolled state, mobile menu, active section indicator
     ------------------------------------------------------------------ */
  var nav = document.getElementById('nav');
  var toggle = nav ? nav.querySelector('.nav-toggle') : null;
  var navLinks = nav ? Array.prototype.slice.call(nav.querySelectorAll('.nav-links a')) : [];
  var indicator = nav ? nav.querySelector('.nav-indicator') : null;

  function setMenu(open) {
    if (!nav || !toggle) return;
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    var label = toggle.querySelector('.sr-only');
    if (label) label.textContent = open ? 'Close menu' : 'Menu';
  }
  if (toggle) {
    toggle.addEventListener('click', function () { setMenu(!nav.classList.contains('is-open')); });
    navLinks.forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) { setMenu(false); toggle.focus(); }
    });
    document.addEventListener('click', function (e) {
      if (nav.classList.contains('is-open') && !nav.contains(e.target)) setMenu(false);
    });
  }

  var activeLink = null;
  function placeIndicator() {
    if (!indicator) return;
    if (!activeLink || !activeLink.offsetWidth) { indicator.classList.remove('is-visible'); return; }
    indicator.style.setProperty('--x', activeLink.offsetLeft + 'px');
    indicator.style.setProperty('--w', activeLink.offsetWidth + 'px');
    indicator.classList.add('is-visible');
  }
  function setActive(id) {
    var next = null;
    navLinks.forEach(function (a) {
      var on = id && a.getAttribute('href') === '#' + id;
      a.classList.toggle('is-active', !!on);
      if (on) { a.setAttribute('aria-current', 'true'); next = a; } else a.removeAttribute('aria-current');
    });
    activeLink = next;
    placeIndicator();
  }

  var sections = navLinks.map(function (a) { return document.querySelector(a.getAttribute('href')); }).filter(Boolean);
  if ('IntersectionObserver' in window && sections.length) {
    var inBand = {};
    var bandIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { inBand[en.target.id] = en.isIntersecting; });
      if (inBand.top) { setActive(null); return; }
      for (var i = 0; i < sections.length; i++) {
        if (inBand[sections[i].id]) { setActive(sections[i].id); return; }
      }
    }, { rootMargin: '-42% 0px -55% 0px' });
    sections.forEach(function (s) { bandIO.observe(s); });
    if (hero) bandIO.observe(hero);
  }

  /* ------------------------------------------------------------------
     Scroll reveals (+ count-ups)
     ------------------------------------------------------------------ */
  var revealEls = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
  var siblingIndex = new Map();
  revealEls.forEach(function (el) {
    var p = el.parentElement;
    var i = siblingIndex.get(p) || 0;
    siblingIndex.set(p, i + 1);
    el.style.setProperty('--d', (Math.min(i, 5) * 0.09).toFixed(2) + 's');
  });
  Array.prototype.forEach.call(document.querySelectorAll('.chips'), function (list) {
    Array.prototype.forEach.call(list.children, function (li, i) { li.style.setProperty('--i', i); });
  });

  function countUp(stat) {
    var el = stat.querySelector('.count');
    if (!el || reduced) return;
    var to = parseFloat(el.getAttribute('data-to'));
    var dec = parseInt(el.getAttribute('data-decimals'), 10) || 0;
    var delay = (parseFloat(stat.style.getPropertyValue('--d')) || 0) * 1000 + 150;
    el.textContent = (0).toFixed(dec);
    setTimeout(function () {
      var start = performance.now(), DUR = 1900;
      var step = function (now) {
        var p = clamp((now - start) / DUR, 0, 1);
        var e = 1 - Math.pow(1 - p, 4);
        el.textContent = (to * e).toFixed(dec);
        if (p < 1) requestAnimationFrame(step);
        else el.textContent = to.toFixed(dec);
      };
      requestAnimationFrame(step);
    }, delay);
  }

  function reveal(el) {
    el.classList.add('is-in');
    var settle = (parseFloat(el.style.getPropertyValue('--d')) || 0) * 1000 + 1400;
    setTimeout(function () { el.classList.add('is-done'); }, el.classList.contains('skill-group') ? settle + 900 : settle);
    if (el.classList.contains('stat')) countUp(el);
  }

  if (reduced || !('IntersectionObserver' in window)) {
    revealEls.forEach(function (el) { el.classList.add('is-in'); });
  } else {
    var revealIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { reveal(en.target); revealIO.unobserve(en.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    revealEls.forEach(function (el) { revealIO.observe(el); });
  }

  /* ------------------------------------------------------------------
     Pointer spotlight on cards
     ------------------------------------------------------------------ */
  if (finePointer) {
    Array.prototype.forEach.call(document.querySelectorAll('.card, .stat, .skill-group, .tl-card, .affiliations'), function (el) {
      el.classList.add('spot');
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        el.style.setProperty('--mx', (e.clientX - r.left).toFixed(0) + 'px');
        el.style.setProperty('--my', (e.clientY - r.top).toFixed(0) + 'px');
      }, { passive: true });
    });
  }

  /* ------------------------------------------------------------------
     Scroll-driven bits: nav state, timeline progress, hero parallax
     ------------------------------------------------------------------ */
  var heroBg = document.querySelector('.hero-bg');
  var timelines = Array.prototype.slice.call(document.querySelectorAll('.timeline'));
  var scrollTicking = false;

  function onScrollFrame() {
    scrollTicking = false;
    var y = window.pageYOffset || 0;
    var vh = window.innerHeight;
    if (nav) {
      nav.classList.toggle('is-scrolled', y > 12);
      var maxY = Math.max(1, document.documentElement.scrollHeight - vh);
      nav.style.setProperty('--progress', clamp(y / maxY, 0, 1).toFixed(4));
    }

    for (var i = 0; i < timelines.length; i++) {
      var r = timelines[i].getBoundingClientRect();
      var p = clamp((vh * 0.62 - r.top) / Math.max(r.height, 1), 0, 1);
      timelines[i].style.setProperty('--p', p.toFixed(4));
    }

    if (heroBg && hero && !reduced) {
      var h = hero.offsetHeight;
      if (y < h * 1.1) {
        heroBg.style.transform = 'translate3d(0,' + (y * 0.32).toFixed(1) + 'px,0)';
        heroBg.style.opacity = clamp(1 - y / (h * 0.95), 0, 1).toFixed(3);
      }
    }
    if (helix) helix.onScroll(y);
  }
  function requestScrollFrame() {
    if (!scrollTicking) { scrollTicking = true; requestAnimationFrame(onScrollFrame); }
  }
  window.addEventListener('scroll', requestScrollFrame, { passive: true });
  window.addEventListener('resize', function () { requestScrollFrame(); placeIndicator(); });

  /* ------------------------------------------------------------------
     DNA double helix (canvas)
     ------------------------------------------------------------------ */
  var helix = null;

  function createHelix(canvas) {
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    var disc = hero.querySelector('.portrait-disc');
    var textBlock = hero.querySelector('.hero-text');

    var W = 0, H = 0, dpr = 1;
    var cx = 0, cy = 0, R = 100, spacing = 34, k = 0.02, N = 0, F = 1200;
    var baseAngle = -0.95, baseTilt = 0.2, fadeFloor = 0.12, mobile = false;
    var topFade0 = -40, topFade1 = 90;
    var textRect = { l: 0, t: 0, r: 0, b: 0 };
    var seq = [];
    var DELTA = Math.PI * 0.8; // offset between strands → major / minor grooves
    var SUB = 4; // backbone sub-samples per base pair

    var ptr = { x: 0, y: 0, tx: 0, ty: 0 };
    var phase = 0, scrollPhase = 0, angle = baseAngle, tilt = baseTilt;
    var running = false, visible = true, raf = 0, last = 0;

    var sprites = {};
    function sprite(color) {
      var c = document.createElement('canvas');
      c.width = c.height = 64;
      var g = c.getContext('2d');
      var grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grd.addColorStop(0, color);
      grd.addColorStop(0.18, color);
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, 64, 64);
      return c;
    }
    ['A', 'C', 'G', 'T'].forEach(function (b) { sprites[b] = sprite(NT[b]); });
    sprites.s0 = sprite('#8ff7dc');
    sprites.s1 = sprite('#8fdcff');
    sprites.mote = sprite('#bffbea');

    // Ambient motes (plankton-like glints)
    var motes = [];
    var rndM = prng(77);
    for (var m = 0; m < 46; m++) {
      motes.push({ x: rndM(), y: rndM(), z: 0.3 + rndM() * 0.7, vy: 0.004 + rndM() * 0.01, ph: rndM() * 6.28, sp: 0.6 + rndM() * 1.4 });
    }

    // Item pool for depth sorting
    var pool = [], items = [];
    function item() {
      var it = pool[items.length];
      if (!it) { it = { z: 0, kind: 0, x1: 0, y1: 0, x2: 0, y2: 0, w: 0, a: 0, col: '', b: '' }; pool.push(it); }
      items.push(it);
      return it;
    }
    function byZ(a, b) { return a.z - b.z; }

    function layout() {
      var rect = canvas.getBoundingClientRect();
      W = Math.max(1, rect.width);
      H = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);

      mobile = W < 880;
      var d = offsetWithin(disc, hero);
      cx = d.x + d.w / 2;
      cy = d.y + d.h / 2;
      var t = offsetWithin(textBlock, hero);
      textRect = { l: t.x - 24, t: t.y - 24, r: t.x + t.w + 24, b: t.y + t.h + 24 };

      R = mobile ? clamp(d.w * 0.3, 60, 92) : clamp(d.w * 0.33, 90, 140);
      spacing = R * 0.36;
      k = (Math.PI * 2) / (spacing * 10.5);
      baseAngle = mobile ? -1.2 : -0.98;
      baseTilt = mobile ? 0.14 : 0.2;
      fadeFloor = mobile ? 0.1 : 0.13;
      topFade0 = mobile ? 10 : 0;
      topFade1 = mobile ? 170 : 150;
      F = Math.max(W, H) * 1.1;
      var L = Math.hypot(W, H) * 1.35;
      N = Math.ceil(L / spacing);
      if (seq.length !== N) {
        var rnd = prng(1907);
        seq = [];
        for (var i = 0; i < N; i++) seq.push(BASES[Math.floor(rnd() * 4)]);
      }
    }

    // fade the helix where it passes behind the text block
    function fadeAt(x, y) {
      var dx = Math.max(textRect.l - x, 0, x - textRect.r);
      var dy = Math.max(textRect.t - y, 0, y - textRect.b);
      var dist = dx > 0 && dy > 0 ? Math.sqrt(dx * dx + dy * dy) : dx + dy;
      var f = fadeFloor + (1 - fadeFloor) * smoothstep(0, 170, dist);
      // gentle fade towards top / bottom canvas edges
      f *= smoothstep(topFade0, topFade1, y) * (1 - smoothstep(H - 160, H + 20, y));
      return f;
    }

    var P = { x: 0, y: 0, z: 0, s: 1, d: 0 };
    var ux, uy, vx, vy, ct, st;
    function project(s, th) {
      var c = Math.cos(th), sn = Math.sin(th);
      var px = s * ux * ct + R * c * vx - R * sn * st * vy;
      var py = s * uy * ct + R * c * vy + R * sn * st * vx;
      var pz = s * st + R * sn * ct;
      var sc = F / (F - pz);
      P.x = cx + px * sc;
      P.y = cy + py * sc;
      P.z = pz;
      P.s = sc;
      P.d = 0.5 + 0.5 * sn; // 0 = back of helix, 1 = front
    }

    var strandA = [], strandB = [];
    function sample(arr, idx, s, th) {
      project(s, th);
      var o = arr[idx] || (arr[idx] = { x: 0, y: 0, z: 0, s: 1, d: 0, f: 1 });
      o.x = P.x; o.y = P.y; o.z = P.z; o.s = P.s; o.d = P.d;
      o.f = fadeAt(P.x, P.y);
      return o;
    }

    function render(dt) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      ux = Math.cos(angle); uy = Math.sin(angle);
      vx = -uy; vy = ux;
      ct = Math.cos(tilt); st = Math.sin(tilt);

      var tw = phase + scrollPhase;
      var half = (N - 1) / 2;
      var M = (N - 1) * SUB + 1;

      // backbone samples
      for (var j = 0; j < M; j++) {
        var s = (j / SUB - half) * spacing;
        var th = s * k + tw;
        sample(strandA, j, s, th);
        sample(strandB, j, s, th + DELTA);
      }

      items.length = 0;
      var pad = 60;
      function onScreen(a, b) {
        return !((a.x < -pad && b.x < -pad) || (a.x > W + pad && b.x > W + pad) ||
                 (a.y < -pad && b.y < -pad) || (a.y > H + pad && b.y > H + pad));
      }

      // backbone segments
      for (j = 0; j < M - 1; j++) {
        for (var sIdx = 0; sIdx < 2; sIdx++) {
          var arr = sIdx ? strandB : strandA;
          var a = arr[j], b = arr[j + 1];
          if (!onScreen(a, b)) continue;
          var dd = (a.d + b.d) * 0.5;
          var it = item();
          it.kind = 0;
          it.z = (a.z + b.z) * 0.5;
          it.x1 = a.x; it.y1 = a.y; it.x2 = b.x; it.y2 = b.y;
          it.w = (1 + 2.6 * dd) * a.s;
          it.a = (0.16 + 0.84 * Math.pow(dd, 1.3)) * Math.min(a.f, b.f);
          it.col = sIdx ? '#86dcff' : '#86f5d8';
        }
      }

      // base pairs (rungs) + phosphate beads
      for (var i = 0; i < N; i++) {
        var A = strandA[i * SUB], B = strandB[i * SUB];
        if (!onScreen(A, B)) continue;
        var base = seq[i], comp = COMP[base];
        var mx = (A.x + B.x) * 0.5, my = (A.y + B.y) * 0.5;
        var f = Math.min(A.f, B.f);
        var rd = (A.d + B.d) * 0.5;
        var ra = (0.12 + 0.7 * Math.pow(rd, 1.2)) * f;

        it = item(); it.kind = 1; it.z = (A.z * 0.65 + B.z * 0.35) - 0.5;
        it.x1 = A.x; it.y1 = A.y; it.x2 = mx; it.y2 = my;
        it.w = (1.1 + 2.2 * rd) * A.s; it.a = ra; it.col = NT[base];

        it = item(); it.kind = 1; it.z = (B.z * 0.65 + A.z * 0.35) - 0.5;
        it.x1 = mx; it.y1 = my; it.x2 = B.x; it.y2 = B.y;
        it.w = (1.1 + 2.2 * rd) * B.s; it.a = ra; it.col = NT[comp];

        // nucleotide letters beside front-facing bases
        var ox = (A.x - mx), oy = (A.y - my), ol = Math.sqrt(ox * ox + oy * oy) || 1;
        ox /= ol; oy /= ol;
        if (A.d > 0.86 && A.f > 0.45) {
          it = item(); it.kind = 3; it.z = A.z + 1;
          it.x1 = A.x + ox * 14 * A.s; it.y1 = A.y + oy * 14 * A.s;
          it.a = A.f * smoothstep(0.86, 0.98, A.d) * 0.8; it.col = base;
        }
        if (B.d > 0.86 && B.f > 0.45) {
          it = item(); it.kind = 3; it.z = B.z + 1;
          it.x1 = B.x - ox * 14 * B.s; it.y1 = B.y - oy * 14 * B.s;
          it.a = B.f * smoothstep(0.86, 0.98, B.d) * 0.8; it.col = comp;
        }

        it = item(); it.kind = 2; it.z = A.z + 0.5;
        it.x1 = A.x; it.y1 = A.y; it.w = (1.4 + 2.6 * A.d) * A.s;
        it.a = (0.2 + 0.8 * A.d) * A.f; it.col = '#c9fff0'; it.b = 's0'; it.x2 = A.d;

        it = item(); it.kind = 2; it.z = B.z + 0.5;
        it.x1 = B.x; it.y1 = B.y; it.w = (1.4 + 2.6 * B.d) * B.s;
        it.a = (0.2 + 0.8 * B.d) * B.f; it.col = '#c9f0ff'; it.b = 's1'; it.x2 = B.d;
      }

      items.sort(byZ);

      // ambient motes (behind)
      ctx.globalCompositeOperation = 'lighter';
      for (var q = 0; q < motes.length; q++) {
        var mo = motes[q];
        if (dt) {
          mo.y -= mo.vy * dt * 0.35 * mo.z;
          if (mo.y < -0.05) { mo.y = 1.05; mo.x = Math.random(); }
          mo.ph += dt * mo.sp;
        }
        var mxp = mo.x * W, myp = mo.y * H;
        var ma = (0.25 + 0.35 * Math.sin(mo.ph)) * mo.z * fadeAt(mxp, myp);
        if (ma <= 0.01) continue;
        var ms = 10 * mo.z;
        ctx.globalAlpha = ma;
        ctx.drawImage(sprites.mote, mxp - ms / 2, myp - ms / 2, ms, ms);
      }
      ctx.globalCompositeOperation = 'source-over';

      // depth-sorted strands, rungs and beads
      ctx.lineCap = 'round';
      ctx.font = '500 ' + (mobile ? 9 : 10.5) + 'px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (q = 0; q < items.length; q++) {
        it = items[q];
        if (it.a <= 0.01) continue;
        ctx.globalAlpha = it.a;
        if (it.kind === 2) {
          ctx.fillStyle = it.col;
          ctx.beginPath();
          ctx.arc(it.x1, it.y1, it.w, 0, 6.2832);
          ctx.fill();
        } else if (it.kind === 3) {
          ctx.fillStyle = NT[it.col];
          ctx.fillText(it.col, it.x1, it.y1);
        } else {
          ctx.lineCap = it.kind === 0 ? 'butt' : 'round';
          ctx.strokeStyle = it.col;
          ctx.lineWidth = it.w;
          ctx.beginPath();
          ctx.moveTo(it.x1, it.y1);
          ctx.lineTo(it.x2, it.y2);
          ctx.stroke();
        }
      }

      // bioluminescent glow on front-facing beads
      ctx.globalCompositeOperation = 'lighter';
      for (q = 0; q < items.length; q++) {
        it = items[q];
        if (it.kind !== 2 || it.x2 < 0.45 || it.a < 0.05) continue;
        var gs = it.w * 9;
        ctx.globalAlpha = it.a * 0.38 * (it.x2 - 0.45) * 1.8;
        ctx.drawImage(sprites[it.b], it.x1 - gs / 2, it.y1 - gs / 2, gs, gs);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }

    function loop(now) {
      raf = 0;
      if (!running) return;
      var dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;

      ptr.x += (ptr.tx - ptr.x) * Math.min(1, dt * 3);
      ptr.y += (ptr.ty - ptr.y) * Math.min(1, dt * 3);
      angle = baseAngle + ptr.x * 0.07;
      tilt = baseTilt + ptr.y * 0.16;
      phase += dt * (0.42 + ptr.x * 0.16);

      render(dt);
      raf = requestAnimationFrame(loop);
    }

    function start() {
      if (reduced) { running = false; return; }
      var shouldRun = visible && !document.hidden;
      if (shouldRun && !running) {
        running = true;
        last = 0;
        if (!raf) raf = requestAnimationFrame(loop);
      } else if (!shouldRun && running) {
        running = false;
        if (raf) { cancelAnimationFrame(raf); raf = 0; }
      }
      hero.classList.toggle('is-paused', !shouldRun);
    }

    function staticFrame() {
      angle = baseAngle; tilt = baseTilt;
      render(0);
    }

    function relayout() {
      layout();
      if (reduced || !running) staticFrame();
    }

    // Observers
    var resizeQueued = false;
    function queueRelayout() {
      if (resizeQueued) return;
      resizeQueued = true;
      requestAnimationFrame(function () { resizeQueued = false; relayout(); });
    }
    if ('ResizeObserver' in window) new ResizeObserver(queueRelayout).observe(hero);
    else window.addEventListener('resize', queueRelayout);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(queueRelayout);
    window.addEventListener('load', function () { setTimeout(queueRelayout, 1300); });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        start();
      }, { rootMargin: '80px 0px' }).observe(hero);
    }
    document.addEventListener('visibilitychange', start);

    window.addEventListener('pointermove', function (e) {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      ptr.tx = clamp((e.clientX / window.innerWidth - 0.5) * 2, -1, 1);
      ptr.ty = clamp((e.clientY / window.innerHeight - 0.5) * 2, -1, 1);
    }, { passive: true });

    layout();
    staticFrame();
    start();

    return {
      onScroll: function (y) {
        scrollPhase = reduced ? 0 : y * 0.0045;
      },
      setReduced: function () {
        if (reduced) { running = false; if (raf) { cancelAnimationFrame(raf); raf = 0; } staticFrame(); }
        else start();
      }
    };
  }

  var helixCanvas = document.querySelector('.helix-canvas');
  if (helixCanvas && hero) {
    try { helix = createHelix(helixCanvas); } catch (err) { helix = null; }
  }

  var onReduceChange = function (e) {
    reduced = e.matches;
    if (helix) helix.setReduced();
    if (reduced) revealEls.forEach(function (el) { el.classList.add('is-in'); });
  };
  if (reduceMQ.addEventListener) reduceMQ.addEventListener('change', onReduceChange);
  else if (reduceMQ.addListener) reduceMQ.addListener(onReduceChange);

  onScrollFrame();
})();
