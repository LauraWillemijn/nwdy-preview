// NWDY website · klein script: menu, verschijnen bij scrollen, tellende cijfers
(function () {
  var doc = document.documentElement;
  doc.classList.add('js');

  var toggle = document.querySelector('.nav-toggle');
  var links = document.getElementById('nav-links');
  if (toggle && links) {
    toggle.addEventListener('click', function () {
      var open = links.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Homepage: navigatie doorzichtig over de hero, met achtergrond zodra je scrolt
  var nav = document.querySelector('.nav');
  var hero = document.querySelector('.hero');
  if (nav && hero) {
    var onScroll = function () { nav.classList.toggle('nav--over', window.scrollY < 24); };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  var items = [].slice.call(document.querySelectorAll('[data-reveal]'));
  var counters = [].slice.call(document.querySelectorAll('[data-count]'));

  function count(el) {
    var target = parseInt(el.getAttribute('data-count'), 10);
    if (reduce || !target) return;
    var start = null, dur = 1400;
    function step(t) {
      if (start === null) start = t;
      var p = Math.min((t - start) / dur, 1);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * eased).toLocaleString('en-US');
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  if (!('IntersectionObserver' in window)) {
    items.forEach(function (el) { el.classList.add('in'); });
    return;
  }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.add('in');
      if (e.target.hasAttribute('data-count')) count(e.target);
      io.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.1 });
  items.concat(counters).forEach(function (el) { io.observe(el); });

  // Vangnet: niets blijft verborgen als de waarnemer niet afgaat
  window.setTimeout(function () {
    items.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.top < window.innerHeight) el.classList.add('in');
    });
  }, 1200);
})();

// Beweging bij het scrollen: foto's schuiven licht mee, de tijdlijn loopt mee
(function () {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    [].forEach.call(document.querySelectorAll('[data-timeline] li'), function (li) { li.classList.add('passed'); });
    return;
  }
  var drift = [].slice.call(document.querySelectorAll('.photo img, .how-photo img'));
  var cover = document.querySelector('.page-hero-cover img');
  var lines = [].slice.call(document.querySelectorAll('[data-timeline]'));
  drift.forEach(function (im) { im.classList.add('drift'); });
  var busy = false;
  function update() {
    busy = false;
    var vh = window.innerHeight;
    drift.forEach(function (im) {
      var r = im.parentNode.getBoundingClientRect();
      if (r.bottom < -100 || r.top > vh + 100) return;
      var f = ((r.top + r.height / 2) - vh / 2) / vh;          // -0.5 boven .. 0.5 onder
      im.style.setProperty('--py', (f * -7).toFixed(2) + '%');
    });
    if (cover) cover.style.setProperty('--py', Math.min(window.scrollY * .18, 160).toFixed(1) + 'px');
    lines.forEach(function (ul) {
      var r = ul.getBoundingClientRect(), mark = vh * .62;
      ul.style.setProperty('--p', Math.max(0, Math.min(1, (mark - r.top) / r.height)).toFixed(4));
      [].forEach.call(ul.children, function (li) {
        var b = li.getBoundingClientRect();
        li.classList.toggle('passed', b.top + 14 < mark);
      });
    });
  }
  function ask() { if (!busy) { busy = true; requestAnimationFrame(update); } }
  window.addEventListener('scroll', ask, { passive: true });
  window.addEventListener('resize', ask);
  update();
})();
