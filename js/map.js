SL.map = (() => {
  const { S, esc, on, r } = SL;
  const CONUS = [[-125, 24.2], [-66.5, 49.6]];
  /* Basemap colours per theme. Alert and report colours come from the stylesheet, so the map and the lists always agree. */
  const BASE = {
    dark: { land: '#1b2724', wood: '#1f2e29', urban: '#25322f', minor: '#2c3a36', main: '#32423d', motor: '#41544e', county: '#5d726a', state: '#7c938a', country: '#a4b8af', village: '#a9bbb2', town: '#b9c9c1', city2: '#cfdcd5', city1: '#e8efe9', halo: 'rgba(10,17,15,.85)', casing: '#0a110f', mark: '#e8efe9', sel: '#f4f8f5', risk: ['get', 'fill'] },
    light: { land: '#f1f3ec', wood: '#e1eadb', urban: '#e6e9e1', minor: '#dce1d9', main: '#cfd6cd', motor: '#b9c4bb', county: '#8fa198', state: '#73877d', country: '#4d6057', village: '#52645b', town: '#475950', city2: '#30413a', city1: '#16211e', halo: 'rgba(250,252,248,.9)', casing: '#ffffff', mark: '#16211e', sel: '#16211e', risk: ['coalesce', ['get', 'stroke'], ['get', 'fill']] }
  };
  function palette() {
    const css = getComputedStyle(document.documentElement), v = Object.fromEntries(['water', 't1', 't2', 't3', 't4', 'hail', 'flood', 'other'].map(n => [n, css.getPropertyValue(`--${n}`).trim()]));
    return { ...BASE[document.documentElement.dataset.theme] || BASE.dark, ...v, tier: ['match', ['get', 'tier'], 4, v.t4, 3, v.t3, 2, v.t2, v.t1] };
  }
  const FC = f => ({ type: 'FeatureCollection', features: f });
  const src = 'omt', font = ['Noto Sans Regular'], bold = ['Noto Sans Bold'];
  const label = (id, cls, min, max, size, color, halo, extra = {}) => ({ id, type: 'symbol', source: src, 'source-layer': 'place', minzoom: min, maxzoom: max, filter: ['all', ['==', ['get', 'class'], cls], ...(extra.f || [])], layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': extra.bold ? bold : font, 'text-size': size, 'text-max-width': 8, 'text-padding': 6, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 20], ...(extra.l || {}) }, paint: { 'text-color': color, 'text-halo-color': halo, 'text-halo-width': 1.4 } });
  const road = (id, cls, min, w, c) => ({ id, type: 'line', source: src, 'source-layer': 'transportation', minzoom: min, filter: ['in', ['get', 'class'], ['literal', cls]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c, 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], min, .4, 14, w] } });
  const style = c => ({
    version: 8, transition: { duration: 0, delay: 0 }, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: { omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet', attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · <a href="https://openfreemap.org">OpenFreeMap</a> · radar <a href="https://mesonet.agron.iastate.edu">Iowa State</a>' } },
    layers: base(c)
  });
  const base = c => [
    { id: 'land', type: 'background', paint: { 'background-color': c.land } },
    { id: 'wood', type: 'fill', source: src, 'source-layer': 'landcover', filter: ['==', ['get', 'class'], 'wood'], paint: { 'fill-color': c.wood, 'fill-opacity': .7 } },
    { id: 'urban', type: 'fill', source: src, 'source-layer': 'landuse', filter: ['==', ['get', 'class'], 'residential'], paint: { 'fill-color': c.urban, 'fill-opacity': .7 } },
    { id: 'water', type: 'fill', source: src, 'source-layer': 'water', paint: { 'fill-color': c.water } },
    { id: 'river', type: 'line', source: src, 'source-layer': 'waterway', minzoom: 7, paint: { 'line-color': c.water, 'line-width': 1.2 } },
    road('minor', ['minor', 'service', 'tertiary'], 11, 3, c.minor), road('main', ['primary', 'secondary', 'trunk'], 7, 4, c.main), road('motor', ['motorway'], 5, 6, c.motor),
    { id: 'slot-radar', type: 'background', layout: { visibility: 'none' } },
    { id: 'county', type: 'line', source: src, 'source-layer': 'boundary', minzoom: 6, filter: ['==', ['get', 'admin_level'], 6], paint: { 'line-color': c.county, 'line-opacity': .4, 'line-width': .6 } },
    { id: 'state', type: 'line', source: src, 'source-layer': 'boundary', filter: ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]], paint: { 'line-color': c.state, 'line-opacity': .6, 'line-width': ['interpolate', ['linear'], ['zoom'], 3, .5, 8, 1.4] } },
    { id: 'country', type: 'line', source: src, 'source-layer': 'boundary', filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]], paint: { 'line-color': c.country, 'line-opacity': .7, 'line-width': ['interpolate', ['linear'], ['zoom'], 3, .8, 8, 2] } },
    { id: 'slot-over', type: 'background', layout: { visibility: 'none' } },
    label('l-village', 'village', 10, 24, 11, c.village, c.halo), label('l-town', 'town', 7.5, 24, 12, c.town, c.halo),
    label('l-city2', 'city', 5.4, 24, 12.5, c.city2, c.halo, { f: [['>', ['coalesce', ['get', 'rank'], 20], 5]] }),
    label('l-city1', 'city', 3.4, 24, ['interpolate', ['linear'], ['zoom'], 4, 11.5, 9, 16], c.city1, c.halo, { f: [['<=', ['coalesce', ['get', 'rank'], 20], 5]], bold: true })
  ];
  const overlays = c => [
    [{ id: 'outlook-fill', type: 'fill', source: 'outlook', paint: { 'fill-color': ['get', 'fill'], 'fill-opacity': .3 } }, 'slot-radar'],
    [{ id: 'outlook-line', type: 'line', source: 'outlook', paint: { 'line-color': c.risk, 'line-width': 1.6 } }, 'slot-over'],
    [{ id: 'alerts-fill', type: 'fill', source: 'alerts', paint: { 'fill-color': c.tier, 'fill-opacity': ['case', ['==', ['get', 'sea'], 1], .09, ['match', ['get', 'tier'], 4, .34, 3, .24, 2, .15, .1]] } }, 'slot-radar'],
    [{ id: 'alerts-case', type: 'line', source: 'alerts', filter: ['==', ['get', 'own'], 1], paint: { 'line-color': c.casing, 'line-width': 4.5, 'line-opacity': .75 } }, 'slot-over'],
    [{ id: 'alerts-line', type: 'line', source: 'alerts', layout: { 'line-join': 'round' }, paint: { 'line-color': c.tier, 'line-opacity': ['case', ['==', ['get', 'own'], 1], 1, ['==', ['get', 'sea'], 1], .22, .5], 'line-width': ['case', ['==', ['get', 'own'], 1], 2.2, .8] } }, 'slot-over'],
    [{ id: 'cone-fill', type: 'fill', source: 'cone', paint: { 'fill-color': c.mark, 'fill-opacity': .13 } }, 'slot-over'],
    [{ id: 'cone-line', type: 'line', source: 'cone', paint: { 'line-color': c.mark, 'line-opacity': .6, 'line-width': 1.2 } }, 'slot-over'],
    [{ id: 'track-line', type: 'line', source: 'track', paint: { 'line-color': c.mark, 'line-width': 2 } }, 'slot-over'],
    [{ id: 'tpoints', type: 'circle', source: 'tpoints', paint: { 'circle-radius': 5.5, 'circle-color': ['step', ['to-number', ['get', 'maxwind']], c.t1, 34, c.t2, 64, c.t3, 96, c.t4], 'circle-stroke-color': c.casing, 'circle-stroke-width': 2 } }, 'slot-over'],
    [{ id: 'sel-case', type: 'line', source: 'sel', paint: { 'line-color': c.casing, 'line-width': 6 } }, 'slot-over'],
    [{ id: 'sel-line', type: 'line', source: 'sel', paint: { 'line-color': c.sel, 'line-width': 2.6 } }, 'slot-over'],
    [{ id: 'reports', type: 'circle', source: 'reports', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 3.6, 8, 7], 'circle-color': ['match', ['get', 'g'], 'tornado', c.t4, 'hail', c.hail, 'wind', c.t2, 'flood', c.flood, c.other], 'circle-stroke-color': c.casing, 'circle-stroke-width': 1.6 } }, 'slot-over']
  ];
  let map, ready = false, placeMk, popup, shown = null, wanted = null, focus = null, zoneKey = '', dead = false;
  const used = new Map();
  const err = document.getElementById('maperr');

  function init() {
    try {
      map = new maplibregl.Map({ container: 'map', style: style(palette()), bounds: CONUS, fitBoundsOptions: { padding: 14 }, minZoom: 2, maxZoom: 13, attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false, renderWorldCopies: false, fadeDuration: 120 });
    } catch (e) { dead = true; err.hidden = false; err.textContent = 'The map needs WebGL, which is turned off in this browser. Alerts and forecasts still work.'; return; }
    map.touchZoomRotate.disableRotation(); map.keyboard.disableRotation();
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    if (S.place) map.jumpTo({ center: [S.place.lon, S.place.lat], zoom: 6.4 });
    map.on('load', () => {
      if (innerWidth < 1100) document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
      const geo = id => map.addSource(id, { type: 'geojson', data: FC([]), tolerance: .3 });
      ['outlook', 'alerts', 'cone', 'track', 'tpoints', 'reports', 'sel'].forEach(geo);
      overlays(palette()).forEach(([l, before]) => map.addLayer(l, before));
      ready = true; paintPlace(); paintAlerts(); paintReports(); paintOutlook(); paintTropical(); if (wanted) show(wanted);
      map.on('click', click);
      map.on('mousemove', e => { map.getCanvas().style.cursor = hits(e.point).length ? 'pointer' : ''; });
      map.on('moveend', () => { const c = map.getCenter(); if (map.getZoom() > 4) SL.setSector(c.lng, c.lat); });
      map.on('sourcedata', e => { if (wanted && e.sourceId === wanted.id) settle(); });
      map.on('idle', settle);
    });
    let tileFails = 0;
    map.on('error', e => { console.warn('map', e.sourceId || '', e.error?.message); if (/^[rh]-/.test(e.sourceId || '')) return retry(e.sourceId); if (e.sourceId === 'omt' || /openfreemap/.test(e.error?.message || '')) { if (++tileFails > 3) { err.hidden = false; err.textContent = 'The background map is not loading. Radar and alerts still work.'; } } });
    map.on('sourcedata', e => { if (e.sourceId === 'omt' && e.tile) { err.hidden = true; tileFails = 0; } });
    new ResizeObserver(() => map.resize()).observe(document.getElementById('map'));
  }

  function recolor() {
    if (!map) return; const c = palette();
    [...base(c), ...overlays(c).map(o => o[0])].forEach(l => { if (map.getLayer(l.id)) Object.entries(l.paint || {}).forEach(([k, v]) => map.setPaintProperty(l.id, k, v)); });
  }
  on('theme', recolor);

  const queryable = () => ['reports', 'tpoints', 'alerts-fill'].filter(l => map.getLayer(l));
  const hits = p => map.queryRenderedFeatures(p, { layers: queryable() });
  function click(e) {
    const f = hits(e.point), html = [], seen = new Set();
    f.forEach(x => {
      if (x.layer.id === 'reports') { const q = S.reports[x.properties.i]; if (q && !seen.has(`r${q.id}`) && seen.size < 6) { seen.add(`r${q.id}`); html.push(`<div class="pop-row"><strong>${esc(q.name)}${q.mag ? ` <b>${esc(q.mag)}</b>` : ''}</strong><span>${esc(q.city)}, ${esc(q.st)} · ${SL.when(q.t)}</span>${q.remark ? `<p>${esc(q.remark)}</p>` : ''}</div>`); } }
      if (x.layer.id === 'tpoints') { const p = x.properties; html.push(`<div class="pop-row"><strong>${esc(p.stormname)}</strong><span>${esc(p.datelbl || '')} · ${r(p.maxwind * 1.15078)} mph winds</span></div>`); }
      if (x.layer.id === 'alerts-fill' && !seen.has(x.properties.id) && seen.size < 6) { const a = S.alerts.find(a => a.id === x.properties.id); if (a) { seen.add(a.id); html.push(`<button class="pop-alert" data-alert="${esc(a.id)}"><i class="tick t${a.tier}"></i><span><strong>${esc(a.event)}</strong><span>${a.untilNotice ? 'Until further notice' : `Until ${SL.when(a.end)}`}</span></span></button>`); } }
    });
    popup?.remove();
    const { lng, lat } = e.lngLat;
    popup = new maplibregl.Popup({ maxWidth: '290px', offset: 8, focusAfterOpen: false }).setLngLat(e.lngLat).setHTML(`<div class="pop">${html.join('')}<button class="pop-here">Forecast for this spot</button></div>`).addTo(map);
    const el = popup.getElement();
    el.querySelectorAll('[data-alert]').forEach(b => b.onclick = () => { popup.remove(); SL.panel.openAlert(b.dataset.alert, false); });
    el.querySelector('.pop-here').onclick = async ev => {
      const b = ev.currentTarget; b.textContent = 'Finding this spot…'; b.disabled = true;
      try { SL.setPlace(await SL.nameAt(lat, lng), { fly: false }); popup.remove(); } catch (x) { b.disabled = false; b.textContent = x.status === 404 ? 'No NWS forecast here. Pick a spot in the US.' : 'That did not load. Try again.'; }
    };
  }

  /* Radar frames: load the next one invisibly, then swap, so playback never blinks to an empty map. */
  function ensure(f) {
    if (!ready || !f) return;
    if (!map.getSource(f.id)) {
      map.addSource(f.id, { type: 'raster', tiles: [f.url], tileSize: 256, maxzoom: f.kind === 'model' ? 8 : 9 });
      map.addLayer({ id: f.id, type: 'raster', source: f.id, paint: { 'raster-opacity': 0, 'raster-opacity-transition': { duration: 0 }, 'raster-fade-duration': 0, 'raster-resampling': 'linear' } }, 'slot-radar');
    }
    used.delete(f.id); used.set(f.id, 1);
    for (const id of used.keys()) { if (used.size <= 12) break; if (id === shown || id === wanted?.id) continue; if (map.getLayer(id)) map.removeLayer(id); if (map.getSource(id)) map.removeSource(id); used.delete(id); }
  }
  /* A radar tile that fails would look like clear sky: reload the frame twice, then say that part is missing. */
  const tries = new Map(), gaps = new Set(), pend = new Set();
  function retry(id) {
    const n = tries.get(id) || 0; if (pend.has(id)) return;
    if (n >= 2) { gaps.add(id); SL.emit('frame'); return; }
    pend.add(id); tries.set(id, n + 1);
    setTimeout(() => {
      pend.delete(id); if (!used.has(id)) return;
      if (map.getLayer(id)) map.removeLayer(id); if (map.getSource(id)) map.removeSource(id); used.delete(id); if (shown === id) shown = null;
      const f = S.frames.find(f => f.id === id); if (f && (f === wanted || f.id === wanted?.id)) show(f); SL.emit('frame');
    }, 700);
  }
  const status = f => !f || dead || !S.layers.radar ? 'ok' : shown !== f.id || pend.has(f.id) ? 'loading' : gaps.has(f.id) ? 'gaps' : 'ok';
  const loaded = f => !f || !ready || !S.layers.radar || (!!map.getSource(f.id) && map.isSourceLoaded(f.id));
  function settle() {
    if (!ready || !wanted || !map.getSource(wanted.id) || !map.isSourceLoaded(wanted.id)) return;
    const op = S.layers.radar ? .82 : 0;
    if (shown && shown !== wanted.id && map.getLayer(shown)) map.setPaintProperty(shown, 'raster-opacity', 0);
    if (map.getPaintProperty(wanted.id, 'raster-opacity') !== op) map.setPaintProperty(wanted.id, 'raster-opacity', op);
    if (shown !== wanted.id) { shown = wanted.id; SL.emit('frame'); }
  }
  function show(f) { if (dead) return; wanted = f; if (!f || !S.layers.radar) return; ensure(f); settle(); }
  const preload = fs => { if (S.layers.radar && ready) fs.forEach(ensure); };

  function paintPlace() {
    if (!map || !S.place) return;
    if (!placeMk) { const el = document.createElement('div'); el.className = 'pin'; placeMk = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([S.place.lon, S.place.lat]).addTo(map); }
    placeMk.setLngLat([S.place.lon, S.place.lat]);
  }
  function paintAlerts() {
    if (!ready || !S.alerts) return;
    const list = S.layers.alerts ? S.alerts.filter(a => !focus || a.event === focus) : [];
    const key = (focus || '') + list.map(a => a.id).join() + (S.zones ? S.zones.size : 0); if (key === zoneKey) return; zoneKey = key;
    map.getSource('alerts').setData(FC([...list].reverse().flatMap(a => SL.alertShapes(a).map(g => ({ type: 'Feature', geometry: g, properties: { id: a.id, tier: a.tier, own: a.geometry || focus ? 1 : 0, sea: a.marine ? 1 : 0 } })))));
  }
  const group = c => 'TCW'.includes(c) ? 'tornado' : c === 'H' ? 'hail' : 'GDMNOA'.includes(c) ? 'wind' : 'FE'.includes(c) ? 'flood' : 'other';
  function paintReports() { if (ready) map.getSource('reports').setData(FC(S.layers.reports && S.reports ? [...S.reports].reverse().map(x => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [x.lon, x.lat] }, properties: { i: x.id, g: group(x.code) } })) : [])); }
  function paintOutlook() { if (ready) map.getSource('outlook').setData(S.layers.outlook && S.outlook[S.layers.outlook] ? S.outlook[S.layers.outlook] : FC([])); }
  function paintTropical() { if (!ready || !S.tropical) return; map.getSource('cone').setData(S.tropical.cone); map.getSource('track').setData(S.tropical.track); map.getSource('tpoints').setData(S.tropical.points); }
  on('alerts', paintAlerts); on('reports', paintReports); on('outlook', paintOutlook); on('tropical', paintTropical);
  on('layers', () => { paintAlerts(); paintReports(); paintOutlook(); if (!ready) return; if (S.layers.radar) show(wanted); else if (shown && map.getLayer(shown)) map.setPaintProperty(shown, 'raster-opacity', 0); });

  const move = o => ({ duration: SL.reduced.matches ? 0 : 900, essential: true, ...o });
  function flyTo(lon, lat, zoom) { map?.easeTo(move({ center: [lon, lat], zoom })); }
  function fit(geoms) {
    const b = new maplibregl.LngLatBounds(); let n = 0;
    const walk = c => typeof c[0] === 'number' ? (b.extend(c.slice(0, 2)), n++) : c.forEach(walk);
    geoms.forEach(g => g.coordinates && walk(g.coordinates)); if (n && map) map.fitBounds(b, move({ padding: 70, maxZoom: 8.5 }));
  }
  function select(a) { if (ready) map.getSource('sel').setData(FC(a ? SL.alertShapes(a).map(g => ({ type: 'Feature', geometry: g, properties: {} })) : [])); }
  return { init, show, status, preload, loaded, flyTo, fit, select, paintPlace, home: () => map?.fitBounds(CONUS, move({ padding: 14 })), focusEvent: e => { focus = e; paintAlerts(); }, raw: () => map, group };
})();
