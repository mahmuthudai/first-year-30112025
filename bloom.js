(() => {
  'use strict';
  const DURATION = 18;     // seconds of holding to full bloom
  const SPIN = 0.45;       // rad/s — one steady turning speed, while growing and after
  const RESUME_AFTER = 2.5; // s of no touch before auto-spin comes back after inspecting
  const TAU = Math.PI * 2;
  const ARC = 2 * Math.PI * 38;

  const $ = (id) => document.getElementById(id);
  const stage = $('stage'), canvas = $('c'), ctx = canvas.getContext('2d');
  const audio = $('voice'), ring = $('ring'), arc = ring.querySelector('.arc');
  const promptMain = $('promptMain'), promptSubText = $('promptSubText');
  const voiceBtn = $('voiceBtn'), resetBtn = $('resetBtn');

  const state = { progress: 0, holding: false, done: false, unlocked: false, spun: false, angle: 0, pitch: 0, dragging: false };
  window.__bloom = state;
  let speed = 1, spinAcc = 0, doneAt = 0, clock = 0;
  let drag = null, velA = 0, velP = 0, idle = 99, autoBlend = 1;
  window.__bloomSetSpeed = (s) => { speed = s; };

  const setPrompt = (main, sub) => { promptMain.textContent = main; promptSubText.textContent = sub; };
  const safePlay = () => { try { const p = audio.play(); if (p && p.catch) p.catch(() => {}); } catch (_) {} };
  const rewind = () => { try { audio.currentTime = 0; } catch (_) {} };

  // iOS only lets audio start at the END of a touch, so the first tap just unlocks the voice.
  function unlock(e) {
    if (state.unlocked || (e && e.target.closest && e.target.closest('#controls'))) return;
    state.unlocked = true;
    audio.muted = true;
    const fin = () => { if (!state.holding) { audio.pause(); rewind(); } audio.muted = false; };
    try { const p = audio.play(); if (p && p.then) p.then(fin, fin); else fin(); } catch (_) { fin(); }
    setPrompt('basılı tut', 'parmağını bırakma');
  }

  function moveRing(e) {
    ring.style.setProperty('--x', e.clientX + 'px');
    ring.style.setProperty('--y', e.clientY + 'px');
  }

  function startHold(e) {
    if (e.target.closest('#controls')) return;
    e.preventDefault();
    if (state.done) { beginDrag(e); return; }
    if (!state.unlocked) return;
    moveRing(e);
    state.holding = true;
    stage.classList.add('holding', 'started');
    if (navigator.vibrate) { try { navigator.vibrate(8); } catch (_) {} }
    safePlay();
  }
  function endHold() {
    if (!state.holding) return;
    state.holding = false;
    stage.classList.remove('holding');
    if (!state.done) { audio.pause(); setPrompt('basılı tut', 'kaldığın yerden devam'); }
  }

  stage.addEventListener('pointerdown', startHold);
  // ---- inspect: after full bloom, drag to turn the bouquet by hand ----
  function beginDrag(e) {
    drag = { x: e.clientX, y: e.clientY, t: performance.now() };
    state.dragging = true; velA = 0; velP = 0;
    try { stage.setPointerCapture(e.pointerId); } catch (_) {}
  }
  function moveDrag(e) {
    const now = performance.now(), dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    const dt = Math.max(1, now - drag.t) / 1000;
    const da = dx * 0.012, dp = dy * 0.006;
    state.angle += da;
    state.pitch = Math.max(-0.7, Math.min(0.9, state.pitch + dp));
    velA = velA * 0.5 + (da / dt) * 0.5; velP = velP * 0.5 + (dp / dt) * 0.5;
    drag = { x: e.clientX, y: e.clientY, t: now };
    if (dx || dy) stage.classList.add('dragged');
  }
  function endDrag() {
    if (!drag) return;
    drag = null; state.dragging = false; idle = 0; autoBlend = 0;
  }

  stage.addEventListener('pointermove', (e) => { if (state.holding) moveRing(e); else if (drag) moveDrag(e); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => stage.addEventListener(t, () => { endHold(); endDrag(); }));
  stage.addEventListener('pointerup', unlock);
  stage.addEventListener('touchend', unlock);
  stage.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('visibilitychange', () => { if (document.hidden) endHold(); });

  // ---- controls ----
  const stop = (e) => e.stopPropagation();
  ['pointerdown', 'pointerup', 'touchend'].forEach((t) => { voiceBtn.addEventListener(t, stop); resetBtn.addEventListener(t, stop); });
  const syncVoiceBtn = () => voiceBtn.classList.toggle('playing', !audio.paused && !audio.ended);
  ['play', 'pause', 'ended'].forEach((t) => audio.addEventListener(t, syncVoiceBtn));
  voiceBtn.addEventListener('click', () => {
    if (!audio.paused && !audio.ended) { audio.pause(); return; }
    rewind(); safePlay();
  });
  resetBtn.addEventListener('click', () => {
    audio.pause(); rewind();
    Object.assign(state, { progress: 0, holding: false, done: false, spun: false, angle: 0, pitch: 0, dragging: false });
    spinAcc = 0; drag = null; velA = velP = 0; idle = 99; autoBlend = 1;
    stage.classList.remove('done', 'spun', 'holding', 'started', 'dragged');
    setPrompt('basılı tut', 'parmağını bırakma');
  });

  function finish() {
    state.done = true; state.progress = 1; doneAt = clock;
    stage.classList.add('done');
    stage.classList.remove('holding');
  }

  // ---- render loop ----
  let W = 0, H = 0;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function background(p) {
    ctx.fillStyle = '#07050a';
    ctx.fillRect(0, 0, W, H);
    const cx = W / 2, cy = H * 0.4, r = Math.max(W, H) * 0.75;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    const a = 0.16 + 0.22 * p;
    g.addColorStop(0, `rgba(96, 34, 120, ${a})`);
    g.addColorStop(0.45, `rgba(48, 16, 70, ${a * 0.6})`);
    g.addColorStop(1, 'rgba(7, 5, 10, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now; clock += dt;
    if (state.holding && !state.done) {
      state.progress = Math.min(1, state.progress + (dt * speed) / DURATION);
      state.angle += dt * SPIN * Math.min(speed, 4); // test speed-up stays watchable
      if (state.progress >= 1) finish();
    } else if (state.done && !drag) {
      // inertia from a flick, then the steady spin eases back in
      state.angle += velA * dt;
      state.pitch = Math.max(-0.7, Math.min(0.9, state.pitch + velP * dt));
      const decay = Math.exp(-dt * 3); velA *= decay; velP *= decay;
      idle += dt;
      if (idle > RESUME_AFTER) {
        autoBlend = Math.min(1, autoBlend + dt * 0.6);
        state.pitch *= Math.exp(-dt * 0.8 * autoBlend);
      }
      const da = dt * SPIN * Math.min(speed, 4) * autoBlend;
      state.angle += da; spinAcc += da;
      if (!state.spun && spinAcc >= TAU) { state.spun = true; stage.classList.add('spun'); }
    }
    arc.setAttribute('stroke-dashoffset', (ARC * (1 - state.progress)).toFixed(2));
    // slow phones: draw every other frame instead of stuttering
    skip = !skip && slow;
    if (skip) { requestAnimationFrame(frame); return; }
    const t0 = performance.now();
    background(state.progress);
    window.drawBouquet(ctx, W, H, state.progress, state.angle, clock, state.done ? clock - doneAt : 0, state.pitch);
    cost = cost * 0.9 + (performance.now() - t0) * 0.1;
    slow = cost > 26;
    requestAnimationFrame(frame);
  }
  let cost = 0, slow = false, skip = false;
  requestAnimationFrame(frame);
})();
