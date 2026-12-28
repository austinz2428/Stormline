SL.panel = (() => {
  const { S, esc, r, on, when, HOUR, TIERS } = SL, $ = id => document.getElementById(id);
  const V = { here: $('view-here'), nation: $('view-nation'), detail: $('view-detail') };
  let tab = 'here', openGroup = null, allReports = false, openDay = null, day = 1, back = null, detailId = null, scroll = 0;
  const known = new Set();

  const I = {
    clear: n => n ? '<path d="M15.5 13.8A6.6 6.6 0 0 1 9 5a6.6 6.6 0 1 0 6.5 8.8z" class="sun"/>' : '<g class="sun"><circle cx="11" cy="11" r="3.8"/><path d="M11 2.6v1.8M11 17.6v1.8M2.6 11h1.8M17.6 11h1.8M5 5l1.3 1.3M15.7 15.7 17 17M17 5l-1.3 1.3M6.3 15.7 5 17"/></g>',
    partly: n => `${n ? '<path d="M9.3 9A4.6 4.6 0 0 1 6.6 3a4.6 4.6 0 0 0-2 8" class="sun"/>' : '<g class="sun"><path d="M4.6 10.4a3.6 3.6 0 1 1 6-3.6M8 1.4v1.3M2.8 3.6l.9.9M1 8.4h1.3M13 3.6l-.9.9"/></g>'}<path d="M7.2 18h8a3.4 3.4 0 0 0 .5-6.8A4.8 4.8 0 0 0 6.6 12 3 3 0 0 0 7.2 18z"/>`,
    cloud: () => '<path d="M6 17h9.4a4 4 0 0 0 .6-8A5.6 5.6 0 0 0 5.4 10.200 3.500 3.500 0 0 0 6 17z"/>'
  };
  const C = '<path d="M6 13.500h9.400a3.700 3.700 0 0 0 .6-7.400A5.300 5.300 0 0 0 5.700 7.200 3.200 3.200 0 0 0 6 13.500z"/>';
  I.rain = () => C + '<path class="wet" d="m7.500 16-1 3M11.500 16l-1 3M15.500 16l-1 3"/>'; I.snow = () => C + '<path class="flake" d="M7 17h.01M11 19h.01M15 17h.01"/>'; I.sleet = () => C + '<path class="wet" d="m7.500 16-1 3M15.500 16l-1 3"/><path class="flake" d="M11 18h.01"/>'; I.storm = () => C + '<path class="bolt" d="m11.500 12-2.500 4h3.400l-2 4"/>'; I.fog = () => '<path d="M6 11h9.400a3.600 3.600 0 0 0 .6-7.200A5 5 0 0 0 6 5 3 3 0 0 0 6 11zM4 14.500h14M6.500 18h9"/>';
  const icon = (k, night) => `<svg class="wx" viewBox="0 0 22 22" aria-hidden="true">${(I[k] || I.cloud)(night)}</svg>`;
  const until = a => a.untilNotice ? 'Until further notice' : `Until ${when(a.end)}`;
  const chev = '<svg class="chev" viewBox="0 0 12 12" aria-hidden="true"><path d="m4 2 4 4-4 4"/></svg>';

  /* header */
  let lastNow = '';
  function header() {
    const p = S.place, el = $('now'), t = S.t ?? SL.nowT(), w = p && SL.at(t);
    document.body.classList.toggle('placed', !!p);
    if (!p) { SL.sky.set({ alt: SL.sunAlt(Date.now(), 39, -97), icon: 'partly', wind: 10 }); el.innerHTML = ''; return; }
    if (!w) {
      SL.sky.set({ alt: SL.sunAlt(t, p.lat, p.lon), icon: 'partly', wind: 6 });
      el.innerHTML = `<h1>${esc(p.name)}</h1>` + (S.wxError ? `<p class="fail">${esc(S.wxError)} <button data-retry>Try again</button></p>` : '<div class="big skel">00°</div><p class="skel line-sk">Loading current conditions</p>'); lastNow = ''; return;
    }
    const alt = SL.sunAlt(t, p.lat, p.lon), wind = w.wind == null ? '' : w.wind < 1 ? 'Calm' : `${SL.compass(w.dir)} ${r(w.wind)} mph${w.gust && w.gust > w.wind + 3 ? `, gusts ${r(w.gust)}` : ''}`;
    SL.sky.set({ ...w, alt });
    const src = w.observed ? `Measured ${SL.clock(w.t)} at ${esc(S.wx.station.name)}` : `Forecast for ${when(t)}${S.wx.source === 'model' ? ', Open-Meteo model' : ''}`;
    const feels = w.feels != null && Math.abs(w.feels - w.temp) >= 2 ? `Feels like ${r(w.feels)}°` : '';
    const html = `<h1>${esc(p.name)}<span>${esc(p.region || '')}</span></h1><div class="nowrow"><div class="big">${r(w.temp)}<sup>°</sup></div><div class="cond">${w.text ? `<strong>${esc(w.text)}</strong>` : ''}<span>${[feels, wind].filter(Boolean).join('<br>')}</span></div></div><p class="src">${src}</p>`;
    if (html !== lastNow) el.innerHTML = lastNow = html;
  }

  const row = a => `<li><button class="alert t${a.tier}${known.size && !known.has(a.id) ? ' fresh' : ''}" data-alert="${esc(a.id)}"><i class="tick t${a.tier}"></i><span class="a-main"><strong>${esc(a.event)}</strong><span>${until(a)}</span></span>${chev}</button></li>`;
  const LV = ['None', 'Thunderstorms', 'Marginal', 'Slight', 'Enhanced', 'Moderate', 'High'];

  function here() {
    const p = S.place, v = V.here;
    if (!p) { v.innerHTML = `<div class="start"><h2>Choose a place</h2><p>Search for a city or ZIP code above, or click anywhere on the map.</p><button class="btn" data-locate>Use my location</button></div>`; return; }
    let h = '';
    if (S.localError && !S.localAlerts) h += `<section><h2>Alerts</h2><p class="fail">Alerts for ${esc(p.name)} did not load, so there may be warnings not shown here. <button data-retry-local>Try again</button></p></section>`;
    else if (!S.localAlerts) h += '<section><h2>Alerts</h2><div class="skel bar-sk"></div></section>';
    else h += `<section><h2>Alerts</h2>${S.localAlerts.length ? `<ul class="alerts big-alerts">${S.localAlerts.map(row).join('')}</ul>` : `<p class="quiet">No alerts in effect for ${esc(p.name)}.</p>`}${S.localError ? '<p class="fail">This list could not be refreshed. <button data-retry-local>Try again</button></p>' : ''}</section>`;
    /* outlook */
    if (SL.conus(p)) {
      const k = [1, 2, 3].map(d => SL.riskAt(d, p)), c = k[day - 1];
      const nm = d => k[d - 1]?.from ? (d === 1 ? 'Today' : SL.fmt(k[d - 1].from, { weekday: 'long' })) : ['Today', 'Tomorrow', 'Day 3'][d - 1];
      h += `<section><h2>Severe storm risk</h2><div class="seg" role="radiogroup" aria-label="Outlook day" style="--i:${day - 1};--n:3">${[1, 2, 3].map(d => `<button role="radio" aria-checked="${d === day}" tabindex="${d === day ? 0 : -1}" data-day="${d}">${nm(d)}</button>`).join('')}<i></i></div>`;
      h += c ? `<div class="risk r${c.level}"><strong>${c.label}</strong><div class="meter" role="img" aria-label="Level ${c.level} of 6: ${LV[c.level]}">${[1, 2, 3, 4, 5, 6].map(i => `<i class="${i <= c.level ? 'on' : ''}"></i>`).join('')}</div>` +
        (day === 1 && c.level > 1 ? `<dl class="probs">${SL.probAt(p).map(([n, v]) => `<div><dt>${n}</dt><dd>${v ? `${v}%` : 'Under 2%'}</dd></div>`).join('')}</dl><p class="note">Chance within 25 miles of here, through ${when(c.to)}.</p>` : '') +
        `<button class="textbtn" data-showrisk>${S.layers.outlook === day ? 'Hide risk areas' : 'Show risk areas on map'}</button></div>` : S.feeds.outlook?.error ? '<p class="fail">The outlook did not load. It will retry automatically.</p>' : '<div class="skel bar-sk"></div>';
      h += '</section>';
    }
    /* week */
    const w = S.wx;
    if (w) {
      const lo = Math.min(...w.days.flatMap(d => [d.lo, d.hi]).filter(n => n != null)), hi = Math.max(...w.days.flatMap(d => [d.lo, d.hi]).filter(n => n != null)), pc = n => (n - lo) / Math.max(1, hi - lo) * 100;
      h += `<section><h2>Next ${w.days.length} days</h2><ul class="week">${w.days.map((d, i) => {
        const today = SL.dayKey(d.t) === SL.dayKey(Date.now()), name = i === 0 && d.night ? 'Tonight' : today ? 'Today' : SL.fmt(d.t, { weekday: 'short' }), L = d.lo ?? d.hi, R = d.hi ?? d.lo;
        return `<li class="${openDay === i ? 'open' : ''}"><button data-dayrow="${i}" aria-expanded="${openDay === i}"><span class="d">${name}</span>${icon(d.icon, d.night)}<span class="p">${d.pop >= 10 ? `${d.pop}%` : ''}</span><span class="lo">${d.lo == null ? '' : `${r(d.lo)}°`}</span><span class="rng"><i style="left:${pc(L)}%;right:${100 - pc(R)}%"></i></span><span class="hi">${d.hi == null ? '' : `${r(d.hi)}°`}</span></button><div class="more"><div>${d.parts.length ? d.parts.map(q => `<p><b>${esc(q.name)}</b> ${esc(q.text)}</p>`).join('') : `<p>${esc(d.short)}</p>`}</div></div></li>`; }).join('')}</ul></section>`;
      const o = w.obs[w.obs.length - 1], cells = [];
      if (o) {
        const prev = [...w.obs].reverse().find(q => q.pres && o.t - q.t >= 2.5 * HOUR), inHg = n => (n / 3386.389).toFixed(2), dp = prev && o.pres ? (o.pres - prev.pres) / 100 : null;
        if (o.dew != null) cells.push(['Dew point', `${r(o.dew)}°`]);
        if (o.rh != null) cells.push(['Humidity', `${r(o.rh)}%`]);
        if (o.pres) cells.push(['Pressure', `${inHg(o.pres)} in`, dp == null ? '' : dp > 1 ? 'Rising' : dp < -1 ? 'Falling' : 'Steady']);
        if (o.vis != null) cells.push(['Visibility', `${o.vis >= 16000 ? '10+' : +(o.vis / 1609.34).toFixed(1)} mi`]);
      }
      if (w.sun) cells.push(['Sunrise', SL.clock(new Date(w.sun.sunrise))], ['Sunset', SL.clock(new Date(w.sun.sunset))]);
      if (cells.length) h += `<section><h2>Right now</h2><dl class="cells">${cells.map(c => `<div><dt>${c[0]}</dt><dd>${c[1]}${c[2] ? `<small>${c[2]}</small>` : ''}</dd></div>`).join('')}</dl></section>`;
    } else if (!S.wxError) h += `<section><h2>Next 7 days</h2>${'<div class="skel bar-sk"></div>'.repeat(5)}</section>`;
    keep(v, h);
  }

  /* Re-render without losing scroll or keyboard focus. */
  const HTML = new WeakMap();
  function keep(v, h) {
    if (HTML.get(v) === h) return; HTML.set(v, h);
    const y = v.scrollTop, f = v.contains(document.activeElement) ? document.activeElement : null, k = f && [...f.attributes].find(q => q.name.startsWith('data-'));
    v.innerHTML = h; v.scrollTop = y;
    if (k) v.querySelector(`[${k.name}="${CSS.escape(k.value)}"]`)?.focus({ preventScroll: true });
  }

  function groups() { const m = new Map(); (S.alerts || []).forEach(a => m.has(a.event) ? m.get(a.event).push(a) : m.set(a.event, [a])); return [...m].map(([event, list]) => ({ event, list, tier: list[0].tier, rank: list[0].rank, marine: list[0].marine })).sort((a, b) => a.marine - b.marine || b.tier - a.tier || a.rank - b.rank || b.list.length - a.list.length); }
  function gRow(g) {
    const o = openGroup === g.event;
    return `<li class="${o ? 'open' : ''}"><button class="group" data-group="${esc(g.event)}" aria-expanded="${o}"><i class="tick t${g.tier}"></i><span>${esc(g.event)}</span><b>${g.list.length}</b>${chev}</button>${o ? `<ul class="members">${g.list.map(a => `<li><button data-alert="${esc(a.id)}"><span>${esc(a.area)}</span><small>${until(a)}</small></button></li>`).join('')}</ul>` : ''}</li>`;
  }
  function nation() {
    let h = ''; const gs = groups();
    if (S.tropical?.storms.length) h += `<section><h2>Tropical cyclones</h2><ul class="cyc">${S.tropical.storms.map((s, i) => `<li><button data-storm="${i}"><strong>${esc(SL.stormName(s))}</strong><span>${r(s.maxwind * 1.15078)} mph winds${+s.tcspd > 0 && +s.tcspd < 200 ? `, moving ${SL.compass(+s.tcdir)} at ${r(s.tcspd * 1.15078)} mph` : ''}</span></button></li>`).join('')}</ul></section>`;
    if (!S.alerts) h += S.feeds.alerts?.error ? '<section><h2>Alerts</h2><p class="fail">Alerts did not load. <button data-retry-alerts>Try again</button></p></section>' : `<section><h2>Alerts</h2>${'<div class="skel bar-sk"></div>'.repeat(6)}</section>`;
    else {
      const land = gs.filter(g => !g.marine), sea = gs.filter(g => g.marine), n = q => q.reduce((s, g) => s + g.list.length, 0);
      const severe = S.alerts.filter(a => /tornado warning|severe thunderstorm warning|flash flood warning/i.test(a.event)).length;
      h += `<section><h2>${n(land)} alerts on land</h2>${severe ? '' : '<p class="quiet">No tornado, severe thunderstorm or flash flood warnings right now.</p>'}<ul class="groups">${land.map(gRow).join('')}</ul></section>`;
      if (sea.length) h += `<section><h2>${n(sea)} on the water</h2><ul class="groups">${sea.map(gRow).join('')}</ul></section>`;
    }
    const q = S.reports;
    if (q) h += `<section><h2>Storm reports, last 24 hours</h2>${q.length ? `<ul class="reports">${(allReports ? q : q.slice(0, 8)).map(x => `<li><button data-report="${x.id}"><i class="dot d-${SL.map.group(x.code)}"></i><span><strong>${esc(x.name)}</strong><span>${esc(x.city)}, ${esc(x.st)} · ${when(x.t)}</span></span><b>${esc(x.mag)}</b></button></li>`).join('')}</ul>${q.length > 8 ? `<button class="textbtn" data-allreports>${allReports ? 'Show fewer' : `Show all ${q.length}`}</button>` : ''}` : '<p class="quiet">No storm reports in the last 24 hours.</p>'}</section>`;
    else if (S.feeds.reports?.error) h += '<section><h2>Storm reports</h2><p class="fail">Reports did not load. They will retry automatically.</p></section>';
    keep(V.nation, h);
  }

  /* alert detail */
  function prose(t) {
    /* NWS wraps text at a fixed width: join wrapped lines, keep paragraphs, lift the "* WHAT..." labels. */
    return t.split(/\n\s*\n/).map(p => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean).map(p => { const m = /^\*?\s*([A-Z][A-Z /]{2,40}?)\.\.\.\s*(.+)$/.exec(p); return m ? `<p><b>${esc(m[1].charAt(0) + m[1].slice(1).toLowerCase())}</b> ${esc(m[2])}</p>` : `<p>${esc(p.replace(/^\*\s*/, ''))}</p>`; }).join('');
  }
  function openAlert(id, fly = true) {
    const a = [...(S.localAlerts || []), ...(S.alerts || [])].find(q => q.id === id); if (!a) return;
    if (V.detail.hidden) { back = document.activeElement?.dataset?.alert ? id : null; scroll = V[tab].scrollTop; }
    detailId = id; const q = a.params, f = k => q[k]?.[0], tags = [];
    if (f('tornadoDetection')) tags.push(['Tornado', f('tornadoDetection')]); if (+parseFloat(f('maxWindGust')) > 0) tags.push(['Wind gusts', f('maxWindGust')]); if (parseFloat(f('maxHailSize')) > 0) tags.push(['Hail', `${f('maxHailSize')}″`.replace(/ ?in″/i, '″')]); if (f('flashFloodDetection')) tags.push(['Flash flood', f('flashFloodDetection')]);
    const span = a.end - a.start, k = Math.max(0, Math.min(1, (Date.now() - a.start) / span)), future = a.start > Date.now();
    V.detail.innerHTML = `<div class="d-top t${a.tier}"><button class="backbtn" data-back><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M8 2 4 6l4 4"/></svg>Back</button><h2>${esc(a.event)}</h2><p class="lvl"><i class="tick t${a.tier}"></i>${TIERS[a.tier]}</p></div>
      <div class="span"><div class="track"><i style="transform:scaleX(${a.untilNotice ? 1 : k})"></i></div><div><span>${future ? 'Starts' : 'Began'} ${when(a.start)}</span><span>${a.untilNotice ? 'Until further notice' : `Ends ${when(a.end)}`}</span></div></div>
      ${tags.length ? `<dl class="cells">${tags.map(t => `<div><dt>${t[0]}</dt><dd>${esc(t[1].charAt(0) + t[1].slice(1).toLowerCase())}</dd></div>`).join('')}</dl>` : ''}
      ${a.instruction ? `<section class="todo"><h3>What to do</h3>${prose(a.instruction)}</section>` : ''}
      <section class="body">${prose(a.description)}</section><section><h3>Areas</h3><p class="areas">${esc(a.area)}</p><p class="note">${esc(a.sender)}, issued ${when(a.sent)}</p></section>`;
    V.here.hidden = V.nation.hidden = true; V.detail.hidden = false; V.detail.scrollTop = 0; V.detail.focus({ preventScroll: true });
    if (matchMedia('(max-width:820px)').matches && !fly) V.detail.scrollIntoView({ behavior: SL.reduced.matches ? 'auto' : 'smooth' });
    const g = SL.alertShapes(a); SL.map.select(a); if (fly && g.length) SL.map.fit(g);
  }
  function closeDetail(focus = true) { if (V.detail.hidden) return; V.detail.hidden = true; V[tab].hidden = false; V[tab].scrollTop = scroll; SL.map.select(null); if (focus) (back && V[tab].querySelector(`[data-alert="${CSS.escape(back)}"]`) || V[tab]).focus({ preventScroll: true }); detailId = null; }

  function setTab(n, focus) {
    closeDetail(false); tab = n;
    for (const k of ['here', 'nation']) { const b = $(`tab-${k}`), s = k === n; b.setAttribute('aria-selected', s); b.tabIndex = s ? 0 : -1; V[k].hidden = !s; if (s && focus) b.focus(); }
    document.querySelector('.tabs').style.setProperty('--i', n === 'here' ? 0 : 1);
    if (n === 'here' && openGroup) { openGroup = null; SL.map.focusEvent(null); nation(); }
  }
  document.querySelector('.tabs').addEventListener('click', e => { const b = e.target.closest('[role=tab]'); if (b) { setTab(b.id.slice(4)); if (b.id === 'tab-nation') SL.map.home(); else if (S.place) SL.map.flyTo(S.place.lon, S.place.lat, 6.4); } });
  document.querySelector('.tabs').addEventListener('keydown', e => { if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) { e.preventDefault(); setTab(e.key === 'Home' ? 'here' : e.key === 'End' ? 'nation' : tab === 'here' ? 'nation' : 'here', true); } });
  const pickDay = d => { day = d; if (S.layers.outlook) { S.layers.outlook = d; SL.emit('layers'); } here(); };
  document.querySelector('.side').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if ('alert' in d) openAlert(d.alert);
    else if ('back' in d) closeDetail();
    else if ('group' in d) { openGroup = openGroup === d.group ? null : d.group; SL.map.focusEvent(openGroup); nation(); if (openGroup) SL.map.fit(S.alerts.filter(a => a.event === openGroup).flatMap(SL.alertShapes)); }
    else if ('day' in d) pickDay(+d.day);
    else if ('dayrow' in d) { const i = +d.dayrow; openDay = openDay === i ? null : i; V.here.querySelectorAll('.week li').forEach((l, j) => { l.classList.toggle('open', j === openDay); l.firstChild.setAttribute('aria-expanded', j === openDay); }); HTML.delete(V.here); }
    else if ('showrisk' in d) { S.layers.outlook = S.layers.outlook === day ? 0 : day; SL.emit('layers'); here(); if (S.layers.outlook) SL.map.home(); }
    else if ('allreports' in d) { allReports = !allReports; nation(); }
    else if ('report' in d) { const x = S.reports[+d.report]; if (!S.layers.reports) { S.layers.reports = true; SL.emit('layers'); } SL.map.flyTo(x.lon, x.lat, 8); }
    else if ('storm' in d) { const s = S.tropical.storms[+d.storm]; SL.map.flyTo(...s.lonlat, 4.6); }
    else if ('locate' in d) SL.locate(b);
    else if ('retry' in d) { S.wxError = null; header(); here(); SL.loadWx(); }
    else if ('retryLocal' in d) { b.textContent = 'Trying…'; SL.loadLocal(); }
    else if ('retryAlerts' in d) { b.textContent = 'Trying…'; SL.loadAlerts(); }
  });
  V.here.addEventListener('keydown', e => { if (e.target.matches('.seg button') && ['ArrowLeft', 'ArrowRight'].includes(e.key)) { e.preventDefault(); pickDay((day - 1 + (e.key === 'ArrowRight' ? 1 : 2)) % 3 + 1); V.here.querySelector(`[data-day="${day}"]`).focus(); } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !V.detail.hidden && !e.defaultPrevented) closeDetail(); });

  on('time', header); on('wx', () => { header(); here(); }); on('outlook', here); on('layers', here);
  on('local', () => {
    const L = S.localAlerts || [], fresh = known.size ? L.filter(a => !known.has(a.id)) : []; here(); L.forEach(a => known.add(a.id)); known.add('-');
    if (fresh.length) SL.toast(`${fresh[0].event} issued for ${S.place.name}`);
    const top = L[0]; document.title = top && top.tier >= 2 ? `${top.event} · ${S.place.name}` : S.place ? `${S.place.name} · Stormline` : 'Stormline';
  });
  ['alerts', 'reports', 'tropical'].forEach(n => on(n, () => { nation(); if (n === 'alerts' && detailId) { const a = (S.alerts || []).find(q => q.id === detailId); if (a) SL.map.select(a); } }));
  on('feeds', () => { if (!S.alerts || !S.reports) nation(); if (!S.outlook[1]) here(); });
  return { header, here, nation, openAlert, setTab, reset: () => { known.clear(); openDay = null; $('tab-here').textContent = S.place ? S.place.name : 'Your place'; closeDetail(false); }, icon };
})();
