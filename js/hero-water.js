// Bewegend water op de hero-foto.
// De foto in de HTML blijft de basis: dit script legt er een canvas overheen dat dezelfde foto
// tekent met een lichte golfbeweging onder de horizon. Zonder script, zonder WebGL of bij
// "minder beweging" blijft de gewone foto staan. Geen videobestand, geen extra download.
// In WordPress: dit bestand meeladen op de homepage; data-horizon op .hero-photo past de
// horizon aan als er een andere foto komt (0 = bovenkant foto, 1 = onderkant).
(function () {
  var box = document.querySelector('.hero-photo');
  if (!box) return;
  var img = box.querySelector('img');
  if (!img) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var canvas = document.createElement('canvas');
  canvas.className = 'hero-water';
  canvas.setAttribute('aria-hidden', 'true');
  var gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return;

  var VERT = 'attribute vec2 p;varying vec2 uv;void main(){uv=p*.5+.5;uv.y=1.-uv.y;gl_Position=vec4(p,0.,1.);}';
  var FRAG = [
    'precision mediump float;',
    'varying vec2 uv;',
    'uniform sampler2D tex;',
    'uniform vec2 box;',      // canvas in pixels
    'uniform vec2 pic;',      // foto in pixels
    'uniform float t;',
    'uniform float horizon;',
    'void main(){',
    // zelfde uitsnede als object-fit: cover met object-position: 50% 0%
    '  float s = max(box.x / pic.x, box.y / pic.y);',
    '  vec2 shown = pic * s;',
    '  vec2 q = vec2((uv.x * box.x - (box.x - shown.x) * .5) / shown.x, uv.y * box.y / shown.y);',
    // horizon loopt op de foto iets af naar rechts
    '  float h = horizon + q.x * .03;',
    '  float d = max(q.y - h, 0.) / (1. - h);',          // 0 bij de horizon, 1 onderaan
    '  float m = smoothstep(0., .05, d);',               // lucht blijft stil
    '  float p = 1. / (d + .15);',                       // golven dicht op elkaar in de verte
    '  float w1 = sin(p * 14. + t * 1.10 + q.x * 6.);',
    '  float w2 = sin(p * 23. - t * .80 + q.x * 11. + 1.7);',
    '  float w3 = sin(p * 6. + t * .50 - q.x * 3. + .6);',
    '  float amp = m * (.0026 + .0075 * d);',
    '  vec2 o = vec2((w2 * .5 + w3 * .5) * amp * .8, (w1 * .55 + w2 * .25 + w3 * .2) * amp);',
    '  vec3 c = texture2D(tex, q + o).rgb;',
    // zacht meebewegend licht op het water
    '  c += m * (1. - d * .6) * .04 * (w1 * w2);',
    '  gl_FragColor = vec4(c, 1.);',
    '}'
  ].join('\n');

  function shader(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  }
  var vs = shader(gl.VERTEX_SHADER, VERT), fs = shader(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return;
  var prog = gl.createProgram();
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  var loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  var uBox = gl.getUniformLocation(prog, 'box');
  var uPic = gl.getUniformLocation(prog, 'pic');
  var uT = gl.getUniformLocation(prog, 't');
  gl.uniform1f(gl.getUniformLocation(prog, 'horizon'), parseFloat(box.getAttribute('data-horizon')) || 0.325);

  var running = false, visible = true, raf = 0, ready = false, start = 0;

  function size() {
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var w = Math.max(1, Math.round(box.clientWidth * dpr));
    var h = Math.max(1, Math.round(box.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.uniform2f(uBox, w, h);
  }

  function frame(now) {
    raf = 0;
    if (!running) return;
    if (!start) start = now;
    gl.uniform1f(uT, (now - start) / 1000);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (!canvas.classList.contains('on')) canvas.classList.add('on');
    raf = requestAnimationFrame(frame);
  }

  function update() {
    var should = ready && visible && !document.hidden;
    if (should && !running) { running = true; if (!raf) raf = requestAnimationFrame(frame); }
    if (!should) running = false;
  }

  function init() {
    try {
      var tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    } catch (e) { return; }
    gl.uniform2f(uPic, img.naturalWidth, img.naturalHeight);
    box.appendChild(canvas);
    size();
    ready = true;
    window.addEventListener('resize', size);
    document.addEventListener('visibilitychange', update);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { visible = es[0].isIntersecting; update(); }).observe(box);
    }
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); ready = false; update(); canvas.classList.remove('on'); });
    update();
  }

  if (img.complete && img.naturalWidth) init();
  else img.addEventListener('load', init);
})();
