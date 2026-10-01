/* Editorial — progressive enhancement only. The page is complete without this file. */
(function () {
  'use strict';

  window.__editorialReady = true;

  var root = document.documentElement;
  root.classList.add('js');

  var reduceMQ = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function reduced() { return !!(reduceMQ && reduceMQ.matches); }

  /* ---------- Load sequence: wait for fonts so the masthead never reflows mid-animation ---------- */
  var started = false;
  function start() {
    if (started) return;
    started = true;
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { root.classList.add('is-loaded'); });
    });
  }
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(start, start);
    setTimeout(start, 1200);
  } else {
    start();
  }

  /* ---------- Scroll: progress bar, header state, portrait drift (one rAF per frame) ---------- */
  var bar = document.querySelector('.progress__bar');
  var topbar = document.querySelector('.topbar');
  var stage = document.querySelector('.portrait__stage');
  var hero = document.querySelector('.hero');
  var ticking = false;
  var heroVisible = true;
  var parallaxOn = false;
  var pending = true;
  var reveals = [];

  function update() {
    ticking = false;
    var y = window.pageYOffset || root.scrollTop || 0;
    var max = Math.max(1, root.scrollHeight - window.innerHeight);
    var p = Math.min(1, Math.max(0, y / max));
    if (bar) bar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
    if (topbar) topbar.classList.toggle('is-scrolled', y > 24);
    // the last items on the page can never cross the observer's inset bottom edge
    if (pending && y + window.innerHeight >= root.scrollHeight - 4) revealAll();
    if (stage && parallaxOn && heroVisible && !reduced()) {
      stage.style.transform = 'translate3d(0,' + (y * -0.06).toFixed(2) + 'px,0)';
    }
  }
  function onScroll() {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  update();

  // Parallax would fight the entrance transition; only enable it after the portrait has arrived.
  if (stage) {
    stage.addEventListener('transitionend', function handler(e) {
      if (e.propertyName !== 'transform' || e.target !== stage) return;
      stage.removeEventListener('transitionend', handler);
      stage.style.transition = 'none';
      parallaxOn = true;
      onScroll();
    });
  }

  /* ---------- Count-up numerals ---------- */
  function countUp(el) {
    var target = parseFloat(el.getAttribute('data-count'));
    var decimals = parseInt(el.getAttribute('data-decimals') || '0', 10);
    var finalText = el.textContent;
    if (isNaN(target) || reduced()) return;
    var duration = 1600;
    var t0 = null;
    function frame(t) {
      if (t0 === null) t0 = t;
      var k = Math.min(1, (t - t0) / duration);
      var eased = 1 - Math.pow(1 - k, 4);
      el.textContent = (target * eased).toFixed(decimals);
      if (k < 1) requestAnimationFrame(frame);
      else el.textContent = finalText;
    }
    el.textContent = (0).toFixed(decimals);
    requestAnimationFrame(frame);
  }

  /* ---------- Scroll reveals ---------- */
  reveals = Array.prototype.slice.call(document.querySelectorAll('.reveal'));

  // light stagger for siblings that enter together
  reveals.forEach(function (el) {
    var parent = el.parentElement;
    if (!parent) return;
    var sibs = Array.prototype.filter.call(parent.children, function (c) { return c.classList.contains('reveal'); });
    var i = sibs.indexOf(el);
    if (i > 0) el.style.setProperty('--d', Math.min(i, 4) * 0.08 + 's');
  });

  function revealAll() {
    if (!reveals.length) return;
    pending = false;
    reveals.forEach(function (el) { if (!el.classList.contains('is-in')) reveal(el); });
  }

  function reveal(el) {
    if (el.classList.contains('is-in')) return;
    el.classList.add('is-in');
    if (el.classList.contains('stats')) {
      Array.prototype.forEach.call(el.querySelectorAll('[data-count]'), countUp);
    }
  }

  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          reveal(entry.target);
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0 });
    reveals.forEach(function (el) { io.observe(el); });

    if (hero) {
      new IntersectionObserver(function (entries) {
        heroVisible = entries[0].isIntersecting;
      }).observe(hero);
    }

    /* pause the marquee when it is off-screen */
    var marquee = document.querySelector('.marquee');
    if (marquee) {
      new IntersectionObserver(function (entries) {
        marquee.classList.toggle('is-paused', !entries[0].isIntersecting);
      }).observe(marquee);
    }

    /* highlight the section currently being read */
    var links = {};
    Array.prototype.forEach.call(document.querySelectorAll('.nav a[href^="#"]'), function (a) {
      links[a.getAttribute('href').slice(1)] = a;
    });
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var a = links[entry.target.id];
        if (!a) return;
        if (entry.isIntersecting) {
          Object.keys(links).forEach(function (k) {
            links[k].classList.remove('is-active');
            links[k].removeAttribute('aria-current');
          });
          a.classList.add('is-active');
          a.setAttribute('aria-current', 'true');
        } else if (a.classList.contains('is-active')) {
          a.classList.remove('is-active');
          a.removeAttribute('aria-current');
        }
      });
    }, { rootMargin: '-40% 0px -55% 0px', threshold: 0 });
    Object.keys(links).forEach(function (id) {
      var s = document.getElementById(id);
      if (s) spy.observe(s);
    });
  } else {
    reveals.forEach(reveal);
  }
})();
