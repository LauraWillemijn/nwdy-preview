// NWDY companies page: filters the cards that are already in the HTML.
// Each card carries data-sector and data-country (in WordPress: printed by the theme from the company posts).
(function () {
  var list = document.getElementById('cards');
  var sectorSel = document.getElementById('filter-sector');
  var countrySel = document.getElementById('filter-country');
  var reset = document.getElementById('filter-reset');
  var count = document.getElementById('count');
  var empty = document.getElementById('empty');
  var filters = document.getElementById('filters');
  if (!list) return;

  function unique(key) {
    var seen = {};
    data.forEach(function (c) { c[key].forEach(function (v) { if (v) seen[v] = true; }); });
    return Object.keys(seen).sort();
  }
  function fill(sel, allLabel, values) {
    sel.innerHTML = '';
    [''].concat(values).forEach(function (v) {
      var o = document.createElement('option');
      o.value = v;
      o.textContent = v || allLabel;
      sel.appendChild(o);
    });
  }
  var cards = [].slice.call(list.querySelectorAll('.card')).map(function (li) {
    return { data: { sector: li.getAttribute('data-sector').split('|'), country: [li.getAttribute('data-country')] }, node: li };
  });
  var data = cards.map(function (x) { return x.data; });

  function apply() {
    var s = sectorSel.value, k = countrySel.value, n = 0;
    cards.forEach(function (x) {
      var show = (!s || x.data.sector.indexOf(s) !== -1) && (!k || x.data.country.indexOf(k) !== -1);
      x.node.hidden = !show;
      if (show) n++;
    });
    count.textContent = n + (n === 1 ? ' company' : ' companies');
    empty.hidden = n !== 0;
    reset.hidden = !(s || k);
    [].forEach.call(document.querySelectorAll('.sector-tile'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-sector') === s ? 'true' : 'false'); });
  }

  fill(sectorSel, 'All sectors', unique('sector'));
  fill(countrySel, 'All countries', unique('country'));
  filters.hidden = false;

  // Voorselectie via de link, bijvoorbeeld companies.html?country=Spain (gebruikt door de kaart)
  try {
    var q = new URLSearchParams(window.location.search);
    [['country', countrySel], ['sector', sectorSel]].forEach(function (pair) {
      var want = (q.get(pair[0]) || '').toLowerCase();
      if (!want) return;
      var found = false;
      [].forEach.call(pair[1].options, function (o) { if (o.value.toLowerCase() === want) { pair[1].value = o.value; found = true; } });
      if (!found) { // land of sector zonder bedrijven in de lijst: toch tonen, met nul resultaten
        var o = document.createElement('option');
        o.value = o.textContent = q.get(pair[0]);
        pair[1].appendChild(o); pair[1].value = o.value;
      }
    });
    if (q.get('country') || q.get('sector')) {
      var target = document.getElementById('filters');
      if (target && target.scrollIntoView) window.setTimeout(function () { target.scrollIntoView({ block: 'start' }); }, 50);
    }
  } catch (e) {}
  // Sectorknoppen: elke sector uit de lijst met het aantal bedrijven erachter; een klik filtert
  var tiles = document.getElementById('sector-tiles');
  if (tiles) {
    var per = {};
    data.forEach(function (c) { c.sector.forEach(function (v) { if (v) per[v] = (per[v] || 0) + 1; }); });
    Object.keys(per).sort(function (a, b) { return per[b] - per[a] || a.localeCompare(b); }).forEach(function (v) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'sector-tile'; b.setAttribute('data-sector', v); b.setAttribute('aria-pressed', 'false');
      var n = document.createElement('strong'); n.textContent = per[v];
      var t = document.createElement('span'); t.textContent = v;
      b.appendChild(t); b.appendChild(document.createTextNode(' ')); b.appendChild(n);
      b.addEventListener('click', function () { sectorSel.value = sectorSel.value === v ? '' : v; apply(); });
      tiles.appendChild(b);
    });
    tiles.hidden = false;
  }
  sectorSel.addEventListener('change', apply);
  countrySel.addEventListener('change', apply);
  reset.addEventListener('click', function () {
    sectorSel.value = ''; countrySel.value = '';
    apply(); sectorSel.focus();
  });
  apply();
})();
