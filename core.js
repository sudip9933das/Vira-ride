/* VIRA Ride : মূল অংশ (state, render, router, alerts, live refresh) */
(function () {
  'use strict';
  const V = window.V, api = window.viraApi, ls = window.viraLS, DEMO = api.mode === 'demo';
  const $ = (s, el) => (el || document).querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
  const when = d => d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
  const kmText = k => k < 1 ? Math.round(k * 1000) + ' m' : k.toFixed(1) + ' km';
  const OPEN = ['new', 'forwarded', 'accepted', 'started'];
  const APP = window.VIRA_APP || 'customer';
  const APP_ROUTES = { customer: ['book', 'search', 'pin', 'quote', 'rides', 'fare', 'safety', 'contact', 'support', 'settings', 'terms', 'receive'], rider: ['rider'], admin: ['admin', 'search', 'pin', 'quote'] };
  const APP_HOME = { customer: 'book', rider: 'rider', admin: 'admin' }[APP] || 'book';
  const ROUTES = APP_ROUTES[APP] || APP_ROUTES.customer;

  const I = {
    bike: 'M5 19a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm14 0a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM5 15l4-6h6l4 6M9 9l3 6h3M14 6h3l1 3',
    list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', rupee: 'M7 5h11M7 9h11M8 5c7 0 7 9 0 9l7 6',
    shield: 'M12 3 4 6v5c0 5 3.500 8.500 8 10 4.500-1.500 8-5 8-10V6l-8-3Zm-3.500 9 2.500 2.500 4.500-5',
    phone: 'M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z',
    users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 10c0-4 3-6 7-6s7 2 7 6M16 3.500a4 4 0 0 1 0 7.500M18 15c2.500.600 4 2.500 4 6',
    chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2', gear: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4v6M8 14v6',
    user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 9c0-4 3.500-6 8-6s8 2 8 6', chat: 'M4 5h16v11H9l-5 4V5Zm4 4h8M8 12h5',
    pin: 'M12 21s7-6 7-12a7 7 0 1 0-14 0c0 6 7 12 7 12Zm0-9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z',
    bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4l2-2Zm4 5h4', menu: 'M4 7h16M4 12h16M4 17h16', back: 'M15 5l-7 7 7 7',
    search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm5-2 5 5', target: 'M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm0-4a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM12 2v3M12 19v3M2 12h3M19 12h3',
    map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6Zm6-2v14M15 6v14', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-14v5l3 2', go: 'M4 11l16-7-7 16-2-7-7-2Z', alert: 'M12 4 2 21h20L12 4Zm0 6v5m0 3h.01'
  };
  const icon = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n]}"/></svg>`;

  const ERR = {
    bad_name: 'নাম ঠিক করে লিখুন', bad_phone: '১০ সংখ্যার সঠিক মোবাইল নম্বর দিন', bad_place: 'ম্যাপ থেকে পিকআপ ও গন্তব্য বাছুন',
    bad_km: 'দূরত্ব ঠিক নেই। জায়গা দুটো আবার বাছুন।', bad_ref: 'বন্ধুর নম্বর ঠিক নেই (নিজের নম্বর দেবেন না)', bad_ref_code: 'রেফারেল কোডটি সঠিক নয়', bad_receiver: 'পার্সেল রিসিভারের নাম ঠিক করে লিখুন', bad_receiver_phone: 'রিসিভারের ১০ সংখ্যার সঠিক মোবাইল নম্বর দিন', bad_time: 'সঠিক সময় বাছুন (৩০ দিনের মধ্যে)',
    bad_note: 'নোট ছোট করে লিখুন', too_many: 'অনেকগুলো বুকিং হয়ে গেছে। একটু পরে চেষ্টা করুন বা কল করুন।',
    outside_area: 'পিকআপ আমাদের সার্ভিস এলাকার বাইরে', too_far: 'দূরত্ব সীমার বেশি। সরাসরি কল করুন।', same_place: 'পিকআপ ও গন্তব্য একই জায়গা',
    no_route: 'এই দুই জায়গার মধ্যে রাস্তা পাওয়া যায়নি। পিন রাস্তার কাছে সরান।', map_net: 'ম্যাপ সার্ভার পাওয়া যাচ্ছে না। ইন্টারনেট দেখে আবার চেষ্টা করুন।',
    map_busy: 'ম্যাপ সার্ভার ব্যস্ত। একটু পরে চেষ্টা করুন।', map_key: 'ম্যাপের API key ঠিক নেই', gps: 'GPS পাওয়া যায়নি। Location permission দিন বা ম্যাপে বেছে নিন।',
    not_admin: 'এই অ্যাকাউন্ট অ্যাডমিন নয়', not_approved: 'রাইডার অ্যাকাউন্ট এখনো অনুমোদন হয়নি', phone_used: 'এই নম্বর দিয়ে আগেই রাইডার আছে',
    bad_vehicle: 'গাড়ির নম্বর ঠিক করে দিন', bad_rider: 'এই রাইডারকে পাঠানো যাবে না', bad_settings: 'সেটিং-এর কোনো মান ভুল',
    confirm_email: 'ইমেল কনফার্ম করতে হবে। (অ্যাডমিন: Supabase-এ "Confirm email" বন্ধ করুন)',
    'Invalid login credentials': 'ইমেল বা পাসওয়ার্ড ভুল', 'User already registered': 'এই ইমেলে আগেই অ্যাকাউন্ট আছে, লগইন করুন',
    network: 'ইন্টারনেট সমস্যা। আবার চেষ্টা করুন।', taken: 'এই রাইড আর নেই (অন্য কেউ নিয়েছে)', busy: 'আগের রাইড শেষ করুন', offline: 'আগে অনলাইন হন',
    wrong_otp: 'OTP ভুল', wrong_delivery_otp: 'রিসিভারের Delivery OTP ভুল', missing_pod: 'পার্সেল ডেলিভারির প্রমাণ ছবি (Photo) তুলুন', locked: '৫ বার ভুল OTP। অ্যাডমিনকে কল করুন।',
    weak_pass: 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে এবং অক্ষর ও সংখ্যা দুটোই থাকতে হবে', pass_mismatch: 'দুটো পাসওয়ার্ড মেলেনি', account_locked: '৫ বার ভুল পাসওয়ার্ড! নিরাপত্তার জন্য ১৫ মিনিট অ্যাকাউন্ট লক থাকবে।', old_pass_wrong: 'পুরোনো পাসওয়ার্ড ভুল', customer_exists: 'এই মোবাইল নম্বরে আগেই অ্যাকাউন্ট আছে, লগইন করুন', bad_login: 'মোবাইল নম্বর বা পাসওয়ার্ড ভুল'
  };
  const msg = e => { const m = (e && e.message) || String(e); return ERR[m] || (/fetch|network/i.test(m) ? ERR.network : m); };
  const STATUS = { new: 'নতুন', forwarded: 'রাইডার খোঁজা হচ্ছে', accepted: 'রাইডার আসছেন', started: 'রাইড চলছে', completed: 'শেষ', cancelled: 'বাতিল' };

  /* ---------- থিম (লাইট / ডার্ক) ---------- */
  function applyTheme(t) {
    const dark = t === 'dark';
    document.body.classList.toggle('dark', dark);
    try { localStorage.setItem('vira_theme', dark ? 'dark' : 'light'); } catch (e) {}
  }
  try { if (localStorage.getItem('vira_theme') === 'dark') document.body.classList.add('dark'); } catch (e) {}
  const getTheme = () => document.body.classList.contains('dark') ? 'dark' : 'light';
  /* ---------- কনফেত্তি অ্যানিমেশন ---------- */
  function confetti() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    const box = document.createElement('div'); box.className = 'cfbox';
    const cols = ['#FFD400', '#119c4d', '#ffffff', '#2563eb', '#f59e0b'];
    for (let i = 0; i < 34; i++) {
      const p = document.createElement('i');
      p.style.cssText = `left:${Math.random()*100}%;background:${cols[i%cols.length]};animation-delay:${(Math.random()*0.35).toFixed(2)}s;animation-duration:${(1.1+Math.random()*0.7).toFixed(2)}s;transform:rotate(${Math.random()*360}deg)`;
      box.appendChild(p);
    }
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 2100);
  }
  const S = {
    settings: { base_fare: 20, base_km: 2, per_km: 8, max_km: 30, commission_pct: 15, phone: '9332773228', auto_forward: false,
      center_lat: 22.071444, center_lng: 87.336914, radius_km: 30, places: [], ref_enabled: true, ref_discount: 10, ref_min_fare: 30, ref_min_km: 2,
      free_wait_mins: 5, wait_per_min: 2, night_enabled: false, night_start: 22, night_end: 5, night_type: 'percent', night_val: 20, dispatch_radius_km: 5, pod_expiry_days: 7 },
    error: '', seen: null, lastRing: 0, authed: {}, admin: null, adminVer: null, rider: null, rides: [], ads: []
  };

  /* ---------- helpers ---------- */
  const route = () => { const h = location.hash.slice(1).split('?')[0]; return ROUTES.includes(h) ? h : APP_HOME; };
  const go = (h, replace) => { if (route() === h) return render(); if (replace) location.replace('#' + h); else location.hash = h; };
  const fareFor = km => { const s = S.settings; return km <= s.base_km ? s.base_fare : Math.max(s.base_fare, Math.round(km * s.per_km)); };
  function nightCharge(rawFare, whenTs) {
    const s = S.settings;
    if (!s || !s.night_enabled || !(Number(s.night_val) > 0)) return 0;
    const d = whenTs ? new Date(whenTs) : new Date();
    const istHr = new Date(d.getTime() + 330 * 60000).getUTCHours();
    const st = Number(s.night_start ?? 22), en = Number(s.night_end ?? 5);
    const isNight = st === en ? false : st > en ? (istHr >= st || istHr < en) : (istHr >= st && istHr < en);
    if (!isNight) return 0;
    return s.night_type === 'flat' ? Math.round(Number(s.night_val) || 0) : Math.round(rawFare * (Number(s.night_val) || 0) / 100);
  }
  const center = () => ({ lat: S.settings.center_lat, lng: S.settings.center_lng });
  const tel = p => 'tel:+91' + esc(p);
  const wa = (p, text) => `https://wa.me/${p ? '91' + esc(p) : ''}?text=${encodeURIComponent(tr(text))}`;
  const ext = 'target="_blank" rel="noopener"';
  const nav = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${Number(lat)},${Number(lng)}`;
  const mapPoint = (lat, lng) => `https://www.google.com/maps/search/?api=1&query=${Number(lat)},${Number(lng)}`;
  const chip = (s, text) => `<span class="chip s-${s}">${text || STATUS[s]}</span>`;
  const trip = (b, act) => {
    const row = (cls, text, id) => act ? `<button type="button" class="${cls}" data-act="${act}" data-id="${id}">${esc(text)}</button>` : `<p class="${cls}">${esc(text)}</p>`;
    return `<div class="trip">${row('from', b.pickup, 'pickup')}${row('to', b.drop_loc, 'drop')}</div>`;
  };
  const header = (title, back) => `<div class="phead"><button class="iconbtn" data-act="${back || 'back'}" aria-label="পিছনে">${icon('back')}</button><h1>${title}</h1></div>`;
  const ava = (name, photo, cls) => `<div class="ava${cls ? ' ' + cls : ''}">${photo ? `<img src="${esc(photo)}" alt="">` : esc((String(name || '?').trim()[0] || '?').toUpperCase())}</div>`;
  function compressImage(file, size) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//i.test(file.type)) return reject(new Error('সঠিক ছবি বেছে নিন'));
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('ছবি পড়া যায়নি'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('ছবি লোড হয়নি'));
        img.onload = () => {
          const s = size || 160, c = document.createElement('canvas');
          c.width = s; c.height = s;
          const ctx = c.getContext('2d');
          const side = Math.min(img.width, img.height);
          const sx = (img.width - side) / 2, sy = (img.height - side) / 2;
          ctx.drawImage(img, sx, sy, side, side, 0, 0, s, s);
          resolve(c.toDataURL('image/jpeg', 0.78));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /* ---------- UI ---------- */
  let toastT;
  const tr = s => V.tr ? V.tr(s) : s;
  function toast(t) { const el = $('#toast'); el.textContent = tr(t); el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 3500); }
  function modal(html, cls) { $('#modal').innerHTML = tr(`<div class="back" data-act="close"></div><div class="panel ${cls || ''}" role="dialog" aria-modal="true"><button class="x" data-act="close" aria-label="বন্ধ">✕</button>${html}</div>`); }
  const closeModal = () => { $('#modal').innerHTML = ''; };
  const confirmBox = (title, label, act, id) => modal(`<h3>${title}</h3><div class="row"><button class="btn ghost" data-act="close">না</button><button class="btn danger" data-act="${act}" data-id="${esc(id)}">${label}</button></div>`);
  function copy(text, ok) {
    const manual = () => modal(`<h3>Copy করুন</h3><textarea rows="8" readonly>${esc(text)}</textarea>`);
    if (!navigator.clipboard) return manual();
    navigator.clipboard.writeText(text).then(() => toast(ok)).catch(manual);
  }

  let lastHtml = '', lastRoute = '';
  function paint(html) {
    html = tr(html);
    if (html === lastHtml) return false;
    const app = $('#app'), keep = {}, focus = document.activeElement && document.activeElement.id;
    const sh = $('.sheet', app), scroll = sh && lastRoute === route() ? sh.scrollTop : 0;
    app.querySelectorAll('[data-keep]').forEach(e => { keep[e.id] = e.type === 'checkbox' ? e.checked : e.value; });
    app.innerHTML = lastHtml = html;
    Object.keys(keep).forEach(id => { const e = document.getElementById(id); if (e) e[e.type === 'checkbox' ? 'checked' : 'value'] = keep[id]; });
    if (focus) { const e = document.getElementById(focus); if (e) e.focus({ preventScroll: true }); }
    const nsh = $('.sheet', app); if (nsh) nsh.scrollTop = scroll;
    lastRoute = route();
    return true;
  }
  function render() {
    const r = route();
    const view = V.views[r]();
    if (!view) return;
    $('#top').innerHTML = '';
    const items = V.navItems ? V.navItems(r) : [];
    const n = $('#nav'); n.innerHTML = tr(items.join('')); n.hidden = !items.length;
    const b = document.body.classList;
    b.toggle('demo-on', false); b.toggle('hasnav', !!items.length); b.toggle('mapmode', !!view.map); b.toggle('picking', !!view.pin);
    paint(view.html);
    if (view.map) {
      const sh = $('.sheet'), h = sh ? sh.offsetHeight : 0;
      document.documentElement.style.setProperty('--sheet', h + 'px');
      V.map.show(Object.assign({ center: center() }, view.map, { bottom: view.pin ? 0 : h }));
    }
  }

  /* ---------- Alerts, 10 Ringtones, Volume, Wake Lock & Web Push ---------- */
  let actx, wakeObj = null, pushSynced = false;
  const prefKey = k => 'vira_' + k + '_' + APP + (APP === 'rider' && S.rider && S.rider.me && S.rider.me.id ? '_' + S.rider.me.id : '');
  const alertsOn = () => ls.get(prefKey('alerts')) === '1';
  const wakeOn = () => ls.get(prefKey('wake')) !== '0';
  const getTune = () => ls.get(prefKey('tune')) || 'classic';
  const getVol = () => { const raw = ls.get(prefKey('vol')), v = Number(raw); return Number.isFinite(v) && raw !== null ? Math.max(0, Math.min(100, v)) : 85; };
  const TUNES = [
    ['classic', 'ক্লাসিক অ্যালার্ট', [[990,0,.18,'square'],[990,.24,.18,'square'],[1320,.48,.22,'square'],[990,.85,.18,'square'],[990,1.09,.18,'square'],[1320,1.33,.24,'square']]],
    ['bell', 'ট্যাক্সি বেল', [[1318,0,.35,'sine'],[1568,.18,.35,'sine'],[2093,.38,.55,'sine'],[1318,1.0,.35,'sine'],[1568,1.18,.35,'sine'],[2093,1.38,.55,'sine']]],
    ['siren', 'অ্যাক্সপ্রেস সাইরেন', [[660,0,.22,'sawtooth'],[880,.22,.22,'sawtooth'],[1100,.44,.26,'sawtooth'],[880,.72,.22,'sawtooth'],[660,.96,.22,'sawtooth'],[1100,1.22,.32,'sawtooth']]],
    ['chime', 'মেলোডি চাইম', [[523,0,.16,'triangle'],[659,.15,.16,'triangle'],[784,.3,.16,'triangle'],[1046,.45,.32,'triangle'],[784,.82,.16,'triangle'],[1046,.98,.38,'triangle']]],
    ['radar', 'রাডার পিং', [[1480,0,.12,'sine'],[1480,.18,.28,'sine'],[1480,.75,.12,'sine'],[1480,.93,.28,'sine'],[1760,1.3,.32,'sine']]],
    ['horn', 'বাইক হর্ন', [[440,0,.2,'sawtooth'],[554,0,.2,'sawtooth'],[440,.28,.35,'sawtooth'],[554,.28,.35,'sawtooth'],[440,.85,.2,'sawtooth'],[554,.85,.2,'sawtooth']]],
    ['urgent', 'হাই অ্যালার্ট', [[1200,0,.1,'square'],[1500,.12,.1,'square'],[1200,.24,.1,'square'],[1500,.36,.1,'square'],[1800,.52,.22,'square'],[1200,.88,.1,'square'],[1500,1.0,.1,'square'],[1800,1.12,.26,'square']]],
    ['digital', 'ডিজিটাল রিং', [[880,0,.14,'sine'],[1174,.14,.14,'sine'],[1397,.28,.24,'sine'],[880,.68,.14,'sine'],[1174,.82,.14,'sine'],[1397,.96,.28,'sine']]],
    ['soft', 'সফট টোন', [[440,0,.38,'sine'],[554,.2,.38,'sine'],[659,.4,.48,'sine'],[880,.72,.52,'sine']]],
    ['retro', 'রেট্রো গেম', [[523,0,.1,'square'],[659,.1,.1,'square'],[784,.2,.1,'square'],[1046,.3,.16,'square'],[784,.5,.1,'square'],[1046,.62,.28,'square']]]
  ];
  function unlock() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) { /* no audio */ } }
  document.addEventListener('pointerdown', unlock, { passive: true });
  function playTune(id, volPct) {
    const v = (volPct != null ? volPct : getVol()) / 100;
    if (v <= 0) return;
    const item = TUNES.find(x => x[0] === (id || getTune())) || TUNES[0];
    try {
      unlock();
      item[2].forEach(([freq, delay, dur, type]) => {
        const o = actx.createOscillator(), g = actx.createGain(), at = actx.currentTime + delay;
        o.type = type || 'sine'; o.frequency.setValueAtTime(freq, at);
        g.gain.setValueAtTime(.0001, at);
        g.gain.exponentialRampToValueAtTime(Math.max(.01, .45 * v), at + .02);
        g.gain.exponentialRampToValueAtTime(.0001, at + dur);
        o.connect(g).connect(actx.destination); o.start(at); o.stop(at + dur + .03);
      });
    } catch (e) { /* no audio */ }
  }
  async function syncWake() {
    try {
      if (!navigator.wakeLock) return;
      if (alertsOn() && wakeOn() && !document.hidden && (APP === 'admin' || APP === 'rider')) {
        if (!wakeObj) { wakeObj = await navigator.wakeLock.request('screen'); wakeObj.addEventListener('release', () => { wakeObj = null; }); }
      } else if (wakeObj) { await wakeObj.release(); wakeObj = null; }
    } catch (e) { /* ignore */ }
  }
  function b64ToU8(s) {
    const p = '='.repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from([...b].map(c => c.charCodeAt(0)));
  }
  async function syncPush(interactive) {
    if (DEMO || (APP !== 'admin' && APP !== 'rider')) return false;
    const pub = (window.VIRA_CONFIG || {}).VAPID_PUBLIC_KEY;
    if (!pub || !('serviceWorker' in navigator) || !('PushManager' in window)) return false;
    try {
      if (interactive && window.Notification && Notification.permission === 'default') await Notification.requestPermission();
      if (!window.Notification || Notification.permission !== 'granted') return false;
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(pub) });
      const j = sub.toJSON();
      if (j && j.endpoint && j.keys && j.keys.p256dh && j.keys.auth) {
        await api.rpc(APP, 'save_push_sub', { p_role: APP, p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
        pushSynced = true;
        return true;
      }
    } catch (e) { /* ignore if not logged in yet */ }
    return false;
  }
  function openTunesModal() {
    const cur = getTune(), vol = getVol(), wk = wakeOn(), pushOk = window.Notification && Notification.permission === 'granted' && pushSynced;
    modal(`<h3>🎵 অ্যালার্ট টিউন ও সাউন্ড</h3>
      <div class="card" style="margin:8px 0">
        <div class="head" style="margin-bottom:6px"><b>🔊 সাউন্ড ভলিউম</b><b id="vol-pct">${vol}%</b></div>
        <input id="vol-rng" type="range" min="0" max="100" step="5" value="${vol}" style="width:100%;accent-color:var(--y)">
        <label class="check" style="margin-top:8px"><input type="checkbox" id="wk-on" ${wk ? 'checked' : ''} data-act="toggle-wake"> অ্যাপ খোলা থাকলে স্ক্রিন চালু রাখুন (Wake Lock)</label>
      </div>
      <div style="display:grid;gap:6px;margin:10px 0">${TUNES.map(([id, name]) =>
        `<div class="placeline" style="padding:8px 10px;border:1.5px solid ${cur === id ? 'var(--ink)' : 'var(--line)'};border-radius:12px;background:${cur === id ? '#fff8d6' : 'transparent'}"><button type="button" style="flex:1;text-align:left;font-weight:700;color:var(--ink)" data-act="pick-tune" data-id="${id}">${cur === id ? '✓ ' : ''}${name}</button><button type="button" class="pill" data-act="test-tune" data-id="${id}">▶ শুনুন</button></div>`).join('')}</div>
      <button class="btn big" data-act="push-enable">${pushOk ? '✓ ব্যাকগ্রাউন্ড Push চালু আছে (রিফ্রেশ)' : '📲 স্ক্রিন অফ থাকলেও অ্যালার্ট চালু করুন'}</button>
      <button class="btn ghost big" data-act="close">বন্ধ করুন</button>`);
  }
  function ring(title, body) {
    S.lastRing = Date.now();
    if (!alertsOn()) return;
    playTune();
    try { navigator.vibrate && navigator.vibrate([300, 120, 300, 120, 500]); } catch (e) { /* ignore */ }
    try {
      if (window.Notification && Notification.permission === 'granted' && navigator.serviceWorker)
        navigator.serviceWorker.ready.then(r => r.showNotification(tr(title), { body: tr(body), icon: APP === 'admin' ? 'icon-admin-192.png' : 'icon-rider-192.png', tag: 'vira', renotify: true })).catch(() => {});
    } catch (e) { /* ignore */ }
  }
  function watch(ids, title) {
    const fresh = S.seen && ids.some(i => !S.seen.has(i)), first = !S.seen;
    S.seen = new Set(ids);
    if (ids.length && (fresh || (first && alertsOn()) || (!first && Date.now() - S.lastRing > 45000))) {
      ring(title, ids.length + 'টি অপেক্ষায়'); if (fresh) toast('🔔 ' + title);
    }
    const appTitle = APP === 'admin' ? 'VIRA Admin' : APP === 'rider' ? 'VIRA Rider' : 'VIRA Ride';
    document.title = (ids.length ? `(${ids.length}) ` : '') + appTitle;
    if (alertsOn() && !pushSynced) syncPush(false);
    syncWake();
  }
  const alertBtn = () => `<div style="display:inline-flex;gap:6px;align-items:center"><button class="pill ${alertsOn() ? 'on' : 'pulse'}" data-act="alerts">${icon('bell')} অ্যালার্ট ${alertsOn() ? 'চালু' : 'চালু করুন'}</button><button class="pill" data-act="tunes" aria-label="অ্যালার্ট টিউন ও সাউন্ড">🎵</button></div>`;
  /* ---------- ইউনিক UI সাউন্ড ইফেক্ট (Booking / Accept / Arrived / Done) ---------- */
  const SFX = {
    booked:   [[523.25, 0, .14, 'triangle'], [659.25, .11, .14, 'triangle'], [783.99, .22, .16, 'triangle'], [1046.5, .34, .34, 'sine']],
    accepted: [[587.33, 0, .14, 'sine'], [880, .12, .16, 'sine'], [1174.66, .26, .38, 'triangle']],
    arrived:  [[783.99, 0, .16, 'sine'], [1046.5, .18, .18, 'sine'], [783.99, .38, .16, 'sine'], [1046.5, .56, .28, 'sine']],
    done:     [[523.25, 0, .12, 'sine'], [659.25, .1, .12, 'sine'], [783.99, .2, .14, 'sine'], [1046.5, .32, .4, 'triangle']]
  };
  function sfx(kind) {
    const notes = SFX[kind]; if (!notes) return;
    try {
      unlock();
      notes.forEach(([freq, delay, dur, type]) => {
        const o = actx.createOscillator(), g = actx.createGain(), at = actx.currentTime + delay;
        o.type = type || 'sine'; o.frequency.setValueAtTime(freq, at);
        g.gain.setValueAtTime(.0001, at);
        g.gain.exponentialRampToValueAtTime(.28, at + .02);
        g.gain.exponentialRampToValueAtTime(.0001, at + dur);
        o.connect(g).connect(actx.destination); o.start(at); o.stop(at + dur + .03);
      });
    } catch (e) { /* audio blocked */ }
    try {
      if (navigator.vibrate) navigator.vibrate(kind === 'accepted' ? [120, 60, 180] : kind === 'arrived' ? [200, 80, 200] : [60, 40, 80]);
    } catch (e) { /* ignore */ }
  }

  /* ---------- Live refresh ---------- */
  let busy = false, again = false, timer;
  async function refresh() {
    if (busy) { again = true; return; }
    busy = true; clearTimeout(timer);
    const r = route(), poll = V.polls[r];
    try { if (poll) await poll.run(); S.error = ''; }
    catch (e) { if (S.error !== msg(e)) toast(msg(e)); S.error = msg(e); }
    busy = false;
    if (route() === r && poll) render();
    if (again || route() !== r) { again = false; return refresh(); }
    if (poll) timer = setTimeout(refresh, poll.ms);
  }

  V.views = {}; V.polls = {}; V.forms = {}; V.enter = {};
  V.act = {
    close: closeModal,
    'set-lang': id => V.setLang && V.setLang(id),
    'set-theme': id => { applyTheme(id); render(); toast(id === 'dark' ? 'ডার্ক মোড চালু হয়েছে' : 'লাইট মোড চালু হয়েছে'); },
    'ad-click': (id, el) => { if (id) api.rpc('customer', 'campaign_hit', { p_id: id, p_event: 'click' }).catch(() => {}); },
    back: () => { if (history.length > 1) history.back(); else go(APP_HOME); },
    alerts: async () => {
      const on = !alertsOn(); ls.set(prefKey('alerts'), on ? '1' : '0');
      if (on) {
        unlock(); ring('VIRA অ্যালার্ট চালু', 'নতুন বুকিং এলে এভাবে বাজবে');
        const ok = await syncPush(true);
        syncWake();
        if (ok) toast('ব্যাকগ্রাউন্ড Push অ্যালার্ট চালু হয়েছে!');
      } else { syncWake(); }
      render();
    },
    tunes: () => openTunesModal(),
    'pick-tune': id => { ls.set(prefKey('tune'), id); playTune(id); openTunesModal(); toast('টিউন সেভ হয়েছে!'); },
    'test-tune': id => { playTune(id); },
    'toggle-wake': (id, el) => { ls.set(prefKey('wake'), el.checked ? '1' : '0'); syncWake(); toast(el.checked ? 'স্ক্রিন চালু রাখা অন হয়েছে' : 'স্ক্রিন চালু রাখা বন্ধ হয়েছে'); },
    'push-enable': async () => {
      ls.set(prefKey('alerts'), '1');
      const ok = await syncPush(true);
      syncWake();
      toast(ok ? 'ব্যাকগ্রাউন্ড Push অ্যালার্ট চালু হয়েছে!' : 'নোটিফিকেশন পারমিশন দিন ও লগইন থাকুন');
      openTunesModal();
    },
    sos: () => openSosModal(),
    'sos-gps': () => refreshSosLocation()
  };

  /* ---------- ইন-অ্যাপ অ্যাড ও পপআপ ইঞ্জিন ---------- */
  const safeUrl = u => /^(https?:|tel:|mailto:)/i.test(String(u || '').trim()) ? String(u).trim() : '';
  function adMedia(c) {
    const u = safeUrl(c.media_url); if (!u) return '';
    const allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write';
    // 1. Direct video files (MP4, WebM, OGG, MOV) -> True native autoplay (muted for mobile policy + controls)
    if (/\.(mp4|webm|ogg|m4v|mov)(\?|$)/i.test(u)) {
      return `<video class="advideo" src="${esc(u)}" autoplay muted loop playsinline controls preload="auto"></video>`;
    }
    // 2. YouTube (Watch, Shorts, youtu.be, Embed) -> Autoplay muted
    const yt = u.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?[^#]*v=|shorts\/|embed\/))([A-Za-z0-9_-]{11})/);
    if (yt) {
      const tall = /youtube\.com\/shorts\//i.test(u) ? ' tall' : '';
      return `<div class="advideo${tall}"><iframe src="https://www.youtube.com/embed/${yt[1]}?autoplay=1&mute=1&playsinline=1&rel=0&loop=1&playlist=${yt[1]}" allow="${allow}" allowfullscreen loading="lazy" title="${esc(c.title)}"></iframe></div>`;
    }
    // 3. Instagram (Reels, Posts, TV) -> Official Instagram embed
    const ig = u.match(/instagram\.com\/(reel|reels|p|tv)\/([A-Za-z0-9_-]+)/i);
    if (ig) {
      const kind = ig[1].toLowerCase() === 'reels' ? 'reel' : ig[1].toLowerCase();
      return `<div class="advideo tall"><iframe src="https://www.instagram.com/${kind}/${ig[2]}/embed/" allow="${allow}" allowfullscreen loading="lazy" title="${esc(c.title)}"></iframe></div>`;
    }
    // 4. Facebook (Videos, Reels, Watch, fb.watch) -> Official Facebook Video Plugin with autoplay
    if (/(?:facebook\.com|fb\.watch)\//i.test(u)) {
      const tall = /\/reel\//i.test(u) ? ' tall' : '';
      return `<div class="advideo${tall}"><iframe src="https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(u)}&show_text=false&autoplay=true&mute=1" allow="${allow}" allowfullscreen loading="lazy" title="${esc(c.title)}"></iframe></div>`;
    }
    // 5. Vimeo -> Autoplay muted
    const vm = u.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
    if (vm) {
      return `<div class="advideo"><iframe src="https://player.vimeo.com/video/${vm[1]}?autoplay=1&muted=1&loop=1" allow="${allow}" allowfullscreen loading="lazy" title="${esc(c.title)}"></iframe></div>`;
    }
    // 6. Google Drive video preview
    const gd = u.match(/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/i);
    if (gd) {
      return `<div class="advideo"><iframe src="https://drive.google.com/file/d/${gd[1]}/preview" allow="${allow}" allowfullscreen loading="lazy" title="${esc(c.title)}"></iframe></div>`;
    }
    // 7. Standard images
    if (/\.(jpg|jpeg|png|webp|gif|avif)(\?|$)/i.test(u) || c.kind !== 'video') {
      return `<img class="adimg" src="${esc(u)}" alt="${esc(c.title)}">`;
    }
    // 8. Any other website/embed video URL
    return `<div class="advideo"><iframe src="${esc(u)}" allow="${allow}" allowfullscreen loading="lazy" title="${esc(c.title)}"></iframe></div>`;
  }
  function adCta(c) {
    const u = safeUrl(c.cta_url);
    return c.cta_text && u ? `<a class="btn big" ${/^https?:/i.test(u) ? ext : ''} data-act="ad-click" data-id="${esc(c.id)}" href="${esc(u)}">${esc(c.cta_text)}</a>` : '';
  }
  const seenKey = id => 'vira_ad_seen_' + id;
  function hitView(id) {
    try { if (sessionStorage.getItem('vira_ad_v_' + id)) return; sessionStorage.setItem('vira_ad_v_' + id, '1'); } catch (e) {}
    api.rpc('customer', 'campaign_hit', { p_id: id, p_event: 'view' }).catch(() => {});
  }
  V.ads = {
    async load(target) {
      try { S.ads = (await api.rpc('customer', 'get_campaigns', { p_target: target })) || []; } catch (e) { S.ads = []; }
      return S.ads;
    },
    tickerHtml() {
      const list = (S.ads || []).filter(c => c.kind === 'ticker');
      if (!list.length) return '';
      const c = list[0], u = safeUrl(c.cta_url); hitView(c.id);
      return `<div class="adticker"><span>📢 <b>${esc(c.title)}</b>${c.body ? ' · ' + esc(c.body) : ''}</span>${c.cta_text && u ? `<a ${/^https?:/i.test(u) ? ext : ''} data-act="ad-click" data-id="${esc(c.id)}" href="${esc(u)}">${esc(c.cta_text)}</a>` : ''}</div>`;
    },
    bannersHtml() {
      const list = (S.ads || []).filter(c => c.kind === 'banner');
      if (!list.length) return '';
      return list.map(c => {
        hitView(c.id);
        return `<div class="adbanner">${adMedia(c)}<div class="adbody"><span class="adtag">অফার / আপডেট</span><b>${esc(c.title)}</b>${c.body ? `<p>${esc(c.body)}</p>` : ''}${adCta(c)}</div></div>`;
      }).join('');
    },
    showPopup(force) {
      if (!force && $('#modal').innerHTML) return;
      const list = force ? [force] : (S.ads || []).filter(c => c.kind === 'popup' || c.kind === 'video');
      const c = list.find(x => {
        if (force) return true;
        try { return !sessionStorage.getItem(seenKey(x.id)); } catch (e) { return true; }
      });
      if (!c) return;
      if (!force) { try { sessionStorage.setItem(seenKey(c.id), '1'); } catch (e) {} hitView(c.id); }
      modal(`<span class="adtag">${c.kind === 'video' ? '🎬 ভিডিও' : '📢 বিশেষ ঘোষণা'}</span><h3 style="margin-top:6px">${esc(c.title)}</h3>${adMedia(c)}${c.body ? `<p class="adtext">${esc(c.body)}</p>` : ''}${adCta(c)}<button class="btn ghost big" data-act="close">বন্ধ করুন</button>`);
    }
  };

  function buildSosText(loc) {
    let lines = ['🚨 SOS! আমার জরুরি সাহায্য দরকার!'];
    let user = null;
    try {
      if (APP === 'customer') user = JSON.parse(ls.get('vira_customer_' + api.mode) || 'null');
      else if (APP === 'rider' && S.rider && S.rider.me) user = S.rider.me;
    } catch (e) {}
    if (user && user.name) lines.push(`নাম: ${user.name}${user.phone ? ' (' + user.phone + ')' : ''}`);
    if (loc && loc.lat != null && loc.lng != null) {
      lines.push(`📍 আমার লাইভ লোকেশন: https://maps.google.com/?q=${Number(loc.lat).toFixed(6)},${Number(loc.lng).toFixed(6)}`);
    } else {
      lines.push('📍 লোকেশন পাওয়া যায়নি — অনুগ্রহ করে আমাকে এখনই কল করুন!');
    }
    const active = APP === 'customer'
      ? (S.rides || []).find(b => OPEN.includes(b.status))
      : (S.rider && S.rider.active && S.rider.active[0]);
    if (active) {
      lines.push(`রাইড কোড: ${active.code}`);
      lines.push(`রুট: ${active.pickup} → ${active.drop_loc}`);
      if (active.rider && active.rider.name) lines.push(`রাইডার: ${active.rider.name}${active.rider.vehicle_no ? ' (' + active.rider.vehicle_no + ')' : ''}${active.rider.phone ? ' · ' + active.rider.phone : ''}`);
    }
    return lines.join('\n');
  }
  function getSosFallbackLoc() {
    if (S.trip && S.trip.me && S.trip.me.lat != null) return S.trip.me;
    const active = APP === 'customer' ? (S.rides || []).find(b => OPEN.includes(b.status)) : (S.rider && S.rider.active && S.rider.active[0]);
    if (active && active.rider && active.rider.lat != null) return { lat: active.rider.lat, lng: active.rider.lng };
    if (active && active.pickup_lat != null) return { lat: active.pickup_lat, lng: active.pickup_lng };
    if (S.trip && S.trip.pickup && S.trip.pickup.lat != null) return S.trip.pickup;
    return null;
  }
  function getUserEmergency() {
    try {
      if (APP === 'customer') { const u = JSON.parse(ls.get('vira_customer_' + api.mode) || 'null'); return u && u.emergency_contact ? String(u.emergency_contact).replace(/[^0-9]/g, '').slice(-10) : ''; }
      if (APP === 'rider' && S.rider && S.rider.me && S.rider.me.emergency_contact) return String(S.rider.me.emergency_contact).replace(/[^0-9]/g, '').slice(-10);
    } catch (e) {}
    return '';
  }
  function updateSosLinks(loc, statusText) {
    const txt = buildSosText(loc), ec = getUserEmergency();
    const st = $('#sos-loc-st'); if (st) st.textContent = tr(statusText);
    const b1 = $('#sos-wa-vira'); if (b1) b1.href = wa(S.settings.phone, txt);
    const b2 = $('#sos-wa-emg'); if (b2 && ec) b2.href = wa(ec, txt);
  }
  async function refreshSosLocation() {
    const fb = getSosFallbackLoc();
    updateSosLinks(fb, '📍 আপনার লাইভ GPS লোকেশন নেওয়া হচ্ছে…');
    try {
      const g = await (V.locate ? V.locate() : new Promise((ok, no) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lng: p.coords.longitude }), () => no(new Error('gps')), { enableHighAccuracy: true, timeout: 8000, maximumAge: 5000 }) : no(new Error('gps'))));
      if (S.trip) S.trip.me = g;
      updateSosLinks(g, `✓ লাইভ লোকেশন যুক্ত হয়েছে (${g.lat.toFixed(5)}, ${g.lng.toFixed(5)})`);
    } catch (e) {
      if (fb) updateSosLinks(fb, '⚠️ GPS পারমিশন মেলেনি — শেষ জানা লোকেশন যুক্ত করা হয়েছে।');
      else updateSosLinks(null, '⚠️ লোকেশন পারমিশন দিন যাতে Google Maps লিংক যুক্ত হয়।');
    }
  }
  function openSosModal() {
    const fb = getSosFallbackLoc(), txt = buildSosText(fb), ec = getUserEmergency();
    modal(`<h3>🚨 জরুরি সাহায্য (SOS)</h3>
      <p id="sos-loc-st" class="warn" style="margin:6px 0 10px">📍 আপনার লাইভ GPS লোকেশন নেওয়া হচ্ছে…</p>
      <a class="btn danger big" href="tel:112">112 : পুলিশ / ইমার্জেন্সি</a>
      <a class="btn big" href="${tel(S.settings.phone)}">VIRA-কে কল করুন</a>
      <a id="sos-wa-vira" class="btn wa big" ${ext} href="${wa(S.settings.phone, txt)}">📍 WhatsApp-এ SOS (VIRA)</a>
      ${ec ? `<a id="sos-wa-emg" class="btn wa big" ${ext} href="${wa(ec, txt)}">📍 ইমার্জেন্সি কন্টাক্টে WhatsApp SOS (${esc(ec)})</a>` : ''}
      <button type="button" class="btn ghost big" data-act="sos-gps">🔄 লোকেশন পারমিশন / রিফ্রেশ</button>`);
    refreshSosLocation();
  }

  Object.assign(V, { APP, APP_HOME, api, ls, DEMO, S, $, esc, money, when, kmText, OPEN, STATUS, icon, msg, ERR, route, go, fareFor, nightCharge, center, tel, wa, ext, nav, mapPoint, chip, trip, header, ava, compressImage,
    toast, modal, closeModal, confirmBox, copy, render, refresh, watch, alertBtn, sfx, confetti, getTheme, applyTheme });

  V.start = function () {
    document.addEventListener('click', async e => {
      const el = e.target.closest('[data-act]');
      if (!el || el.disabled) return;
      if (el.tagName === 'A') { setTimeout(closeModal, 100); return; }
      try { await V.act[el.dataset.act](el.dataset.id, el); } catch (err) { toast(msg(err)); }
    });
    document.addEventListener('submit', async e => {
      e.preventDefault();
      const form = e.target, btn = form.querySelector('button:not([type="button"])');
      if (btn && btn.disabled) return;
      if (btn) btn.disabled = true;
      try { await V.forms[form.dataset.form](form); } catch (err) { toast(msg(err)); }
      if (btn) btn.disabled = false;
    });
    const entered = () => { const r = route(); if (V.enter[r]) V.enter[r](); };
    window.addEventListener('hashchange', () => {
      closeModal(); if (S.pending) { modal(S.pending); S.pending = null; }
      lastHtml = ''; S.seen = null; S.error = ''; document.title = APP === 'admin' ? 'VIRA Admin' : APP === 'rider' ? 'VIRA Rider' : 'VIRA Ride';
      if (document.activeElement) document.activeElement.blur();
      entered(); render(); window.scrollTo(0, 0); refresh();
    });
    window.addEventListener('storage', () => { if (DEMO && V.polls[route()]) refresh(); });
    window.addEventListener('resize', () => { if (document.body.classList.contains('mapmode') && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) render(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { refresh(); syncWake(); } });
    document.addEventListener('input', e => {
      if (e.target.id === 'vol-rng') {
        const v = Number(e.target.value); ls.set(prefKey('vol'), String(v));
        const p = $('#vol-pct'); if (p) p.textContent = v + '%';
      }
    });
    document.addEventListener('change', e => { if (e.target.id === 'vol-rng') playTune(); });
    try { if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) { /* not allowed here */ }
    entered(); render();
    const sp = $('#splash'); if (sp) setTimeout(() => { sp.classList.add('out'); setTimeout(() => sp.remove(), 380); }, 1350);
    api.rpc('customer', 'get_settings').then(s => { if (s) { S.settings = s; V.map.refit(); render(); } }).catch(e => toast(msg(e)));
    if (APP === 'customer' || APP === 'rider') V.ads.load(APP).then(() => { render(); setTimeout(() => { if ((APP === 'customer' && route() === 'book') || (APP === 'rider' && S.rider && S.rider.me)) V.ads.showPopup(); }, 800); });
    if (api.subscribe && !DEMO) {
      api.subscribe(APP, ['bookings', 'riders', 'support_tickets'], () => {
        if (APP === 'admin') S.adminVer = null;
        if (!document.hidden) refresh();
      });
    }
    refresh();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => V.start()); else setTimeout(() => V.start());
})();
