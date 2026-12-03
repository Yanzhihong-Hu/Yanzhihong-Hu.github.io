/* Homepage stage: a cloud of glowing particles (WebGL) that becomes one shape per slide.
   Between slides the cloud dissolves into noise and re-forms as the next shape, like a
   diffusion model denoising. Particles part around any text on screen, so the stage never
   covers what you are reading, and close again once the text has scrolled away.

   Shapes, in slide order (each .slide names one in data-shape):
     layers (a stack of identical rounded-rectangle layers with a wave of activation) · attention (BertViz-style arches between
     tokens) · loop (latent trajectories of a looped transformer) · knot (trefoil) · mobius
     · clusters (Gaussian clusters and axes) · hopf (the Hopf fibration) · pants (a
     pair-of-pants cobordism).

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
    layers: {
      /* A deep network as a stack of identical rounded-rectangle layers, each a grid of neurons.
         Activations are sparse; a wave of activation sweeps from the first layer to the last
         (a forward pass), and signals run along a few links between neighbouring layers.
         Held in a three-quarter view (face) so the stack never turns edge-on. Illustrative. */
      tilt: 0.28, spin: 0, face: 0.75, sway: 0.1, dist: 7, size: 0.86, pulse: 1.25,
      build: function () {
        var L = 7, cols = 8, rows = 8;
        var hw = 0.44, hh = 0.4, rad = 0.1; // half-width (z), half-height (y), corner radius
        function layerX(l) { return -1.25 + 2.5 * l / (L - 1); }
        function wave(l) { return l / (L - 1) * 0.33; } // phase of the activation wave at layer l
        function heat(u) { return ramp(['#22306e', '#3d5fd6', '#7fa8ff', '#d6c8ff', '#ffffff'], u); }
        /* One fixed, sparse activation per neuron. */
        var act = [];
        for (var l = 0; l < L; l += 1) {
          act.push([]);
          for (var n = 0; n < cols * rows; n += 1) act[l].push(Math.pow(rand(), 3.2));
        }
        function neuronPos(l, n) {
          var c = n % cols, r = Math.floor(n / cols);
          return [layerX(l), (r / (rows - 1) * 2 - 1) * (hh - 0.09), (c / (cols - 1) * 2 - 1) * (hw - 0.09)];
        }
        function rimPoint() { // uniform along a rounded rectangle in the y-z plane
          var straightY = 2 * (hh - rad), straightZ = 2 * (hw - rad), arc = Math.PI * rad / 2;
          var total = 2 * straightY + 2 * straightZ + 4 * arc;
          var d = rand() * total;
          var segs = [straightZ, arc, straightY, arc, straightZ, arc, straightY, arc];
          var k = 0;
          while (d > segs[k]) { d -= segs[k]; k += 1; }
          var y, z, cy2, cz2, t;
          if (k === 0) { y = hh; z = -hw + rad + d; }
          else if (k === 2) { z = hw; y = hh - rad - d; }
          else if (k === 4) { y = -hh; z = hw - rad - d; }
          else if (k === 6) { z = -hw; y = -hh + rad + d; }
          else {
            var corner = (k - 1) / 2; // 0: top-right, 1: bottom-right, 2: bottom-left, 3: top-left
            cz2 = corner < 2 ? hw - rad : -hw + rad;
            cy2 = corner === 0 || corner === 3 ? hh - rad : -hh + rad;
            t = d / rad + [0, -Math.PI / 2, Math.PI, Math.PI / 2][corner];
            z = cz2 + Math.cos(t) * rad;
            y = cy2 + Math.sin(t) * rad;
          }
          return [y, z];
        }
        return build([
          [0.46, function () { // neurons, coloured by activation
            var l = Math.floor(rand() * L), n = Math.floor(rand() * cols * rows);
            var p = neuronPos(l, n);
            var a = act[l][n];
            var spread = 0.008 + 0.012 * a;
            return [p[0] + gauss() * 0.004, p[1] + gauss() * spread, p[2] + gauss() * spread, dim(heat(a), 0.45 + 0.55 * a), wave(l) + rand() * 0.02];
          }],
          [0.2, function () { // the identical rounded-rectangle frame of every layer
            var l = Math.floor(rand() * L);
            var q = rimPoint();
            return [layerX(l), q[0], q[1], dim(hex('#b4cfff'), 0.85), wave(l)];
          }],
          [0.14, function () { // a faint web of connections between neighbouring layers
            var l = Math.floor(rand() * (L - 1));
            var p = neuronPos(l, Math.floor(rand() * cols * rows)), q = neuronPos(l + 1, Math.floor(rand() * cols * rows));
            var t = rand();
            return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t, dim(hex('#5b7bd6'), 0.22), wave(l) + t * (wave(1) - wave(0))];
          }],
          [0.2, function () { // bright signals between strongly active neurons in neighbouring layers
            var l = Math.floor(rand() * (L - 1));
            var n1 = Math.floor(rand() * cols * rows), n2 = Math.floor(rand() * cols * rows);
            for (var tries = 0; tries < 6 && act[l][n1] < 0.35; tries += 1) n1 = Math.floor(rand() * cols * rows);
            for (var tries2 = 0; tries2 < 6 && act[l + 1][n2] < 0.35; tries2 += 1) n2 = Math.floor(rand() * cols * rows);
            var p = neuronPos(l, n1), q = neuronPos(l + 1, n2);
            var t = rand();
            return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t, dim(heat(0.8), 0.55), wave(l) + t * (wave(1) - wave(0))];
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

    hopf: {
      /* The Hopf fibration: S^3 filled by circles, any two of them linked once. Fibres over three
         latitude rings of S^2 form three nested tori of interlocking circles, shown here after
         stereographic projection into R^3. Colour follows the base point's longitude. */
      tilt: 0.8, spin: 0.16, size: 1, pulse: 0.8,
      build: function () {
        var rings = [{ c: -0.15, n: 12 }, { c: -0.72, n: 9 }];
        var fibres = [];
        rings.forEach(function (ring, r) {
          var k = Math.sqrt(1 - ring.c * ring.c);
          for (var j = 0; j < ring.n; j += 1) {
            var lon = j / ring.n * TAU + r * 0.35;
            fibres.push({ a: k * Math.cos(lon), b: k * Math.sin(lon), c: ring.c, hue: j / ring.n, ring: r });
          }
        });
        function point(f, t) {
          var w = 1 / Math.sqrt(2 * (1 + f.c));
          var x0 = (1 + f.c) * Math.cos(t) * w;
          var x1 = (f.a * Math.sin(t) - f.b * Math.cos(t)) * w;
          var x2 = (f.a * Math.cos(t) + f.b * Math.sin(t)) * w;
          var x3 = (1 + f.c) * Math.sin(t) * w;
          var d = 1 - x3; // stereographic projection from (0, 0, 0, 1)
          return [x1 / d, x0 / d, x2 / d];
        }
        /* Scale so the outermost torus fills the stage. */
        var extent = 0;
        fibres.forEach(function (f) {
          for (var q = 0; q < 64; q += 1) {
            var p = point(f, q / 64 * TAU);
            extent = Math.max(extent, Math.hypot(p[0], p[1], p[2]));
          }
        });
        var scaleTo = 1.05 / extent;
        var palettes = [['#ff9f6b', '#ff5f8f', '#ffd1a6', '#ff9f6b'], ['#ffe1c7', '#ffb86b', '#ff7a9a', '#ffe1c7']];
        return build([[1, function () {
          var f = fibres[Math.floor(rand() * fibres.length)];
          var t = rand() * TAU;
          var p = point(f, t);
          return [p[0] * scaleTo + gauss() * 0.003, p[1] * scaleTo + gauss() * 0.003, p[2] * scaleTo + gauss() * 0.003, ramp(palettes[f.ring], f.hue), t / TAU];
        }]]);
      }
    },

    pants: {
      /* A cobordism: the "pair of pants" joining two circles to one circle through a single
         saddle. Pulses sweep across it like the level sets of a Morse function: two circles
         before the saddle, one after it. Built upright, then laid on its side. */
      /* Laid on its side like the textbook figure: two circles on the left, one on the right.
         It holds a three-quarter view (face) instead of spinning, so it never turns end-on. */
      tilt: 0.18, spin: 0, face: 0.62, size: 1, pulse: 1,
      build: function () {
        var lo = -0.7, hi = 0.62;
        function sep(y) { // leg separation shrinks with height
          var u = Math.max(0, Math.min(1, (y - lo) / (hi - lo)));
          var v = Math.max(0, Math.min(1, (u - 0.3) / 0.45)); // legs stay apart, then meet at the saddle
          return 0.44 * (1 - v * v * (3 - 2 * v));
        }
        function width(y) { var u = (y - lo) / (hi - lo); return 0.045 + 0.03 * u; }
        function field(x, y, z) {
          var d = sep(y), k = width(y);
          return Math.exp(-((x - d) * (x - d) + z * z) / k) + Math.exp(-((x + d) * (x + d) + z * z) / k);
        }
        var level = 0.25;
        function surfacePoint() {
          for (var tries = 0; tries < 4000; tries += 1) {
            var y = lo + rand() * (hi - lo);
            var x = (rand() * 2 - 1) * 1.05, z = (rand() * 2 - 1) * 0.6;
            if (Math.abs(field(x, y, z) - level) < 0.02) return [x, y, z];
          }
          return [0, 0, 0];
        }
        function rim(y, centre, radius) {
          var t = rand() * TAU;
          return [centre + Math.cos(t) * radius, y, Math.sin(t) * radius, t / TAU];
        }
        var rLo = Math.sqrt(width(lo) * Math.log(1 / level)); // each bottom circle
        var rHi = Math.sqrt(width(hi) * Math.log(2 / level)); // the top circle
        return build([
          [0.78, function () {
            var p = surfacePoint();
            var u = (p[1] - lo) / (hi - lo);
            return [p[1] * 1.12, p[0], p[2], ramp(['#ffb86b', '#ff7a5c', '#ff6a88', '#ffe6f0'], u), u];
          }],
          [0.22, function () { // the boundary circles: two in, one out
            var which = Math.floor(rand() * 3);
            var q = which === 2 ? rim(hi, 0, rHi) : rim(lo, which ? -sep(lo) : sep(lo), rLo);
            return [q[1] * 1.12, q[0], q[2], hex('#fff4e6'), q[3]];
          }]
        ]);
      }
    }
  };

  var cache = {};
  function shape(name) {
    if (!cache[name]) cache[name] = (SHAPES[name] || SHAPES.layers).build();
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
    'uniform float uRectN; uniform float uShimmer; uniform float uIntro; uniform float uPulse; uniform mediump float uGlow; uniform float uDist;',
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
    '  float persp = uDist / (uDist - r.z);', /* camera distance: larger = flatter perspective */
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
    '  gl_PointSize = uSize * persp * uDpr * (0.7 + 0.6 * fract(aRnd.w * 7.13)) * (1.0 + uGlow * 5.0);',
    /* Glow pass: only about a third of the points, drawn large and faint, for a soft-focus bloom. */
    '  if (uGlow > 0.5 && fract(aRnd.w * 13.7) > 0.32) gl_PointSize = 0.0;',
    /* Light pulses travel along each shape in the direction of increasing phase. */
    '  float ph = mix(aPA, aPB, t);',
    '  float wave = max(sin(uTime * 2.2 - ph * 18.0), 0.0);',
    '  float pulse = 1.0 + uPulse * (1.6 * wave * wave * wave * wave * wave * wave - 0.22);',
    '  vColor = mix(aCA, aCB, t) * pulse;',
    '  vAlpha = fade * (0.45 + 0.75 * clamp((r.z + 1.0) * 0.5, 0.0, 1.0)) * (1.0 - uIntro * 0.6) * (1.0 - uGlow * 0.9);',
    '}'
  ].join('\n');
  var FRAG = [
    'precision mediump float;',
    'varying vec3 vColor; varying float vAlpha; uniform mediump float uGlow;',
    'void main() {',
    '  float d = length(gl_PointCoord - 0.5) * 2.0;',
    '  if (d > 1.0) discard;',
    '  float a = uGlow > 0.5 ? exp(-d * d * 3.5) : (1.0 - d) * (1.0 - d) * 0.7 + smoothstep(0.5, 0.0, d) * 0.85;',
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
    ['uT', 'uTime', 'uScale', 'uSize', 'uDpr', 'uRectN', 'uShimmer', 'uIntro', 'uPulse', 'uGlow', 'uDist', 'uRot', 'uCenter', 'uRes', 'uRects'].forEach(function (name) {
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
    var a = SHAPES[names[k]] || SHAPES.layers, b = SHAPES[names[next]] || SHAPES.layers;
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
    /* Shapes with a `face` hold that view (with a slow sway) instead of spinning; blend between. */
    var faceA = a.face === undefined ? 0 : 1, faceB = b.face === undefined ? 0 : 1;
    var faceW = faceA + (faceB - faceA) * g;
    var faceAngle = (a.face !== undefined ? a.face : (b.face || 0)) + ((b.face !== undefined ? b.face : (a.face || 0)) - (a.face !== undefined ? a.face : (b.face || 0))) * g;
    var swayAmp = (a.sway === undefined ? 0.28 : a.sway) + ((b.sway === undefined ? 0.28 : b.sway) - (a.sway === undefined ? 0.28 : a.sway)) * g;
    var sway = still ? 0 : swayAmp * Math.sin((now - start) / 1000 * 0.35);
    var view = angle * (1 - faceW) + (faceAngle + sway) * faceW;
    var ca = Math.cos(view + yaw), sa = Math.sin(view + yaw), ct = Math.cos(tilt), st = Math.sin(tilt);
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
    gl.uniform1f(loc.uDist, (a.dist || 3.2) + ((b.dist || 3.2) - (a.dist || 3.2)) * g);
    gl.uniform1f(loc.uPulse, still ? 0 : pulse);
    gl.uniformMatrix3fv(loc.uRot, false, rotData);
    gl.uniform2f(loc.uCenter, cx, cy);
    gl.uniform2f(loc.uRes, width, height);
    gl.uniform4fv(loc.uRects, rectData);
    gl.uniform1f(loc.uGlow, 1); // soft bloom underneath
    gl.drawArrays(gl.POINTS, 0, N);
    gl.uniform1f(loc.uGlow, 0); // crisp points on top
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
