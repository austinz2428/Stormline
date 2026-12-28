/* The header sky: lit by the real sun angle, filled with the hour's cloud cover, precipitation and wind. */
SL.sky = (() => {
  const cv = document.getElementById('sky'), cx = cv.getContext('2d');
  const STOPS = [ /* sun altitude, top, middle, horizon */
    [-18, [9, 15, 24], [15, 25, 33], [24, 38, 43]], [-7, [18, 29, 48], [45, 55, 78], [104, 86, 92]],
    [-1, [38, 58, 88], [112, 98, 112], [196, 122, 84]], [6, [44, 84, 120], [92, 126, 143], [190, 156, 112]],
    [18, [30, 84, 130], [54, 112, 152], [100, 146, 166]], [60, [22, 80, 136], [42, 108, 160], [84, 142, 176]]];
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), css = (c, a = 1) => `rgba(${c.map(Math.round)},${a})`;
  let W = 0, H = 0, raf = 0, want = null, cur = null, drops = [], last = 0, flash = 0, nextFlash = 4000;
  const rnd = (i, s = 1) => { const x = Math.sin(i * 127.1 * s + 11.7) * 43758.5453; return x - Math.floor(x); };
  const stars = Array.from({ length: 70 }, (_, i) => [rnd(i), rnd(i, 2) * .8, .4 + rnd(i, 3) * .9]);
  const clouds = Array.from({ length: 11 }, (_, i) => ({ x: rnd(i, 4), y: .06 + rnd(i, 5) * .5, s: .35 + rnd(i, 6) * .5, v: .5 + rnd(i, 7) }));

  function resize() { const b = cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); W = b.width; H = b.height; cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0); draw(0); }
  function grade(alt) { let i = 0; while (i < STOPS.length - 2 && alt > STOPS[i + 1][0]) i++; const a = STOPS[i], b = STOPS[i + 1], k = Math.max(0, Math.min(1, (alt - a[0]) / (b[0] - a[0]))); return [1, 2, 3].map(n => mix(a[n], b[n], k)); }

  function draw(dt) {
    if (!cur || !W) return;
    const { alt, cloud, wet, kind, wind } = cur, c = cloud / 100, day = Math.max(0, Math.min(1, (alt + 6) / 16));
    const grey = [mix([13, 19, 22], [62, 77, 84], day), mix([20, 29, 31], [92, 106, 110], day), mix([29, 40, 41], [122, 134, 134], day)];
    if (kind === 'storm') grey.forEach((g, i) => grey[i] = mix(g, mix([14, 26, 22], [64, 88, 72], day), .6));
    const cols = grade(alt).map((x, i) => mix(x, grey[i], Math.min(.92, c * .95)));
    const g = cx.createLinearGradient(0, 0, 0, H); cols.forEach((x, i) => g.addColorStop(i * .5, css(x))); cx.fillStyle = g; cx.fillRect(0, 0, W, H);
    if (day < .5) { cx.fillStyle = '#eef4ea'; for (const [x, y, s] of stars) { cx.globalAlpha = (1 - day * 2) * (1 - c) * s * .7; cx.beginPath(); cx.arc(x * W, y * H, s * .8, 0, 7); cx.fill(); } cx.globalAlpha = 1; }
    if (alt > -4 && c < .95) { const x = W * .8, y = H * (.74 - Math.min(1, Math.max(0, alt / 45)) * .44), R = H * .75, s = cx.createRadialGradient(x, y, 0, x, y, R), k = (1 - c) * .9; s.addColorStop(0, `rgba(255,244,205,${k})`); s.addColorStop(.09, `rgba(255,236,180,${k * .85})`); s.addColorStop(.13, `rgba(255,226,160,${k * .3})`); s.addColorStop(1, 'rgba(255,220,150,0)'); cx.fillStyle = s; cx.fillRect(0, 0, W, H); }
    const n = Math.round(c * clouds.length + (c > .1 ? 1 : 0)), tint = mix(mix([44, 56, 60], [212, 219, 218], day), kind === 'storm' ? [40, 52, 48] : grey[1], c * .55);
    for (let i = 0; i < Math.min(n, clouds.length); i++) {
      const k = clouds[i]; k.x += dt * (.0000012 + wind * .00000032) * k.v; if (k.x > 1.4) k.x = -.4; else if (k.x < -.4) k.x = 1.4;
      const x = k.x * W, y = k.y * H, w = k.s * W * .6;
      for (let j = 0; j < 4; j++) { const px = x + (j - 1.5) * w * .32, py = y + Math.sin(j * 2 + i) * w * .05, rr = w * (.26 + .1 * rnd(i * 5 + j)); const q = cx.createRadialGradient(px, py, 0, px, py, rr); q.addColorStop(0, css(tint, .3)); q.addColorStop(1, css(tint, 0)); cx.fillStyle = q; cx.fillRect(px - rr, py - rr, rr * 2, rr * 2); }
    }
    if (wet > 0) {
      const snow = kind === 'snow', N = Math.round((snow ? 90 : 130) * wet), slant = Math.max(-1, Math.min(1, wind / 35));
      while (drops.length < N) drops.push([Math.random(), Math.random(), .5 + Math.random() * .5]); drops.length = N;
      cx.strokeStyle = cx.fillStyle = snow ? 'rgba(244,249,248,.8)' : 'rgba(200,222,228,.42)'; cx.lineWidth = 1; cx.beginPath();
      for (const d of drops) {
        const v = snow ? .00006 : .0011; d[1] += dt * v * d[2]; d[0] += dt * v * d[2] * slant * (snow ? 1.4 : .35);
        if (d[1] > 1.05) { d[1] = -.05; d[0] = Math.random() * 1.3 - .15; }
        const x = d[0] * W, y = d[1] * H;
        if (snow) { cx.moveTo(x + d[2] * 1.7, y); cx.arc(x, y, d[2] * 1.7, 0, 7); } else { cx.moveTo(x, y); cx.lineTo(x - slant * 5 * d[2], y - 14 * d[2]); }
      }
      snow ? cx.fill() : cx.stroke();
    }
    if (kind === 'storm' && dt) { nextFlash -= dt; if (nextFlash < 0) { flash = 1; nextFlash = 6000 + Math.random() * 9000; } if (flash > 0) { cx.fillStyle = `rgba(226,236,214,${flash * .2})`; cx.fillRect(0, 0, W, H); flash -= dt / 520; } }
    const sh = cx.createLinearGradient(0, H * .3, 0, H); sh.addColorStop(0, 'rgba(8,14,13,0)'); sh.addColorStop(1, 'rgba(8,14,13,.52)'); cx.fillStyle = sh; cx.fillRect(0, 0, W, H);
  }
  function tick(ts) {
    const dt = Math.min(60, ts - last || 16); last = ts;
    const k = 1 - Math.exp(-dt / 170); let moving = false;
    for (const p of ['alt', 'cloud', 'wet', 'wind']) { const d = want[p] - cur[p]; if (Math.abs(d) > .01) { cur[p] += d * k; moving = true; } else cur[p] = want[p]; }
    if (cur.wet < .03 || want.wet > 0) cur.kind = want.kind;
    draw(dt); raf = !document.hidden && (moving || cur.wet > 0 || cur.cloud > 8 || cur.kind === 'storm') ? requestAnimationFrame(tick) : 0;
  }
  function set(o) {
    const kind = o.icon, wet = { storm: 1, rain: o.pop != null ? .3 + o.pop / 160 : .7, sleet: .6, snow: .8 }[kind] || 0;
    want = { alt: o.alt, cloud: o.cloud ?? { clear: 4, partly: 40, cloud: 88, fog: 95 }[kind] ?? 95, wet, kind, wind: (o.wind || 0) * (o.dir > 180 || o.dir == null ? 1 : -1) };
    if (!cur) cur = { ...want };
    if (SL.reduced.matches) { cur = { ...want }; draw(0); if (cur.wet) draw(16); return; }
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
  }
  new ResizeObserver(resize).observe(cv);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && want && !raf && !SL.reduced.matches) { last = performance.now(); raf = requestAnimationFrame(tick); } });
  return { set };
})();
