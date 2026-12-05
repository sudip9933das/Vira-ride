/* ম্যাপ: Leaflet + Geoapify Day/Night Tiles + Custom Markers + India Post DIGIPIN */
(function () {
  'use strict';
  const V = window.V = window.V || {};
  const KEY = (window.VIRA_CONFIG || {}).GEOAPIFY_KEY || '';
  const LEAFLET = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet';
  const enc = encodeURIComponent;

  V.straightKm = (a, b) => {
    const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2), y = Math.sin((b.lng - a.lng) * r / 2);
    return 12742 * Math.asin(Math.min(1, Math.sqrt(x * x + Math.cos(a.lat * r) * Math.cos(b.lat * r) * y * y)));
  };

  async function getJSON(url) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 12000);
    try {
      const r = await fetch(url, { signal: ctl.signal });
      if (!r.ok) throw new Error(r.status === 429 ? 'map_busy' : r.status === 401 || r.status === 403 ? 'map_key' : 'map_net');
      return await r.json();
    } catch (e) {
      throw /^map_/.test(e.message) ? e : new Error('map_net');
    } finally { clearTimeout(t); }
  }
  const uniq = a => [...new Set(a.filter(Boolean))];
  function gaPlace(r) { return { name: r.address_line1 || r.formatted || 'ম্যাপে বাছা জায়গা', sub: r.address_line2 || '', lat: r.lat, lng: r.lon }; }
  function phPlace(f) {
    const p = f.properties || {}, name = p.name || uniq([p.housenumber, p.street]).join(' ') || p.locality || p.district || p.city || p.county || 'ম্যাপে বাছা জায়গা';
    return { name, sub: uniq([p.street, p.locality, p.district, p.city, p.county, p.state]).filter(x => x !== name).slice(0, 3).join(', '),
      lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] };
  }

  const DIGIPIN_GRID = [['F', 'C', '9', '8'], ['J', '3', '2', '7'], ['K', '4', '5', '6'], ['L', 'M', 'P', 'T']];
  V.decodeDigipin = (code) => {
    const s = String(code || '').toUpperCase().replace(/[\s-]/g, '');
    if (!/^[2-9CFJKLMPT]{10}$/.test(s)) return null;
    let minLat = 2.5, maxLat = 38.5, minLon = 63.5, maxLon = 99.5;
    for (let i = 0; i < 10; i++) {
      let r = -1, c = -1;
      for (let row = 0; row < 4; row++) { const idx = DIGIPIN_GRID[row].indexOf(s[i]); if (idx !== -1) { r = row; c = idx; break; } }
      if (r === -1) return null;
      const latDiv = (maxLat - minLat) / 4, lonDiv = (maxLon - minLon) / 4;
      const nMaxLat = maxLat - r * latDiv; minLat = nMaxLat - latDiv; maxLat = nMaxLat;
      const nMinLon = minLon + c * lonDiv; minLon = nMinLon; maxLon = nMinLon + lonDiv;
    }
    return { lat: Number(((minLat + maxLat) / 2).toFixed(6)), lng: Number(((minLon + maxLon) / 2).toFixed(6)), kind: 'digipin', code: `${s.slice(0, 3)}-${s.slice(3, 6)}-${s.slice(6)}` };
  };
  V.parseLocInput = (raw) => {
    const s = String(raw || '').trim();
    if (!s) return null;
    const cm = s.match(/(-?\d{1,2}\.\d{2,})\s*°?\s*[NSns]?\s*[,\s]\s*(-?\d{1,3}\.\d{2,})\s*°?\s*[EWew]?/);
    if (cm) { const lat = Number(cm[1]), lng = Number(cm[2]); if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng, kind: 'coords' }; }
    const dp = V.decodeDigipin(s);
    if (dp) return dp;
    const dm = s.toUpperCase().match(/\b([2-9CFJKLMPT]{3}[-\s]?[2-9CFJKLMPT]{3}[-\s]?[2-9CFJKLMPT]{4})\b/);
    return dm ? V.decodeDigipin(dm[1]) : null;
  };

  V.geo = {
    trial: !KEY,
    async search(q, area) {
      const { lat, lng, radius } = area;
      const parsed = V.parseLocInput(q);
      if (parsed) {
        const { lat: plat, lng: plng } = parsed;
        try {
          const p = await this.reverse(plat, plng);
          if (parsed.kind === 'digipin') p.sub = `DIGIPIN ${parsed.code}` + (p.sub ? ' · ' + p.sub : '');
          return [p];
        } catch (e) {
          return [{ name: parsed.kind === 'digipin' ? `DIGIPIN ${parsed.code}` : 'ম্যাপে বাছা জায়গা', sub: `${plat.toFixed(5)}, ${plng.toFixed(5)}`, lat: plat, lng: plng }];
        }
      }
      const dy = radius / 111, dx = radius / (111 * Math.cos(lat * Math.PI / 180));
      const bbox = `${(lng - dx).toFixed(4)},${(lat - dy).toFixed(4)},${(lng + dx).toFixed(4)},${(lat + dy).toFixed(4)}`;
      const viewbox = `${(lng - dx).toFixed(4)},${(lat + dy).toFixed(4)},${(lng + dx).toFixed(4)},${(lat - dy).toFixed(4)}`;
      const out = [];
      const addUniq = list => list.forEach(p => { if (p && typeof p.lat === 'number' && !out.some(x => V.straightKm(x, p) < 0.08)) out.push(p); });
      if (KEY) {
        try {
          const j = await getJSON(`https://api.geoapify.com/v1/geocode/autocomplete?text=${enc(q)}&filter=circle:${lng},${lat},${Math.round(radius * 1000)}&bias=proximity:${lng},${lat}&limit=8&format=json&apiKey=${enc(KEY)}`);
          addUniq((j.results || []).map(gaPlace));
        } catch (e) {}
      }
      if (out.length < 4) {
        const [nom, ph] = await Promise.all([
          getJSON(`https://nominatim.openstreetmap.org/search?format=json&q=${enc(q + ', West Bengal')}&viewbox=${viewbox}&bounded=1&limit=6&addressdetails=1`).catch(() => []),
          getJSON(`https://photon.komoot.io/api/?q=${enc(q)}&lat=${lat}&lon=${lng}&limit=6&bbox=${bbox}`).catch(() => ({ features: [] }))
        ]);
        if (Array.isArray(nom)) addUniq(nom.map(r => {
          const parts = String(r.display_name || '').split(',').map(s => s.trim());
          return { name: parts[0] || q, sub: parts.slice(1, 4).join(', '), lat: Number(r.lat), lng: Number(r.lon) };
        }));
        addUniq((ph.features || []).map(phPlace));
      }
      return out.slice(0, 10);
    },
    async reverse(lat, lng) {
      // 1. Prioritize Admin's custom Map Pins if pin is within 180 meters
      const custom = (V.S && V.S.settings && V.S.settings.places) || [];
      let best = null, bestD = 0.18;
      for (const cp of custom) {
        if (!cp || cp.lat == null || cp.lng == null) continue;
        const d = V.straightKm({ lat, lng }, { lat: Number(cp.lat), lng: Number(cp.lng) });
        if (d < bestD) { bestD = d; best = cp; }
      }
      if (best) {
        return { name: best.n, sub: `${lat.toFixed(5)}, ${lng.toFixed(5)}`, lat, lng };
      }

      // 2. Reverse geocode with strict 150m radius guard so faraway schools/POIs (like Belda Gangadhar Academy) don't hijack surrounding areas
      let p = null;
      if (KEY) {
        const j = await getJSON(`https://api.geoapify.com/v1/geocode/reverse?lat=${lat}&lon=${lng}&format=json&apiKey=${enc(KEY)}`);
        const r = j.results && j.results[0];
        if (r) {
          const dKm = r.distance != null ? (Number(r.distance) / 1000) : (r.lat != null && r.lon != null ? V.straightKm({ lat, lng }, { lat: Number(r.lat), lng: Number(r.lon) }) : 0);
          const isPoi = !!(r.name && !r.street) || ['amenity', 'building', 'poi'].includes(r.result_type);
          const areaName = r.suburb || r.village || r.town || r.city || r.county || r.state_district || 'বেলদা';
          if (dKm > 0.15 && (isPoi || (r.name && r.address_line1 === r.name))) {
            const safeName = r.street ? `${r.street}, ${areaName}` : areaName;
            const safeSub = uniq([r.suburb, r.town || r.city || r.village, r.state_district, r.state]).filter(x => x && x !== safeName).slice(0, 3).join(', ');
            p = { name: safeName, sub: safeSub || `${lat.toFixed(5)}, ${lng.toFixed(5)}` };
          } else {
            p = gaPlace(r);
          }
        }
      } else {
        const j = await getJSON(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}`);
        const f = j.features && j.features[0];
        if (f) {
          const props = f.properties || {}, coords = (f.geometry && f.geometry.coordinates) || [];
          const dKm = coords.length >= 2 ? V.straightKm({ lat, lng }, { lat: Number(coords[1]), lng: Number(coords[0]) }) : 0;
          if (dKm > 0.15 && props.name) {
            const areaName = props.street || props.locality || props.district || props.city || props.county || 'বেলদা';
            const safeSub = uniq([props.locality, props.district, props.city, props.county, props.state]).filter(x => x && x !== areaName).slice(0, 3).join(', ');
            p = { name: areaName, sub: safeSub || `${lat.toFixed(5)}, ${lng.toFixed(5)}` };
          } else {
            p = phPlace(f);
          }
        }
      }
      return { name: p ? p.name : 'ম্যাপে বাছা জায়গা', sub: p ? p.sub : `${lat.toFixed(5)}, ${lng.toFixed(5)}`, lat, lng };
    },
    async route(a, b) {
      let meters, secs, path;
      if (KEY) {
        const j = await getJSON(`https://api.geoapify.com/v1/routing?waypoints=${a.lat},${a.lng}|${b.lat},${b.lng}&mode=motorcycle&apiKey=${enc(KEY)}`);
        const f = j.features && j.features[0];
        if (!f) throw new Error('no_route');
        meters = f.properties.distance; secs = f.properties.time;
        const g = f.geometry, lines = g.type === 'LineString' ? [g.coordinates] : g.coordinates;
        path = [].concat(...lines).map(c => [c[1], c[0]]);
      } else {
        const j = await getJSON(`https://router.project-osrm.org/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=full&geometries=geojson`);
        const r = j.code === 'Ok' && j.routes && j.routes[0];
        if (!r) throw new Error('no_route');
        meters = r.distance; secs = r.duration; path = r.geometry.coordinates.map(c => [c[1], c[0]]);
      }
      if (!(meters >= 0)) throw new Error('no_route');
      return { km: Math.max(0.1, Math.round(meters / 100) / 10), mins: Math.max(1, Math.round(secs / 60)), path };
    }
  };

  /* ---------- ম্যাপ view (Day/Night Tiles + 3D Pins + Pulsing GPS + Top-View Bike) ---------- */
  let loading, map, tiles, tileTheme = '', line, casing, fitKey, onMove, latest;
  const marks = {};
  const isDarkMap = () => document.body.classList.contains('dark') && !document.body.classList.contains('light');
  function tileUrl(dark) {
    if (KEY) return `https://maps.geoapify.com/v1/tile/${dark ? 'dark-matter' : 'osm-liberty'}/{z}/{x}/{y}.png?apiKey=${enc(KEY)}`;
    return 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  }
  function syncTiles() {
    if (!map || !window.L) return;
    const mode = isDarkMap() ? 'dark' : 'light';
    if (tileTheme === mode && tiles) return;
    tileTheme = mode;
    if (tiles) tiles.remove();
    tiles = window.L.tileLayer(tileUrl(mode === 'dark'), { maxZoom: 19 }).addTo(map);
  }
  function load() {
    if (window.L) return Promise.resolve();
    return loading || (loading = new Promise((ok, no) => {
      let cssDone = false, jsDone = false;
      const done = () => { if (cssDone && jsDone) ok(); };
      const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = LEAFLET + '.min.css';
      css.onload = css.onerror = () => { cssDone = true; done(); };
      document.head.appendChild(css);
      const s = document.createElement('script'); s.src = LEAFLET + '.min.js';
      s.onload = () => { jsDone = true; done(); };
      s.onerror = () => { loading = null; s.remove(); css.remove(); no(new Error('map_net')); };
      document.head.appendChild(s);
    }));
  }
  const ICON = {
    pickup: ['<svg viewBox="0 0 36 44"><ellipse cx="18" cy="40" rx="8" ry="3" fill="rgba(0,0,0,.35)"/><path d="M18 2C10.3 2 4 8.3 4 16c0 9.5 14 23 14 23s14-13.5 14-23C32 8.3 25.7 2 18 2z" fill="#16A34A" stroke="#fff" stroke-width="2.5"/><circle cx="18" cy="16" r="5.5" fill="#fff"/></svg>', 34, 42, 17, 39],
    drop: ['<svg viewBox="0 0 36 44"><ellipse cx="18" cy="40" rx="8" ry="3" fill="rgba(0,0,0,.35)"/><path d="M18 2C10.3 2 4 8.3 4 16c0 9.5 14 23 14 23s14-13.5 14-23C32 8.3 25.7 2 18 2z" fill="#DC2626" stroke="#fff" stroke-width="2.5"/><rect x="13" y="11" width="10" height="10" rx="2" fill="#fff"/></svg>', 34, 42, 17, 39],
    me: ['<span class="me-pulse"></span><i></i>', 24, 24, 12, 12],
    rider: ['<svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="19" fill="#FFD400" stroke="#111214" stroke-width="2.5"/><path d="M14 27a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm16 0a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM14 23l4.5-6h6.5l4.5 6M18.5 17l3.5 6h3.5M23 13h3.5l2 4" fill="none" stroke="#111214" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>', 42, 42, 21, 21]
  };
  function icon(m) {
    const d = ICON[m.type] || ICON.pickup;
    return window.L.divIcon({ className: `mk mk-${m.type}${m.dim ? ' dim' : ''}`, html: d[0] + (m.label ? `<b>${String(m.label).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)}</b>` : ''), iconSize: [d[1], d[2]], iconAnchor: [d[3], d[4]] });
  }
  function ensure(center) {
    return load().then(() => {
      if (map) { syncTiles(); return; }
      const L = window.L;
      map = L.map('map', { zoomControl: false, attributionControl: false }).setView([center.lat, center.lng], 14);
      syncTiles();
      L.control.attribution({ position: 'topright', prefix: false }).addAttribution(
        (KEY ? 'Powered by <a href="https://www.geoapify.com/" target="_blank" rel="noopener">Geoapify</a> | © <a href="https://openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> ' : '') +
        '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>').addTo(map);
      map.on('moveend', () => { if (onMove) { const c = map.getCenter(); onMove({ lat: c.lat, lng: c.lng }); } });
    });
  }

  V.map = {
    async show(s) {
      latest = s;
      const box = document.getElementById('maperr');
      try { await ensure(s.center); } catch (e) { box.hidden = false; return; }
      if (latest !== s) return;
      box.hidden = true;
      syncTiles();
      const L = window.L;
      onMove = null;
      map.invalidateSize();
      const markers = (s.markers || []).filter(m => m.lat != null && m.lng != null);
      const want = new Set(markers.map(m => m.id));
      Object.keys(marks).forEach(id => { if (!want.has(id)) { marks[id].m.remove(); delete marks[id]; } });
      markers.forEach(m => {
        const sig = m.type + (m.label || '') + (m.dim ? 1 : 0), old = marks[m.id];
        if (old && old.sig === sig) { old.m.setLatLng([m.lat, m.lng]); return; }
        if (old) old.m.remove();
        marks[m.id] = { sig, m: L.marker([m.lat, m.lng], { icon: icon(m), interactive: false, keyboard: false }).addTo(map) };
      });
      if (line) { line.remove(); casing.remove(); line = casing = null; }
      if (s.path && s.path.length > 1) {
        const dark = isDarkMap();
        casing = L.polyline(s.path, { color: dark ? '#000000' : '#111214', weight: 9, opacity: .9 }).addTo(map);
        line = L.polyline(s.path, { color: '#FFD400', weight: 4.5, opacity: 1 }).addTo(map);
      }
      const fresh = s.fitKey !== fitKey;
      if (fresh) {
        fitKey = s.fitKey;
        const pts = (s.fit || []).filter(p => p[0] != null && p[1] != null);
        if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [36, 96], paddingBottomRight: [36, (s.bottom || 0) + 32], maxZoom: 16, animate: false });
        else {
          const p = pts[0] || [s.center.lat, s.center.lng];
          map.setView(p, s.zoom || 16, { animate: false });
          if (s.bottom) map.panBy([0, s.bottom / 2], { animate: false });
        }
      }
      onMove = s.onMove || null;
      if (fresh && onMove) onMove(V.map.center());
    },
    recenter(p, zoom) { if (map) map.setView([p.lat, p.lng], zoom || 17, { animate: false }); },
    center() { if (!map) return null; const c = map.getCenter(); return { lat: c.lat, lng: c.lng }; },
    refit() { fitKey = null; },
    syncTheme: syncTiles
  };

  V.locate = () => new Promise((ok, no) => {
    if (!navigator.geolocation) return no(new Error('gps'));
    navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
      () => no(new Error('gps')), { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 });
  });
})();
