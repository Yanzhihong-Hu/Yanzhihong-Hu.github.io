/* Homepage stage: a cloud of glowing particles (WebGL) that becomes one shape per slide.
   Between slides the cloud dissolves into noise and re-forms as the next shape, like a
   diffusion model denoising. Particles part around any text on screen, so the stage never
   covers what you are reading, and close again once the text has scrolled away.

   Shapes, in slide order (each .slide names one in data-shape):
     galaxy (spiral, read like an embedding map) · attention (BertViz-style arches between
     tokens) · loop (latent trajectories of a looped transformer) · knot (trefoil) · mobius
     · clusters (Gaussian clusters and axes) · spectrum (a ring of audio bars) · dome (the half
     circle itself).

   Also drives the draggable section scrubber. Progressive enhancement throughout: without
   JavaScript or WebGL the slides read normally over the CSS semicircle. */
(function () {
  'use strict';

  var canvas = document.querySelector('[data-stage-canvas]');
  var arc = document.querySelector('.stage__arc');
  var slides = Array.prototype.slice.call(document.querySelectorAll('.slide[data-shape]'));
  if (!canvas || !arc || !slides.length) return;
  var gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: true, alpha: true });
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  var N = window.innerWidth < 700 ? 3600 : 7200;
  var TAU = Math.PI * 2;

  /* ---------- Random helpers (seeded, so shapes are identical on every visit) ---------- */
  var seed = 20261202;
  function rand() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
  function gauss() { return Math.sqrt(-2 * Math.log(rand() + 1e-9)) * Math.cos(TAU * rand()); }
  function hex(h) { return [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255]; }
  function ramp(stops, u) {
    u = Math.max(0, Math.min(1, u)) * (stops.length - 1);
    var i = Math.min(Math.floor(u), stops.length - 2);
    var f = u - i;
    var a = hex(stops[i]), b = hex(stops[i + 1]);
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  }
  function dim(c, k) { return [c[0] * k, c[1] * k, c[2] * k]; }
  function sphere(i, n, r) {
    var y = 1 - 2 * (i + 0.5) / n;
    var k = Math.sqrt(1 - y * y);
    var t = i * 2.399963;
    return [Math.cos(t) * k * r, y * r, Math.sin(t) * k * r];
  }

  /* Each part is [share of N, function(i, count) -> [x, y, z, [r, g, b], phase?]]. y is up.
     `phase` (0..1) places the point along a flow; light pulses travel in the direction of
     increasing phase. Points without one get a random phase, which reads as a twinkle. */
  function build(parts) {
    var pts = [];
    var used = 0;
    parts.forEach(function (part, index) {
      var count = index === parts.length - 1 ? N - used : Math.round(N * part[0]);
      used += count;
      for (var i = 0; i < count; i += 1) pts.push(part[1](i, count));
    });
    /* Order by azimuth so particles travel to nearby places in the next shape. */
    pts.sort(function (a, b) { return Math.atan2(a[2], a[0]) - Math.atan2(b[2], b[0]); });
    var pos = new Float32Array(N * 3);
    var col = new Float32Array(N * 3);
    var phase = new Float32Array(N);
    pts.forEach(function (p, i) {
      pos[i * 3] = p[0]; pos[i * 3 + 1] = p[1]; pos[i * 3 + 2] = p[2];
      col[i * 3] = p[3][0]; col[i * 3 + 1] = p[3][1]; col[i * 3 + 2] = p[3][2];
      phase[i] = p.length > 4 ? p[4] : rand();
    });
    return { pos: pos, col: col, phase: phase };
  }

  /* ---------- Shapes ---------- */
  var INTEREST = ['#ff6b6b', '#f5c26b', '#86efac', '#2dd4bf']; // same as the four research dots

  var SHAPES = {
    galaxy: {
      /* A two-armed spiral galaxy, read like an embedding map: a warm core, blue-violet arms,
         pink knots of star formation and a faint disc between the arms. */
      tilt: 0.74, spin: 0.09, size: 0.92, pulse: 0.4,
      build: function () {
        var pitch = 3.3; // arm winding: angle grows with log(radius)
        return build([
          [0.16, function () {
            var r = Math.abs(gauss()) * 0.09;
            var t = rand() * TAU;
            return [Math.cos(t) * r, gauss() * 0.035, Math.sin(t) * r, ramp(['#fffaf0', '#ffe2ad', '#ffc27a'], r / 0.22)];
          }],
          [0.64, function () {
            var arm = rand() < 0.5 ? 0 : 1;
            var u = Math.pow(rand(), 0.85);
            var r = 0.12 + 0.95 * u;
            var t = arm * Math.PI + pitch * Math.log(r / 0.12) + gauss() * (0.2 - 0.06 * u);
            var rr = r + gauss() * (0.025 + 0.05 * u);
            var c = ramp(['#ffe7bf', '#a9c8ff', '#6ea8ff', '#a78bfa', '#7c6cf0'], u);
            if (rand() < 0.07) c = ramp(['#ff9ad5', '#ffd1ec'], rand());
            return [Math.cos(t) * rr, gauss() * 0.02 * (1 - u), Math.sin(t) * rr, c];
          }],
          [0.2, function () {
            var r = Math.min(1.1, 0.08 - Math.log(rand() + 1e-6) * 0.28);
            var t = rand() * TAU;
            return [Math.cos(t) * r, gauss() * 0.03, Math.sin(t) * r, dim(ramp(['#cfe0ff', '#8f9cff'], r), 0.38)];
          }]
        ]);
      }
    },

    attention: {
      /* After the BertViz "head view": tokens sit on a ring and every attention weight is an arch
         between two tokens. Four heads, in the four research colours, show four classic patterns:
         previous token, a local window, attention back to the first token, and sparse long jumps. */
      tilt: 0.5, spin: 0.13, size: 1, pulse: 0.85,
      build: function () {
        var n = 22;
        var base = -0.32;
        var tokens = [];
        for (var i = 0; i < n; i += 1) {
          var a = i / n * TAU;
          tokens.push([Math.cos(a) * 0.86, base, Math.sin(a) * 0.86]);
        }
        var arcs = []; // [from, to, weight, head]
        for (var q = 1; q < n; q += 1) {
          arcs.push([q, q - 1, 1, 0]);
          for (var k = 2; k <= 3 && q - k >= 0; k += 1) arcs.push([q, q - k, 0.75 - k * 0.12, 1]);
          if (q > 2) arcs.push([q, 0, 0.55, 2]);
          if (rand() < 0.45) arcs.push([q, Math.floor(rand() * q), 0.5 + rand() * 0.4, 3]);
        }
        var total = 0;
        var cumulative = arcs.map(function (e) {
          var d = Math.hypot(tokens[e[0]][0] - tokens[e[1]][0], tokens[e[0]][2] - tokens[e[1]][2]);
          e.push(d);
          total += e[2] * (0.3 + d);
          return total;
        });
        return build([
          [0.8, function () {
            var x = rand() * total;
            var lo = 0, hi = cumulative.length - 1;
            while (lo < hi) { var mid = (lo + hi) >> 1; if (cumulative[mid] < x) lo = mid + 1; else hi = mid; }
            var e = arcs[lo];
            var p = tokens[e[0]], q2 = tokens[e[1]];
            var t = rand();
            var lift = (0.1 + 0.4 * e[4]) * Math.sin(Math.PI * t);
            var c = dim(hex(INTEREST[e[3]]), 0.4 + 0.6 * e[2]);
            return [p[0] + (q2[0] - p[0]) * t + gauss() * 0.004, base + lift, p[2] + (q2[2] - p[2]) * t + gauss() * 0.004, c, t];
          }],
          [0.2, function () {
            var tok = tokens[Math.floor(rand() * n)];
            return [tok[0] + gauss() * 0.026, tok[1] + gauss() * 0.026, tok[2] + gauss() * 0.026, hex('#ece6ff')];
          }]
        ]);
      }
    },

    loop: {
      /* A looped (weight-tied, recurrent-depth) transformer, drawn big. The same block appears as
         five identical rings stacked in depth. Token states spiral up through them, tightening
         toward the axis (the fixed point they settle on), while two great arcs carry the output
         back to the input: the loop. Pulses of light run along every flow. An illustration of the
         idea, not real model data. */
      tilt: 0.52, spin: 0.2, size: 1.05, pulse: 1,
      build: function () {
        var rings = 5, bottom = -0.58, top = 0.5, ringR = 0.6;
        var hues = ['#22d3ee', '#a78bfa', '#5eead4'];
        return build([
          [0.32, function () { // the shared block, repeated: identical rings
            var k = Math.floor(rand() * rings);
            var t = rand() * TAU;
            var r = ringR + gauss() * 0.012;
            return [Math.cos(t) * r, bottom + (top - bottom) * k / (rings - 1) + gauss() * 0.006, Math.sin(t) * r, ramp(['#5eead4', '#f0fffd'], 0.3 + 0.17 * k), t / TAU];
          }],
          [0.3, function () { // token states spiralling up, contracting toward the fixed point
            var j = Math.floor(rand() * 2);
            var h = rand();
            var r = 0.52 * Math.exp(-2.4 * h) + 0.035;
            var t = h * TAU * 1.6 + j * Math.PI;
            return [Math.cos(t) * r + gauss() * 0.004, bottom - 0.08 + (top - bottom + 0.1) * h, Math.sin(t) * r + gauss() * 0.004, ramp([hues[j], '#e6fffb', '#ffffff'], h), h];
          }],
          [0.26, function () { // the recurrence: output carried back to the input, on both sides
            var side = rand() < 0.5 ? 1 : -1;
            var a = Math.PI / 2 - rand() * Math.PI; // top -> outer -> bottom
            var cx = 0.6, rr = (top - bottom) / 2, cy = (top + bottom) / 2;
            var x = side * (cx + Math.cos(a) * rr * 0.95);
            var y = cy + Math.sin(a) * rr * 1.08;
            return [x, y, gauss() * 0.01, ramp(['#6ea8ff', '#c4b5fd', '#6ea8ff'], 0.5 - Math.sin(a) * 0.5), 0.5 - a / Math.PI];
          }],
          [0.12, function () { // readout leaving the top of the stack
            var h = Math.pow(rand(), 0.8);
            var w = 0.045 * (1 - h) + 0.008;
            return [gauss() * w, top + 0.04 + h * 0.4, gauss() * w, ramp(['#e6fffb', '#ffffff'], h), h];
          }]
        ]);
      }
    },

    knot: {
      tilt: 0.62, spin: 0.28, size: 1,
      build: function () {
        function curve(phi) {
          var r = 2 + Math.cos(3 * phi);
          return [r * Math.cos(2 * phi) / 3.1, Math.sin(3 * phi) / 3.1, r * Math.sin(2 * phi) / 3.1];
        }
        return build([[1, function () {
          var phi = rand() * TAU;
          var c = curve(phi), d = curve(phi + 0.001);
          var tx = d[0] - c[0], ty = d[1] - c[1], tz = d[2] - c[2];
          var tl = Math.sqrt(tx * tx + ty * ty + tz * tz);
          tx /= tl; ty /= tl; tz /= tl;
          /* Normal = tangent × up; binormal = tangent × normal. */
          var nx = -tz, nz = tx;
          var nl = Math.sqrt(nx * nx + nz * nz) || 1;
          nx /= nl; nz /= nl;
          var bx = ty * nz, by = tz * nx - tx * nz, bz = -ty * nx;
          var a = rand() * TAU;
          var rr = 0.11;
          var shade = 0.55 + 0.45 * Math.max(0, Math.cos(a - 1.2));
          return [c[0] + rr * (Math.cos(a) * nx + Math.sin(a) * bx), c[1] + rr * Math.sin(a) * by, c[2] + rr * (Math.cos(a) * nz + Math.sin(a) * bz),
            dim(ramp(['#b45309', '#f5c26b', '#fff4dc', '#f5c26b', '#b45309'], phi / TAU), shade)];
        }]]);
      }
    },

    mobius: {
      tilt: 0.58, spin: 0.26, size: 1,
      build: function () {
        return build([[1, function () {
          var u = rand() * TAU;
          var v = rand() * 2 - 1;
          var w = v * 0.42;
          var k = 0.9;
          var c = Math.abs(v) > 0.9 ? hex('#fff0f7') : ramp(['#9d174d', '#f472b6', '#ffe4f1', '#f472b6', '#9d174d'], u / TAU);
          return [(1 + w * Math.cos(u / 2)) * Math.cos(u) * k, w * Math.sin(u / 2) * k, (1 + w * Math.cos(u / 2)) * Math.sin(u) * k, c];
        }]]);
      }
    },

    clusters: {
      tilt: 0.4, spin: 0.18, size: 1,
      build: function () {
        var colors = ['#86efac', '#2dd4bf', '#bef264', '#5eead4', '#e8fff0'];
        var centers = [];
        for (var c = 0; c < 5; c += 1) {
          var a = c / 5 * TAU;
          var dir = [gauss(), gauss() * 0.6, gauss()];
          var dl = Math.sqrt(dir[0] * dir[0] + dir[1] * dir[1] + dir[2] * dir[2]);
          centers.push({ at: [Math.cos(a) * 0.58, (c % 2 ? 0.18 : -0.12), Math.sin(a) * 0.58], axis: [dir[0] / dl, dir[1] / dl, dir[2] / dl], color: colors[c] });
        }
        return build([
          [0.86, function () {
            var k = centers[Math.floor(rand() * centers.length)];
            var major = gauss() * 0.16;
            return [k.at[0] + k.axis[0] * major + gauss() * 0.05, k.at[1] + k.axis[1] * major + gauss() * 0.05, k.at[2] + k.axis[2] * major + gauss() * 0.05, hex(k.color)];
          }],
          [0.14, function () {
            var p = [0, 0, 0];
            p[Math.floor(rand() * 3)] = rand() * 2 - 1;
            return [p[0], p[1], p[2], dim(hex('#86efac'), 0.28)];
          }]
        ]);
      }
    },

    spectrum: {
      tilt: 0.36, spin: 0.32, size: 1, pulse: 0.9,
      build: function () {
        var bars = 120;
        var heights = [];
        for (var b = 0; b < bars; b += 1) {
          var t = b / bars * TAU;
          heights.push(0.08 + 0.5 * Math.pow(Math.abs(Math.sin(2.5 * t) * Math.cos(1.5 * t + 0.7)), 0.8) + 0.05 * rand());
        }
        return build([
          [0.78, function () {
            var b = Math.floor(rand() * bars);
            var t = b / bars * TAU;
            var y = rand() * heights[b];
            return [Math.cos(t) * 0.62, y - 0.2, Math.sin(t) * 0.62, ramp(['#ff5f8f', '#ff9f6b', '#ffe1c7'], y / 0.58), b / bars * 3];
          }],
          [0.16, function () {
            var b = Math.floor(rand() * bars);
            var t = b / bars * TAU;
            var y = rand() * heights[b] * 0.4;
            return [Math.cos(t) * 0.62, -0.2 - y, Math.sin(t) * 0.62, dim(hex('#ff9f6b'), 0.22)];
          }],
          [0.06, function () { var t = rand() * TAU; return [Math.cos(t) * 0.5, -0.2, Math.sin(t) * 0.5, dim(hex('#ffb86b'), 0.5)]; }]
        ]);
      }
    },

    dome: {
      tilt: 0.12, spin: 0.18, size: 1,
      build: function () {
        return build([
          [0.84, function (i, n) {
            var p = sphere(i, n * 2, 0.95); // first half of the points: the upper hemisphere
            return [p[0], p[1] - 0.3, p[2], ramp(['#ff6a3d', '#ffb86b', '#fff1de'], p[1] / 0.95)];
          }],
          [0.16, function () {
            var r = Math.sqrt(0.95 * 0.95 + rand() * (1.25 * 1.25 - 0.95 * 0.95));
            var t = rand() * TAU;
            return [Math.cos(t) * r, -0.3, Math.sin(t) * r, dim(hex('#ff9f6b'), 0.1 + 0.35 * (1.25 - r) / 0.3)];
          }]
        ]);
      }
    }
  };

  var cache = {};
  function shape(name) {
    if (!cache[name]) cache[name] = (SHAPES[name] || SHAPES.galaxy).build();
    return cache[name];
  }
  var names = slides.map(function (s) { return s.getAttribute('data-shape'); });

  /* ---------- Layout ---------- */
  var dpr = 1, width = 0, height = 0, cx = 0, cy = 0, scale = 100;
  var tops = [];
  function measure() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    var box = arc.getBoundingClientRect();
    var r = box.width / 2;
    cx = box.left + r;
    cy = box.bottom - r * 0.5;
    scale = r * 0.68;
    tops = slides.map(function (s) { return s.getBoundingClientRect().top + window.scrollY; });
    if (gl) gl.viewport(0, 0, canvas.width, canvas.height);
  }
  /* Continuous position: 2.4 means 40% of the way from slide 2 to slide 3. */
  function progress() {
    var y = window.scrollY;
    if (y <= tops[0]) return 0;
    for (var k = 0; k < tops.length - 1; k += 1) {
      if (y < tops[k + 1]) return k + (y - tops[k]) / (tops[k + 1] - tops[k]);
    }
    return tops.length - 1;
  }
  function smooth(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }

  /* Text the particles part around: tight boxes for headings and lines, element boxes for lists. */
  var TEXT_TIGHT = '.launch-kicker, h1, h2, .slide__line, .launch-email';
  var TEXT_BOX = '.launch-actions, .spec-list, .origin-line, .work-tags, .course-row, .launch-link, .launch-contact__more';
  var range = document.createRange();
  function union(rects) {
    var u = null;
    rects.forEach(function (r) {
      if (!r || r.width === 0 || r.height === 0) return;
      if (!u) u = [r.left, r.top, r.right, r.bottom];
      else { u[0] = Math.min(u[0], r.left); u[1] = Math.min(u[1], r.top); u[2] = Math.max(u[2], r.right); u[3] = Math.max(u[3], r.bottom); }
    });
    return u;
  }
  function textRects() {
    var out = [];
    slides.forEach(function (slide) {
      var box = slide.getBoundingClientRect();
      if (box.bottom < 0 || box.top > height) return;
      [slide.querySelector('.slide__top'), slide.querySelector('.slide__bottom')].forEach(function (zone) {
        if (!zone || out.length >= 6) return;
        var parts = [];
        zone.querySelectorAll(TEXT_TIGHT).forEach(function (el) { range.selectNodeContents(el); parts.push(range.getBoundingClientRect()); });
        zone.querySelectorAll(TEXT_BOX).forEach(function (el) { parts.push(el.getBoundingClientRect()); });
        var u = union(parts);
        if (u && u[3] > 0 && u[1] < height) out.push(u);
      });
    });
    return out;
  }

  /* ---------- WebGL ---------- */
  var VERT = [
    'precision highp float;',
    'attribute vec3 aA; attribute vec3 aB; attribute vec3 aCA; attribute vec3 aCB; attribute vec4 aRnd; attribute float aPA; attribute float aPB;',
    'uniform float uT; uniform float uTime; uniform float uScale; uniform float uSize; uniform float uDpr;',
    'uniform float uRectN; uniform float uShimmer; uniform float uIntro; uniform float uPulse;',
    'uniform mat3 uRot; uniform vec2 uCenter; uniform vec2 uRes; uniform vec4 uRects[6];',
    'varying vec3 vColor; varying float vAlpha;',
    'void main() {',
    '  float t = clamp((uT - aRnd.w * 0.3) / 0.7, 0.0, 1.0);',
    '  t = t * t * (3.0 - 2.0 * t);',
    /* Diffusion-style transition: noise peaks halfway, then the next shape is "denoised". */
    '  float noise = sin(3.14159265 * t) * 0.8 + uIntro * 1.6;',
    '  vec3 p = mix(aA, aB, t) + aRnd.xyz * (noise + uShimmer * 0.012 * sin(uTime * 1.7 + aRnd.w * 40.0));',
    /* ...and the cloud swirls like a vortex while it is noisy. */
    '  float sw = sin(3.14159265 * t) * (1.1 + aRnd.w * 1.2) + uIntro * 2.5 * (0.5 + aRnd.w);',
    '  p.xz = mat2(cos(sw), sin(sw), -sin(sw), cos(sw)) * p.xz;',
    '  vec3 r = uRot * p;',
    '  float persp = 3.2 / (3.2 - r.z);',
    '  vec2 s = uCenter + vec2(r.x, -r.y) * uScale * persp;',
    '  float fade = 1.0;',
    /* Part around text: particles inside a padded text box slide out past its nearer edge. */
    '  for (int i = 0; i < 6; i++) {',
    '    if (float(i) >= uRectN) break;',
    '    vec4 R = uRects[i];',
    '    vec2 c = 0.5 * (R.xy + R.zw);',
    '    vec2 h = 0.5 * (R.zw - R.xy) + vec2(36.0, 30.0);',
    '    vec2 d = s - c;',
    '    if (abs(d.x) < h.x && abs(d.y) < h.y) {',
    '      float k = smoothstep(0.0, 0.4, min(1.0 - abs(d.x) / h.x, 1.0 - abs(d.y) / h.y));',
    '      float side = d.y >= 0.0 ? 1.0 : -1.0;',
    '      float edge = c.y + side * (h.y + abs(d.y) * 0.18);',
    '      s.y = mix(s.y, edge, k);',
    '      fade *= 1.0 - 0.6 * k;',
    '    }',
    '  }',
    '  vec2 clip = s / uRes * 2.0 - 1.0;',
    '  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);',
    '  gl_PointSize = uSize * persp * uDpr * (0.7 + 0.6 * fract(aRnd.w * 7.13));',
    /* Light pulses travel along each shape in the direction of increasing phase. */
    '  float ph = mix(aPA, aPB, t);',
    '  float wave = max(sin(uTime * 2.2 - ph * 18.0), 0.0);',
    '  float pulse = 1.0 + uPulse * (1.6 * wave * wave * wave * wave * wave * wave - 0.22);',
    '  vColor = mix(aCA, aCB, t) * pulse;',
    '  vAlpha = fade * (0.45 + 0.75 * clamp((r.z + 1.0) * 0.5, 0.0, 1.0)) * (1.0 - uIntro * 0.6);',
    '}'
  ].join('\n');
  var FRAG = [
    'precision mediump float;',
    'varying vec3 vColor; varying float vAlpha;',
    'void main() {',
    '  float d = length(gl_PointCoord - 0.5) * 2.0;',
    '  if (d > 1.0) discard;',
    '  float a = (1.0 - d) * (1.0 - d) * 0.7 + smoothstep(0.5, 0.0, d) * 0.85;',
    '  gl_FragColor = vec4(vColor * a * vAlpha, a * vAlpha);',
    '}'
  ].join('\n');

  function compile(type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    return sh;
  }
  var prog, loc = {}, buf = {};
  try {
    if (!gl) throw new Error('no webgl');
    prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  } catch (err) {
    gl = null; // the CSS semicircle, the text and the scrubber still work
  }

  function upload(name, data, size) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf[name]);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc[name]);
    gl.vertexAttribPointer(loc[name], size, gl.FLOAT, false, 0, 0);
  }
  if (gl) {
    gl.useProgram(prog);
    ['aA', 'aB', 'aCA', 'aCB', 'aRnd', 'aPA', 'aPB'].forEach(function (name) {
      loc[name] = gl.getAttribLocation(prog, name);
      buf[name] = gl.createBuffer();
    });
    ['uT', 'uTime', 'uScale', 'uSize', 'uDpr', 'uRectN', 'uShimmer', 'uIntro', 'uPulse', 'uRot', 'uCenter', 'uRes', 'uRects'].forEach(function (name) {
      loc[name] = gl.getUniformLocation(prog, name);
    });
    var rnd = new Float32Array(N * 4);
    for (var i = 0; i < N; i += 1) {
      rnd[i * 4] = gauss() * 0.45; rnd[i * 4 + 1] = gauss() * 0.45; rnd[i * 4 + 2] = gauss() * 0.45; rnd[i * 4 + 3] = rand();
    }
    upload('aRnd', rnd, 4);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE); // additive light
    gl.clearColor(0, 0, 0, 0);
  }
  var pair = '';
  function usePair(k, next) {
    var key = k + ':' + next;
    if (key === pair) return;
    pair = key;
    var a = shape(names[k]), b = shape(names[next]);
    upload('aA', a.pos, 3); upload('aB', b.pos, 3);
    upload('aCA', a.col, 3); upload('aCB', b.col, 3);
    upload('aPA', a.phase, 1); upload('aPB', b.phase, 1);
  }

  /* ---------- Render ---------- */
  var angle = 0.6, yaw = 0, yawTarget = 0;
  var start = performance.now(), last = start;
  var rectData = new Float32Array(24);
  var rotData = new Float32Array(9);

  function draw(now) {
    var p = progress();
    updateScrubber(p);
    if (!gl) return;
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    var k = Math.min(Math.floor(p), names.length - 1);
    var next = Math.min(k + 1, names.length - 1);
    /* Hold each shape for the first part of its slide, then dissolve into the next. */
    var T = next === k ? 0 : Math.max(0, Math.min(1, (p - k - 0.28) / 0.6));
    usePair(k, next);
    var a = SHAPES[names[k]] || SHAPES.galaxy, b = SHAPES[names[next]] || SHAPES.galaxy;
    var g = smooth(T);
    var still = reduced.matches;
    angle += (still ? 0 : a.spin + (b.spin - a.spin) * g) * dt;
    yaw += (yawTarget - yaw) * 0.05;
    var tilt = a.tilt + (b.tilt - a.tilt) * g;
    var size = a.size + (b.size - a.size) * g;
    var pulse = (a.pulse || 0.3) + ((b.pulse || 0.3) - (a.pulse || 0.3)) * g;
    /* A slow push-in while you read each slide. */
    var dolly = 1 + 0.06 * smooth((p - k) / 0.28) * (1 - g); // eases back out during the dissolve

    /* Rotation: spin about y, then tip the camera down by `tilt`. Column-major mat3. */
    var ca = Math.cos(angle + yaw), sa = Math.sin(angle + yaw), ct = Math.cos(tilt), st = Math.sin(tilt);
    [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach(function (v, col) {
      var x1 = v[0] * ca - v[2] * sa, z1 = v[0] * sa + v[2] * ca;
      rotData[col * 3] = x1;
      rotData[col * 3 + 1] = v[1] * ct - z1 * st;
      rotData[col * 3 + 2] = v[1] * st + z1 * ct;
    });

    var rects = textRects();
    rectData.fill(0);
    rects.forEach(function (r, i) { rectData.set(r, i * 4); });
    var intro = still ? 0 : Math.max(0, 1 - (now - start) / 1600);
    intro = intro * intro;

    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(loc.uT, T);
    gl.uniform1f(loc.uTime, (now - start) / 1000);
    gl.uniform1f(loc.uScale, scale * size * dolly);
    gl.uniform1f(loc.uSize, N > 5000 ? 3.6 : 4.0);
    gl.uniform1f(loc.uDpr, dpr);
    gl.uniform1f(loc.uRectN, rects.length);
    gl.uniform1f(loc.uShimmer, still ? 0 : 1);
    gl.uniform1f(loc.uIntro, intro);
    gl.uniform1f(loc.uPulse, still ? 0 : pulse);
    gl.uniformMatrix3fv(loc.uRot, false, rotData);
    gl.uniform2f(loc.uCenter, cx, cy);
    gl.uniform2f(loc.uRes, width, height);
    gl.uniform4fv(loc.uRects, rectData);
    gl.drawArrays(gl.POINTS, 0, N);
  }

  var running = false;
  function frame(now) {
    if (!running) return;
    draw(now);
    window.requestAnimationFrame(frame);
  }
  function update() {
    var shouldRun = !document.hidden && !reduced.matches;
    if (shouldRun && !running) {
      running = true;
      last = performance.now();
      window.requestAnimationFrame(frame);
    } else if (!shouldRun) {
      running = false;
      draw(performance.now());
    }
  }
  /* With reduced motion nothing spins; the stage still follows scrolling, which the reader controls. */
  window.addEventListener('scroll', function () { if (!running) draw(performance.now()); }, { passive: true });
  window.addEventListener('pointermove', function (event) {
    if (reduced.matches || event.pointerType !== 'mouse') return;
    yawTarget = (event.clientX / width - 0.5) * 0.6;
  });

  /* ---------- Scrubber: a draggable bar that lists the slides in order ---------- */
  var scrubber = document.querySelector('[data-scrubber]');
  var track = scrubber && scrubber.querySelector('[data-scrubber-track]');
  var fill = scrubber && scrubber.querySelector('[data-scrubber-fill]');
  var thumb = scrubber && scrubber.querySelector('[data-scrubber-thumb]');
  var labelList = scrubber && scrubber.querySelector('[data-scrubber-labels]');
  var labels = [];
  var navLinks = Array.prototype.slice.call(document.querySelectorAll('[data-nav-section]'));
  var current = -1;

  if (scrubber) {
    slides.forEach(function (slide, index) {
      var li = document.createElement('li');
      li.style.setProperty('--at', index / (slides.length - 1));
      var link = document.createElement('a');
      link.href = '#' + slide.id;
      link.textContent = slide.getAttribute('data-label');
      li.appendChild(link);
      labelList.appendChild(li);
      labels.push(li);
    });
    track.setAttribute('aria-valuemax', String(slides.length));
    scrubber.hidden = false;
  }

  function goTo(index) {
    index = Math.max(0, Math.min(slides.length - 1, index));
    slides[index].scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth', block: 'start' });
  }

  function updateScrubber(p) {
    if (!scrubber) return;
    var f = p / (slides.length - 1);
    fill.style.transform = 'scaleX(' + f.toFixed(4) + ')';
    thumb.style.left = (f * 100).toFixed(3) + '%';
    var now = Math.min(slides.length - 1, Math.round(p));
    if (now === current) return;
    current = now;
    labels.forEach(function (li, index) { li.classList.toggle('is-current', index === now); });
    track.setAttribute('aria-valuenow', String(now + 1));
    track.setAttribute('aria-valuetext', slides[now].getAttribute('data-label'));
    var id = slides[now].id;
    navLinks.forEach(function (link) {
      var on = link.getAttribute('data-nav-section') === id;
      link.classList.toggle('is-active', on);
      if (on) link.setAttribute('aria-current', 'true'); else link.removeAttribute('aria-current');
    });
  }

  if (track) {
    var dragging = false;
    var scrubTo = function (clientX) {
      var box = track.getBoundingClientRect();
      var f = Math.max(0, Math.min(1, (clientX - box.left) / box.width));
      var p = f * (slides.length - 1);
      var k = Math.min(Math.floor(p), slides.length - 2);
      window.scrollTo({ top: tops[k] + (tops[k + 1] - tops[k]) * (p - k), behavior: 'instant' });
    };
    track.addEventListener('pointerdown', function (event) {
      dragging = true;
      try { track.setPointerCapture(event.pointerId); } catch (e) { /* synthetic or released pointer */ }
      scrubber.classList.add('is-dragging');
      document.documentElement.classList.add('is-scrubbing');
      scrubTo(event.clientX);
    });
    track.addEventListener('pointermove', function (event) { if (dragging) scrubTo(event.clientX); });
    var stop = function () {
      if (!dragging) return;
      dragging = false;
      scrubber.classList.remove('is-dragging');
      document.documentElement.classList.remove('is-scrubbing');
      goTo(current); // settle on the nearest slide
    };
    track.addEventListener('pointerup', stop);
    track.addEventListener('pointercancel', stop);
    track.addEventListener('keydown', function (event) {
      var keys = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 };
      if (keys[event.key]) { event.preventDefault(); goTo(current + keys[event.key]); }
      else if (event.key === 'Home') { event.preventDefault(); goTo(0); }
      else if (event.key === 'End') { event.preventDefault(); goTo(slides.length - 1); }
    });
  }

  window.addEventListener('resize', function () { measure(); draw(performance.now()); });
  window.addEventListener('load', function () { measure(); draw(performance.now()); });
  document.addEventListener('visibilitychange', update);
  if (reduced.addEventListener) reduced.addEventListener('change', update);

  document.documentElement.classList.add('has-stage');
  measure();
  update();
  draw(performance.now());
}());
