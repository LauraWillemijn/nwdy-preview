// NWDY website · de aarde in 3D, met de zon die achter de rand opkomt ("a new day").
// Twee vormen, gekozen met data-globe:
//   hero     de hele bol rechts in de hero van de homepage, langzaam draaiend, met bogen vanaf Utrecht;
//            slepen draait de bol, een land aanwijzen toont zijn naam, klikken opent de landpagina.
//   horizon  de bovenkant van een grote bol als horizon in de kop van een vervolgpagina; op een
//            landpagina gedraaid naar dat land, dat dan oplicht.
// Vervolgpagina's hebben geen eigen markup nodig: dit script zet de horizon in elke .page-hero.
// Landvormen uit data/globe.json (tools/build_globe.py), in de merkkleuren: Sand op Deep Petrol,
// de NWDY-landen in Vivid Orange. Geen bibliotheek, alleen een canvas.
// Bij "minder beweging" staat alles stil. Pauzeert buiten beeld en in een tabblad op de achtergrond.
(function () {
  if (!window.fetch || !window.Path2D) return;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var RAD = Math.PI / 180;

  // Waar de globes komen
  var boxes = [].slice.call(document.querySelectorAll('[data-globe]'));
  var ph = document.querySelector('.page-hero');
  // niet in een kop die al een foto heeft: bol en foto over elkaar is te druk
  if (ph && !ph.querySelector('[data-globe]') && !ph.querySelector('.page-hero-photo, .page-hero-cover')) {
    var el = document.createElement('div');
    el.className = 'page-globe';
    el.setAttribute('data-globe', 'horizon');
    ph.insertBefore(el, ph.firstChild);
    boxes.push(el);
  }
  if (!boxes.length) return;

  var src = boxes[0].getAttribute('data-src') || 'data/globe.json';
  fetch(src).then(function (r) { return r.json(); }).then(function (data) {
    document.documentElement.classList.add('has-globe');
    boxes.forEach(function (box) { make(box, data); });
  }).catch(function () {});

  function make(box, data) {
    var mode = box.getAttribute('data-globe') || 'hero';
    var canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    box.appendChild(canvas);
    var ctx = canvas.getContext('2d');
    var label = null;
    if (mode === 'hero' && !reduce && window.matchMedia('(pointer: fine)').matches) {
      var hero = box.parentNode;
      hero.addEventListener('pointermove', function (e) {
        if (drag) return;
        var r = hero.getBoundingClientRect();
        par.tx = ((e.clientX - r.left) / r.width - .5) * 14;
        par.ty = ((e.clientY - r.top) / r.height - .5) * 10;
      });
      hero.addEventListener('pointerleave', function () { par.tx = 0; par.ty = 0; });
    }

    if (mode === 'hero') {
      label = document.createElement('span');
      label.className = 'globe-label';
      label.hidden = true;
      box.appendChild(label);
    }

    // Het land van deze pagina (landpagina's), anders Europa
    var page = (location.pathname.split('/').pop() || 'index.html');
    var focusMarker = null;
    data.markers.forEach(function (m) { if (m.href === page) focusMarker = m; });
    var focus = focusMarker ? { lon: focusMarker.lon, lat: focusMarker.lat } : { lon: 9, lat: 49 };

    var W, H, R, cx, cy, R0, cx0, cy0, dpr, tilt, tilt0, baseRot, rot, vel;
    var age = 0, dive = 0;   // seconden sinds de start; hoe ver de hero weggescrold is (0-1)
    var par = { x: 0, y: 0, tx: 0, ty: 0 };   // meebewegen met de muis (graden)
    var SPIN = mode === 'hero' ? 2.6 : (focusMarker ? 0 : 1.1);   // graden per seconde
    rot = -focus.lon; vel = reduce ? 0 : SPIN; baseRot = rot;
    var born = performance.now(), running = false, visible = true, last = 0, drag = null, hover = null;

    // zonlicht: richting in beeld (x rechts, y omhoog, z naar de kijker)
    var L1 = norm(mode === 'hero' ? [-.42, .68, .6] : [.35, .75, .55]), L0 = norm([-.25, .1, -.95]), L = L1;
    var SUN = mode === 'hero' ? -38 : -62;   // plek van de zon op de rand, in graden (0 = rechts, -90 = boven)

    function norm(v) { var l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }

    function layout() {
      var r = box.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(1, Math.round(r.width * dpr)); H = Math.max(1, Math.round(r.height * dpr));
      canvas.width = W; canvas.height = H;
      var narrow = r.width < 860;
      var target;
      if (mode === 'hero') {
        if (narrow) { R = W * .62; cx = W * .86; cy = H * .3; SUN = -152; }
        else { R = Math.min(H * .52, W * .36); cx = W * .83; cy = H * .61; SUN = -135; }
        target = .36;
      } else {
        R = narrow ? W * 1.15 : Math.max(W * .6, H * 1.7);
        cx = narrow ? W * .62 : W * .72;
        cy = (narrow ? H * .62 : H * .36) + R;
        var yBottom = (cy - H) / R;              // laagste zichtbare hoogte op de bol
        target = Math.min(.9, (1 + yBottom) / 2 - .04);
      }
      R0 = R; cx0 = cx; cy0 = cy;
      // kanteling zo dat het land van de pagina op de goede hoogte staat
      tilt0 = focus.lat * RAD - Math.asin(target);
      tilt = tilt0 + par.y * RAD;
    }

    // lengte/breedte -> [schermx, schermy, z, x, y] (eenheidsbol na draaien en kantelen)
    function proj(lon, lat, lift) {
      var l = (lon + rot + par.x) * RAD, p = lat * RAD, k = R * (1 + (lift || 0));
      var x = Math.cos(p) * Math.sin(l), y = Math.sin(p), z = Math.cos(p) * Math.cos(l);
      var ct = Math.cos(tilt), st = Math.sin(tilt);
      var y2 = y * ct - z * st, z2 = y * st + z * ct;
      return [cx + k * x, cy - k * y2, z2, x, y2];
    }

    function ease(f) { f = Math.max(0, Math.min(1, f)); return 1 - Math.pow(1 - f, 3); }
    function mix(a, b, f) { return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * f) + ',' + Math.round(a[1] + (b[1] - a[1]) * f) + ',' + Math.round(a[2] + (b[2] - a[2]) * f) + ')'; }

    // Elk land als vlak. Een punt achter de bol komt op de rand te liggen, zo knipt de bol het land af.
    var buf = [];
    function landPath(rings, lift) {
      var path = new Path2D(), any = false, k = R * (1 + (lift || 0));
      for (var r = 0; r < rings.length; r++) {
        var ring = rings[r], front = false, n = 0, xmin = 1e9, xmax = -1e9, ymin = 1e9, ymax = -1e9;
        for (var i = 0; i < ring.length; i += 2) {
          var p = proj(ring[i], ring[i + 1], lift), x = p[0], y = p[1];
          if (p[2] < 0) { var d = Math.hypot(p[3], p[4]) || 1; x = cx + k * p[3] / d; y = cy - k * p[4] / d; }
          else front = true;
          buf[n++] = x; buf[n++] = y;
          if (x < xmin) xmin = x; if (x > xmax) xmax = x; if (y < ymin) ymin = y; if (y > ymax) ymax = y;
        }
        if (!front || xmax < 0 || xmin > W || ymax < 0 || ymin > H) continue;
        path.moveTo(buf[0], buf[1]);
        for (var j = 2; j < n; j += 2) path.lineTo(buf[j], buf[j + 1]);
        path.closePath(); any = true;
      }
      return any ? path : null;
    }
    // hoe sterk de zon op een land valt
    function sunOn(sh) {
      var p = proj(sh.c[0], sh.c[1]);
      return Math.max(0, p[3] * L[0] + p[4] * L[1] + p[2] * L[2]);
    }
    // middelpunt per land (voor het licht en de volgorde), en een vaste vertraging voor de intro
    data.shapes.forEach(function (sh, k) {
      var big = sh.r[0];
      sh.r.forEach(function (r) { if (r.length > big.length) big = r; });
      var X = 0, Y = 0, Z = 0;
      for (var i = 0; i < big.length; i += 2) {
        var lo = big[i] * RAD, la = big[i + 1] * RAD;
        X += Math.cos(la) * Math.cos(lo); Y += Math.cos(la) * Math.sin(lo); Z += Math.sin(la);
      }
      sh.c = [Math.atan2(Y, X) / RAD, Math.atan2(Z, Math.hypot(X, Y)) / RAD];
      sh.delay = ((k * 2654435761) >>> 0) % 1000 / 1000 * .9;
    });
    var SAND = [243, 233, 220], SAND_N = [150, 170, 165], ORANGE = [255, 90, 31], ORANGE_N = [178, 64, 26];

    // Boog over de bol tussen twee punten
    function arcPts(a, b) {
      var V = function (lon, lat) { lon *= RAD; lat *= RAD; return [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)]; };
      var A = V(a.lon, a.lat), B = V(b.lon, b.lat);
      var d = Math.acos(Math.max(-1, Math.min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2])));
      var out = [], n = Math.max(16, Math.round(d * 48)), s = Math.sin(d);
      for (var i = 0; i <= n; i++) {
        var f = i / n, ka = s ? Math.sin((1 - f) * d) / s : 1 - f, kb = s ? Math.sin(f * d) / s : f;
        var x = ka * A[0] + kb * B[0], y = ka * A[1] + kb * B[1], z = ka * A[2] + kb * B[2];
        out.push([Math.atan2(y, x) / RAD, Math.asin(Math.max(-1, Math.min(1, z))) / RAD, Math.sin(Math.PI * f) * Math.min(.2, .03 + d * .09)]);
      }
      return out;
    }
    var order = data.shapes.filter(function (sh) { return sh.n; }).map(function (sh) { return sh.n; }).sort(function (a, b) {
      var d = function (n) { var m = data.markers.filter(function (x) { return x.name === n; })[0]; return m ? Math.hypot(m.lon - data.hq.lon, m.lat - data.hq.lat) : 999; };
      return d(a) - d(b);
    });
    var rank = {}; order.forEach(function (n, k) { rank[n] = k; });
    var arcs = mode !== 'hero' ? [] : data.markers
      .filter(function (m) { return Math.abs(m.lon - data.hq.lon) + Math.abs(m.lat - data.hq.lat) > 4; })
      .map(function (m) { return arcPts(data.hq, m); });

    function draw(now) {
      age = reduce ? 99 : (now - born) / 1000;
      if (mode === 'hero' && R0) {
        // scrollen = de camera duikt naar de aarde: groter, naar het midden
        var d = ease(dive);
        R = R0 * (1 + .7 * d); cx = cx0 + (W * .5 - cx0) * d; cy = cy0 + H * .18 * d;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
      // de dageraad: het licht draait van achter de aarde naar voren, de zon komt op
      var dawn = mode === 'hero' ? ease((age - .1) / 2.6) : 1;
      L = norm([L0[0] + (L1[0] - L0[0]) * dawn, L0[1] + (L1[1] - L0[1]) * dawn, L0[2] + (L1[2] - L0[2]) * dawn]);
      var sa, sx, sy, sunR = R * .115, shine = 0;
      if (mode === 'hero') {
        // de zon komt recht omhoog achter de bol vandaan en blijft half achter de rand staan
        var up = ease((age - .3) / 3.4);
        // de nieuwe dag: gelijk met de bogen vanaf Utrecht gaat de zon langzaam feller schijnen
        shine = ease((age - 2.3) / 4.2);
        sa = SUN * RAD; var sd = R * (.8 + .12 * up);
        sx = cx + Math.cos(sa) * sd; sy = cy + Math.sin(sa) * sd;
      } else {
        sa = (SUN + (1 - dawn) * 46) * RAD; sx = cx + Math.cos(sa) * R; sy = cy + Math.sin(sa) * R;
      }
      ctx.globalAlpha = .25 + .75 * dawn;

      // 1. het licht van de zon achter de aarde
      ctx.globalCompositeOperation = 'lighter';
      var g = ctx.createRadialGradient(sx, sy, 0, sx, sy, mode === 'hero' ? R * 1.1 : Math.min(R * .9, H * .9));
      g.addColorStop(0, 'rgba(255, 196, 150, ' + (mode === 'hero' ? .08 + .3 * shine : .55) + ')');
      g.addColorStop(.18, 'rgba(255, 128, 64, ' + (mode === 'hero' ? .05 + .16 * shine : .28) + ')');
      g.addColorStop(.55, 'rgba(255, 90, 31, ' + (.07 + .06 * shine) + ')');
      g.addColorStop(1, 'rgba(255, 90, 31, 0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      if (mode === 'hero') {
        // de zon als brede, zachte gloed zonder kern of rand; de bol wordt er daarna overheen getekend
        var cr = sunR * (4 + 5 * shine);
        var co = ctx.createRadialGradient(sx, sy, 0, sx, sy, cr);
        co.addColorStop(0, 'rgba(255, 226, 190, ' + (.08 + .42 * shine) + ')'); co.addColorStop(.14, 'rgba(255, 196, 140, ' + (.06 + .3 * shine) + ')'); co.addColorStop(.3, 'rgba(255, 150, 84, ' + (.04 + .17 * shine) + ')'); co.addColorStop(.55, 'rgba(255, 112, 48, ' + (.02 + .07 * shine) + ')'); co.addColorStop(1, 'rgba(255, 90, 31, 0)');
        ctx.fillStyle = co; ctx.beginPath(); ctx.arc(sx, sy, cr, 0, 6.2832); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;


      // 2. de zee in Deep Petrol, iets lichter aan de zonkant
      var lx = cx + L[0] * R * .55, ly = cy - L[1] * R * .55;
      var s = ctx.createRadialGradient(lx, ly, R * .05, cx, cy, R * 1.02);
      s.addColorStop(0, '#1C5A5E'); s.addColorStop(.5, '#124A52'); s.addColorStop(1, '#0B3238');
      ctx.fillStyle = s; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.2832); ctx.fill();

      // 2b. een fijn net van lengte- en breedtegraden op de zee
      ctx.strokeStyle = 'rgba(140, 201, 194, ' + (mode === 'hero' ? .08 : .06) + ')'; ctx.lineWidth = .6 * dpr;
      ctx.beginPath();
      var gl, gb, q, pen;
      for (gl = -180; gl < 180; gl += 20) {
        pen = false;
        for (gb = -80; gb <= 80; gb += 4) { q = proj(gl, gb); if (q[2] < .02) { pen = false; continue; } if (pen) ctx.lineTo(q[0], q[1]); else { ctx.moveTo(q[0], q[1]); pen = true; } }
      }
      for (gb = -60; gb <= 60; gb += 20) {
        pen = false;
        for (gl = -180; gl <= 180; gl += 4) { q = proj(gl, gb); if (q[2] < .02) { pen = false; continue; } if (pen) ctx.lineTo(q[0], q[1]); else { ctx.moveTo(q[0], q[1]); pen = true; } }
      }
      ctx.stroke();

      // 3. het land in Sand, de NWDY-landen in Vivid Orange
      var focusName = focusMarker && focusMarker.name, hoverName = hover && hover.front && hover.name;
      var intro = mode === 'hero' && age < 2;
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R * 1.3, 0, 6.2832); ctx.clip();
      ctx.lineJoin = 'round';
      var tops = [];
      // egale vlakken zonder grenzen: het licht over de bol doet de rest
      for (var k = 0; k < data.shapes.length; k++) {
        var sh = data.shapes[k];
        var f = intro ? ease((age - .1 - sh.delay) / .9) : 1;
        if (f <= 0) continue;
        var path = landPath(sh.r, 0);
        if (!path) continue;
        var amp = !sh.n ? 0 : (mode === 'hero' ? ease((age - 1.3 - rank[sh.n] * .07) / .6) : 1);
        ctx.globalAlpha = f;
        ctx.fillStyle = ctx.strokeStyle = 'rgb(236, 226, 212)'; ctx.lineWidth = .8 * dpr;
        ctx.fill(path); ctx.stroke(path);
        tops.push([sh, path, f, amp]);
      }
      tops.forEach(function (t) {
        if (t[3] <= 0) return;
        var on = !focusName || t[0].n === focusName, hot = t[0].n === hoverName;
        ctx.globalAlpha = t[2] * t[3] * (on ? 1 : .55);
        ctx.fillStyle = ctx.strokeStyle = hot ? '#FF7A45' : '#FF5A1F'; ctx.lineWidth = .8 * dpr;
        ctx.fill(t[1]); ctx.stroke(t[1]);
      });
      // de NWDY-landen gloeien: een zachte oranje gloed eroverheen
      ctx.globalCompositeOperation = 'lighter';
      ctx.shadowColor = 'rgba(255, 90, 31, .9)'; ctx.shadowBlur = (mode === 'hero' ? 26 : 14) * dpr;
      tops.forEach(function (t) {
        if (!t[1] || t[3] <= 0) return;
        if (focusName && t[0].n !== focusName) return;
        ctx.globalAlpha = t[2] * t[3] * .22; ctx.fillStyle = '#FF5A1F'; ctx.fill(t[1]);
      });
      ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.globalAlpha = 1;
      ctx.restore();

      // 3b. licht en schaduw over de stippen: de nachtkant donker, een zachte glans aan de zonkant
      var dx = cx - L[0] * R * .9, dy = cy + L[1] * R * .9;
      var shd = ctx.createRadialGradient(dx, dy, R * .1, dx, dy, R * 1.5);
      shd.addColorStop(0, 'rgba(6, 30, 35, .72)'); shd.addColorStop(.5, 'rgba(6, 30, 35, .3)'); shd.addColorStop(1, 'rgba(6, 30, 35, 0)');
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.2832); ctx.clip();
      ctx.fillStyle = shd; ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R);
      ctx.globalCompositeOperation = 'lighter';
      var hx = cx + L[0] * R * .45, hy = cy - L[1] * R * .45;
      var hl = ctx.createRadialGradient(hx, hy, 0, hx, hy, R * .55);
      hl.addColorStop(0, 'rgba(255, 224, 196, .2)'); hl.addColorStop(1, 'rgba(255, 214, 180, 0)');
      ctx.fillStyle = hl; ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R);
      // de dampkring: de bol licht op naar de rand toe
      var fr = ctx.createRadialGradient(cx, cy, R * .7, cx, cy, R);
      fr.addColorStop(0, 'rgba(140, 201, 194, 0)'); fr.addColorStop(.75, 'rgba(140, 201, 194, .10)'); fr.addColorStop(1, 'rgba(170, 225, 218, .42)');
      ctx.fillStyle = fr; ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R);
      // het eerste zonlicht strijkt over de rand
      var wr = ctx.createRadialGradient(sx, sy, 0, sx, sy, R * (mode === 'hero' ? .95 : .5));
      wr.addColorStop(0, 'rgba(255, 170, 110, ' + (.6 * dawn) + ')'); wr.addColorStop(.4, 'rgba(255, 110, 50, ' + (.2 * dawn) + ')'); wr.addColorStop(1, 'rgba(255, 90, 31, 0)');
      ctx.fillStyle = wr; ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R);
      ctx.restore();

      // 4. de rand die oplicht waar de zon opkomt
      var rim = ctx.createLinearGradient(sx, sy, cx - (sx - cx), cy - (sy - cy));
      rim.addColorStop(0, 'rgba(255, 226, 196, .95)');
      rim.addColorStop(.22, 'rgba(255, 140, 80, .5)');
      rim.addColorStop(.5, 'rgba(255, 120, 60, .06)');
      rim.addColorStop(1, 'rgba(255, 120, 60, 0)');
      ctx.save();
      ctx.shadowColor = 'rgba(255, 120, 50, .9)'; ctx.shadowBlur = (20 + 10 * shine) * dpr;
      ctx.strokeStyle = rim; ctx.lineWidth = (1.6 + 1.4 * shine) * dpr;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.2832); ctx.stroke();
      ctx.restore();
      // een dunne, koele rand rondom, zodat de bol ook aan de nachtkant loskomt van de lucht
      ctx.strokeStyle = 'rgba(220, 235, 240, .08)'; ctx.lineWidth = 1 * dpr;
      ctx.beginPath(); ctx.arc(cx, cy, R + .5 * dpr, 0, 6.2832); ctx.stroke();
      // zachte dampkring aan de zonkant
      ctx.globalCompositeOperation = 'lighter';
      var hw = mode === 'hero' ? .12 : .03;
      var haze = ctx.createRadialGradient(cx, cy, R, cx, cy, R * (1 + hw));
      haze.addColorStop(0, 'rgba(140, 201, 194, .30)'); haze.addColorStop(.3, 'rgba(140, 201, 194, .10)'); haze.addColorStop(1, 'rgba(140, 201, 194, 0)');
      ctx.fillStyle = haze; ctx.beginPath(); ctx.arc(cx, cy, R * (1 + hw), 0, 6.2832); ctx.arc(cx, cy, R, 0, 6.2832, true); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      // de zon zelf, net achter de rand (in de hero staat de schijf al achter de bol)
      if (mode === 'hero') sunR = 0;
      var c = ctx.createRadialGradient(sx, sy, 0, sx, sy, 22 * dpr);
      c.addColorStop(0, 'rgba(255, 250, 240, .95)'); c.addColorStop(.4, 'rgba(255, 200, 150, .5)'); c.addColorStop(1, 'rgba(255, 160, 100, 0)');
      ctx.globalCompositeOperation = 'lighter';
      if (sunR) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(sx, sy, 22 * dpr, 0, 6.2832); ctx.fill(); }
      ctx.globalCompositeOperation = 'source-over';

      if (mode !== 'hero') return;

      // 5. bogen vanaf Utrecht: één keer getekend, daarna staan ze stil
      ctx.lineWidth = 1.2 * dpr; ctx.lineCap = 'round';
      ctx.save(); ctx.shadowColor = 'rgba(255, 140, 80, .9)'; ctx.shadowBlur = 8 * dpr;
      arcs.forEach(function (pts, a) {
        var f = Math.max(0, Math.min(1, (age - 2.3 - a * .05) / 1.6));
        if (!f) return;
        f = 1 - Math.pow(1 - f, 3);
        var n = Math.max(1, Math.round(f * (pts.length - 1)));
        ctx.strokeStyle = 'rgba(255, 196, 160, .75)';
        ctx.beginPath(); var on = false;
        for (var i = 0; i <= n; i++) {
          var q = proj(pts[i][0], pts[i][1], pts[i][2]);
          if (q[2] < -.02) { on = false; continue; }
          if (on) ctx.lineTo(q[0], q[1]); else { ctx.moveTo(q[0], q[1]); on = true; }
        }
        ctx.stroke();
      });
      ctx.restore();

      // 6. het hoofdkantoor, en het land dat je aanwijst
      var h = proj(data.hq.lon, data.hq.lat);
      if (h[2] > 0) {
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(h[0], h[1], 2.6 * dpr, 0, 6.2832); ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, .45)'; ctx.lineWidth = dpr;
        ctx.beginPath(); ctx.arc(h[0], h[1], 6 * dpr, 0, 6.2832); ctx.stroke();
      }
      data.markers.forEach(function (m) {
        var p = proj(m.lon, m.lat);
        m.sx = p[0] / dpr; m.sy = p[1] / dpr; m.front = p[2] > .08;
      });
      if (hover && hover.front) {
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2 * dpr;
        ctx.beginPath(); ctx.arc(hover.sx * dpr, hover.sy * dpr, 7 * dpr, 0, 6.2832); ctx.stroke();
        label.hidden = false; label.textContent = hover.name + (hover.count ? ' · ' + hover.count + (hover.count === 1 ? ' company' : ' companies') : '');
        label.style.left = hover.sx + 'px'; label.style.top = hover.sy + 'px';
      } else if (label) label.hidden = true;
    }

    function frame(now) {
      if (!running) return;
      var dt = Math.min(.05, (now - (last || now)) / 1000); last = now;
      if (!drag) {
        if (SPIN) {
          rot += vel * dt;
          vel += (SPIN - vel) * Math.min(1, dt * .7);
        } else {
          rot = baseRot + Math.sin((now - born) / 1000 * .12) * 5;   // landpagina: zacht wiegen
        }
      }
      if (Math.abs(par.tx - par.x) + Math.abs(par.ty - par.y) > .01) {
        par.x += (par.tx - par.x) * Math.min(1, dt * 3); par.y += (par.ty - par.y) * Math.min(1, dt * 3);
        tilt = tilt0 + par.y * RAD;
      }
      if (mode === 'hero') {
        var hr = box.parentNode.getBoundingClientRect();
        dive = Math.max(0, Math.min(1, -hr.top / Math.max(1, hr.height * .9)));
      }
      // tijdens de duik draait Europa naar voren
      if (dive > .02 && !drag) {
        var want = -focus.lon, diff = ((want - rot) % 360 + 540) % 360 - 180;
        rot += diff * Math.min(1, dt * 4 * dive);
        vel *= 1 - Math.min(1, dt * 4 * dive);
      }
      draw(now);
      requestAnimationFrame(frame);
    }
    function start() { if (!running && visible && !document.hidden && !reduce) { running = true; last = 0; requestAnimationFrame(frame); } }
    function stop() { running = false; }

    if (mode === 'hero') {
      var nearest = function (x, y) {
        var best = null, bd = 30 * 30;
        data.markers.forEach(function (m) {
          if (!m.front) return;
          var d = (m.sx - x) * (m.sx - x) + (m.sy - y) * (m.sy - y);
          if (d < bd) { bd = d; best = m; }
        });
        return best;
      };
      var local = function (e) { var r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      var onGlobe = function (p) { return Math.hypot(p[0] * dpr - cx, p[1] * dpr - cy) < R * 1.05; };
      canvas.addEventListener('pointerdown', function (e) {
        if (!onGlobe(local(e))) return;
        drag = { x: e.clientX, rot: rot, t: performance.now(), moved: false };
        canvas.setPointerCapture(e.pointerId);
      });
      canvas.addEventListener('pointermove', function (e) {
        var p = local(e);
        if (drag) {
          var dx = e.clientX - drag.x;
          if (Math.abs(dx) > 3) drag.moved = true;
          var nr = drag.rot + dx * .3, now = performance.now();
          vel = (nr - rot) / Math.max(.016, (now - drag.t) / 1000);
          drag.t = now; rot = nr;
          if (reduce) draw(now);
          return;
        }
        var m = nearest(p[0], p[1]);
        canvas.style.cursor = m ? 'pointer' : (onGlobe(p) ? 'grab' : '');
        if (m !== hover) { hover = m; if (reduce) draw(performance.now()); }
      });
      canvas.addEventListener('pointerup', function (e) {
        if (!drag) return;
        var moved = drag.moved; drag = null;
        vel = reduce ? 0 : Math.max(-90, Math.min(90, vel));
        if (!moved) { var m = nearest.apply(null, local(e)); if (m) location.href = m.href; }
      });
      canvas.addEventListener('pointercancel', function () { drag = null; });
      canvas.addEventListener('pointerleave', function () { if (!drag && hover) { hover = null; if (reduce) draw(performance.now()); } });
    }

    window.addEventListener('resize', function () { layout(); draw(performance.now()); });
    document.addEventListener('visibilitychange', function () { document.hidden ? stop() : start(); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) { visible = en[0].isIntersecting; visible ? start() : stop(); }).observe(box);
    }
    layout();
    draw(performance.now());
    box.classList.add('on');
    start();
  }
})();
