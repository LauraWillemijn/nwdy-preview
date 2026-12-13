// NWDY kaart: naamlabel bij een land en het land naar voren halen bij aanwijzen.
// Zonder dit script blijven alle landen gewone links.
(function () {
  [].forEach.call(document.querySelectorAll('[data-map]'), function (map) {
    var stage = map.querySelector('.map-stage');
    var svg = map.querySelector('.map-svg');
    var label = map.querySelector('.map-label');
    if (!stage || !svg || !label) return;

    function place(x, y) {
      var r = stage.getBoundingClientRect();
      label.style.left = (x - r.left) + 'px';
      label.style.top = (y - r.top) + 'px';
    }
    function show(a) { label.textContent = a.getAttribute('data-name'); label.hidden = false; }
    function hide() { label.hidden = true; }

    [].forEach.call(svg.querySelectorAll('.map-country'), function (a) {
      a.addEventListener('pointerenter', function (e) {
        // Bovenop de buurlanden tekenen. Alleen verplaatsen als het land nog niet bovenop ligt:
        // elke verplaatsing geeft opnieuw pointerenter, en een land dat tijdens het klikken
        // wordt verplaatst, krijgt geen klik.
        if (e.pointerType === 'mouse' && svg.lastElementChild !== a) svg.appendChild(a);
        show(a); place(e.clientX, e.clientY);
      });
      a.addEventListener('pointermove', function (e) { place(e.clientX, e.clientY); });
      a.addEventListener('pointerleave', hide);
      a.addEventListener('focus', function () {
        var b = a.getBoundingClientRect();
        show(a); place(b.left + b.width / 2, b.top + b.height / 2);
      });
      a.addEventListener('blur', hide);
    });
  });
})();
