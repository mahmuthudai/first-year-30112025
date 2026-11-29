// drawBouquet(ctx, W, H, p, angle, t, afterDone) -> { zoom, roll, paper, bow }
// A 3D lily bouquet rendered as lit ASCII. Nothing pops in: every part *forms* character by character
// (stems grow, lilies and buds build up from the heart outward, paper rises from the bottom, the ribbon
// winds from the front) while the bouquet turns at one steady speed and the camera pulls back.
// Pure for a given argument list: geometry is seeded; t only drives flicker, sparkles and falling petals.
(() => {
  'use strict';
  const TAU = Math.PI * 2;
  const RAMP = '.:-=+*#%@';
  const FLICKER = '01{}<>/;=*+';
  const TILT = 0.3;           // camera looks slightly down on the bouquet
  const CAM = 4.2;            // camera distance for perspective
  const LEAN = -0.3;          // final roll of the bouquet (rad)
  const LIGHT = norm([-0.35, 0.5, 0.8]);

  // ---------- helpers ----------
  function hash(a, b, c) {
    let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const lerp = (a, b, k) => a + (b - a) * k;
  const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

  // ---------- timeline (progress p ∈ [0,1]) ----------
  const STEM_END = 0.26;
  const FLOWER_START = 0.24, FLOWER_DUR = 0.34;
  const WRAP = [0.77, 0.9], BAND = [0.88, 0.95], BOW = [0.93, 1.0];

  // ---------- the bouquet ----------
  const DOME = [0, 0.16, 0], DOME_R = 0.5, BASE_Y = -1.15, TIE = [0, -0.58, 0];
  const PAPER_BOT = -0.9, PAPER_TOP = -0.02;

  // lily palettes: deep (centre stripe) → base → light (edges), spots, throat
  const PAL = {
    stargazer: { deep: '#d0105e', base: '#ff4f9e', light: '#ffe3ef', spots: '#7a0030', throat: '#cfe39a', edge: 0.55 },
    white:     { deep: '#f4f7e8', base: '#ffffff', light: '#ffffff', spots: null,      throat: '#b9dc6a', edge: 0.0 },
    blush:     { deep: '#ff5f9e', base: '#ffa8cc', light: '#fff0f6', spots: '#b0124f', throat: '#d6e9a0', edge: 0.45 },
    peach:     { deep: '#ff7a45', base: '#ffb07a', light: '#fff0e0', spots: '#a3361a', throat: '#e0e58a', edge: 0.5 },
  };
  const domePoint = (azd, pold, rs = 1) => {
    const az = (azd * Math.PI) / 180, pol = (pold * Math.PI) / 180;
    const dir = [Math.sin(pol) * Math.cos(az), Math.cos(pol), Math.sin(pol) * Math.sin(az)];
    return { dir, pos: [DOME[0] + dir[0] * DOME_R * rs, DOME[1] + dir[1] * DOME_R * rs, DOME[2] + dir[2] * DOME_R * rs] };
  };
  const frame = (dir, up) => {
    const n = norm([dir[0], dir[1] + up, dir[2]]);
    const u = norm(cross(n, Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    return { n, u, v: cross(n, u) };
  };

  const FLOWERS = [
    { az: 90,  pol: 4,  size: 1.1,  pal: 'stargazer' },
    { az: 0,   pol: 56, size: 1.05, pal: 'white' },
    { az: 60,  pol: 58, size: 1.0,  pal: 'blush' },
    { az: 120, pol: 56, size: 1.05, pal: 'stargazer' },
    { az: 180, pol: 58, size: 1.0,  pal: 'peach' },
    { az: 240, pol: 56, size: 1.05, pal: 'stargazer' },
    { az: 300, pol: 58, size: 1.0,  pal: 'blush' },
    { az: 30,  pol: 92, size: 0.8,  pal: 'stargazer' },
    { az: 150, pol: 92, size: 0.8,  pal: 'white' },
    { az: 270, pol: 92, size: 0.8,  pal: 'peach' },
  ].map((f, i) => {
    const { dir, pos } = domePoint(f.az, f.pol);
    const pal = PAL[f.pal];
    // the whole bouquet forms together: a ripple from the heart outward, slightly uneven
    const start = FLOWER_START + 0.2 * (f.pol / 92) + 0.05 * hash(i, 6, 6);
    return { ...f, i, start, pos, ...frame(dir, f.pol < 20 ? 0.6 : -0.15), rot: hash(i, 4, 4) * TAU,
      cDeep: hex(pal.deep), cBase: hex(pal.base), cLight: hex(pal.light), cSpot: pal.spots ? hex(pal.spots) : null,
      cThroat: hex(pal.throat), edgeWhite: pal.edge };
  });

  const BUDS = [[30, 36], [150, 36], [270, 36], [90, 90], [210, 90], [330, 90], [0, 22]].map(([az, pol], j) => {
    const { dir, pos } = domePoint(az, pol, 0.95);
    const tint = hex(j % 3 === 1 ? '#ffffff' : j % 3 === 2 ? '#ffb07a' : '#ff8cc0');
    return { i: 100 + j, pos, ...frame(dir, 0.6), start: FLOWER_START + 0.22 * (pol / 96) + 0.04 * hash(j, 7, 7), tint, len: 0.32 + 0.08 * hash(j, 8, 8) };
  });
  const STEMMED = [...FLOWERS, ...BUDS];

  const GREENS = ['#3fa34d', '#5cc06a', '#2f8a3e', '#7ad27f', '#4fb35c'].map(hex);
  const GOLD = hex('#f2c94c');
  const PAPER_OUT = hex('#f4d6e0'), PAPER_IN = hex('#a8738d');
  const PETAL_COLORS = FLOWERS.map((f) => (f.cSpot && f.i % 2 ? f.cDeep : f.cBase));

  // forming: a point exists once the element's formation passes its order (+ a little noise);
  // points right at the frontier flicker as code. Returns -1 (not yet) or the glitch amount.
  function gate(order, noise, form) {
    const d = form * 1.1 - (order * 0.8 + noise * 0.2);
    return d < 0 ? -1 : d < 0.08 ? 0.8 : 0;
  }

  // ---------- camera: close on the growing stems, then one slow pull-back ----------
  function camera(p) {
    const follow = [0, lerp(BASE_Y + 0.45, DOME[1], smooth(p / 0.3)), 0];
    const target = mix(follow, [0, 0.1, 0], smooth((p - 0.22) / 0.6));
    const zoom = lerp(2.5, 1.0, smooth(p / 0.82));
    const roll = LEAN * smooth((p - 0.86) / 0.14);
    return { target, zoom, roll };
  }

  // ---------- frame buffers ----------
  let L = null;
  function layout(ctx, W, H) {
    const land = W > H * 1.2;
    const scale = land ? Math.min(W * 0.6 / 1.75, H * 0.88 / 2.35) : Math.min(W * 0.92 / 1.75, H * 0.72 / 2.35);
    const fs = Math.max(6, scale / 34);
    const font = `bold ${fs.toFixed(2)}px Menlo, "SF Mono", Consolas, "DejaVu Sans Mono", "Roboto Mono", monospace`;
    ctx.save(); ctx.font = font; const cw = ctx.measureText('M').width || fs * 0.6; ctx.restore();
    const ch = fs * 1.0;
    const cols = Math.ceil(W / cw), rows = Math.ceil(H / ch), N = cols * rows;
    return { W, H, scale, font, cw, ch, cols, rows, cx: land ? W * 0.36 : W / 2, cy: land ? H * 0.5 : H * 0.43,
      z: new Float32Array(N).fill(-1e9), lum: new Float32Array(N), r: new Uint8ClampedArray(N), g: new Uint8ClampedArray(N),
      b: new Uint8ClampedArray(N), chr: new Int16Array(N), gl: new Float32Array(N), used: new Int32Array(N), nUsed: 0 };
  }

  // per-frame transform: rotY(angle) → rotZ(roll) → rotX(TILT), centred on the camera target
  let ca = 1, sa = 0, cr = 1, sr = 0, SC = 1, TX = 0, TY = 0, TZ = 0, OX = 0;
  let ct = Math.cos(TILT), st = Math.sin(TILT);
  let VX = 0, VY = 0, VZ = 0, PX = 0, PY = 0, PZ = 0;
  function view(x, y, z) {
    const x1 = x * ca + z * sa, z1 = -x * sa + z * ca;
    const x2 = x1 * cr - y * sr, y2 = x1 * sr + y * cr;
    VX = x2; VY = y2 * ct - z1 * st; VZ = y2 * st + z1 * ct;
  }
  function project(x, y, z) {
    view(x, y, z);
    const dz = VZ - TZ, k = CAM / (CAM - dz);
    PX = L.cx + OX + (VX - TX) * SC * k; PY = L.cy - (VY - TY) * SC * k; PZ = dz;
  }
  function rotN(n) {
    const x1 = n[0] * ca + n[2] * sa, z1 = -n[0] * sa + n[2] * ca;
    const x2 = x1 * cr - n[1] * sr, y2 = x1 * sr + n[1] * cr;
    return [x2, y2 * ct - z1 * st, y2 * st + z1 * ct];
  }

  let COUNT = null;
  // plot a lit surface point (backCol: colour when we see the back side)
  function plot(x, y, z, n, col, glitch, charCode, edge, backCol) {
    project(x, y, z);
    if (PZ >= CAM - 0.3) return;
    const c = Math.floor(PX / L.cw), r = Math.floor(PY / L.ch);
    if (c < 0 || r < 0 || c >= L.cols || r >= L.rows) return;
    const k = r * L.cols + c;
    if (PZ <= L.z[k]) return;
    if (L.z[k] === -1e9) L.used[L.nUsed++] = k;
    L.z[k] = PZ;
    let lum;
    if (n) {
      let N = rotN(n), shade = 1;
      if (N[2] < 0) { N = [-N[0], -N[1], -N[2]]; shade = 0.8; if (backCol) col = backCol; }
      const d = Math.max(0, dot(N, LIGHT));
      const rz = 2 * d * N[2] - LIGHT[2];
      const spec = Math.pow(Math.max(0, rz), 18);
      lum = clamp(((0.3 + 0.62 * d) * shade + 0.4 * spec) * (edge === undefined ? 1 : edge), 0, 1);
      const bright = 0.64 + 0.5 * lum, s = spec * 70;
      L.r[k] = col[0] * bright + s; L.g[k] = col[1] * bright + s; L.b[k] = col[2] * bright + s;
    } else {
      lum = 0.7;
      L.r[k] = col[0]; L.g[k] = col[1]; L.b[k] = col[2];
    }
    L.lum[k] = lum; L.gl[k] = glitch; L.chr[k] = charCode || 0;
  }

  // ---------- stems: lit tubes that branch upward ----------
  function stemPath(f, s) {
    const sp = 0.05;
    const bx = (hash(f.i, 7, 1) - 0.5) * sp, bz = (hash(f.i, 7, 2) - 0.5) * sp;
    const cut = 0.32;
    if (s < cut) {
      const k = s / cut;
      return [bx * (1 - k * 0.5), BASE_Y + (TIE[1] - BASE_Y) * k, bz * (1 - k * 0.5)];
    }
    const k = (s - cut) / (1 - cut);
    const p0 = [bx * 0.5, TIE[1], bz * 0.5];
    const p1 = [f.pos[0] * 0.12, TIE[1] + 0.55, f.pos[2] * 0.12];
    const p2 = [f.pos[0] - f.n[0] * 0.03, f.pos[1] - f.n[1] * 0.03, f.pos[2] - f.n[2] * 0.03];
    const a = (1 - k) * (1 - k), b = 2 * (1 - k) * k, c = k * k;
    // a gentle S-sway so the stems are not ruler-straight
    const sway = Math.sin(k * Math.PI) * 0.035 * (hash(f.i, 9, 9) - 0.5) * 2;
    return [a * p0[0] + b * p1[0] + c * p2[0] + sway, a * p0[1] + b * p1[1] + c * p2[1], a * p0[2] + b * p1[2] + c * p2[2] - sway];
  }

  function tube(path, s0, s1, radius, green, seed, tipGlitch) {
    const len = 2.4;
    const steps = clamp(Math.ceil(((s1 - s0) * len * SC) / L.ch * 1.0), 3, 220);
    const ring = clamp(Math.ceil((TAU * radius * SC) / L.cw * 0.8), 1, 4);
    let prevS = null;
    for (let j = 0; j <= steps; j++) {
      const s = s0 + ((s1 - s0) * j) / steps;
      const up = s + 0.004 <= 1, q = path(s), q2 = path(up ? s + 0.004 : s - 0.004);
      const t = norm(up ? [q2[0] - q[0], q2[1] - q[1], q2[2] - q[2]] : [q[0] - q2[0], q[1] - q2[1], q[2] - q2[2]]);
      const a = norm(cross(t, Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), b = cross(t, a);
      const glitch = tipGlitch && s > s1 - 0.05 ? 0.75 : 0;
      const sh = 0.85 + 0.3 * hash(seed, j, 3);
      const col = [green[0] * sh, green[1] * sh, green[2] * sh];
      if (ring === 1) {
        project(q[0], q[1], q[2]);
        let code = 124;
        if (prevS) {
          const dx = PX - prevS[0], dy = PY - prevS[1];
          if (Math.abs(dx) > Math.abs(dy) * 1.6) code = 45;
          else if (Math.abs(dx) > Math.abs(dy) * 0.35) code = dx * dy < 0 ? 47 : 92;
        }
        prevS = [PX, PY];
        plot(q[0], q[1], q[2], null, col, glitch, code);
      } else {
        for (let r = 0; r < ring; r++) {
          const th = (r / ring) * TAU, c = Math.cos(th), sn = Math.sin(th);
          const nn = [a[0] * c + b[0] * sn, a[1] * c + b[1] * sn, a[2] * c + b[2] * sn];
          plot(q[0] + nn[0] * radius, q[1] + nn[1] * radius, q[2] + nn[2] * radius, nn, col, glitch);
        }
      }
    }
  }

  function drawStems(p) {
    STEMMED.forEach((f, idx) => {
      const start = (idx % 9) * 0.01;
      const grow = smooth((p - start) / (STEM_END - start));
      if (grow <= 0) return;
      const green = GREENS[idx % GREENS.length];
      tube((s) => stemPath(f, s), 0, grow, f.len ? 0.01 : 0.014, green, idx, grow < 1);
      if (f.len) return;
      // lily leaves: narrow, alternating up the stem, each one growing from nothing
      for (let k = 0; k < 3; k++) {
        const at = 0.42 + 0.1 * k + 0.04 * hash(idx, k, 21);
        const lg = smooth((grow - at) / 0.18);
        if (lg <= 0) continue;
        const side = hash(idx, k, 22) * TAU + k * 2.4;
        const dir = norm([Math.cos(side), 0.9, Math.sin(side)]);
        drawLeaf(stemPath(f, at), dir, 0.12 * lg, 0.024 * lg, green);
      }
    });
  }

  function drawLeaf(base, dir, len, wid, green) {
    const side = norm(cross(dir, [0, 1, 0]));
    const nrm = norm(cross(side, dir));
    const ns = Math.max(5, Math.ceil(len * SC / L.ch * 1.4)), nw = Math.max(2, Math.ceil(wid * SC / L.cw * 1.0));
    const light = mix(green, [200, 245, 180], 0.25);
    for (let a = 0; a <= ns; a++) {
      const s = a / ns, w0 = Math.sin(Math.PI * Math.pow(s, 0.75));
      for (let b = -nw; b <= nw; b++) {
        const w = (b / nw) * w0;
        const droop = -0.15 * s * s * len;
        const x = base[0] + dir[0] * s * len + side[0] * w * wid;
        const y = base[1] + dir[1] * s * len + droop + Math.abs(w) * wid * 0.25;
        const z = base[2] + dir[2] * s * len + side[2] * w * wid;
        const vein = Math.abs(w) < 0.15 ? 1.2 : 1;
        plot(x, y, z, norm([nrm[0] - side[0] * w * 0.6, nrm[1] + 0.3 * s, nrm[2] - side[2] * w * 0.6]), mix(green, light, s).map((c) => c * vein), 0);
      }
    }
  }

  // broad leaves fanning out above the paper
  function drawCollar(p) {
    const g = smooth((p - 0.2) / 0.2);
    if (g <= 0) return;
    for (let i = 0; i < 7; i++) {
      const az = (i / 7) * TAU + 0.5;
      const out = [Math.cos(az), 0, Math.sin(az)];
      const base = [out[0] * 0.1, TIE[1] + 0.42, out[2] * 0.1];
      drawLeaf(base, norm([out[0], 0.7 + 0.2 * hash(i, 1, 1), out[2]]), 0.4 * g, 0.11 * g, GREENS[i % GREENS.length]);
    }
  }

  // gypsophila clusters on thin stems, tucked between the flowers
  const FILLER = Array.from({ length: 9 }, (_, i) => {
    const az = ((i < 6 ? 30 + 60 * i : 60 + 120 * (i - 6)) * Math.PI) / 180, pol = ((i < 6 ? 76 : 30) * Math.PI) / 180;
    const dir = [Math.sin(pol) * Math.cos(az), Math.cos(pol), Math.sin(pol) * Math.sin(az)];
    return { i, pos: [DOME[0] + dir[0] * DOME_R * 0.98, DOME[1] + dir[1] * DOME_R * 0.98, DOME[2] + dir[2] * DOME_R * 0.98] };
  });
  function drawFiller(p) {
    const g = smooth((p - 0.5) / 0.3);
    if (g <= 0) return;
    FILLER.forEach((c) => {
      for (let j = 0; j < 40; j++) {
        if (gate(hash(c.i, j, 5), 0, g) < 0) continue;
        const r = 0.12 * Math.sqrt(hash(c.i, j, 1)), th = hash(c.i, j, 2) * TAU, ph = hash(c.i, j, 3) * Math.PI;
        plot(c.pos[0] + r * Math.sin(ph) * Math.cos(th), c.pos[1] + r * Math.cos(ph), c.pos[2] + r * Math.sin(ph) * Math.sin(th),
          null, [255, 250, 245], 0, hash(c.i, j, 4) < 0.5 ? 42 : 111);
      }
    });
  }

  // ---------- wrapping paper + ribbon ----------
  const paperR = (y) => 0.075 + 0.43 * Math.pow(clamp((y - PAPER_BOT) / (PAPER_TOP - PAPER_BOT), 0, 1), 1.15);
  function drawPaper(p) {
    const form = smooth((p - WRAP[0]) / (WRAP[1] - WRAP[0]));
    if (form <= 0) return 0;
    const span = TAU * 1.08, th0 = Math.PI * 0.5 + 0.6;
    const nth = clamp(Math.ceil((span * 0.42 * SC) / L.cw * 1.05), 8, 400);
    const ny = clamp(Math.ceil(((PAPER_TOP - PAPER_BOT + 0.12) * SC) / L.ch * 1.15), 6, 120);
    const slope = 0.43 / (PAPER_TOP - PAPER_BOT);
    let n = 0;
    for (let a = 0; a <= nth; a++) {
      const u = a / nth, th = th0 + u * span;
      const top = PAPER_TOP + 0.08 * Math.sin(th * 3 + 0.5) + 0.04 * Math.sin(th * 7);
      const c = Math.cos(th), s = Math.sin(th);
      const nn = norm([c - 0.22 * Math.cos(th * 9) * s * 9 * 0.06, -slope, s + 0.22 * Math.cos(th * 9) * c * 9 * 0.06]);
      for (let b = 0; b <= ny; b++) {
        const v = b / ny;
        const g = gate(v * 0.85 + 0.15 * Math.abs(u - 0.5), hash(a, b, 31), form);
        if (g < 0) continue;
        const y = PAPER_BOT + (top - PAPER_BOT) * v;
        const r = paperR(y) * (1 + 0.06 * Math.sin(th * 9) + 0.01 * u);
        plot(c * r, y, s * r, nn, PAPER_OUT, g, 0, b === ny || a === nth ? 0.6 : 1, PAPER_IN);
        n++;
      }
    }
    return n;
  }

  function drawRibbon(p) {
    let n = 0;
    const band = smooth((p - BAND[0]) / (BAND[1] - BAND[0]));
    if (band <= 0) return n;
    const y0 = TIE[1] - 0.02, h = 0.06, R = paperR(y0) * 1.07 + 0.012;
    const front = Math.PI / 2;
    const na = clamp(Math.ceil((TAU * R * SC) / L.cw * 1.6), 8, 300), nh = Math.max(2, Math.ceil((h * SC) / L.ch * 1.6));
    for (let a = 0; a <= na; a++) {
      const off = (a / na - 0.5) * TAU, th = front + off;
      const nn = [Math.cos(th), 0, Math.sin(th)];
      for (let b = 0; b <= nh; b++) {
        const g = gate(Math.abs(off) / Math.PI, hash(a, b, 41), band);
        if (g < 0) continue;
        plot(nn[0] * R, y0 - h / 2 + (b / nh) * h, nn[2] * R, nn, GOLD, g); n++;
      }
    }
    const bow = smooth((p - BOW[0]) / (BOW[1] - BOW[0]));
    if (bow <= 0) return n;
    const fz = R + 0.015;
    for (const sgn of [-1, 1]) {
      for (let j = 0; j <= 60; j++) {
        const th = (j / 60) * TAU;
        for (let k = 0; k < 3; k++) {
          const g = gate(j / 60, hash(j, k, sgn + 50), bow);
          if (g < 0) continue;
          const sc = 1 - k * 0.12;
          plot(sgn * (0.085 + 0.08 * Math.cos(th)) * sc, y0 + 0.012 + 0.045 * Math.sin(th) * sc, fz + 0.03 * (1 + Math.sin(th)),
            norm([sgn * 0.5 * Math.cos(th), 0.6 * Math.sin(th), 1]), GOLD, g); n++;
        }
      }
      for (let j = 0; j <= 30; j++) {
        const s = j / 30;
        for (let k = -1; k <= 1; k++) {
          const g = gate(s, hash(j, k, sgn + 60), bow);
          if (g < 0) continue;
          plot(sgn * (0.02 + 0.08 * s) + k * 0.006, y0 - 0.02 - 0.24 * s, fz + 0.01 * s, norm([sgn * 0.3, 0.2, 1]), GOLD, g); n++;
        }
      }
    }
    for (let j = 0; j < 40; j++) {
      const g = gate(0, hash(j, 3, 7), bow);
      if (g < 0) continue;
      const th = hash(j, 1, 7) * TAU, rr = 0.025 * Math.sqrt(hash(j, 2, 7));
      plot(Math.cos(th) * rr, y0 + Math.sin(th) * rr, fz + 0.035, [0, 0, 1], GOLD.map((c) => c * 1.1), g); n++;
    }
    return n;
  }

  // ---------- lilies ----------
  const FILAMENT = hex('#eef5c8'), ANTHER = hex('#b4471a'), POLLEN = hex('#e0742a'), STIGMA = hex('#7a9a3c');
  function drawLily(f, form) {
    const L0 = 0.46 * f.size;
    const tepals = [[0, 0.58], [Math.PI / 3, 0.5]]; // outer three, inner three (narrower)
    tepals.forEach(([phase, W], ri) => {
      const ns = clamp(Math.ceil(L0 * SC / L.ch * 1.7), 8, 56);
      const nw = clamp(Math.ceil(W * L0 * SC / L.cw * 1.1), 3, 20);
      for (let k = 0; k < 3; k++) {
        const ph = (k / 3) * TAU + phase + f.rot + (hash(f.i, ri, k) - 0.5) * 0.15;
        const d = [f.u[0] * Math.cos(ph) + f.v[0] * Math.sin(ph), f.u[1] * Math.cos(ph) + f.v[1] * Math.sin(ph), f.u[2] * Math.cos(ph) + f.v[2] * Math.sin(ph)];
        const tang = cross(f.n, d);
        const len = L0 * (ri ? 0.95 : 1) * (0.94 + 0.12 * hash(f.i, ri, k + 9));
        let cx = f.pos[0] + d[0] * 0.02, cy = f.pos[1] + d[1] * 0.02, cz = f.pos[2] + d[2] * 0.02;
        const ds = len / ns;
        for (let a = 0; a <= ns; a++) {
          const s = a / ns;
          const ang = 0.5 + 1.05 * Math.pow(s, 1.7);                 // trumpet throat opening to a star, tips curling back
          const ca2 = Math.cos(ang), sa2 = Math.sin(ang);
          const dir = [f.n[0] * ca2 + d[0] * sa2, f.n[1] * ca2 + d[1] * sa2, f.n[2] * ca2 + d[2] * sa2];
          const pn = cross(dir, tang);
          const w0 = Math.pow(Math.sin(Math.PI * Math.pow(s * 0.97 + 0.03, 0.55)), 0.75);
          for (let bb = -nw; bb <= nw; bb++) {
            const w = bb / nw, aw = Math.abs(w);
            const g = gate(0.1 + s * 0.85, hash(f.i * 7 + ri * 3 + k, a, bb + 40), form);
            if (g < 0) continue;
            const half = w * w0 * W * len * 0.5;
            const lift = 0.22 * len * w * w - 0.03 * len * (1 - aw) + 0.012 * len * Math.sin(s * 20 + k) * aw * aw * aw;
            const x = cx + tang[0] * half + pn[0] * lift, y = cy + tang[1] * half + pn[1] * lift, z = cz + tang[2] * half + pn[2] * lift;
            let col;
            if (s < 0.12) col = mix(f.cThroat, f.cDeep, s / 0.12);
            else {
              col = mix(f.cDeep, f.cBase, smooth((s - 0.1) / 0.45));
              col = mix(col, f.cLight, Math.min(1, Math.pow(aw, 3) * f.edgeWhite + Math.pow(s, 4) * 0.2));
            }
            if (f.cSpot && s > 0.14 && s < 0.6 && aw < 0.7 && hash(f.i * 31 + k + ri * 5, a, bb) < 0.2) col = f.cSpot;
            const nn = [pn[0] - tang[0] * 0.44 * w, pn[1] - tang[1] * 0.44 * w, pn[2] - tang[2] * 0.44 * w];
            plot(x, y, z, nn, col, g, 0, 1 - 0.45 * Math.pow(aw, 3));
          }
          cx += dir[0] * ds; cy += dir[1] * ds; cz += dir[2] * ds;
        }
      }
    });
    // six stamens and the pistil reach out of the throat, forming along their length
    const reach = smooth((form - 0.25) / 0.6);
    if (reach <= 0) return;
    for (let k = 0; k <= 6; k++) {
      const pistil = k === 6;
      const ph = (k / 6) * TAU + f.rot + 0.3;
      const d = [f.u[0] * Math.cos(ph) + f.v[0] * Math.sin(ph), f.u[1] * Math.cos(ph) + f.v[1] * Math.sin(ph), f.u[2] * Math.cos(ph) + f.v[2] * Math.sin(ph)];
      const spread = pistil ? 0.08 : 0.32, len = L0 * (pistil ? 0.85 : 0.72);
      const path = (s) => {
        const a = spread * (0.6 + 0.8 * s);
        return [f.pos[0] + (f.n[0] * Math.cos(a) + d[0] * Math.sin(a)) * len * s,
                f.pos[1] + (f.n[1] * Math.cos(a) + d[1] * Math.sin(a)) * len * s,
                f.pos[2] + (f.n[2] * Math.cos(a) + d[2] * Math.sin(a)) * len * s];
      };
      tube(path, 0, reach, 0.004, FILAMENT, f.i * 10 + k, reach < 1);
      if (reach < 0.9) continue;
      const tip = path(1), head = smooth((reach - 0.9) / 0.1);
      for (let j = 0; j < 14; j++) {
        if (hash(f.i * 10 + k, j, 3) > head) continue;
        const t = (hash(f.i, j, k) - 0.5) * (pistil ? 0.025 : 0.06), r = 0.014 * hash(j, k, f.i);
        const th = hash(k, j, 9) * TAU;
        plot(tip[0] + f.u[0] * t + Math.cos(th) * r, tip[1] + f.u[1] * t + Math.sin(th) * r, tip[2] + f.u[2] * t,
          null, pistil ? STIGMA : j % 3 ? ANTHER : POLLEN, 0);
      }
    }
  }

  // long closed lily buds, forming from the base to the tip
  const BUD_GREEN = hex('#9ccc65');
  function drawBud(b, form) {
    const ns = clamp(Math.ceil(b.len * SC / L.ch * 1.5), 5, 30);
    const R = 0.065;
    const nr = clamp(Math.ceil((TAU * R * SC) / L.cw * 1.1), 4, 16);
    for (let a = 0; a <= ns; a++) {
      const s = a / ns;
      const rr = R * Math.pow(Math.sin(Math.PI * Math.pow(s * 0.96 + 0.04, 0.75)), 0.8);
      const col = mix(BUD_GREEN, b.tint, Math.pow(s, 1.4) * 0.85);
      for (let k = 0; k < nr; k++) {
        const g = gate(s, hash(b.i, a, k), form);
        if (g < 0) continue;
        const th = (k / nr) * TAU, c = Math.cos(th), sn = Math.sin(th);
        const seam = Math.abs(Math.sin(th * 1.5)) < 0.15 ? 0.85 : 1;  // three faint seams
        const nn = [b.u[0] * c + b.v[0] * sn, b.u[1] * c + b.v[1] * sn, b.u[2] * c + b.v[2] * sn];
        plot(b.pos[0] + b.n[0] * b.len * s + nn[0] * rr, b.pos[1] + b.n[1] * b.len * s + nn[1] * rr, b.pos[2] + b.n[2] * b.len * s + nn[2] * rr,
          nn, col.map((v) => v * seam), g);
      }
    }
  }

  // ---------- ambient magic ----------
  function drawSparkles(ctx, p, t) {
    const amt = smooth((p - 0.3) / 0.4);
    if (amt <= 0) return;
    const { W, H } = L;
    ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    for (let i = 0; i < 50; i++) {
      const sp = 6 + 14 * hash(i, 1, 1);
      const x = W / 2 + (hash(i, 2, 2) - 0.5) * W * 1.05 + Math.sin(t * 0.6 + i) * 6;
      const y = ((hash(i, 3, 3) * H - t * sp) % H + H) % H;
      const tw = Math.pow(Math.sin(t * (1.2 + hash(i, 4, 4) * 2) + i * 1.7) * 0.5 + 0.5, 2);
      ctx.globalAlpha = amt * (0.12 + 0.75 * tw) * (0.5 + 0.5 * hash(i, 5, 5));
      ctx.fillStyle = i % 3 === 0 ? '#ffd9ec' : i % 3 === 1 ? '#fff3c4' : '#e6dcff';
      ctx.font = `${(7 + 7 * hash(i, 6, 6)).toFixed(1)}px Menlo, monospace`;
      ctx.fillText(i % 4 === 0 ? '+' : i % 4 === 1 ? '*' : '·', x, y);
    }
    ctx.globalAlpha = 1; ctx.textAlign = 'left';
  }

  function drawFallingPetals(ctx, since) {
    const amt = smooth(since / 3);
    if (amt <= 0) return;
    const { W, H } = L;
    for (let i = 0; i < 24; i++) {
      const fall = 18 + 26 * hash(i, 8, 1);
      const x0 = W / 2 + (hash(i, 8, 2) - 0.5) * W * 1.1;
      const y = ((hash(i, 8, 3) * H * 1.2 + since * fall) % (H * 1.2)) - H * 0.1;
      const x = x0 + Math.sin(since * (0.6 + hash(i, 8, 4)) + i) * 18;
      const rot = since * (0.8 + hash(i, 8, 5) * 1.5) + i;
      const c = PETAL_COLORS[i % PETAL_COLORS.length];
      ctx.save();
      ctx.globalAlpha = amt * 0.75;
      ctx.translate(x, y); ctx.rotate(rot); ctx.scale(1, 0.45 + 0.4 * Math.abs(Math.sin(rot * 1.3)));
      ctx.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
      ctx.beginPath(); ctx.ellipse(0, 0, 4 + 2 * hash(i, 8, 6), 2.4, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }

  // ---------- main ----------
  window.drawBouquet = function drawBouquet(ctx, W, H, p, angle, t, afterDone, pitch) {
    if (!L || L.W !== W || L.H !== H) L = layout(ctx, W, H);
    t = t || 0; p = clamp(p || 0, 0, 1);
    const cam = camera(p);
    const a = angle || 0;
    ct = Math.cos(TILT + (pitch || 0)); st = Math.sin(TILT + (pitch || 0));
    ca = Math.cos(a); sa = Math.sin(a); cr = Math.cos(cam.roll); sr = Math.sin(cam.roll);
    SC = L.scale * cam.zoom;
    OX = cam.roll * 0.28 * SC; // keep the leaning bouquet centred
    view(cam.target[0], cam.target[1], cam.target[2]); TX = VX; TY = VY; TZ = VZ;

    for (let i = 0; i < L.nUsed; i++) L.z[L.used[i]] = -1e9;
    L.nUsed = 0;
    const stats = { zoom: cam.zoom, roll: cam.roll, paper: 0, bow: 0, flowers: FLOWERS.length, forming: 0, cells: 0, kind: 'lily' };

    const dbg = window.__bouquetDebug;
    if (dbg && dbg.only !== undefined) {
      const f = FLOWERS[dbg.only];
      const keep = { pos: f.pos, n: f.n, u: f.u, v: f.v };
      Object.assign(f, { pos: [0, 0.1, 0], ...frame([0, 0, 1], 0) });
      view(0, 0.1, 0); TX = VX; TY = VY; TZ = VZ; SC = L.scale * 2.4; OX = 0;
      drawLily(f, 1);
      Object.assign(f, keep);
    } else if (p > 0) {
      const lo = dbg && dbg.liliesOnly;
      if (!lo) { drawStems(p); drawCollar(p); drawFiller(p); }
      FLOWERS.forEach((f) => {
        const form = (p - f.start) / FLOWER_DUR;
        if (form > 0 && form < 1) stats.forming++;
        if (form > 0) drawLily(f, smooth(Math.min(1, form)));
      });
      if (!lo) BUDS.forEach((b) => {
        const form = (p - b.start) / FLOWER_DUR;
        if (form > 0) drawBud(b, smooth(Math.min(1, form)));
      });
      if (!lo) { stats.paper = drawPaper(p); stats.bow = drawRibbon(p); }
    }

    stats.cells = L.nUsed;
    drawSparkles(ctx, p, t);

    ctx.save();
    ctx.font = L.font;
    ctx.textBaseline = 'top';
    const tick = Math.floor(t * 14);
    let lastStyle = '';
    for (let i = 0; i < L.nUsed; i++) {
      const k = L.used[i];
      const c = k % L.cols, r = (k - c) / L.cols;
      let code = L.chr[k], R = L.r[k], G = L.g[k], B = L.b[k];
      if (L.gl[k] > 0 && hash(c, r, tick) < L.gl[k]) {
        code = FLICKER.charCodeAt(Math.floor(hash(r, c, tick + 7) * FLICKER.length));
        R = (R + 255) / 2; G = (G + 255) / 2; B = (B + 255) / 2;
      } else if (!code) {
        code = RAMP.charCodeAt(Math.min(RAMP.length - 1, Math.floor((0.2 + 0.8 * L.lum[k]) * RAMP.length)));
      }
      const style = `rgb(${R | 0},${G | 0},${B | 0})`;
      if (style !== lastStyle) { ctx.fillStyle = style; lastStyle = style; }
      ctx.fillText(String.fromCharCode(code), c * L.cw, r * L.ch);
    }
    ctx.restore();

    if (afterDone > 0) drawFallingPetals(ctx, afterDone);
    return stats;
  };
})();
