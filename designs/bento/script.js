/* Bento — progressive enhancements. Everything here is optional: the page is
   fully readable without it (see the `js` class guard in index.html). */
(function () {
  'use strict';

  var root = document.documentElement;
  var reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  var fineMQ = window.matchMedia('(hover: hover) and (pointer: fine)');
  var cards = Array.prototype.slice.call(document.querySelectorAll('.card'));
  // If the fallback timer already removed `js`, behave as a static page.
  var animate = root.classList.contains('js') && !reduceMQ.matches;

  function raf(fn) { return window.requestAnimationFrame(fn); }

  /* ------------------------------------------------------------------
     Count-up numbers (stat cards)
     ------------------------------------------------------------------ */
  var counters = Array.prototype.slice.call(document.querySelectorAll('[data-count]'));

  function fmt(v, dec) { return v.toFixed(dec); }

  if (animate) {
    counters.forEach(function (el) {
      el.textContent = fmt(parseFloat(el.dataset.from || '0'), +el.dataset.decimals || 0);
    });
  }

  function countUp(el, delay) {
    var end = parseFloat(el.dataset.count);
    var start = parseFloat(el.dataset.from || '0');
    var dec = +el.dataset.decimals || 0;
    var dur = 1700;
    var t0 = 0;
    var finished = false;
    function finish() { finished = true; el.textContent = fmt(end, dec); }
    function step() {
      if (finished) return;
      var p = Math.min((performance.now() - t0) / dur, 1);
      var e = p === 1 ? 1 : 1 - Math.pow(2, -10 * p); // easeOutExpo
      el.textContent = fmt(start + (end - start) * e, dec);
      if (p < 1) raf(step); else finished = true;
    }
    window.setTimeout(function () { t0 = performance.now(); raf(step); }, delay + 200);
    // safety net: always land on the real value even if frames are throttled
    window.setTimeout(finish, delay + 200 + dur + 400);
  }

  function onReveal(card, delay) {
    var nums = card.querySelectorAll('[data-count]');
    for (var i = 0; i < nums.length; i++) countUp(nums[i], delay);
  }

  /* ------------------------------------------------------------------
     Staggered load-in + scroll reveal
     ------------------------------------------------------------------ */
  function revealAll() {
    cards.forEach(function (c) { c.classList.add('is-in'); });
  }

  function revealBatch(list) {
    // reading layout here also guarantees the hidden "before" style is computed,
    // so the transition always runs
    var items = list.map(function (c) { return { c: c, r: c.getBoundingClientRect() }; });
    // visual order: row first, then column
    items.sort(function (a, b) {
      return Math.abs(a.r.top - b.r.top) > 24 ? a.r.top - b.r.top : a.r.left - b.r.left;
    });
    items.forEach(function (it, i) {
      var d = Math.min(i * 75, 650);
      it.c.style.setProperty('--d', d + 'ms');
      it.c.classList.add('is-in');
      onReveal(it.c, d);
      // once the entrance has finished, drop its transitions so the final state is
      // guaranteed even if the compositor was throttled (headless, low-power mode)
      window.setTimeout(function () { it.c.classList.add('is-done'); }, d + 1900);
    });
  }

  try {
    if (!animate || !('IntersectionObserver' in window)) {
      revealAll();
    } else {
      // cards already on screen animate in immediately (no observer round-trip)
      var vh = window.innerHeight || document.documentElement.clientHeight;
      var initial = [], later = [];
      cards.forEach(function (c) {
        var r = c.getBoundingClientRect();
        (r.top < vh * 0.96 && r.bottom > 0 ? initial : later).push(c);
      });
      revealBatch(initial);

      var io = new IntersectionObserver(function (entries) {
        var batch = [];
        entries.forEach(function (e) {
          if (e.isIntersecting) { batch.push(e.target); io.unobserve(e.target); }
        });
        if (batch.length) revealBatch(batch);
      }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
      later.forEach(function (c) { io.observe(c); });
    }
  } catch (err) {
    revealAll();
    root.classList.remove('js');
  }
  // the entrance system is up — tell the guard in <head> not to fall back
  window.__bentoReady = true;

  /* ------------------------------------------------------------------
     Cursor spotlight on card borders/backgrounds (fine pointers only)
     ------------------------------------------------------------------ */
  var bento = document.querySelector('.bento');
  if (bento && fineMQ.matches) {
    var px = -9999, py = -9999, frame = 0;
    var update = function () {
      frame = 0;
      var rects = cards.map(function (c) { return c.getBoundingClientRect(); });
      for (var i = 0; i < cards.length; i++) {
        var r = rects[i], c = cards[i];
        var x = px - r.left, y = py - r.top;
        var near = x > -420 && y > -420 && x < r.width + 420 && y < r.height + 420;
        if (!near) {
          if (c.__lit) { c.style.setProperty('--mx', '-999px'); c.style.setProperty('--my', '-999px'); c.__lit = false; }
          continue;
        }
        c.__lit = true;
        c.style.setProperty('--mx', x.toFixed(1) + 'px');
        c.style.setProperty('--my', y.toFixed(1) + 'px');
      }
    };
    var schedule = function () { if (!frame) frame = raf(update); };
    document.addEventListener('pointermove', function (e) {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      px = e.clientX; py = e.clientY; schedule();
    }, { passive: true });
    window.addEventListener('scroll', schedule, { passive: true });
    bento.addEventListener('pointerenter', function () { bento.classList.add('is-pointer'); });
    bento.addEventListener('pointerleave', function () { bento.classList.remove('is-pointer'); });
  }

  /* ------------------------------------------------------------------
     Gentle 3D tilt for small cards (fine pointers, motion allowed)
     ------------------------------------------------------------------ */
  if (animate && fineMQ.matches) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-tilt]'), function (card) {
      var lx = 0, ly = 0, f = 0;
      var apply = function () {
        f = 0;
        var r = card.getBoundingClientRect();
        var nx = Math.max(-0.5, Math.min(0.5, (lx - r.left) / r.width - 0.5));
        var ny = Math.max(-0.5, Math.min(0.5, (ly - r.top) / r.height - 0.5));
        var max = r.width > 480 ? 2.5 : 6; // degrees
        card.style.setProperty('--ry', (nx * max).toFixed(2) + 'deg');
        card.style.setProperty('--rx', (-ny * max).toFixed(2) + 'deg');
        card.style.setProperty('--nx', (-nx).toFixed(3));
        card.style.setProperty('--ny', (-ny).toFixed(3));
      };
      card.addEventListener('pointerenter', function () { card.classList.add('is-tilting'); });
      card.addEventListener('pointermove', function (e) {
        lx = e.clientX; ly = e.clientY;
        if (!f) f = raf(apply);
      }, { passive: true });
      card.addEventListener('pointerleave', function () {
        if (f) { window.cancelAnimationFrame(f); f = 0; }
        card.classList.remove('is-tilting');
        ['--rx', '--ry'].forEach(function (p) { card.style.setProperty(p, '0deg'); });
        ['--nx', '--ny'].forEach(function (p) { card.style.setProperty(p, '0'); });
      });
    });
  }

  /* ------------------------------------------------------------------
     Live clock — America/Toronto
     ------------------------------------------------------------------ */
  var digits = document.querySelector('[data-clock]');
  if (digits && window.Intl && Intl.DateTimeFormat) {
    var ampmEl = document.querySelector('[data-clock-ampm]');
    var zoneEl = document.querySelector('[data-clock-zone]');
    var dial = document.querySelector('.dial');
    var hH = dial && dial.querySelector('.hand--h');
    var hM = dial && dial.querySelector('.hand--m');
    var hS = dial && dial.querySelector('.hand--s');
    var ticks = dial && dial.querySelector('.dial-ticks');
    var NS = 'http://www.w3.org/2000/svg';

    if (ticks) {
      for (var t = 0; t < 12; t++) {
        var a = (t * 30) * Math.PI / 180;
        var major = t % 3 === 0;
        var r1 = major ? 35 : 38, r2 = 41;
        var ln = document.createElementNS(NS, 'line');
        ln.setAttribute('x1', (50 + r1 * Math.sin(a)).toFixed(2));
        ln.setAttribute('y1', (50 - r1 * Math.cos(a)).toFixed(2));
        ln.setAttribute('x2', (50 + r2 * Math.sin(a)).toFixed(2));
        ln.setAttribute('y2', (50 - r2 * Math.cos(a)).toFixed(2));
        if (major) ln.setAttribute('class', 'major');
        ticks.appendChild(ln);
      }
    }

    var fmtTime;
    try {
      fmtTime = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/Toronto', hour: 'numeric', minute: '2-digit', second: '2-digit',
        hour12: true, timeZoneName: 'short'
      });
    } catch (err) { fmtTime = null; }

    var lastS = -1, timer = 0;
    var tick = function () {
      if (!fmtTime) return;
      var parts = {};
      fmtTime.formatToParts(new Date()).forEach(function (p) { parts[p.type] = p.value; });
      var h = parseInt(parts.hour, 10) % 12, m = parseInt(parts.minute, 10), s = parseInt(parts.second, 10);
      digits.innerHTML = parts.hour + '<span class="colon">:</span>' + parts.minute;
      if (ampmEl) ampmEl.textContent = parts.dayPeriod || '';
      if (zoneEl && parts.timeZoneName) zoneEl.textContent = parts.timeZoneName;

      if (dial) {
        var daySec = h * 3600 + m * 60 + s; // within a 12h cycle
        // avoid the second hand sweeping backwards on wrap / after long pauses
        var jump = lastS < 0 || daySec < lastS || daySec - lastS > 2;
        dial.classList.toggle('no-ease', jump || !animate);
        lastS = daySec;
        hH.style.transform = 'rotate(' + (daySec / 120).toFixed(2) + 'deg)';
        hM.style.transform = 'rotate(' + (daySec * 0.1).toFixed(2) + 'deg)';
        hS.style.transform = 'rotate(' + (daySec * 6) + 'deg)';
      }
      window.clearTimeout(timer);
      timer = window.setTimeout(tick, 1000 - (Date.now() % 1000) + 15);
    };
    tick();
    document.addEventListener('visibilitychange', function () { if (!document.hidden) tick(); });
  }

  /* ------------------------------------------------------------------
     Skills marquee (seamless loop; clones are aria-hidden)
     ------------------------------------------------------------------ */
  var marquees = Array.prototype.slice.call(document.querySelectorAll('[data-marquee]'));
  if (animate && marquees.length) {
    var setups = marquees.map(function (m) {
      var list = m.querySelector('.chips');
      var track = document.createElement('div');
      track.className = 'marquee-track';
      m.insertBefore(track, list);
      track.appendChild(list);
      m.classList.add('is-running');
      return function fill() {
        Array.prototype.forEach.call(track.querySelectorAll('.is-clone'), function (n) { n.remove(); });
        var unit = list.getBoundingClientRect().width;
        if (!unit) return;
        var copies = Math.max(1, Math.ceil(m.clientWidth / unit));
        for (var i = 1; i < copies * 2; i++) {
          var c = list.cloneNode(true);
          c.classList.add('is-clone');
          c.setAttribute('aria-hidden', 'true');
          track.appendChild(c);
        }
        track.style.setProperty('--dur', Math.max(18, (unit * copies) / 38).toFixed(1) + 's');
      };
    });
    var runAll = function () { setups.forEach(function (fn) { fn(); }); };
    runAll();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(runAll);
    var rt = 0, lastW = window.innerWidth;
    window.addEventListener('resize', function () {
      if (window.innerWidth === lastW) return;
      lastW = window.innerWidth;
      window.clearTimeout(rt);
      rt = window.setTimeout(runAll, 150);
    });
    var skillsCard = document.querySelector('.card--skills');
    if (skillsCard && 'IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        skillsCard.classList.toggle('is-offscreen', !entries[0].isIntersecting);
      }).observe(skillsCard);
    }
  }

  /* ------------------------------------------------------------------
     DNA-barcode strip in the PROTAX-SSL card (decorative)
     ------------------------------------------------------------------ */
  var bars = document.querySelector('.barcode-bars');
  if (bars) {
    var seed = 20240917;
    var rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    var palette = ['#a78bfa', '#818cf8', '#22d3ee', '#c4b5fd'];
    var W = 1000, x = 0, rects = '';
    while (x < W) {
      var w = 1 + Math.floor(rnd() * 4);
      var col = palette[Math.floor(rnd() * palette.length)];
      var op = (0.28 + rnd() * 0.62).toFixed(2);
      rects += '<rect x="' + x + '" y="0" width="' + w + '" height="10" fill="' + col + '" fill-opacity="' + op + '"/>';
      x += w + 1 + Math.floor(rnd() * 3);
    }
    bars.innerHTML = '<svg viewBox="0 0 ' + W + ' 10" preserveAspectRatio="none" aria-hidden="true" focusable="false">' + rects + '</svg>';
    bars.classList.add('is-built');
  }

  /* ------------------------------------------------------------------
     Copy email
     ------------------------------------------------------------------ */
  var status = document.querySelector('.copy-status');
  Array.prototype.forEach.call(document.querySelectorAll('[data-copy]'), function (btn) {
    var label = btn.querySelector('.copy-text');
    var original = label ? label.textContent : '';
    var reset = 0;
    var done = function (ok) {
      btn.classList.toggle('is-copied', ok);
      if (label) label.textContent = ok ? 'Copied to clipboard' : original;
      if (status) status.textContent = ok ? 'Email address copied' : 'Could not copy, the address is ' + original;
      window.clearTimeout(reset);
      reset = window.setTimeout(function () {
        btn.classList.remove('is-copied');
        if (label) label.textContent = original;
        if (status) status.textContent = '';
      }, 1800);
    };
    var legacy = function (text) {
      var ok = false;
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        ta.remove();
      } catch (err) { ok = false; }
      return ok;
    };
    btn.addEventListener('click', function () {
      var text = btn.dataset.copy;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(legacy(text)); });
      } else {
        done(legacy(text));
      }
    });
  });

  /* ------------------------------------------------------------------
     Pause ambient animation while the tab is hidden
     ------------------------------------------------------------------ */
  document.addEventListener('visibilitychange', function () {
    root.classList.toggle('is-hidden', document.hidden);
  });
})();
