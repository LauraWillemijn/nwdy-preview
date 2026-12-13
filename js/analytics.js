/*
  Matomo-meting voor de NWDY-site.

  Staat UIT zolang url en siteId leeg zijn: dan wordt er niets geladen en niets verstuurd.
  Instellen: zet vóór dit script
    <script>window.NWDY_MATOMO = { url: 'https://<matomo-adres>/', siteId: '1' };</script>
  In WordPress print het thema die regel vanuit de thema-instellingen.

  Privacy: zonder cookies (disableCookies), dus geen cookiemelding nodig voor deze meting.
  Er gaan geen namen, e-mailadressen of formulierinhoud naar Matomo.
*/
(function () {
  var cfg = window.NWDY_MATOMO || {};
  var url = (cfg.url || '').replace(/\/?$/, '/');
  var siteId = cfg.siteId || '';
  var active = !!(cfg.url && siteId);

  var _paq = window._paq = window._paq || [];

  // Eén plek voor alle gebeurtenissen. Zonder instelling doet track() niets.
  function track(category, action, name) {
    if (!active) return;
    _paq.push(['trackEvent', category, action, name]);
  }
  window.nwdyTrack = track;

  if (active) {
    _paq.push(['disableCookies']);
    _paq.push(['setDoNotTrack', true]);
    _paq.push(['trackPageView']);
    _paq.push(['enableLinkTracking']); // uitgaande links en downloads
    _paq.push(['setTrackerUrl', url + 'matomo.php']);
    _paq.push(['setSiteId', String(siteId)]);
    var s = document.createElement('script');
    s.async = true;
    s.src = url + 'matomo.js';
    document.head.appendChild(s);
  }

  // Klik op een land op de kaart of in de landenlijst
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a');
    if (!a) return;
    if (a.classList.contains('map-country')) {
      track('Map', 'Country click', a.getAttribute('data-name') || '');
    } else if (a.closest('.map-list, .map-insets')) {
      track('Map', 'Country click', (a.textContent || '').trim());
    } else if (a.closest('#cards')) {
      var card = a.closest('.card');
      var h = card && card.querySelector('h3');
      track('Companies', 'Website click', h ? h.textContent.trim() : a.href);
    } else if (/werkenbij/.test(a.href)) {
      track('Careers', 'Click', location.pathname);
    } else if (a.protocol === 'mailto:' || a.protocol === 'tel:') {
      // alleen het soort contact, niet het adres of nummer
      track('Contact', a.protocol === 'tel:' ? 'Phone click' : 'Email click', location.pathname);
    }
  });

  // Filter op de bedrijvenpagina
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.id === 'filter-sector' && t.value) track('Companies', 'Filter sector', t.value);
    if (t.id === 'filter-country' && t.value) track('Companies', 'Filter country', t.value);
  });

  // Contactformulier: alleen het gekozen onderwerp, nooit de inhoud
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (!f.matches || !f.matches('[data-form="contact"]')) return;
    var sel = f.querySelector('select');
    track('Contact', 'Form submit', sel ? sel.value : '');
  });
})();
