(() => {
  const { S, esc, on, MIN } = SL, $ = id => document.getElementById(id);
  const store = { get: k => { try { return JSON.parse(localStorage.getItem(`stormline.${k}`)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(`stormline.${k}`, JSON.stringify(v)); } catch { } } };

  let toastK; SL.toast = m => { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastK); toastK = setTimeout(() => t.classList.remove('on'), 6000); };

  SL.setPlace = (p, { fly = true } = {}) => {
    S.place = p; S.wx = S.wxError = S.localAlerts = S.localError = null; S.t = null;
    store.set('place', p); store.set('recent', [p, ...(store.get('recent') || []).filter(q => q.name !== p.name || q.region !== p.region)].slice(0, 5));
    q.value = ''; SL.panel.reset(); SL.panel.setTab('here'); SL.panel.header(); SL.panel.here(); SL.timeline.stop(); SL.timeline.draw();
    SL.map.paintPlace(); if (fly) SL.map.flyTo(p.lon, p.lat, 6.4); SL.setSector(p.lon, p.lat);
    SL.loadWx(); SL.loadLocal();
  };
  SL.locate = b => {
    const old = b?.textContent, fail = m => { SL.toast(m); if (b?.isConnected) { b.textContent = old; b.disabled = false; } };
    if (!navigator.geolocation) return fail('This browser cannot share your location. Search for your city instead.');
    if (b) { b.textContent = 'Finding you…'; b.disabled = true; }
    navigator.geolocation.getCurrentPosition(async g => { try { SL.setPlace(await SL.nameAt(+g.coords.latitude.toFixed(4), +g.coords.longitude.toFixed(4))); } catch (e) { fail(e.status === 404 ? 'NWS forecasts only cover the US. Search for a US city instead.' : 'Your location was found, but the forecast did not load. Try again.'); } },
      e => fail(e.code === 1 ? 'Location access is blocked. Search for your city instead.' : 'Your location was not found. Search for your city instead.'), { timeout: 12000, maximumAge: 6e5 });
  };

  /* place search */
  const q = $('q'), list = $('results'); let opts = [], act = -1, k, ac, shownFor = '';
  const PIN = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 14.500s5-4.300 5-8.100A5 5 0 0 0 3 6.400c0 3.800 5 8.100 5 8.100z"/><circle cx="8" cy="6.500" r="1.700"/></svg>', AIM = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="4.300"/><path d="M8 1v2.700M8 12.300V15M1 8h2.700M12.300 8H15"/></svg>';
  const close = () => { list.hidden = true; q.setAttribute('aria-expanded', 'false'); q.removeAttribute('aria-activedescendant'); act = -1; };
  function open(items, note) {
    opts = items; act = items.length && q.value.trim() ? 0 : -1;
    list.innerHTML = items.map((o, i) => `<li role="option" id="o${i}" aria-selected="${i === act}" data-i="${i}">${o.aim ? AIM : PIN}<span><b>${esc(o.aim ? 'Use my location' : o.name)}</b>${o.aim ? '' : `<small>${esc([o.county && o.county !== o.name ? o.county : '', o.region].filter(Boolean).join(', '))}</small>`}</span></li>`).join('') + (note ? `<li class="none" role="presentation">${note}</li>` : '');
    list.hidden = false; q.setAttribute('aria-expanded', 'true'); mark();
  }
  const mark = () => { list.querySelectorAll('[role=option]').forEach((l, i) => l.setAttribute('aria-selected', i === act)); act >= 0 ? q.setAttribute('aria-activedescendant', `o${act}`) : q.removeAttribute('aria-activedescendant'); list.children[act]?.scrollIntoView({ block: 'nearest' }); };
  const idle = () => open([{ aim: true }, ...(store.get('recent') || [])]);
  const pick = i => { const o = opts[i]; if (!o) return; close(); q.blur(); o.aim ? SL.locate() : SL.setPlace({ name: o.name, region: o.region, lat: o.lat, lon: o.lon, tz: o.tz }); };
  const ST = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming', DC: 'District of Columbia' };
  q.addEventListener('focus', () => q.value.trim().length < 2 ? idle() : list.hidden && open(opts));
  q.addEventListener('blur', () => setTimeout(close, 120));
  q.addEventListener('input', () => {
    clearTimeout(k); ac?.abort(); const raw = q.value.trim(); if (raw.length < 2) return idle();
    k = setTimeout(async () => {
      ac = new AbortController(); const my = ac;
      /* "Norman, OK" or "Norman Oklahoma": search the city, keep the state as a filter */
      let city = raw, st = ''; const m = /^(.*?)[,\s]+([a-z]{2})$/i.exec(raw), c = /^(.*?),\s*(.*)$/.exec(raw);
      if (m && ST[m[2].toUpperCase()]) { city = m[1]; st = ST[m[2].toUpperCase()]; } else if (c) { city = c[1]; st = c[2]; }
      try { let res = await SL.search(city, my.signal); if (st) { const f = res.filter(x => x.region.toLowerCase().startsWith(st.toLowerCase())); if (f.length) res = f; } if (!my.signal.aborted && document.activeElement === q) open(res, res.length ? '' : `No US places match “${esc(raw)}”. Check the spelling or try a ZIP code.`); }
      catch (e) { if (e.name !== 'AbortError') open([], 'Search is not responding. Check your connection and type again.'); }
    }, 180);
  });
  q.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (list.hidden) return idle(); const n = opts.length; if (n) { act = e.key === 'ArrowDown' ? (act + 1) % n : (act - 1 + n) % n; mark(); } }
    else if (e.key === 'Enter') { e.preventDefault(); if (act >= 0) pick(act); } else if (e.key === 'Escape') { e.preventDefault(); if (list.hidden) q.value = ''; close(); }
  });
  list.addEventListener('pointerdown', e => { e.preventDefault(); }); list.addEventListener('click', e => { const l = e.target.closest('[data-i]'); if (l) pick(+l.dataset.i); });
  document.addEventListener('keydown', e => { if (e.key === '/' && !/input/i.test(document.activeElement.tagName)) { e.preventDefault(); q.focus(); } });

  /* layer switches and map key */
  const L = [['radar', 'Radar'], ['alerts', 'Alerts'], ['reports', 'Storm reports'], ['outlook', 'Severe risk']];
  $('layers').innerHTML = L.map(([id, n]) => `<button aria-pressed="false" data-l="${id}"><i></i>${n}</button>`).join('');
  $('layers').onclick = e => { const b = e.target.closest('button'); if (!b) return; const id = b.dataset.l; S.layers[id] = id === 'outlook' ? (S.layers.outlook ? 0 : 1) : !S.layers[id]; SL.emit('layers'); };
  function layers() {
    document.querySelectorAll('#layers button').forEach(b => b.setAttribute('aria-pressed', !!S.layers[b.dataset.l]));
    const s = S.layers, light = document.documentElement.dataset.theme === 'light', k = (c, n) => `<span><i style="background:${c}"></i>${n}</span>`; let h = '';
    if (s.radar) h += '<div class="k-radar"><span>Light</span><i></i><span>Heavy</span></div>';
    if (s.alerts) h += `<div>${k('var(--t4)', 'Extreme')}${k('var(--t3)', 'Warning')}${k('var(--t2)', 'Watch')}${k('var(--t1)', 'Advisory')}</div>`;
    if (s.reports) h += `<div class="dots">${k('var(--t4)', 'Tornado')}${k('var(--hail)', 'Hail')}${k('var(--t2)', 'Wind')}${k('var(--flood)', 'Flood')}${k('var(--other)', 'Snow, other')}</div>`;
    if (s.outlook && S.outlook[s.outlook]) h += `<div>${S.outlook[s.outlook].features.filter(f => f.properties.fill && f.geometry).map(f => k(esc(light && f.properties.stroke || f.properties.fill), esc(f.properties.LABEL2.replace(/ Risk$/, '').replace('General Thunderstorms', 'Thunderstorms')))).join('') || '<span>No severe risk areas</span>'}</div>`;
    $('legend').innerHTML = h;
  }
  on('layers', layers); on('outlook', layers); on('theme', layers); layers();

  /* feed health */
  const fb = $('feedsBtn'), fp = $('feedsPop');
  function feeds() {
    const f = Object.values(S.feeds), bad = f.filter(x => x.error), core = S.feeds.alerts?.ok;
    fb.className = bad.length ? 'warn' : core ? 'ok' : ''; fb.querySelector('span').textContent = S.feeds.alerts?.error ? 'Alerts not updating' : bad.length ? `${bad.length} source${bad.length > 1 ? 's' : ''} delayed` : core ? 'Live' : 'Connecting';
    const ft = x => x === S.feeds.radar && S.radarValid && !x.error ? `Scan ${SL.clock(S.radarValid)}` : x.error ? `${esc(x.error)}${x.ok ? `, last ${SL.ago(x.ok)}` : ''}` : x.ok ? SL.ago(x.ok) : 'Loading';
    if (!fp.hidden) fp.innerHTML = `<ul>${f.map(x => `<li class="${x.error ? 'bad' : ''}"><span><b>${esc(x.name)}</b><small>${esc(x.source)}</small></span><em>${ft(x)}</em></li>`).join('')}</ul><button class="btn" id="refresh">Refresh now</button>`;
  }
  const shut = f => { if (fp.hidden) return; fp.hidden = true; fb.setAttribute('aria-expanded', 'false'); if (f) fb.focus(); };
  fb.onclick = () => { if (!fp.hidden) return shut(); fp.hidden = false; fb.setAttribute('aria-expanded', 'true'); feeds(); };
  fp.addEventListener('click', e => { if (e.target.id === 'refresh') { e.target.textContent = 'Refreshing…'; jobs.forEach(j => run(j)); } });
  document.addEventListener('pointerdown', e => { if (!e.target.closest('#feeds')) shut(); }); $('feeds').addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); shut(true); } });
  on('feeds', feeds); setInterval(feeds, 20000);

  /* refresh schedule, paused while the tab is hidden */
  const jobs = [[SL.loadLocal, 1], [SL.loadAlerts, 1, 'alerts'], [SL.loadRadar, 1.5, 'radar'], [SL.loadZones, 5, 'zones'], [SL.loadReports, 5, 'reports'], [SL.loadWx, 10, 'forecast'], [SL.loadHrrr, 15, 'hrrr'], [SL.loadOutlook, 20, 'outlook'], [SL.loadTropical, 30, 'tropical']].map(([fn, m, key]) => ({ fn, key, ms: m * MIN, last: 0, fails: 0 }));
  /* A failed feed tries again after 10, 20, 40… seconds instead of waiting for its next turn. */
  const due = j => j.last + (j.fails ? Math.min(j.ms, 5000 * 2 ** j.fails) : j.ms);
  const run = j => { if (j.busy) return; j.busy = true; j.last = Date.now(); Promise.resolve(j.fn()).finally(() => { j.busy = false; const bad = j.key ? S.feeds[j.key]?.error : S.localError; j.fails = bad ? j.fails + 1 : 0; if (bad) j.last = Date.now(); }); };
  const pump = () => { if (!document.hidden) jobs.forEach(j => { if (Date.now() >= due(j)) run(j); }); };
  document.addEventListener('visibilitychange', pump); addEventListener('online', () => { jobs.forEach(j => j.last = 0); pump(); });

  S.place = store.get('place');
  SL.map.init(); SL.panel.reset(); SL.panel.setTab(S.place ? 'here' : 'nation'); SL.panel.header(); SL.panel.here(); SL.panel.nation(); SL.timeline.draw();
  if (S.place) SL.setSector(S.place.lon, S.place.lat);
  pump(); setInterval(pump, 5000);
})();
