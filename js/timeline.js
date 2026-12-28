/* One axis for everything that changes with time: observed radar behind "now", forecast radar ahead of it. */
SL.timeline = (() => {
  const { S, r, MIN, HOUR, esc } = SL, $ = id => document.getElementById(id);
  const plot = $('plot'), svg = $('plotSvg'), head = $('head'), ghost = $('ghost'), play = $('play'), gutter = $('gutter');
  let W = 0, H = 0, a = 0, b = 1, playing = false, timer = 0, slow = 0, waited = 0, lanes = [];
  const x = t => (t - a) / (b - a) * W, clampT = t => Math.max(a, Math.min(b, t));
  const cur = () => S.t ?? SL.nowT();

  function range() {
    const n = SL.nowT(), f = S.frames, m = f.filter(q => q.kind === 'model');
    a = n - 2 * HOUR; b = m.length ? m[m.length - 1].t : n + 16 * HOUR;
  }
  function samples() {
    const w = S.wx; if (!w) return [];
    const n = SL.nowT(), o = w.obs.filter(p => p.t >= a - HOUR && p.t <= n + 10 * MIN);
    const f = w.hours.filter(h => h.t >= (o.length ? n : a - HOUR) && h.t <= b + HOUR);
    return [...o, ...f];
  }
  const line = p => p.map((q, i) => `${i ? 'L' : 'M'}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join('');
  function draw() {
    range(); W = plot.clientWidth; H = plot.clientHeight; if (!W) return;
    const pts = samples(), n = SL.nowT(), axis = 22, cape = (S.wx?.cape || []).filter(c => c[0] >= a - HOUR && c[0] <= b + HOUR);
    lanes = [{ k: 'temp', name: 'Temp', w: 1.5 }, { k: 'pop', name: 'Precip chance', w: 1 }, { k: 'gust', name: 'Gusts', w: 1 }];
    if (!S.place) lanes = [];
    document.getElementById('line').classList.toggle('bare', !S.place);
    if (S.place && cape.some(c => c[1] >= 250)) lanes.push({ k: 'cape', name: 'Storm energy', w: 1 });
    const avail = H - axis, sum = lanes.reduce((s, l) => s + l.w, 0); let y = axis, out = '';
    out += `<rect class="past" x="0" y="${axis}" width="${x(n)}" height="${avail}"/>`;
    /* ticks on round local hours */
    const step = W / ((b - a) / HOUR) < 34 ? 3 : W / ((b - a) / HOUR) < 58 ? 2 : 1, first = Math.ceil(a / HOUR) * HOUR;
    for (let t = first; t <= b; t += HOUR) {
      const h = +SL.fmt(t, { hour: 'numeric', hourCycle: 'h23' }), mid = h === 0;
      if (h % step && !mid) continue;
      const near = Math.abs(x(t) - x(n)) < 30, px = x(t);
      out += `<line class="${mid ? 'mid' : 'grid'}" x1="${px}" x2="${px}" y1="${axis}" y2="${H}"/>`;
      if (px > 14 && px < W - 16 && !near) out += `<text class="${mid ? 'tick day' : 'tick'}" x="${px}" y="14">${mid ? SL.fmt(t, { weekday: 'short' }) : SL.hourLabel(t)}</text>`;
    }
    lanes.forEach(l => {
      const h = avail * l.w / sum, top = y + 8, bot = y + h - 4; l.y = y; l.h = h; y += h;
      out += `<line class="rule" x1="0" x2="${W}" y1="${y - .5}" y2="${y - .5}"/>`;
      if (l.k === 'cape') { const mx = Math.max(1000, ...cape.map(c => c[1])), q = cape.map(c => [x(c[0]), bot - c[1] / mx * (bot - top)]); out += `<path class="area cape" d="${line(q)}L${q[q.length - 1][0]} ${bot}L${q[0][0]} ${bot}Z"/><path class="ln cape" d="${line(q)}"/>`; return; }
      if (!pts.length) return;
      if (l.k === 'pop') {
        S.wx.hours.filter(q => q.t + HOUR > n && q.t < b).forEach(q => { const x0 = Math.max(x(q.t), x(n)) + 1, x1 = Math.min(x(q.t + HOUR), W) - 1, bh = Math.max(q.pop ? 2 : 0, q.pop / 100 * (bot - top)); if (x1 - x0 > 1 && bh) { const R = Math.min(4, bh, (x1 - x0) / 2); out += `<path class="bar" d="M${x0} ${bot}V${bot - bh + R}q0 ${-R} ${R} ${-R}H${x1 - R}q${R} 0 ${R} ${R}V${bot}Z"/>`; } });
        return;
      }
      const v = pts.map(q => [q.t, l.k === 'temp' ? q.temp : (q.gust ?? q.wind)]).filter(q => q[1] != null); if (v.length < 2) return;
      const vs = v.map(q => q[1]); let lo = Math.min(...vs), hi = Math.max(...vs); if (l.k === 'temp') { const p = Math.max(0, 8 - (hi - lo)) / 2; lo -= p; hi += p; } else { lo = 0; hi = Math.max(30, hi); }
      const q = v.map(z => [x(z[0]), bot - (z[1] - lo) / (hi - lo) * (bot - top)]);
      out += `<path class="ln ${l.k}" d="${line(q)}"/>`;
    });
    out += `<line class="nowline" x1="${x(n)}" x2="${x(n)}" y1="${axis - 4}" y2="${H}"/><text class="tick nowt" x="${Math.max(16, x(n))}" y="14">Now</text>`;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = out;
    gutter.innerHTML = lanes.map(l => `<div class="g g-${l.k}" style="top:${l.y}px;height:${l.h}px"><span><i></i>${l.name}</span><b data-k="${l.k}">–</b></div>`).join('');
    place();
  }
  function frameAt(t) { let best = null; for (const f of S.frames) if (!best || Math.abs(f.t - t) < Math.abs(best.t - t)) best = f; return best && Math.abs(best.t - t) <= 45 * MIN ? best : null; }

  function place() {
    const t = clampT(cur()), f = frameAt(t), isNow = S.t == null, w = SL.at(t);
    head.style.transform = `translateX(${x(t)}px)`;
    head.classList.toggle('flip', x(t) > W - 90);
    $('stampTime').textContent = isNow ? `Now, ${SL.clock(t)}` : SL.when(t);
    $('stampKind').textContent = !S.layers.radar ? '' : !f ? (S.feeds.radar?.error ? 'Radar is not loading' : S.radarValid ? 'No forecast radar here' : 'Loading radar') : f.kind === 'radar' ? 'Observed radar' : `Forecast radar (HRRR model, ${SL.clock(f.init)} run)`;
    $('stampKind').className = f?.kind || ''; clearTimeout(slow);
    const late = () => { const s = SL.map.status(f); if (s !== 'ok') { $('stampKind').textContent = s === 'gaps' ? 'Some radar is missing at this time' : 'Loading radar for this time'; $('stampKind').className = 'late'; } };
    if (f) slow = setTimeout(late, 450);
    $('toNow').hidden = isNow;
    const put = (k, v) => { const e = gutter.querySelector(`[data-k=${k}]`); if (e) e.textContent = v; };
    put('temp', w ? `${r(w.temp)}°` : '–'); const pp = w && (w.observed ? w.chance : w.pop); put('pop', pp == null ? '–' : `${pp}%`);
    const g = w && (w.gust ?? w.wind); put('gust', g == null ? '–' : `${r(g)} mph`);
    const c = S.wx?.cape?.find(c => t >= c[0] && t < c[0] + HOUR); put('cape', c ? `${r(c[1]).toLocaleString()} J/kg` : '–');
    const [mn, mx] = [0, Math.round((b - a) / (5 * MIN))]; plot.setAttribute('aria-valuemin', mn); plot.setAttribute('aria-valuemax', mx); plot.setAttribute('aria-valuenow', Math.round((t - a) / (5 * MIN)));
    plot.setAttribute('aria-valuetext', `${SL.when(t)}, ${$('stampKind').textContent}${w ? `, ${r(w.temp)} degrees, ${w.text}` : ''}`);
    SL.map.show(f);
  }
  function setT(t) { const n = SL.nowT(); S.t = t == null || Math.abs(t - n) < 2.5 * MIN ? null : clampT(t); place(); SL.emit('time'); }
  function snap(t) { const f = frameAt(t); return f && Math.abs(f.t - t) < 16 * MIN ? f.t : t; }

  function stop() { playing = false; clearTimeout(timer); play.classList.remove('on'); play.setAttribute('aria-label', 'Play radar'); }
  /* 10-minute steps through the past, 30-minute steps through the forecast */
  const reel = () => S.frames.filter((f, i) => f.kind === 'model' || (S.frames.length && i % 2 === 0));
  function step() {
    if (!playing) return;
    const fs = reel(), t = cur(); if (!fs.length) return stop();
    let i = fs.findIndex(f => f.t > t + MIN); if (i < 0) i = 0;
    const next = fs[i]; SL.map.preload([next, fs[i + 1], fs[i + 2]].filter(Boolean));
    if (!SL.map.loaded(next) && waited < 25) { waited++; timer = setTimeout(step, 80); return; }
    waited = 0; setT(next.t); timer = setTimeout(step, i === fs.length - 1 ? 1300 : next.kind === 'radar' ? 190 : 260);
  }
  function toggle() { if (playing) return stop(); playing = true; waited = 0; play.classList.add('on'); play.setAttribute('aria-label', 'Pause radar'); if (S.t == null) S.t = a; step(); }
  play.onclick = toggle; $('toNow').onclick = () => { stop(); setT(null); play.focus(); };

  const tAt = e => { const q = plot.getBoundingClientRect(); return snap(clampT(a + (e.clientX - q.left) / W * (b - a))); };
  let drag = false;
  plot.addEventListener('pointerdown', e => { if (e.button) return; drag = true; plot.setPointerCapture(e.pointerId); stop(); ghost.hidden = true; plot.classList.add('drag'); setT(tAt(e)); });
  plot.addEventListener('pointermove', e => { const t = tAt(e); if (drag) return setT(t); if (e.pointerType !== 'mouse') return; ghost.hidden = false; ghost.style.transform = `translateX(${x(t)}px)`; const w = SL.at(t); ghost.firstChild.textContent = SL.clock(t) + (w ? `  ${r(w.temp)}°` : ''); ghost.classList.toggle('flip', x(t) > W - 100); });
  const up = () => { drag = false; plot.classList.remove('drag'); };
  plot.addEventListener('pointerup', up); plot.addEventListener('pointercancel', up); plot.addEventListener('pointerleave', () => ghost.hidden = true);
  plot.addEventListener('keydown', e => {
    const fs = S.frames, t = cur(), nx = d => { if (!fs.length) return t + d * 30 * MIN; const l = d > 0 ? fs.find(f => f.t > t + MIN) : [...fs].reverse().find(f => f.t < t - MIN); return l ? l.t : t; };
    const m = { ArrowRight: () => nx(1), ArrowUp: () => nx(1), ArrowLeft: () => nx(-1), ArrowDown: () => nx(-1), PageUp: () => snap(t + 2 * HOUR), PageDown: () => snap(t - 2 * HOUR), Home: () => a, End: () => b }[e.key];
    if (m) { e.preventDefault(); stop(); setT(m()); } else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(); }
  });
  new ResizeObserver(draw).observe(plot);
  SL.on('frames', draw); SL.on('wx', draw); SL.on('layers', place); SL.on('frame', () => place()); SL.on('feeds', () => { if (!S.radarValid) place(); });
  return { draw, setT, stop };
})();
