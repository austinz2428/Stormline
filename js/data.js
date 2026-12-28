/* Feeds, parsing and shared helpers. Every value shown in the app originates here. */
window.SL = (() => {
  const NWS = 'https://api.weather.gov';
  const IEM = 'https://mesonet.agron.iastate.edu';
  const GIS = 'https://mapservices.weather.noaa.gov';
  const MIN = 6e4, HOUR = 36e5;

  const S = {
    place: null, t: null, alerts: null, zones: null, reports: null, tropical: null,
    outlook: {}, probs: null, frames: [], wx: null, wxError: null, localAlerts: null, localError: null,
    layers: { radar: true, alerts: true, reports: false, outlook: 0 }, feeds: {}
  };

  /* helpers */
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const listeners = {};
  const on = (n, f) => (listeners[n] ||= []).push(f);
  const emit = (n, d) => (listeners[n] || []).forEach(f => f(d));
  const val = q => (q && q.value != null ? q.value : null);
  const c2f = c => c == null ? null : c * 9 / 5 + 32;
  const k2m = k => k == null ? null : k * 0.621371;
  const r = n => n == null ? null : Math.round(n);
  const tz = () => S.place?.tz;
  const fmt = (t, o) => new Intl.DateTimeFormat('en-US', { timeZone: tz(), ...o }).format(t);
  const clock = t => fmt(t, { hour: 'numeric', minute: '2-digit' });
  const hourLabel = t => fmt(t, { hour: 'numeric' });
  const dayKey = t => fmt(t, { year: 'numeric', month: 'numeric', day: 'numeric' });
  const when = t => dayKey(t) === dayKey(Date.now()) ? clock(t) : `${fmt(t, { weekday: 'short' })} ${clock(t)}`;
  const ago = t => { const m = Math.max(0, Math.round((Date.now() - t) / MIN)); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} hr ago` : `${Math.round(m / 1440)} d ago`; };
  const compass = d => d == null ? '' : ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][Math.round(d / 22.5) % 16];

  async function get(url, { tries = 2, timeout = 30000 } = {}) {
    for (let i = 0; ; i++) {
      const ac = new AbortController(), k = setTimeout(() => ac.abort(), timeout);
      try {
        const res = await fetch(url, { signal: ac.signal });
        if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
        const j = await res.json();
        if (j && j.error) throw new Error(j.error.message || 'Service error');
        return j;
      } catch (e) {
        if (i + 1 >= tries || e.status === 404) throw e;
        await new Promise(f => setTimeout(f, 900 * (i + 1)));
      } finally { clearTimeout(k); }
    }
  }
  /* Runs one feed, records its health, and keeps the previous data when a refresh fails. */
  async function feed(key, name, source, fn) {
    const f = S.feeds[key] ||= { name, source };
    f.name = name; f.source = source;
    try { const out = await fn(); f.ok = Date.now(); f.error = null; return out; }
    catch (e) { f.error = e.name === 'AbortError' ? 'Timed out' : (e.message === 'Failed to fetch' ? 'No connection' : e.message); console.warn(key, e); }
    finally { emit('feeds'); }
  }

  /* alerts */
  const MARINE = /small craft|gale|marine|hazardous seas|brisk wind|low water|heavy freezing spray|hurricane force wind|^storm (warning|watch)$|rough bar/i;
  function tier(p) {
    const e = p.event || '', q = p.parameters || {};
    if (/^(tornado|tsunami|extreme wind|hurricane|storm surge) warning$/i.test(e) || /emergency/i.test(e) ||
      /CATASTROPHIC/.test(q.flashFloodDamageThreat) || /DESTRUCTIVE/.test(q.thunderstormDamageThreat)) return 4;
    return /warning$/i.test(e) ? 3 : /watch$/i.test(e) ? 2 : 1;
  }
  const TIERS = { 4: 'Extreme', 3: 'Warning', 2: 'Watch', 1: 'Advisory' };
  const RANK = [/tornado/i, /extreme wind|hurricane|typhoon/i, /severe thunder/i, /flash flood/i, /tropical|surge|tsunami/i, /blizzard|ice storm|snow squall/i, /winter|snow|freez|ice/i, /high wind|dust/i, /flood/i, /red flag|fire|heat|cold/i, /wind/i];
  const rank = e => { const i = RANK.findIndex(x => x.test(e)); return (MARINE.test(e) ? 50 : 0) + (i < 0 ? 20 : i); };
  const ends = p => Date.parse(p.ends || p.expires);
  function normAlert(f) {
    const p = f.properties;
    return { id: p.id, event: p.event, tier: tier(p), marine: MARINE.test(p.event), rank: rank(p.event), area: p.areaDesc || '', start: Date.parse(p.onset || p.effective || p.sent), sent: Date.parse(p.sent), end: ends(p), untilNotice: !p.ends && /until further notice/i.test(p.parameters?.NWSheadline?.[0] || ''), headline: p.parameters?.NWSheadline?.[0] || p.headline || '', description: p.description || '', instruction: p.instruction || '', sender: p.senderName || '', params: p.parameters || {}, geometry: f.geometry };
  }
  const byUrgency = (a, b) => b.tier - a.tier || a.rank - b.rank || b.sent - a.sent;
  const live = a => !(Date.parse && a.end && a.end < Date.now() && !a.untilNotice);
  const parseAlerts = j => j.features.filter(f => f.properties.messageType !== 'Cancel' && Date.parse(f.properties.expires) > Date.now()).map(normAlert).filter(live).sort(byUrgency);

  const loadAlerts = () => feed('alerts', 'Warnings and watches', 'National Weather Service', async () => {
    S.alerts = parseAlerts(await get(`${NWS}/alerts/active?status=actual`)); emit('alerts');
  });
  /* Zone-based alerts carry no shape of their own; NOAA's map service has the exact zone boundaries, keyed by the same id. */
  const loadZones = () => feed('zones', 'Alert boundaries', 'NOAA map service', async () => {
    const j = await get(`${GIS}/eventdriven/rest/services/WWA/watch_warn_adv/MapServer/1/query?where=objectid%3E0&outFields=cap_id&outSR=4326&f=geojson&maxAllowableOffset=0.02&geometryPrecision=3`, { timeout: 60000 });
    const m = new Map();
    for (const f of j.features) { const id = f.properties.cap_id; if (!f.geometry || !id) continue; m.has(id) ? m.get(id).push(f.geometry) : m.set(id, [f.geometry]); }
    S.zones = m; emit('alerts');
  });
  const alertShapes = a => a.geometry ? [a.geometry] : S.zones?.get(a.id) || [];

  /* storm reports */
  const RT = { T: ['Tornado', 0], C: ['Funnel cloud', 1], W: ['Waterspout', 1], H: ['Hail', 2], G: ['Thunderstorm gust', 3], D: ['Thunderstorm wind damage', 3], M: ['Marine thunderstorm wind', 6], F: ['Flash flood', 4], E: ['Flood', 5], R: ['Heavy rain', 7], N: ['Wind gust', 6], O: ['Wind damage', 5], S: ['Snow', 8], L: ['Lightning', 5], 5: ['Ice damage', 5], s: ['Sleet', 8] };
  const loadReports = () => feed('reports', 'Storm reports', 'NWS via Iowa State', async () => {
    const j = await get(`${IEM}/geojson/lsr.php?hours=24`), seen = new Set();
    S.reports = j.features.map(f => {
      const p = f.properties, [name, order] = RT[p.type] || [p.typetext.charAt(0) + p.typetext.slice(1).toLowerCase(), 7];
      const u = (p.unit || '').toLowerCase(), m = p.magf;
      const mag = m == null || m === 0 ? '' : u.startsWith('inch') ? `${+m}″` : u === 'mph' ? `${r(m)} mph` : u ? `${+m} ${u}` : '';
      return { name, order, code: p.type, mag, m: m || 0, city: p.city, st: p.st || p.state, t: Date.parse(p.valid), remark: p.remark || '', source: p.source || '', lon: +p.lon, lat: +p.lat };
    }).filter(x => { const k = [x.code, x.lon, x.lat, x.t, x.m].join(); return seen.has(k) ? false : seen.add(k); })
      .sort((a, b) => a.order - b.order || b.m - a.m || b.t - a.t);
    S.reports.forEach((x, i) => x.id = i); emit('reports');
  });

  /* severe storm outlook */
  const RISK = { TSTM: [1, 'Thunderstorms possible'], MRGL: [2, 'Marginal risk'], SLGT: [3, 'Slight risk'], ENH: [4, 'Enhanced risk'], MDT: [5, 'Moderate risk'], HIGH: [6, 'High risk'] };
  const inRing = (x, y, ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [d, e] = ring[j]; if ((b > y) !== (e > y) && x < (d - a) * (y - b) / (e - b) + a) c = !c; } return c; };
  const inPoly = (x, y, rings) => inRing(x, y, rings[0]) && !rings.slice(1).some(h => inRing(x, y, h));
  const inside = (x, y, g) => !g ? false : g.type === 'Polygon' ? inPoly(x, y, g.coordinates) : g.type === 'MultiPolygon' ? g.coordinates.some(p => inPoly(x, y, p)) : g.type === 'GeometryCollection' ? g.geometries.some(q => inside(x, y, q)) : false;
  const loadOutlook = () => feed('outlook', 'Severe storm outlook', 'Storm Prediction Center', async () => {
    const u = n => `https://www.spc.noaa.gov/products/outlook/${n}.nolyr.geojson`;
    const [a, b, c, torn, hail, wind] = await Promise.all(['day1otlk_cat', 'day2otlk_cat', 'day3otlk_cat', 'day1otlk_torn', 'day1otlk_hail', 'day1otlk_wind'].map(n => get(u(n))));
    S.outlook = { 1: a, 2: b, 3: c }; S.probs = { Tornado: torn, Hail: hail, 'Damaging wind': wind }; emit('outlook');
  });
  const conus = p => p && p.lon > -126 && p.lon < -66 && p.lat > 24 && p.lat < 50;
  function riskAt(day, p) {
    const j = S.outlook[day]; if (!j) return null;
    let best = [0, 'No thunderstorms expected'];
    for (const f of j.features) { const k = RISK[f.properties.LABEL]; if (k && k[0] > best[0] && inside(p.lon, p.lat, f.geometry)) best = k; }
    return { level: best[0], label: best[1], issued: Date.parse(j.features[0]?.properties.ISSUE_ISO), from: Date.parse(j.features[0]?.properties.VALID_ISO), to: Date.parse(j.features[0]?.properties.EXPIRE_ISO) };
  }
  function probAt(p) {
    return Object.entries(S.probs || {}).map(([k, j]) => {
      let v = 0; for (const f of j.features) { const n = parseFloat(f.properties.LABEL); if (n > v && n < 1 && inside(p.lon, p.lat, f.geometry)) v = n; }
      return [k, Math.round(v * 100)];
    });
  }

  /* tropical cyclones */
  const loadTropical = () => feed('tropical', 'Tropical cyclones', 'National Hurricane Center', async () => {
    const base = `${GIS}/tropical/rest/services/tropical/NHC_tropical_weather_summary/MapServer/`;
    const q = n => get(`${base}${n}/query?where=objectid%3E0&outFields=*&outSR=4326&f=geojson`);
    const [points, track, cone, ww] = await Promise.all([5, 6, 7, 8].map(q));
    const storms = new Map();
    for (const f of points.features) { const p = f.properties, k = `${p.basin}${p.stormnum}`; const s = storms.get(k); if (!s || +p.tau < +s.tau) storms.set(k, { ...p, lonlat: f.geometry.coordinates }); }
    S.tropical = { points, track, cone, ww, storms: [...storms.values()] }; emit('tropical');
  });

  /* radar: observed NEXRAD composite frames, then HRRR simulated reflectivity */
  const tile = l => `${IEM}/cache/tile.py/1.0.0/${l}/{z}/{x}/{y}.png`;
  const stamp = t => new Date(t).toISOString().replace(/[-:T]/g, '').slice(0, 12);
  let hrrr = [], sector = 'USCOMP';
  const loadRadar = () => feed('radar', 'Radar', 'NOAA NEXRAD via Iowa State', async () => {
    const j = await get(`${IEM}/data/gis/images/4326/${sector}/n0q_0.json?_=${Math.floor(Date.now() / MIN)}`, { tries: 4, timeout: 5000 });
    S.radarValid = Date.parse(j.meta.valid); buildFrames();
  });
  const loadHrrr = () => feed('hrrr', 'Forecast radar', 'NOAA HRRR via Iowa State', async () => {
    const js = [], one = async h => { js[h] = await get(`${IEM}/data/gis/images/4326/hrrr/refd_${String(h * 60).padStart(4, '0')}.json?_=${Math.floor(Date.now() / (5 * MIN))}`, { tries: 4, timeout: 5000 }); };
    /* three at a time, so radar tiles are not stuck in the queue behind them */
    let next = 0; await Promise.all([0, 1, 2].map(async () => { while (next < 19) await one(next++); }));
    const out = [];
    js.forEach((x, h) => {
      const init = Date.parse(x.model_init_utc); out.push({ init, m: h * 60 });
      if (js[h + 1] && Date.parse(js[h + 1].model_init_utc) === init) out.push({ init, m: h * 60 + 30 });
    });
    hrrr = out; buildFrames();
  });
  function buildFrames() {
    const last = S.radarValid || Math.floor((Date.now() - 5 * MIN) / (5 * MIN)) * 5 * MIN, fr = [];
    if (S.radarValid) for (let i = 24; i >= 0; i--) { const t = last - i * 5 * MIN; fr.push({ t, id: `r-${sector}-${t}`, url: tile(`ridge::${sector}-N0Q-${stamp(t)}`), kind: 'radar' }); }
    if (sector === 'USCOMP') {
      const byTime = new Map();
      for (const f of hrrr) { const t = f.init + f.m * MIN; if (t > last + 10 * MIN) { const p = byTime.get(t); if (!p || p.init < f.init) byTime.set(t, f); } }
      [...byTime].sort((a, b) => a[0] - b[0]).forEach(([t, f]) => fr.push({ t, id: `h-${f.init}-${f.m}`, url: tile(`hrrr::REFD-F${String(f.m).padStart(4, '0')}-0`) + `?run=${f.init / 1000}`, kind: 'model', init: f.init }));
    }
    S.frames = fr; emit('frames');
  }
  function setSector(lon, lat) {
    const n = lat > 50 && lon < -128 ? 'AKCOMP' : lat < 26 && lon < -150 ? 'HICOMP' : lat < 20.5 && lon > -70 && lon < -62 ? 'PRCOMP' : 'USCOMP';
    if (n !== sector) { sector = n; S.radarValid = null; loadRadar(); }
  }
  const nowT = () => S.radarValid || Date.now();

  /* place forecast */
  const DUR = /P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/;
  function series(prop) {
    const out = (prop?.values || []).map(v => { const [a, d] = v.validTime.split('/'), m = DUR.exec(d) || []; const t = Date.parse(a); return [t, t + ((+m[1] || 0) * 24 + (+m[2] || 0)) * HOUR + (+m[3] || 0) * MIN, v.value]; });
    return t => { const x = out.find(s => t >= s[0] && t < s[1]); return x ? x[2] : null; };
  }
  function iconOf(url = '', text = '') {
    const s = `${url.replace(/^.*icons\/[a-z]+\/(day|night)\//, '').replace(/\?.*/, '')} ${text}`.toLowerCase();
    if (/tornado|hurricane|tropical/.test(s)) return 'storm';
    if (/tsra|thunder/.test(s)) return 'storm';
    if (/sleet|fzra|freezing (rain|drizzle)|ice|wintry/.test(s)) return 'sleet';
    if (/snow|blizzard|flurr/.test(s)) return 'snow';
    if (/rain|shower|drizzle/.test(s)) return 'rain';
    if (/fog|haze|smoke|dust|mist/.test(s)) return 'fog';
    if (/ovc|overcast|bkn|mostly cloudy|^cloudy/.test(s)) return 'cloud';
    if (/sct|few|partly/.test(s)) return 'partly';
    if (/cloudy/.test(s)) return 'cloud';
    return 'clear';
  }
  const WMO = c => c <= 1 ? ['clear', c ? 'Mostly clear' : 'Clear'] : c === 2 ? ['partly', 'Partly cloudy'] : c === 3 ? ['cloud', 'Overcast'] : c < 50 ? ['fog', 'Fog'] : c < 56 ? ['rain', 'Drizzle'] : c < 58 ? ['sleet', 'Freezing drizzle'] : c < 66 ? ['rain', 'Rain'] : c < 68 ? ['sleet', 'Freezing rain'] : c < 78 ? ['snow', 'Snow'] : c < 83 ? ['rain', 'Showers'] : c < 87 ? ['snow', 'Snow showers'] : ['storm', 'Thunderstorms'];
  const sentence = s => (s || '').charAt(0).toUpperCase() + (s || '').slice(1).toLowerCase();
  const DIRS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  function obsOf(f) {
    const p = f.properties, T = val(p.temperature); if (T == null) return null;
    const td = val(p.dewpoint), wind = k2m(val(p.windSpeed));
    const rh = val(p.relativeHumidity) ?? (td == null ? null : 100 * Math.exp(17.625 * td / (243.04 + td)) / Math.exp(17.625 * T / (243.04 + T)));
    const cov = (p.cloudLayers || []).reduce((m, l) => Math.max(m, { FEW: 20, SCT: 40, BKN: 75, OVC: 100, VV: 100 }[l.amount] || 0), 0);
    return { t: Date.parse(p.timestamp), temp: c2f(T), feels: c2f(val(p.windChill) ?? val(p.heatIndex) ?? T), dew: c2f(td), rh, wind, dir: val(p.windDirection), gust: k2m(val(p.windGust)), pres: (val(p.seaLevelPressure) ?? val(p.barometricPressure)), vis: val(p.visibility), text: p.textDescription || '', icon: iconOf(p.icon || '', p.textDescription || ''), cloud: cov };
  }

  let wxTicket = 0;
  async function loadWx() {
    const place = S.place, my = ++wxTicket; if (!place) return;
    const om = `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&hourly=temperature_2m,apparent_temperature,precipitation_probability,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cape&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset&temperature_unit=fahrenheit&wind_speed_unit=mph&timeformat=unixtime&timezone=auto&past_days=1&forecast_days=8`;
    const wx = { hours: [], days: [], obs: [], station: null, source: null };
    const model = feed('model', 'Storm energy and backup forecast', 'Open-Meteo', () => get(om));
    const nws = feed('forecast', 'Forecast', 'National Weather Service', async () => {
      const pt = (await get(`${NWS}/points/${place.lat.toFixed(4)},${place.lon.toFixed(4)}`)).properties;
      if (my !== wxTicket) return null;
      place.tz = pt.timeZone || place.tz; wx.sun = pt.astronomicalData; wx.office = pt.cwa;
      const stations = feed('obs', 'Current conditions', 'NWS observing stations', async () => {
        const list = (await get(pt.observationStations)).features.slice(0, 5);
        for (const s of list) {
          const id = s.properties.stationIdentifier;
          const o = (await get(`${NWS}/stations/${id}/observations?limit=24`).catch(() => ({ features: [] }))).features.map(obsOf).filter(Boolean).sort((a, b) => a.t - b.t);
          if (o.length && Date.now() - o[o.length - 1].t < 2 * HOUR) { wx.obs = o; wx.station = { id, name: s.properties.name.replace(/^.*?, (?=.*(airport|field|base))/i, ''), mi: val(s.properties.distance) / 1609.34 }; f_name(wx.station.name); return; }
        }
        throw new Error('No station has reported in the last 2 hours');
      });
      const [hourly, grid, daily] = await Promise.all([get(pt.forecastHourly, { tries: 3 }), get(pt.forecastGridData, { tries: 3 }).catch(() => null), get(pt.forecast, { tries: 3 })]);
      await stations;
      const g = grid?.properties || {}, gust = series(g.windGust), sky = series(g.skyCover), app = series(g.apparentTemperature), thunder = series(g.probabilityOfThunder);
      wx.hours = hourly.properties.periods.map(p => { const t = Date.parse(p.startTime); return { t, temp: p.temperature, feels: c2f(app(t)) ?? p.temperature, pop: val(p.probabilityOfPrecipitation) ?? 0, wind: parseFloat(p.windSpeed) || 0, dir: Math.max(0, DIRS.indexOf(p.windDirection)) * 22.5, gust: k2m(gust(t)), cloud: sky(t), thunder: thunder(t), text: sentence(p.shortForecast), icon: iconOf(p.icon, p.shortForecast) }; });
      const ps = daily.properties.periods, days = [];
      ps.forEach(p => {
        const last = days[days.length - 1];
        const part = { name: p.name, text: p.detailedForecast, pop: val(p.probabilityOfPrecipitation) ?? 0 };
        if (p.isDaytime) days.push({ t: Date.parse(p.startTime), name: p.name, hi: p.temperature, lo: null, icon: iconOf(p.icon, p.shortForecast), short: p.shortForecast, parts: [part], pop: part.pop });
        else if (last && last.lo == null) { last.lo = p.temperature; last.parts.push(part); last.pop = Math.max(last.pop, part.pop); }
        else days.push({ t: Date.parse(p.startTime), name: p.name, hi: null, lo: p.temperature, icon: iconOf(p.icon, p.shortForecast), short: p.shortForecast, parts: [part], pop: part.pop, night: true });
      });
      wx.days = days; wx.source = 'nws'; wx.updated = Date.parse(hourly.properties.updateTime);
      return true;
    });
    const [m, ok] = await Promise.all([model, nws]);
    if (my !== wxTicket) return;
    if (m) {
      if (!place.tz) place.tz = m.timezone;
      const h = m.hourly; wx.cape = h.time.map((t, i) => [t * 1000, h.cape[i]]);
      if (!ok || !wx.hours.length) {
        wx.source = 'model';
        wx.hours = h.time.map((t, i) => { const [icon, text] = WMO(h.weather_code[i]); return { t: t * 1000, temp: h.temperature_2m[i], feels: h.apparent_temperature[i], pop: h.precipitation_probability[i] ?? 0, wind: h.wind_speed_10m[i], dir: h.wind_direction_10m[i], gust: h.wind_gusts_10m[i], cloud: h.cloud_cover[i], text, icon }; });
        const d = m.daily; wx.days = d.time.map((t, i) => { const [icon, text] = WMO(d.weather_code[i]); return { t: t * 1000, name: null, hi: d.temperature_2m_max[i], lo: d.temperature_2m_min[i], pop: d.precipitation_probability_max[i] ?? 0, icon, short: text, parts: [] }; }).slice(1);
        const today = dayKey(Date.now()), k = d.time.findIndex(t => dayKey(t * 1000 + 12 * HOUR) === today);
        if (!wx.sun && k >= 0) wx.sun = { sunrise: d.sunrise[k] * 1000, sunset: d.sunset[k] * 1000 };
      }
    }
    if (wx.hours.length) { S.wx = wx; S.wxError = null; } else S.wxError = 'The forecast did not load. Check your connection, then try again.';
    emit('wx');
  }
  const f_name = n => { if (S.feeds.obs) S.feeds.obs.source = n; };
  let locTicket = 0;
  async function loadLocal() {
    const p = S.place, my = ++locTicket; if (!p) return;
    try { const j = await get(`${NWS}/alerts/active?point=${p.lat.toFixed(4)},${p.lon.toFixed(4)}`); if (my !== locTicket) return; S.localAlerts = parseAlerts(j); S.localError = null; }
    catch (e) { if (my !== locTicket) return; S.localError = true; }
    emit('local');
  }

  /* Conditions at a moment on the timeline: an observation near or before now, the hourly forecast after it. */
  function at(t) {
    const w = S.wx; if (!w) return null;
    const obs = w.obs, last = obs[obs.length - 1];
    if (last && t <= Math.max(nowT(), last.t) + 5 * MIN) {
      const o = obs.reduce((a, b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a);
      if (Math.abs(o.t - t) < 2 * HOUR) { const h = t >= nowT() - MIN && w.hours.find(h => t < h.t + HOUR); const sky = !o.text && w.hours.find(h => t < h.t + HOUR); return { ...o, ...(sky ? { icon: sky.icon, cloud: sky.cloud } : {}), observed: true, chance: h ? h.pop : null }; }
    }
    const h = w.hours.find(h => t >= h.t && t < h.t + HOUR) || (t < w.hours[0]?.t ? w.hours[0] : null);
    return h ? { ...h, observed: false } : null;
  }

  async function search(q, signal) {
    const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=30&language=en`, { signal });
    if (!res.ok) throw new Error('Search failed');
    const OK = ['US', 'PR', 'GU', 'VI', 'AS', 'MP'];
    return ((await res.json()).results || []).filter(x => OK.includes(x.country_code)).slice(0, 7).map(x => ({ name: x.name, region: x.admin1 || x.country, county: x.admin2, lat: x.latitude, lon: x.longitude, tz: x.timezone }));
  }
  /* "Tulsa, OK" → search "Tulsa", then prefer the matching state */
  const nameAt = async (lat, lon) => { const p = (await get(`${NWS}/points/${lat.toFixed(4)},${lon.toFixed(4)}`)).properties, c = p.relativeLocation.properties; return { name: c.city, region: c.state, lat, lon, tz: p.timeZone }; };

  /* Solar altitude in degrees, used to light the sky */
  function sunAlt(t, lat, lon) {
    const d = t / 864e5 + 2440587.5 - 2451545, R = Math.PI / 180, g = (357.529 + 0.98560028 * d) * R, L = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R, e = 23.439 * R;
    const dec = Math.asin(Math.sin(e) * Math.sin(L)), ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), H = (280.46061837 + 360.98564736629 * d + lon) * R - ra;
    return Math.asin(Math.sin(lat * R) * Math.sin(dec) + Math.cos(lat * R) * Math.cos(dec) * Math.cos(H)) / R;
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  return { S, esc, on, emit, r, fmt, clock, hourLabel, dayKey, when, ago, compass, MIN, HOUR, TIERS, loadAlerts, loadZones, loadReports, loadOutlook, loadTropical, loadRadar, loadHrrr, loadWx, loadLocal, setSector, nowT, at, search, nameAt, riskAt, probAt, conus, alertShapes, inside, sunAlt, reduced, stormName: s => `${/hurricane|major|HU|MH/i.test(s.stormtype) ? 'Hurricane' : /TS|tropical storm/i.test(s.stormtype) ? 'Tropical Storm' : /TD|depression/i.test(s.stormtype) ? 'Tropical Depression' : 'Cyclone'} ${String(s.stormname || '').replace(/^(hurricane|tropical storm|tropical depression|post-tropical cyclone|potential tropical cyclone)\s+/i, '')}` };
})();
