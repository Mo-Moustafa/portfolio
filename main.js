/* Portfolio interactions — vanilla, no dependencies. */
(function () {
  'use strict';
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- theme ---------- */
  var root = document.documentElement;
  try {
    var saved = localStorage.getItem('theme');
    if (saved === 'dark' || saved === 'light') root.setAttribute('data-theme', saved);
  } catch (e) {}
  function currentTheme() {
    var t = root.getAttribute('data-theme');
    if (t) return t;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('.theme-toggle');
    if (!btn) return;
    var next = currentTheme() === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('theme', next); } catch (err) {}
    window.dispatchEvent(new CustomEvent('themechange'));
  });

  function readVar(name, fallback) {
    var v = getComputedStyle(root).getPropertyValue(name).trim();
    return v || fallback;
  }

  /* ---------- header + progress ---------- */
  var header = document.querySelector('.site-header');
  var progress = document.querySelector('.progress');
  function onScroll() {
    var y = window.scrollY || 0;
    if (header) header.classList.toggle('stuck', y > 8);
    if (progress) {
      var h = document.documentElement.scrollHeight - window.innerHeight;
      progress.style.transform = 'scaleX(' + (h > 0 ? Math.min(1, y / h) : 0) + ')';
    }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- reveal on scroll ---------- */
  var revealables = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window) || reduced) {
    revealables.forEach(function (el) { el.classList.add('in'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    revealables.forEach(function (el) { io.observe(el); });
  }

  /* run a callback the first time an element is on screen */
  function onFirstView(el, fn) {
    if (!el) return;
    if (!('IntersectionObserver' in window)) { fn(); return; }
    var ob = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { ob.disconnect(); fn(); }
      });
    }, { threshold: 0.3 });
    ob.observe(el);
  }

  /* ---------- hero field: drifting representation space ---------- */
  var canvas = document.querySelector('.hero-field');
  if (canvas && canvas.getContext) {
    var ctx = canvas.getContext('2d');
    var W = 0, H = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
    /* [x, y, palette] — 0: violet, 1: amber */
    var centers = [[0.17, 0.34, 0], [0.44, 0.68, 0], [0.72, 0.28, 0], [0.88, 0.62, 0],
                   [0.31, 0.13, 1], [0.62, 0.47, 1]];
    var pts = [];
    var seed = 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (var c = 0; c < centers.length; c++) {
      var n = 16 + Math.floor(rnd() * 6);
      for (var i = 0; i < n; i++) {
        var a = rnd() * Math.PI * 2, r = Math.pow(rnd(), 0.65) * 0.1;
        pts.push({
          cx: centers[c][0], cy: centers[c][1],
          ox: Math.cos(a) * r, oy: Math.sin(a) * r * 0.78,
          ph: rnd() * Math.PI * 2, sp: 0.18 + rnd() * 0.5,
          sz: 1 + rnd() * 1.7, cluster: c, pal: centers[c][2]
        });
      }
    }
    var mx = 0.5, my = 0.5, tmx = 0.5, tmy = 0.5;
    function size() {
      var rect = canvas.getBoundingClientRect();
      W = rect.width; H = rect.height;
      canvas.width = Math.max(1, Math.round(W * dpr));
      canvas.height = Math.max(1, Math.round(H * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    var colA, colB, colLine;
    function colors() {
      colA = readVar('--accent-2', '#7b78e8');
      colB = readVar('--amber-2', '#d99b3f');
      colLine = readVar('--line', '#e3e5e0');
    }
    colors();
    window.addEventListener('themechange', colors);
    window.addEventListener('resize', size);
    size();
    window.addEventListener('pointermove', function (e) {
      tmx = e.clientX / window.innerWidth; tmy = Math.min(1, e.clientY / window.innerHeight);
    }, { passive: true });

    var t0 = performance.now();
    function frame(now) {
      var t = (now - t0) / 1000;
      mx += (tmx - mx) * 0.05; my += (tmy - my) * 0.05;
      ctx.clearRect(0, 0, W, H);
      var px = (mx - 0.5) * 22, py = (my - 0.5) * 12;
      var pos = pts.map(function (p) {
        var wob = reduced ? 0 : 1;
        var x = (p.cx + p.ox + Math.cos(t * p.sp + p.ph) * 0.012 * wob) * W + px;
        var y = (p.cy + p.oy + Math.sin(t * p.sp * 1.3 + p.ph) * 0.014 * wob) * H + py;
        return { x: x, y: y, p: p };
      });
      /* intra-cluster links */
      ctx.lineWidth = 1;
      for (var a1 = 0; a1 < pos.length; a1++) {
        for (var b1 = a1 + 1; b1 < pos.length; b1++) {
          var A = pos[a1], B = pos[b1];
          if (A.p.cluster !== B.p.cluster || A.p.cluster < 0) continue;
          var dx = A.x - B.x, dy = A.y - B.y, d = Math.sqrt(dx * dx + dy * dy);
          if (d > 74) continue;
          ctx.globalAlpha = (1 - d / 74) * (A.p.pal ? 0.3 : 0.5);
          ctx.strokeStyle = A.p.pal ? colB : colLine;
          ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
        }
      }
      /* points */
      for (var q = 0; q < pos.length; q++) {
        var P = pos[q];
        if (P.p.pal) { ctx.globalAlpha = 0.5; ctx.fillStyle = colB; }
        else { ctx.globalAlpha = 0.5; ctx.fillStyle = colA; }
        ctx.beginPath(); ctx.arc(P.x, P.y, P.p.sz, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    }
    var raf = requestAnimationFrame(frame);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) cancelAnimationFrame(raf);
      else { t0 = performance.now(); raf = requestAnimationFrame(frame); }
    });
  }

  /* ---------- PROTAX pipeline: encode, fuse, decide ---------- */
  document.querySelectorAll('[data-pipe]').forEach(function (box) {
    var pipe = box.querySelector('.pipe');
    var stages = box.querySelectorAll('.pstage, .pflow');
    var timers = [];
    function run() {
      timers.forEach(clearTimeout); timers = [];
      if (reduced) { stages.forEach(function (s) { s.classList.add('on'); }); return; }
      stages.forEach(function (s) { s.classList.remove('on'); });
      if (pipe) pipe.classList.remove('settled');
      stages.forEach(function (s, i) {
        timers.push(setTimeout(function () { s.classList.add('on'); }, 120 + i * 260));
      });
      timers.push(setTimeout(function () { if (pipe) pipe.classList.add('settled'); }, 120 + stages.length * 260));
    }
    onFirstView(box, run);
  });

  /* ---------- instance segmentation: resolve one specimen at a time ---------- */
  document.querySelectorAll('[data-seg]').forEach(function (box) {
    var insts = Array.prototype.slice.call(box.querySelectorAll('.inst'));
    var nums  = Array.prototype.slice.call(box.querySelectorAll('.inst-n'));
    var out = box.querySelector('[data-seg-count]');
    var total = insts.length;
    var timers = [];
    function label(n) { if (out) out.textContent = n + ' / ' + total + ' instances'; }
    function run() {
      timers.forEach(clearTimeout); timers = [];
      insts.forEach(function (el) { el.classList.remove('on'); });
      nums.forEach(function (el) { el.classList.remove('on'); });
      box.classList.remove('running');
      label(0);
      if (reduced) {
        insts.forEach(function (el) { el.classList.add('on'); });
        nums.forEach(function (el) { el.classList.add('on'); });
        label(total);
        return;
      }
      /* force a reflow so the restart actually replays the sweep */
      void box.offsetWidth;
      box.classList.add('running');
      insts.forEach(function (el, i) {
        timers.push(setTimeout(function () {
          el.classList.add('on');
          if (nums[i]) nums[i].classList.add('on');
          label(i + 1);
        }, 560 + i * 230));
      });
    }
    onFirstView(box, run);
    box.addEventListener('click', run);
  });

  /* ---------- before / after wipe ---------- */
  document.querySelectorAll('[data-wipe]').forEach(function (box) {
    var top = box.querySelector('.wipe-top');
    var line = box.querySelector('.wipe-line');
    var slider = box.querySelector('input[type=range]');
    if (!top || !slider) return;
    function paint(v) {
      top.style.clipPath = 'inset(0 0 0 ' + v + '%)';
      top.style.webkitClipPath = 'inset(0 0 0 ' + v + '%)';
      if (line) line.style.left = v + '%';
      box.classList.toggle('mostly-raw', v > 72);
      box.classList.toggle('mostly-seg', v < 28);
    }
    slider.addEventListener('input', function () { paint(parseFloat(slider.value)); });
    paint(parseFloat(slider.value));
    onFirstView(box, function () {
      if (reduced) return;
      var start = null, dur = 1700;
      function step(ts) {
        if (!start) start = ts;
        var k = Math.min(1, (ts - start) / dur);
        var e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        var v = 96 - e * 46;
        slider.value = String(Math.round(v));
        paint(v);
        if (k < 1) requestAnimationFrame(step);
      }
      slider.value = '96';
      paint(96);
      setTimeout(function () { requestAnimationFrame(step); }, 260);
    });
  });

  /* ---------- caption pipeline ---------- */
  document.querySelectorAll('[data-caption]').forEach(function (box) {
    var photo = box.querySelector('.cap-photo');
    var regions = box.querySelectorAll('.region');
    var out = box.querySelector('[data-typed]');
    var judges = box.querySelectorAll('.judge .bar i');
    var text = out ? (out.dataset.text || out.textContent) : '';
    var timers = [];
    function clearAll() {
      timers.forEach(clearTimeout); timers = [];
      regions.forEach(function (r) { r.classList.remove('on'); });
      judges.forEach(function (j) { j.style.width = '0'; });
      if (out) out.innerHTML = '';
      if (photo) photo.classList.remove('scanning');
      box.classList.remove('settled');
    }
    function run() {
      clearAll();
      if (reduced) {
        regions.forEach(function (r) { r.classList.add('on'); });
        if (out) out.textContent = text;
        judges.forEach(function (j) { j.style.width = j.dataset.score + '%'; });
        box.classList.add('settled');
        return;
      }
      if (photo) photo.classList.add('scanning');
      regions.forEach(function (r, i) {
        timers.push(setTimeout(function () { r.classList.add('on'); }, 420 + i * 420));
      });
      timers.push(setTimeout(function () {
        if (!out) return;
        var i = 0;
        (function type() {
          if (i > text.length) {
            judges.forEach(function (j, n) {
              timers.push(setTimeout(function () { j.style.width = j.dataset.score + '%'; }, n * 220));
            });
            out.innerHTML = text;
            box.classList.add('settled');
            return;
          }
          out.innerHTML = text.slice(0, i) + '<span class="caret"></span>';
          i += 1;
          timers.push(setTimeout(type, 16));
        })();
      }, 2200));
    }
    onFirstView(box, run);
  });

  /* ---------- retrieval re-ranking ---------- */
  document.querySelectorAll('[data-rank]').forEach(function (box) {
    var list = box.querySelector('.rank-list');
    if (!list) return;
    var items = Array.prototype.slice.call(list.children);
    var stages = {
      lexical: { order: [3, 0, 4, 1, 5, 2], hits: [1], acc: 53, scores: ['7.4', '6.1', '5.8', '4.9', '3.3', '2.7'] },
      dense: { order: [0, 3, 1, 5, 2, 4], hits: [0, 2], acc: null, scores: ['.88', '.81', '.76', '.69', '.61', '.55'] },
      rerank: { order: [0, 1, 2, 3, 5, 4], hits: [0, 1, 2], acc: 86, scores: ['.96', '.93', '.90', '.72', '.58', '.41'] }
    };
    var meter = box.querySelector('.rank-meter .track i');
    var meterVal = box.querySelector('.rank-meter b');
    function apply(name) {
      var st = stages[name]; if (!st) return;
      var first = items.map(function (el) { return el.getBoundingClientRect().top; });
      st.order.forEach(function (idx, pos) { items[idx].style.order = String(pos); });
      items.forEach(function (el, i) {
        el.classList.toggle('hit', st.hits.indexOf(st.order.indexOf(i)) > -1);
        var sc = el.querySelector('.score');
        if (sc) sc.textContent = st.scores[st.order.indexOf(i)];
        var n = el.querySelector('.n');
        if (n) n.textContent = (st.order.indexOf(i) + 1);
      });
      if (!reduced) {
        items.forEach(function (el, i) {
          var last = el.getBoundingClientRect().top;
          var dy = first[i] - last;
          if (!dy) return;
          el.style.transition = 'none';
          el.style.transform = 'translateY(' + dy + 'px)';
          requestAnimationFrame(function () {
            el.style.transition = 'transform .55s cubic-bezier(.22,.8,.3,1)';
            el.style.transform = '';
          });
        });
      }
      /* only the BM25 baseline and the final re-ranked pipeline have a reported
         figure (53% -> 86%); the intermediate stage is left unquantified. */
      var mbox = box.querySelector('.rank-meter');
      if (mbox) mbox.classList.toggle('unknown', st.acc == null);
      if (meter) meter.style.width = (st.acc == null ? 0 : st.acc) + '%';
      if (meterVal) meterVal.textContent = (st.acc == null ? 'not reported' : st.acc + '%');
    }
    var buttons = box.querySelectorAll('.seg-ctrl button');
    buttons.forEach(function (b) {
      b.addEventListener('click', function () {
        buttons.forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
        apply(b.dataset.stage);
      });
    });
    apply('lexical');
    onFirstView(box, function () {
      if (reduced) return;
      setTimeout(function () { var b = box.querySelector('[data-stage="dense"]'); if (b) b.click(); }, 900);
      setTimeout(function () { var b = box.querySelector('[data-stage="rerank"]'); if (b) b.click(); }, 2000);
    });
  });

  /* ---------- animated bars ---------- */
  document.querySelectorAll('[data-bars]').forEach(function (box) {
    onFirstView(box, function () {
      box.querySelectorAll('.bar-row .track i').forEach(function (bar, i) {
        setTimeout(function () { bar.style.width = bar.dataset.w + '%'; }, reduced ? 0 : 120 * i);
      });
    });
  });

  /* ---------- count-up numbers ---------- */
  document.querySelectorAll('[data-countup]').forEach(function (el) {
    var target = parseFloat(el.dataset.countup);
    var dec = (el.dataset.dec ? parseInt(el.dataset.dec, 10) : 0);
    var suffix = el.dataset.suffix || '';
    onFirstView(el, function () {
      if (reduced) { el.textContent = target.toFixed(dec) + suffix; return; }
      var start = null, dur = 1100;
      function step(ts) {
        if (!start) start = ts;
        var k = Math.min(1, (ts - start) / dur);
        var e = 1 - Math.pow(1 - k, 3);
        el.textContent = (target * e).toFixed(dec) + suffix;
        if (k < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    });
  });

  /* ---------- year ---------- */
  document.querySelectorAll('[data-year]').forEach(function (el) {
    el.textContent = new Date().getFullYear();
  });
})();
