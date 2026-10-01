/* Mohamed Mostafa — "Terminal" portfolio.
   The full transcript is server-rendered in index.html (readable without JS);
   this script replays it as a typed boot sequence, then hands over an
   interactive prompt. Vanilla JS, no dependencies. */
(function () {
  'use strict';
  window.__termBoot = true;

  var html = document.documentElement;

  try { init(); } catch (err) {
    // Never leave the transcript hidden if something goes wrong.
    html.classList.remove('js-boot', 'booting');
    var f = document.getElementById('prompt');
    if (f) f.hidden = false;
    if (window.console) console.warn('[terminal] fell back to static transcript:', err);
  }

  function init() {
    /* ------------------------------------------------------------------ *
     * setup
     * ------------------------------------------------------------------ */
    var $ = function (s, r) { return (r || document).querySelector(s); };
    var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

    var params = new URLSearchParams(location.search);
    var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    // same test as the inline <head> script; if that script's 3 s safety
    // timer already revealed the transcript (slow load), don't replay it
    var instant = reduced || /[?&]instant\b/.test(location.search) || !html.classList.contains('js-boot');
    var finePointer = window.matchMedia && matchMedia('(pointer: fine)').matches;
    var t0 = performance.now();
    if (instant) html.classList.add('still');

    var screen = $('#screen');
    var live = $('#live');
    var form = $('#prompt');
    var input = $('#cmd');
    var mPre = $('.m-pre', form), mCur = $('.cur', form), mPost = $('.m-post', form);
    var dockBoot = $('#dockBoot'), chips = $('#chips'), skipBtn = $('#skip');
    var bootFill = $('#bootFill'), bootText = $('#bootText');
    var portrait = $('#portrait');
    var themeLabel = $('#themeLabel');
    var PS1 = $('.ps1', form).cloneNode(true);

    var THEMES = ['midnight', 'amber', 'paper'];
    var LINKS = {
      github:   { url: 'https://github.com/Mo-Moustafa', label: 'github.com/Mo-Moustafa' },
      linkedin: { url: 'https://linkedin.com/in/mohamed-moustafa2774', label: 'linkedin.com/in/mohamed-moustafa2774' },
      protax:   { url: 'https://github.com/Mo-Moustafa/PROTAX-SSL', label: 'github.com/Mo-Moustafa/PROTAX-SSL' },
      email:    { url: 'mailto:mmosta03@uoguelph.ca', label: 'mmosta03@uoguelph.ca' }
    };

    // Snapshot every output block before the boot touches the DOM — these
    // are the "files" the interactive commands print again later.
    var T = {};
    $$('[data-out]').forEach(function (el) { T[el.getAttribute('data-out')] = el.cloneNode(true); });

    var FS = {
      'about.txt': 'about',
      'experience.log': 'experience',
      'education.txt': 'education',
      'honours.txt': 'honours',
      'projects/protax-ssl.md': 'protax',
      'projects/dense-captions.md': 'dense',
      'projects/arthropod-seg.md': 'arthropod'
    };

    var hist = [], histIdx = 0, draft = '';
    var booted = false, skipping = false, wake = null, busy = false;
    var stick = true;
    var lastTab = '';

    /* ------------------------------------------------------------------ *
     * small helpers
     * ------------------------------------------------------------------ */
    function el(tag, cls, text) {
      var e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text != null) e.textContent = text;
      return e;
    }
    function frag() {
      var f = document.createDocumentFragment();
      for (var i = 0; i < arguments.length; i++) {
        var a = arguments[i];
        f.append(typeof a === 'string' ? document.createTextNode(a) : a);
      }
      return f;
    }
    function runlink(cmd, label) {
      var b = el('button', 'runlink', label || cmd);
      b.type = 'button';
      b.setAttribute('data-run', cmd);
      return b;
    }
    function extLink(key) {
      var l = LINKS[key], a = el('a', null, l.label);
      a.href = l.url;
      if (key !== 'email') { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
      return a;
    }
    function sleep(ms) {
      return new Promise(function (res) {
        if (skipping) return res();
        var t = setTimeout(function () { wake = null; res(); }, ms);
        wake = function () { clearTimeout(t); wake = null; res(); };
      });
    }
    function lineHeightPx() {
      return parseFloat(getComputedStyle(screen).fontSize) * 1.65;
    }

    /* ------------------------------------------------------------------ *
     * scrolling
     * ------------------------------------------------------------------ */
    screen.addEventListener('scroll', function () {
      stick = screen.scrollHeight - screen.scrollTop - screen.clientHeight < 48;
    }, { passive: true });

    function follow() { if (stick) screen.scrollTop = screen.scrollHeight; }
    function scrollToY(y) {
      screen.scrollTo({ top: Math.max(0, y), behavior: instant ? 'auto' : 'smooth' });
    }
    // After an interactive command: show the whole output if it fits,
    // otherwise bring its first line to the top so it reads from the start.
    function settle(blk) {
      var need = form.offsetTop + form.offsetHeight - blk.offsetTop + 28;
      if (need <= screen.clientHeight) scrollToY(screen.scrollHeight);
      else scrollToY(blk.offsetTop - 14);
    }
    function promptVisible() {
      var top = form.offsetTop - screen.scrollTop;
      return top >= 0 && top + form.offsetHeight <= screen.clientHeight + 4;
    }

    /* ------------------------------------------------------------------ *
     * output construction
     * ------------------------------------------------------------------ */
    function stripIds(node) {
      if (node.removeAttribute) { node.removeAttribute('id'); node.removeAttribute('data-out'); }
      $$('[id]', node).forEach(function (n) { n.removeAttribute('id'); });
      $$('[aria-labelledby]', node).forEach(function (n) { n.removeAttribute('aria-labelledby'); });
      // only one h1 per document
      $$('h1', node).forEach(function (h) {
        var p = el('p', 'h1');
        p.innerHTML = h.innerHTML;
        h.replaceWith(p);
      });
      return node;
    }
    function out(key) {
      var c = stripIds(T[key].cloneNode(true));
      var o;
      if (c.classList.contains('out')) o = c;
      else { o = el('div', 'out'); o.append(c); }
      if (key === 'neofetch') paintAscii(o);
      return o;
    }
    function outMany(keys) {
      var o = el('div', 'out');
      keys.forEach(function (k) {
        var c = out(k);
        if (c.classList.contains('out') && c.children.length) {
          while (c.firstChild) o.append(c.firstChild);
        }
      });
      return o;
    }
    function textOut(cls, content) {
      var o = el('div', 'out');
      var p = el('p', cls || null);
      if (typeof content === 'string') p.textContent = content;
      else p.append(content);
      o.append(p);
      return o;
    }

    /* ------------------------------------------------------------------ *
     * ASCII portrait (falls back to the duotone photo on tainted canvas)
     * ------------------------------------------------------------------ */
    var ascii = null; // { cols, rows, n: density 0..1, a: alpha, c: [r,g,b] per cell }
    var RAMP = ' .\'`:-~=+*cxoO#%@';
    var ASCII_COLS = 64;
    var CROP = [50, 0, 270, 270]; // x0, y0, x1, y1 of the 300×338 photo: head & shoulders

    function buildAscii() {
      var img = $('img', portrait);
      if (!img) return;
      var go = function (aspect) {
        if (!img.naturalWidth) return;
        try {
          var sx = img.naturalWidth / 300, sy = img.naturalHeight / 338;
          var cx = CROP[0] * sx, cy = CROP[1] * sy, cw = (CROP[2] - CROP[0]) * sx, chh = (CROP[3] - CROP[1]) * sy;
          var cols = ASCII_COLS;
          var rows = Math.round(cols * (chh / cw) * aspect);
          var ss = 4, W = cols * ss, H = rows * ss;
          var cv = document.createElement('canvas');
          cv.width = W; cv.height = H;
          var ctx = cv.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(img, cx, cy, cw, chh, 0, 0, W, H);
          var d = ctx.getImageData(0, 0, W, H).data; // throws on file:// (tainted canvas)
          var N = cols * rows, L = new Float32Array(N), A = new Float32Array(N), C = new Array(N);
          var x, y, k;
          for (y = 0; y < rows; y++) {
            for (x = 0; x < cols; x++) {
              var l = 0, a = 0, r = 0, g = 0, bl = 0;
              for (var yy = 0; yy < ss; yy++) {
                for (var xx = 0; xx < ss; xx++) {
                  var i = ((y * ss + yy) * W + (x * ss + xx)) * 4, al = d[i + 3] / 255;
                  l += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255 * al;
                  r += d[i] * al; g += d[i + 1] * al; bl += d[i + 2] * al;
                  a += al;
                }
              }
              k = y * cols + x;
              A[k] = a / (ss * ss);
              L[k] = a > 0 ? l / a : 0;
              C[k] = a > 0 ? [r / a, g / a, bl / a] : [0, 0, 0];
            }
          }
          // unsharp mask keeps eyes / brows / mouth readable at low resolution
          var S = new Float32Array(N);
          for (y = 0; y < rows; y++) {
            for (x = 0; x < cols; x++) {
              var sum = 0, cnt = 0;
              for (var dy = -1; dy <= 1; dy++) {
                for (var dx = -1; dx <= 1; dx++) {
                  var y2 = y + dy, x2 = x + dx;
                  if (y2 < 0 || x2 < 0 || y2 >= rows || x2 >= cols) continue;
                  var kk = y2 * cols + x2;
                  if (A[kk] < 0.4) continue;
                  sum += L[kk]; cnt++;
                }
              }
              k = y * cols + x;
              S[k] = cnt ? L[k] + 1.3 * (L[k] - sum / cnt) : L[k];
            }
          }
          // half linear stretch, half histogram equalisation (over opaque cells)
          var sorted = [];
          for (k = 0; k < N; k++) if (A[k] > 0.5) sorted.push(S[k]);
          sorted.sort(function (p, q) { return p - q; });
          var M = sorted.length || 1;
          var lo = sorted[Math.floor(M * 0.02)] || 0, hi = sorted[Math.floor(M * 0.985)] || 1;
          var rank = function (val) {
            var a0 = 0, b0 = M;
            while (a0 < b0) { var m = (a0 + b0) >> 1; if (sorted[m] < val) a0 = m + 1; else b0 = m; }
            return a0 / M;
          };
          var D = new Float32Array(N);
          for (k = 0; k < N; k++) {
            var lin = Math.min(1, Math.max(0, (S[k] - lo) / Math.max(0.0001, hi - lo)));
            D[k] = 0.5 * lin + 0.5 * rank(S[k]);
          }
          ascii = { cols: cols, rows: rows, n: D, a: A, c: C };
          paintAscii(document);
        } catch (e) {
          ascii = null; // keep the duotone photo
        }
      };
      var lastAspect = 0;
      var measure = function () {
        var pcs = getComputedStyle($('.ascii', portrait));
        var fs = parseFloat(pcs.fontSize) || 6.4;
        var probe = el('span', null, 'MMMMMMMMMMMMMMMMMMMM');
        probe.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;white-space:pre;font-family:' +
          pcs.fontFamily + ';font-weight:' + pcs.fontWeight + ';font-size:' + fs + 'px';
        document.body.append(probe);
        var r = (probe.getBoundingClientRect().width / 20) / fs;
        probe.remove();
        return (r > 0.4 && r < 0.8) ? r : 0.6;
      };
      var run = function () { lastAspect = measure(); go(lastAspect); };
      if (img.complete && img.naturalWidth) run();
      else img.addEventListener('load', run, { once: true });
      // once the web font is in, re-measure; rebuild only if glyph metrics changed
      var recheck = function () {
        if (!img.naturalWidth || !ascii) return;
        if (Math.abs(measure() - lastAspect) > 0.01) run();
      };
      if (document.fonts) {
        if (document.fonts.ready) document.fonts.ready.then(recheck);
        if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', recheck);
      }
    }

    var TINTS = {
      midnight: [[143, 240, 210], [143, 180, 255], [201, 168, 255]],
      paper: [[13, 110, 102], [40, 80, 176], [107, 63, 184]]
    };
    function mix3(p, q, u) { return [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, p[2] + (q[2] - p[2]) * u]; }
    function cellColour(theme, k, x, y, dens) {
      var c = ascii.c[k], t = (x / ascii.cols) * 0.5 + (y / ascii.rows) * 0.5;
      if (theme === 'amber') {
        return mix3([150, 92, 26], [255, 222, 160], Math.pow(dens, 0.9));
      }
      var tint = TINTS[theme] || TINTS.midnight;
      var tg = t < 0.5 ? mix3(tint[0], tint[1], t * 2) : mix3(tint[1], tint[2], (t - 0.5) * 2);
      if (theme === 'paper') {
        var dk = [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5];
        return mix3(dk, tg, 0.45);
      }
      var br = [Math.min(255, c[0] * 1.4 + 40), Math.min(255, c[1] * 1.4 + 40), Math.min(255, c[2] * 1.4 + 50)];
      var lum = (0.2126 * br[0] + 0.7152 * br[1] + 0.0722 * br[2]) / 255;
      var tt = [tg[0] * (0.55 + 0.6 * lum), tg[1] * (0.55 + 0.6 * lum), tg[2] * (0.55 + 0.6 * lum)];
      return mix3(br, tt, 0.3);
    }
    function asciiHTML() {
      var theme = html.getAttribute('data-theme') || 'midnight';
      var light = theme === 'paper';
      var last = RAMP.length - 1, rowsOut = [];
      for (var y = 0; y < ascii.rows; y++) {
        var row = '', run = '', runCol = '';
        for (var x = 0; x < ascii.cols; x++) {
          var k = y * ascii.cols + x, a = ascii.a[k], ch = ' ', col = '';
          if (a >= 0.18) {
            var dens = light ? 1 - ascii.n[k] : ascii.n[k];
            dens = 0.12 + 0.88 * dens;
            if (a < 0.6) dens *= a;
            ch = RAMP.charAt(Math.max(1, Math.round(dens * last)));
            var rgb = cellColour(theme, k, x, y, dens);
            // quantise so neighbouring cells share a span
            col = 'rgb(' + (Math.round(rgb[0] / 6) * 6) + ',' + (Math.round(rgb[1] / 6) * 6) + ',' + (Math.round(rgb[2] / 6) * 6) + ')';
          }
          if (col !== runCol) {
            if (run) row += runCol ? '<span style="color:' + runCol + '">' + run + '</span>' : run;
            run = ''; runCol = col;
          }
          run += ch;
        }
        if (run) row += runCol ? '<span style="color:' + runCol + '">' + run + '</span>' : run.replace(/\s+$/, '');
        rowsOut.push(row);
      }
      return rowsOut.join('\n');
    }
    function paintAscii(root) {
      if (!ascii) return;
      var markup = asciiHTML();
      $$('.portrait', root).forEach(function (p) {
        var pre = $('.ascii', p);
        if (pre) pre.innerHTML = markup; // built only from the fixed glyph ramp + rgb() values
        p.classList.add('has-ascii');
      });
    }
    // tap on the portrait toggles ascii ↔ photo (hover does it on desktop)
    screen.addEventListener('click', function (e) {
      var p = e.target.closest && e.target.closest('.portrait.has-ascii');
      if (p && booted) p.classList.toggle('show-photo');
    });

    /* ------------------------------------------------------------------ *
     * ASCII bar meters
     * ------------------------------------------------------------------ */
    var EIGHTHS = ' ▏▎▍▌▋▊▉';
    function renderBar(b, v) {
      var n = 20, c = v / 100 * n, f = Math.floor(c), i = Math.floor((c - f) * 8);
      var part = i > 0 ? EIGHTHS.charAt(i) : '';
      $('.m-f', b).textContent = '█'.repeat(f) + part;
      $('.m-e', b).textContent = '░'.repeat(Math.max(0, n - f - (part ? 1 : 0)));
    }
    function animateMeters(root) {
      var bars = $$('.m-bar', root);
      if (!bars.length || instant) return;
      var start = performance.now() + 120, dur = 950;
      bars.forEach(function (b) { renderBar(b, 0); });
      function frame(now) {
        var done = true;
        bars.forEach(function (b, j) {
          var t = Math.min(1, Math.max(0, (now - start - j * 140) / dur));
          if (t < 1) done = false;
          renderBar(b, parseFloat(b.getAttribute('data-v')) * (1 - Math.pow(1 - t, 3)));
        });
        if (!done) setTimeout(function () { frame(performance.now()); }, 16);
      }
      setTimeout(function () { frame(performance.now()); }, 16);
    }

    /* ------------------------------------------------------------------ *
     * streaming reveal of an output (line-stepped clip)
     * ------------------------------------------------------------------ */
    // Stepped clip driven by timers (not CSS animation) so it always
    // completes, and can be fast-forwarded by Skip.
    var revealing = [];
    function reveal(o) {
      if (!o || instant) return;
      var h = o.offsetHeight;
      var lines = Math.max(1, Math.min(48, Math.round(h / lineHeightPx())));
      var total = Math.min(80 + lines * 15, 540), step = 0;
      var job = { o: o, t: 0 };
      revealing.push(job);
      var tick = function () {
        step++;
        if (step >= lines) { done(job); return; }
        o.style.clipPath = 'inset(0 0 ' + (100 - step / lines * 100).toFixed(2) + '% 0)';
        job.t = setTimeout(tick, total / lines);
      };
      o.style.clipPath = 'inset(0 0 ' + (100 - 100 / lines).toFixed(2) + '% 0)';
      job.t = setTimeout(tick, total / lines);
    }
    function done(job) {
      clearTimeout(job.t);
      job.o.style.clipPath = '';
      var i = revealing.indexOf(job);
      if (i > -1) revealing.splice(i, 1);
    }
    function finishReveals() { revealing.slice().forEach(done); }

    /* ------------------------------------------------------------------ *
     * boot sequence
     * ------------------------------------------------------------------ */
    var blocks = $$('.screen > .blk');
    var bootCursor = el('span', 'cur');
    bootCursor.setAttribute('aria-hidden', 'true');
    bootCursor.textContent = ' ';

    function charDelay(s, i) {
      var ch = s.charAt(i), next = s.charAt(i + 1);
      var d = 22 + Math.random() * 28;
      if (ch === ' ') d += 30 + Math.random() * 45;
      if (ch === '/' || ch === '.' || ch === '{' || ch === ',') d += 14 + Math.random() * 24;
      if (next === '-' && ch === ' ') d += 25;
      if (Math.random() < 0.03) d += 90 + Math.random() * 80; // a human hesitation
      return d;
    }

    function progress(i, cmd) {
      bootFill.style.width = ((i + 1) / blocks.length * 100) + '%';
      bootText.textContent = '';
      bootText.append(frag(el('b', null, (i + 1) + '/' + blocks.length), '  ' + cmd));
    }

    async function boot() {
      html.classList.add('booting');
      screen.setAttribute('aria-busy', 'true');
      await sleep(520);
      for (var i = 0; i < blocks.length && !skipping; i++) {
        var blk = blocks[i], kbd = $('.cmd', blk);
        var full = kbd.getAttribute('data-full') || kbd.textContent;
        kbd.setAttribute('data-full', full);
        progress(i, full);
        kbd.textContent = '';
        blk.classList.add('shown', 'typing');
        kbd.after(bootCursor);
        bootCursor.classList.remove('solid');
        follow();
        await sleep(i === 0 ? 360 : 200 + Math.random() * 150);
        bootCursor.classList.add('solid');
        for (var c = 0; c < full.length && !skipping; c++) {
          kbd.textContent = full.slice(0, c + 1);
          await sleep(charDelay(full, c));
        }
        kbd.textContent = full;
        if (skipping) break;
        await sleep(120);
        if (skipping) break;
        bootCursor.remove();
        blk.classList.remove('typing');
        var o = $('.out', blk);
        reveal(o);
        animateMeters(o);
        follow();
        await sleep(170 + Math.min(200, o.offsetHeight / 7));
      }
      finishBoot();
    }

    function skip() {
      if (booted || skipping) return;
      skipping = true;
      if (wake) wake();
      finishBoot();
    }

    function finishBoot() {
      if (booted) return;
      booted = true;
      var natural = !skipping;
      skipping = true;
      if (wake) wake();
      bootCursor.remove();
      finishReveals();
      blocks.forEach(function (b) {
        b.classList.add('shown');
        b.classList.remove('typing');
        var k = $('.cmd', b), full = k && k.getAttribute('data-full');
        if (full) k.textContent = full;
      });
      $$('.m-bar', screen).forEach(function (b) { renderBar(b, parseFloat(b.getAttribute('data-v'))); });
      html.classList.remove('js-boot', 'booting');
      screen.removeAttribute('aria-busy');

      dockBoot.hidden = true;
      chips.hidden = false;
      if (!instant) chips.classList.add('chips-in');
      form.hidden = false;

      var hint = el('p', 'hint');
      hint.append(frag(
        el('span', 'ok', '✓'), ' session ready — type ', runlink('help'),
        ' or tap a command below · ', el('kbd', null, '↑'), ' ', el('kbd', null, '↓'),
        ' history · ', el('kbd', null, 'Tab'), ' completes'
      ));
      live.append(hint);
      live.setAttribute('aria-live', 'polite');
      renderMirror();

      if (natural) { stick = true; follow(); }
      if (finePointer) input.focus({ preventScroll: true });
      html.setAttribute('data-boot-ms', String(Math.round(performance.now() - t0)));
      runQueued();
    }

    // fast-forward: Skip button, any key, or a click on the screen
    skipBtn.addEventListener('click', skip);
    document.addEventListener('keydown', function (e) {
      if (booted) return;
      if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].indexOf(e.key) > -1) return;
      if (e.metaKey || e.ctrlKey) return;
      if (e.key === 'Tab') { skip(); return; }
      if (e.target === skipBtn && (e.key === 'Enter' || e.key === ' ')) return;
      skip();
    });
    screen.addEventListener('click', function (e) {
      if (booted) return;
      if (e.target.closest('a')) return;
      skip();
    });

    /* ------------------------------------------------------------------ *
     * prompt mirror (block cursor drawn over an invisible native input)
     * ------------------------------------------------------------------ */
    function renderMirror() {
      var v = input.value;
      var s = input.selectionStart == null ? v.length : input.selectionStart;
      mPre.textContent = v.slice(0, s);
      mCur.textContent = v.charAt(s) || ' ';
      mPost.textContent = v.slice(s + 1);
    }
    ['input', 'keyup', 'click', 'select', 'focus'].forEach(function (ev) {
      input.addEventListener(ev, renderMirror);
    });
    input.addEventListener('keydown', function () { setTimeout(renderMirror, 0); });
    document.addEventListener('selectionchange', function () {
      if (document.activeElement === input) renderMirror();
    });
    input.addEventListener('focus', function () { form.classList.add('focused'); });
    input.addEventListener('blur', function () { form.classList.remove('focused'); });
    input.addEventListener('input', function () {
      lastTab = '';
      if (!promptVisible()) screen.scrollTop = screen.scrollHeight;
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (busy) return;
      var v = input.value;
      input.value = '';
      renderMirror();
      execute(v);
    });

    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (histIdx > 0) {
          if (histIdx === hist.length) draft = input.value;
          histIdx--;
          setInput(hist[histIdx]);
        }
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (histIdx < hist.length) {
          histIdx++;
          setInput(histIdx === hist.length ? draft : hist[histIdx]);
        }
      } else if (e.key === 'Tab' && !e.shiftKey && input.value.trim()) {
        e.preventDefault();
        complete();
      } else if (e.key === 'Escape') {
        setInput('');
      } else if (e.ctrlKey && (e.key === 'l' || e.key === 'L')) {
        e.preventDefault();
        clearScreen();
      } else if (e.ctrlKey && (e.key === 'c' || e.key === 'C') && input.selectionStart === input.selectionEnd) {
        e.preventDefault();
        var blk = makeBlock(input.value);
        $('.cmdline', blk).append(el('span', 'c-dim', '^C'));
        live.append(blk);
        setInput('');
        follow();
      } else if (e.ctrlKey && (e.key === 'u' || e.key === 'U')) {
        e.preventDefault();
        setInput('');
      }
    });
    function setInput(v) {
      input.value = v;
      var n = v.length;
      try { input.setSelectionRange(n, n); } catch (x) { /* noop */ }
      renderMirror();
    }

    // click / tap the terminal to focus the prompt
    screen.addEventListener('click', function (e) {
      if (!booted) return;
      if (e.target.closest('a, button, input, .portrait')) return;
      var sel = window.getSelection && window.getSelection();
      if (sel && String(sel).length) return;
      if (!finePointer && !promptVisible()) return; // don't yank readers on touch
      input.focus({ preventScroll: true });
    });
    // type anywhere → goes to the prompt
    document.addEventListener('keydown', function (e) {
      if (!booted || e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.activeElement === input) return;
      if (e.key.length !== 1) return;
      var t = e.target;
      if (t.closest && t.closest('button, a, input, textarea, select')) return;
      input.focus({ preventScroll: true });
      if (!promptVisible()) screen.scrollTop = screen.scrollHeight;
    });

    // anything with data-run (chips, help entries, ls entries) runs a command
    document.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('[data-run]');
      if (!t) return;
      e.preventDefault();
      if (!booted) { skip(); return; }
      typeAndRun(t.getAttribute('data-run'), t);
    });

    async function typeAndRun(cmd, origin) {
      if (busy) return;
      busy = true;
      if (!promptVisible()) scrollToY(screen.scrollHeight);
      setInput('');
      if (!instant) {
        await new Promise(function (r) { setTimeout(r, promptVisible() ? 40 : 260); });
        for (var i = 0; i < cmd.length; i++) {
          setInput(cmd.slice(0, i + 1));
          await new Promise(function (r) { setTimeout(r, 16 + Math.random() * 26); });
        }
        await new Promise(function (r) { setTimeout(r, 110); });
      }
      setInput('');
      busy = false;
      execute(cmd);
      if (finePointer) input.focus({ preventScroll: true });
    }

    /* ------------------------------------------------------------------ *
     * command execution
     * ------------------------------------------------------------------ */
    var CLEARED = {};

    function makeBlock(cmdText) {
      var sec = el('section', 'blk shown');
      var p = el('p', 'cmdline');
      p.append(PS1.cloneNode(true), ' ', el('kbd', 'cmd', cmdText));
      sec.append(p);
      return sec;
    }

    function tokenize(line) {
      var m = line.match(/"[^"]*"|'[^']*'|\S+/g) || [];
      return m.map(function (t) { return t.replace(/^["']|["']$/g, ''); });
    }

    function execute(raw) {
      var line = String(raw || '').trim();
      lastTab = '';
      var blk = makeBlock(raw || '');
      live.append(blk);
      if (line) {
        if (hist[hist.length - 1] !== line) hist.push(line);
      }
      histIdx = hist.length;
      draft = '';
      if (!line) { stick = true; follow(); return; }

      var parts = tokenize(line);
      var name = parts[0].toLowerCase(), args = parts.slice(1);
      var cmd = Object.prototype.hasOwnProperty.call(CMDS, name) ? CMDS[name] : null;
      var result;
      try { result = cmd ? cmd.run(args, line) : notFound(parts[0]); }
      catch (err) { result = textOut('err', 'error: ' + (err && err.message || err)); }
      if (result === CLEARED) return;
      if (result) {
        blk.append(result);
        reveal(result);
        animateMeters(result);
      }
      settle(blk);
    }

    function clearScreen() {
      $$('.screen > .blk, .screen > .motd, .screen > noscript').forEach(function (n) { n.remove(); });
      live.textContent = '';
      screen.scrollTop = 0;
      stick = true;
      return CLEARED;
    }

    /* ---------------- commands ---------------- */

    var CMDS = {
      help:       { d: 'list commands', run: helpOut },
      about:      { d: 'who I am', run: function () { return out('about'); } },
      projects:   { d: 'selected projects', run: function () { return outMany(['protax', 'dense', 'arthropod']); } },
      protax:     { d: 'the featured thesis project', run: function () { return out('protax'); } },
      experience: { d: 'work history', run: function () { return out('experience'); } },
      education:  { d: 'degrees', run: function () { return out('education'); } },
      skills:     { d: 'technical skills', run: function () { return out('skills'); } },
      honours:    { d: 'awards & affiliations', run: function () { return out('honours'); } },
      contact:    { d: 'email · LinkedIn · GitHub', run: contactOut },
      neofetch:   { d: 'summary card + portrait', run: function () { return out('neofetch'); } },
      ls:         { d: 'list files', run: lsOut },
      cat:        { d: 'print a file, e.g. cat about.txt', run: catOut, usage: 'cat <file>' },
      open:       { d: 'github | linkedin | protax | email', run: openCmd, usage: 'open <target>' },
      theme:      { d: 'midnight → amber → paper', run: themeCmd, usage: 'theme [name]' },
      crt:        { d: 'toggle scanlines', run: crtCmd },
      history:    { d: 'commands you have run', run: historyOut },
      clear:      { d: 'clear the screen (Ctrl+L)', run: clearScreen },

      // quietly supported extras
      sudo:   { hidden: true, run: function () {
        return textOut('err', frag('[sudo] guest is not in the sudoers file. This incident will be reported… to nobody. ',
          el('b', null, 'You already have access to everything here.')));
      } },
      exit:   { hidden: true, run: exitOut },
      logout: { hidden: true, run: exitOut },
      quit:   { hidden: true, run: exitOut },
      whoami: { hidden: true, run: function () { return textOut(null, frag('guest — welcome! You are browsing ', el('span', 'c-user', 'mohamed'), '’s portfolio. Try ', runlink('about'), '.')); } },
      pwd:    { hidden: true, run: function () { return textOut(null, '/home/mohamed'); } },
      date:   { hidden: true, run: function () { return textOut(null, new Date().toString()); } },
      echo:   { hidden: true, run: function (a) { return textOut(null, a.join(' ')); } },
      cd:     { hidden: true, run: function () { return textOut('sys', frag('cd: everything lives in ~ — try ', runlink('ls'), '.')); } },
      rm:     { hidden: true, run: function () { return textOut('err', 'rm: permission denied — this portfolio is read-only.'); } },
      vim:    { hidden: true, run: editorOut }, vi: { hidden: true, run: editorOut },
      nano:   { hidden: true, run: editorOut }, emacs: { hidden: true, run: editorOut },
      man:    { hidden: true, run: helpOut },
      hire:   { hidden: true, run: function () {
        var o = contactOut();
        o.prepend(el('p', 'sys', 'Excellent idea. Here is how to reach Mohamed:'));
        return o;
      } },
      hello:  { hidden: true, run: helloOut }, hi: { hidden: true, run: helloOut }, hey: { hidden: true, run: helloOut }
    };

    function helloOut() { return textOut(null, frag('Hi there! Type ', runlink('help'), ' to see what you can do.')); }
    function editorOut() { return textOut('sys', 'No editors here — this session is read-only. (And yes, you would have escaped vim.)'); }
    function exitOut() {
      return textOut(null, frag('logout — thanks for stopping by! The session stays open if you want to keep looking around. Say hi: ',
        runlink('open email'), '.'));
    }

    function helpOut() {
      var o = el('div', 'out');
      o.append(el('p', 'sys', 'Available commands — click one or type it:'));
      var ul = el('ul', 'help');
      Object.keys(CMDS).forEach(function (k) {
        var c = CMDS[k];
        if (c.hidden) return;
        var li = el('li');
        var label = c.usage || k;
        var run = c.usage ? (k === 'cat' ? 'cat about.txt' : k === 'open' ? 'open' : 'theme') : k;
        var b = runlink(run, label);
        b.classList.add('help-k');
        li.append(b, el('span', 'help-d', c.d));
        ul.append(li);
      });
      o.append(ul);
      var foot = el('p', 'help-foot');
      foot.append(frag(el('kbd', null, '↑'), ' ', el('kbd', null, '↓'), ' history · ',
        el('kbd', null, 'Tab'), ' complete · ', el('kbd', null, 'Ctrl'), '+', el('kbd', null, 'L'), ' clear · ',
        el('kbd', null, 'Ctrl'), '+', el('kbd', null, 'C'), ' cancel'));
      o.append(foot);
      return o;
    }

    function contactOut() {
      var o = el('div', 'out');
      var ul = el('ul', 'contact');
      [['@', 'Email', extLink('email')],
       ['in', 'LinkedIn', extLink('linkedin')],
       ['gh', 'GitHub', extLink('github')],
       ['◎', 'Location', document.createTextNode('Guelph, Ontario')]
      ].forEach(function (r) {
        var li = el('li');
        var ic = el('span', 'ic', r[0]); ic.setAttribute('aria-hidden', 'true');
        li.append(ic, el('span', 'k', r[1]), el('span', null));
        li.lastChild.append(r[2]);
        ul.append(li);
      });
      o.append(ul);
      var tip = el('p', 'help-foot');
      tip.append(frag('tip: ', runlink('open email'), ' · ', runlink('open linkedin'), ' · ', runlink('open github')));
      o.append(tip);
      return o;
    }

    function lsOut(args) {
      var target = (args.filter(function (a) { return a.charAt(0) !== '-'; })[0] || '').replace(/\/+$/, '');
      if (target === 'projects') return out('ls-projects');
      if (target && target !== '.' && target !== '~') {
        return textOut('err', 'ls: cannot access \'' + target + '\': No such file or directory');
      }
      var o = el('div', 'out');
      var p = el('p', 'cols');
      [['ls projects/', 'projects/', true], ['cat about.txt', 'about.txt'], ['cat experience.log', 'experience.log'],
       ['cat education.txt', 'education.txt'], ['cat honours.txt', 'honours.txt']].forEach(function (f) {
        var b = runlink(f[0], f[1]);
        if (f[2]) b.classList.add('dir');
        p.append(b);
      });
      o.append(p);
      return o;
    }

    function expand(arg) {
      var m = arg.match(/^(.*)\{([^}]*)\}(.*)$/);
      if (m) {
        return m[2].split(',').reduce(function (acc, part) { return acc.concat(expand(m[1] + part + m[3])); }, []);
      }
      if (arg.indexOf('*') > -1) {
        var re = new RegExp('^' + arg.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*') + '$');
        var hits = Object.keys(FS).filter(function (k) { return re.test(k); });
        return hits.length ? hits : [arg];
      }
      return [arg];
    }

    function catOut(args) {
      var files = [];
      args.forEach(function (a) { files = files.concat(expand(a.replace(/^~\//, '').replace(/^\.\//, ''))); });
      if (!files.length) return textOut('sys', frag('usage: cat <file> — try ', runlink('ls'), ' to see what is here.'));
      var o = el('div', 'out');
      files.forEach(function (f) {
        var key = FS[f];
        if (!key) {
          var msg = (f === 'projects' || f === 'projects/') ? 'cat: projects/: Is a directory' : 'cat: ' + f + ': No such file or directory';
          o.append(el('p', 'err', msg));
          return;
        }
        var c = out(key);
        while (c.firstChild) o.append(c.firstChild);
      });
      return o;
    }

    function openCmd(args) {
      var k = (args[0] || '').toLowerCase();
      if (k === 'repo' || k === 'protax-ssl') k = 'protax';
      if (k === 'mail') k = 'email';
      if (!LINKS[k]) {
        return textOut('sys', frag('usage: open ', runlink('open github', 'github'), ' | ', runlink('open linkedin', 'linkedin'),
          ' | ', runlink('open protax', 'protax'), ' | ', runlink('open email', 'email')));
      }
      if (k === 'email') {
        window.location.href = LINKS.email.url;
        return textOut(null, frag('Opening your mail client → ', extLink('email')));
      }
      window.open(LINKS[k].url, '_blank', 'noopener,noreferrer');
      return textOut(null, frag('Opening ', extLink(k), ' in a new tab ↗'));
    }

    function setTheme(name) {
      if (THEMES.indexOf(name) < 0) return;
      html.classList.add('theming');
      html.setAttribute('data-theme', name);
      themeLabel.textContent = name;
      try { localStorage.setItem('mm-term-theme', name); } catch (e) { /* storage blocked */ }
      var meta = $('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', name === 'paper' ? '#e6e0d2' : name === 'amber' ? '#070401' : '#0b0e14');
      paintAscii(document);
      clearTimeout(setTheme.t);
      setTheme.t = setTimeout(function () { html.classList.remove('theming'); }, 520);
    }
    function cycleTheme() {
      var cur = THEMES.indexOf(html.getAttribute('data-theme'));
      setTheme(THEMES[(cur + 1) % THEMES.length]);
    }
    function themeCmd(args) {
      var want = (args[0] || '').toLowerCase();
      if (want && THEMES.indexOf(want) < 0) {
        return textOut('err', 'theme: unknown theme "' + want + '" — choose ' + THEMES.join(', '));
      }
      if (want) setTheme(want); else cycleTheme();
      var p = frag('theme → ', el('b', 'c-user', html.getAttribute('data-theme')), '   (');
      THEMES.forEach(function (t, i) { p.append(runlink('theme ' + t, t)); if (i < THEMES.length - 1) p.append(' · '); });
      p.append(')');
      return textOut(null, p);
    }

    function setCrt(on) {
      html.classList.toggle('crt', on);
      $('[data-action="crt"]').setAttribute('aria-pressed', String(on));
      try { localStorage.setItem('mm-term-crt', on ? '1' : '0'); } catch (e) { /* noop */ }
    }
    function crtCmd(args) {
      var a = (args[0] || '').toLowerCase();
      setCrt(a === 'on' ? true : a === 'off' ? false : !html.classList.contains('crt'));
      return textOut('sys', 'crt scanlines ' + (html.classList.contains('crt') ? 'on' : 'off') + '.');
    }

    function historyOut() {
      var o = el('div', 'out');
      if (!hist.length) { o.append(el('p', 'sys', 'history is empty.')); return o; }
      var ul = el('ol', 'hist');
      hist.forEach(function (h, i) {
        var li = el('li');
        li.append(el('span', 'i', String(i + 1)), runlink(h));
        ul.append(li);
      });
      o.append(ul);
      return o;
    }

    function lev(a, b) {
      var m = a.length, n = b.length, d = [], i, j;
      for (i = 0; i <= m; i++) d[i] = [i];
      for (j = 0; j <= n; j++) d[0][j] = j;
      for (i = 1; i <= m; i++) for (j = 1; j <= n; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      return d[m][n];
    }
    function notFound(name) {
      var lower = name.toLowerCase(), best = null, bestD = 3;
      Object.keys(CMDS).forEach(function (k) {
        if (CMDS[k].hidden) return;
        var dd = lev(lower, k);
        if (dd < bestD || (k.indexOf(lower) === 0 && lower.length > 1)) { bestD = Math.min(dd, bestD); best = k; }
      });
      var o = el('div', 'out');
      var p1 = el('p', 'err');
      p1.append(frag('zsh: command not found: ', el('b', null, name)));
      o.append(p1);
      var p2 = el('p', 'sys');
      if (best) p2.append(frag('Did you mean ', runlink(best), '? '));
      p2.append(frag('Type ', runlink('help'), ' to see what is available.'));
      o.append(p2);
      return o;
    }

    /* ---------------- tab completion ---------------- */
    function complete() {
      var v = input.value;
      var parts = v.replace(/^\s+/, '').split(/\s+/);
      var cands, token;
      if (parts.length <= 1) {
        token = parts[0] || '';
        cands = Object.keys(CMDS).filter(function (k) { return !CMDS[k].hidden && k.indexOf(token.toLowerCase()) === 0; });
      } else {
        token = parts[parts.length - 1];
        var c = parts[0].toLowerCase(), pool = [];
        if (c === 'open') pool = Object.keys(LINKS);
        else if (c === 'theme') pool = THEMES.slice();
        else if (c === 'cat') pool = Object.keys(FS).concat(['projects/']);
        else if (c === 'ls') pool = ['projects/'];
        else if (c === 'crt') pool = ['on', 'off'];
        cands = pool.filter(function (k) { return k.indexOf(token) === 0; });
      }
      if (!cands.length) return;
      var head = v.slice(0, v.length - token.length);
      if (cands.length === 1) {
        var done = cands[0];
        setInput(head + done + (/\/$/.test(done) ? '' : ' '));
        lastTab = '';
        return;
      }
      var cp = cands.reduce(function (a, b) { var i = 0; while (i < a.length && a[i] === b[i]) i++; return a.slice(0, i); });
      if (cp.length > token.length) { setInput(head + cp); lastTab = ''; return; }
      if (lastTab === v) {
        // second Tab: list the options, bash-style
        var blk = makeBlock(v);
        var o = el('div', 'out');
        var p = el('p', 'cols');
        cands.forEach(function (k) { p.append(el('span', null, k)); });
        o.append(p);
        blk.append(o);
        live.append(blk);
        stick = true; follow();
      }
      lastTab = v;
    }

    /* ------------------------------------------------------------------ *
     * window chrome: title dims, clock, buttons
     * ------------------------------------------------------------------ */
    var dims = $('#dims');
    var probe = el('span', null, 'MMMMMMMMMM');
    probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;left:-9999px;top:0';
    screen.append(probe);
    function updateDims() {
      var cw = probe.getBoundingClientRect().width / 10 || 8.7;
      var cs = getComputedStyle(screen);
      var w = screen.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      dims.textContent = Math.floor(w / cw) + '×' + Math.floor(screen.clientHeight / lineHeightPx());
    }
    var rt;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(updateDims, 120); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(updateDims);
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', updateDims);
    updateDims();

    var clock = $('#clock');
    function tick() {
      var d = new Date();
      clock.textContent = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    }
    tick();
    setInterval(tick, 15000);

    var now = new Date();
    var DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var pad = function (n) { return String(n).padStart(2, '0'); };
    $('#lastLogin').textContent = 'Last login: ' + DOW[now.getDay()] + ' ' + MON[now.getMonth()] + ' ' + now.getDate() + ' ' +
      pad(now.getHours()) + ':' + pad(now.getMinutes()) + ':' + pad(now.getSeconds()) + ' on ttys000';

    themeLabel.textContent = html.getAttribute('data-theme') || 'midnight';
    $('[data-action="crt"]').setAttribute('aria-pressed', String(html.classList.contains('crt')));

    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-action]');
      if (!b) return;
      var a = b.getAttribute('data-action');
      if (a === 'theme') cycleTheme();
      else if (a === 'crt') setCrt(!html.classList.contains('crt'));
      else if (a === 'maximize') {
        var on = html.classList.toggle('max');
        b.setAttribute('aria-pressed', String(on));
        setTimeout(updateDims, 520);
      } else if (a === 'exit') {
        if (!booted) skip();
        typeAndRun('exit');
      }
    });

    /* ------------------------------------------------------------------ *
     * debug / deep-link helpers: ?theme=amber  ?run=help,projects
     * ------------------------------------------------------------------ */
    var qTheme = (params.get('theme') || '').toLowerCase();
    if (THEMES.indexOf(qTheme) > -1) setTheme(qTheme);
    function runQueued() {
      var q = params.get('run');
      if (!q) return;
      q.split(',').map(function (s) { return s.trim(); }).filter(Boolean).forEach(function (c) {
        if (/^open\b/i.test(c)) return; // needs a user gesture
        execute(c);
      });
    }

    /* ------------------------------------------------------------------ *
     * go
     * ------------------------------------------------------------------ */
    buildAscii();
    if (instant) {
      finishBoot();
      if (!params.get('run')) screen.scrollTop = 0;
    } else {
      boot().catch(function () { finishBoot(); });
    }
  }
})();
