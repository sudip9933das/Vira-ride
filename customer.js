/* কাস্টমার: ম্যাপ → পিকআপ/গন্তব্য → রাস্তার দূরত্ব → কনফার্ম → লাইভ ট্র্যাকিং */
(function () {
  'use strict';
  const V = window.V, { api, ls, S, $, esc, money, when, kmText, OPEN, icon, msg, route, go, fareFor, nightCharge, center, tel, wa, ext, mapPoint, chip, trip, header, ava, compressImage, toast, modal, confirmBox, render, refresh } = V;
  const RIDES_KEY = 'vira_rides_' + api.mode;
  const read = (k, d) => { try { return JSON.parse(ls.get(k)) || d; } catch (e) { return d; } };
  const myRides = () => read(RIDES_KEY, []);
  const CUST_KEY = 'vira_customer_' + api.mode;
  const cust = () => { const c = read(CUST_KEY, null); return c && c.name && c.token && /^[6-9]\d{9}$/.test(c.phone) ? c : null; };
  const needCustAuth = () => V.APP === 'customer' && !cust();
  const blank = () => ({ later: false, at: '', note: '', pay: 'cash', more: false, promo: '', promoOpen: false, promoApplied: null, service: 'bike', receiver_name: '', receiver_phone: '', use_ref: true });
  const T = S.trip = { pickup: null, drop: null, quote: null, field: 'drop', authTab: 'login', form: Object.assign({ name: '', phone: '', edit: false }, blank()),
    results: null, query: '', searching: false, pin: null, gpsTried: false, me: null, track: null, list: false, phone: false };
  S.nearRiders = S.nearRiders || [];
  S.topPlaces = S.topPlaces || [];
  const val = id => { const e = document.getElementById(id); return e ? e.value.trim() : ''; };
  const pwField = (id, label, attrs) => `<label>${label}<div class="pwbox"><input id="${id}" data-keep type="password" ${attrs}><button type="button" class="pweye" data-act="toggle-pw" data-id="${id}" aria-label="পাসওয়ার্ড দেখুন">👁️</button></div></label>`;
  function pwScore(pw) {
    if (!pw) return [0, ''];
    let s = 0;
    if (pw.length >= 8) s++;
    if (/[A-Za-z]/.test(pw) && /[0-9]/.test(pw)) s++;
    if (pw.length >= 10 || /[^A-Za-z0-9]/.test(pw)) s++;
    return s <= 1 ? [1, 'দুর্বল (অক্ষর + সংখ্যা সহ কমপক্ষে ৮ অক্ষর দিন)'] : s === 2 ? [2, 'মাঝারি (ভালো পাসওয়ার্ড)'] : [3, 'শক্তিশালী পাসওয়ার্ড'];
  }
  function viewCustomerAuth() {
    const reg = T.authTab === 'register';
    return { html: `<div class="page gate"><img class="glogo" src="logo.jpg" alt="VIRA Ride"><h1 class="center" style="margin-bottom:4px">VIRA Ride-এ স্বাগতম</h1><p class="hint center" style="margin-bottom:16px">রাইড বুক করতে আগে ${reg ? 'অ্যাকাউন্ট খুলুন' : 'লগইন করুন'}</p>
      <div class="seg pad"><button type="button" data-act="cauth" data-id="login" class="${reg ? '' : 'on'}">লগইন</button><button type="button" data-act="cauth" data-id="register" class="${reg ? 'on' : ''}">নতুন অ্যাকাউন্ট</button></div>
      <form class="card" data-form="${reg ? 'cregister' : 'clogin'}">
        ${reg ? '<label>আপনার নাম<input id="c-name" data-keep required minlength="2" maxlength="60" autocomplete="name" placeholder="পুরো নাম লিখুন"></label>' : ''}
        <label>মোবাইল নম্বর<input id="c-phone" data-keep required inputmode="numeric" maxlength="10" pattern="[6-9][0-9]{9}" autocomplete="tel-national" placeholder="১০ সংখ্যার মোবাইল নম্বর"></label>
        ${pwField('c-pass', reg ? 'শক্তিশালী পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)' : 'পাসওয়ার্ড', `required minlength="8" maxlength="72" autocomplete="${reg ? 'new-password' : 'current-password'}" placeholder="${reg ? 'অক্ষর ও সংখ্যা মিলিয়ে লিখুন' : 'আপনার পাসওয়ার্ড'}"`)}
        ${reg ? `<div id="pw-meter" class="pwmeter"><i><u></u></i><small>অক্ষর ও সংখ্যা মিলিয়ে কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড দিন</small></div>${pwField('c-pass2', 'পাসওয়ার্ড আবার লিখুন', 'required minlength="8" maxlength="72" autocomplete="new-password" placeholder="একই পাসওয়ার্ড আবার লিখুন"')}` : ''}
        ${reg ? `<label>রেফারেল কোড (ঐচ্ছিক — বন্ধুর কোড থাকলে দিন)<input id="c-refcode" data-keep maxlength="12" value="${esc(T.inviteRef || '')}" placeholder="যেমন: VR4K8M2P" style="text-transform:uppercase;font-weight:800"></label>` : ''}
        ${reg ? `<details class="optbox"><summary>＋ অতিরিক্ত তথ্য (ঐচ্ছিক — পরে প্রোফাইল থেকেও দিতে পারবেন)</summary>
          <label>ইমেল (ঐচ্ছিক)<input id="c-email" data-keep type="email" maxlength="120" autocomplete="email" placeholder="example@gmail.com"></label>
          <label>জন্ম তারিখ (ঐচ্ছিক)<input id="c-dob" data-keep type="date"></label>
          <label>ঠিকানা (ঐচ্ছিক)<input id="c-addr" data-keep maxlength="250" placeholder="গ্রাম / এলাকা, পোস্ট অফিস"></label>
          <label>ইমার্জেন্সি কন্টাক্ট নম্বর (ঐচ্ছিক)<input id="c-emg" data-keep inputmode="numeric" maxlength="14" placeholder="পরিবারের মোবাইল নম্বর"></label>
        </details>` : ''}
        <button class="btn big">${reg ? 'অ্যাকাউন্ট খুলুন' : 'লগইন করুন'}</button>
        ${!reg ? '<div class="center" style="margin-top:8px"><button type="button" class="link" data-act="forgot-ask">পাসওয়ার্ড ভুলে গেছেন? (OTP রিসেট)</button></div>' : ''}
      </form>
      ${V.DEMO ? '<button type="button" class="btn ghost big pad" data-act="demo-cust">ডেমো কাস্টমার হিসেবে ঢুকুন</button>' : ''}
      <div class="card"><p class="hint" style="margin:0 0 8px">অ্যাপের ভাষা বেছে নিন</p>${V.langPicker ? V.langPicker() : ''}</div>
      <p class="hint center pad">নিরাপদ এনক্রিপ্টেড পাসওয়ার্ড ও ৫ বার ভুলে অটো-লক সুরক্ষা যুক্ত।</p><p class="center" style="margin-top:4px"><a class="link" href="#terms">নিয়মাবলি ও গোপনীয়তা নীতি (Terms & Policy)</a></p></div>` };
  }
  const area = () => ({ lat: S.settings.center_lat, lng: S.settings.center_lng, radius: S.settings.radius_km });
  const inArea = p => V.straightKm(center(), p) <= S.settings.radius_km;
  const pt = (type, p) => ({ id: type, type, lat: p.lat, lng: p.lng });
  const key = (a, b) => [a.lat, a.lng, b.lat, b.lng].map(n => n.toFixed(5)).join(',');

  function recordPlaceHit(name) {
    const n = String(name || '').trim();
    if (n.length < 2) return;
    const h = read('vira_place_hits', {});
    h[n] = (Number(h[n]) || 0) + 1;
    ls.set('vira_place_hits', JSON.stringify(h));
    if (!V.DEMO) api.rpc('customer', 'hit_place', { p_name: n }).catch(() => {});
  }
  function remember(p) {
    const list = read('vira_recent', []).filter(x => V.straightKm(x, p) > .05);
    ls.set('vira_recent', JSON.stringify([{ name: p.name, sub: p.sub || '', lat: p.lat, lng: p.lng }].concat(list).slice(0, 5)));
    recordPlaceHit(p.name);
  }
  function setPlace(field, p) {
    T[field] = p; T.quote = null; T.query = ''; T.results = null;
    if (field === 'drop') remember(p);
  }
  async function useGps(field, quiet) {
    try {
      if (!quiet) toast('অবস্থান খোঁজা হচ্ছে…');
      const g = await V.locate(); T.me = g;
      let p; try { p = await V.geo.reverse(g.lat, g.lng); } catch (e) { p = { name: 'আমার বর্তমান অবস্থান', sub: '', lat: g.lat, lng: g.lng }; }
      if (quiet && T[field]) return false;
      setPlace(field, p); return true;
    } catch (e) { if (!quiet) toast(msg(e)); return false; }
  }
  let fromSearch = false;
  const toQuote = () => { const viaPin = route() === 'pin'; fromSearch = true; go('quote', viaPin); };
  function next() {
    if (T.pickup && T.drop) return toQuote();
    T.field = T.pickup ? 'drop' : 'pickup';
    if (route() === 'search') { render(); const e = $('#q-' + T.field); if (e) e.focus(); }
    else window.history.back();
  }
  function resetTrip() { T.pickup = T.drop = T.quote = null; T.gpsTried = false; Object.assign(T.form, blank()); }
  V.startPhone = () => { resetTrip(); T.phone = true; Object.assign(T.form, { name: '', phone: '', edit: false }); T.field = 'pickup'; go('search'); };
  V.endPhone = () => {
    if (!T.phone) return;
    T.phone = false; resetTrip(); Object.assign(T.form, { name: '', phone: '', edit: false });
  };
  async function getQuote() {
    const a = T.pickup, b = T.drop; if (!a || !b) return;
    const k = key(a, b);
    if (T.quote && T.quote.key === k && !T.quote.error) return;
    const q = T.quote = { key: k, loading: true };
    try { Object.assign(q, await V.geo.route(a, b), { loading: false }); }
    catch (e) { Object.assign(q, { loading: false, error: msg(e) }); }
    if (T.quote === q && route() === 'quote') render();
  }

  /* ---------- হোম (টপ ৫ মোস্ট-সার্চড পপুলার প্লেস + লাইভ রাইডার ম্যাপ) ---------- */
  const top = () => `<div class="float-top"><button class="fab" data-act="menu" aria-label="মেনু">${icon('menu')}</button><img class="brand" src="logo.jpg" alt="VIRA Ride"><a class="fab" href="${tel(S.settings.phone)}" aria-label="কল করুন">${icon('phone')}</a></div>`;
  const placeRow = (p, i, kind, act) => `<button type="button" class="place" data-act="${act}" data-id="${kind}:${i}"><span class="pic">${icon(kind === 'recent' ? 'clock' : 'pin')}</span><span><b>${esc(p.name || p.n)}</b>${p.sub ? `<small>${esc(p.sub)}</small>` : ''}</span>${T.pickup ? `<em>${kmText(V.straightKm(T.pickup, p))}</em>` : ''}</button>`;
  const saved = () => (S.settings.places || []).map(p => ({ name: p.n, lat: p.lat, lng: p.lng, sub: '' }));
  function topFivePlaces() {
    const all = saved();
    const localHits = read('vira_place_hits', {});
    const globalHits = {};
    (S.topPlaces || []).forEach(x => { if (x && x.n) globalHits[x.n.toLowerCase()] = Number(x.h) || 0; });
    return all.map((p, idx) => {
      const score = (globalHits[p.name.toLowerCase()] || 0) * 2 + (Number(localHits[p.name]) || 0);
      return { p, idx, score };
    }).sort((a, b) => b.score - a.score || a.idx - b.idx).slice(0, 5);
  }
  const activeRide = () => S.rides.find(b => OPEN.includes(b.status));
  const savedHomeWork = () => read('vira_hw', {});
  const setHomeWork = (k, p) => { const d = savedHomeWork(); if (p) d[k] = { name: p.name, sub: p.sub || '', lat: p.lat, lng: p.lng }; else delete d[k]; ls.set('vira_hw', JSON.stringify(d)); };
  function greetingText() {
    const h = new Date().getHours();
    return h >= 5 && h < 12 ? 'সুপ্রভাত' : h >= 12 && h < 17 ? 'শুভ দুপুর' : h >= 17 && h < 21 ? 'শুভ সন্ধ্যা' : 'শুভ রাত্রি';
  }
  const SEARCH_HINTS = ['কোথায় যাবেন?', 'বেলদা স্টেশন যাবেন?', 'বেলদা হাসপাতাল?', 'বেলদা কলেজ?', 'বেলদা বাজার?'];
  let hintIdx = 0;
  setInterval(() => {
    const el = $('#wherelbl');
    if (!el) return;
    hintIdx = (hintIdx + 1) % SEARCH_HINTS.length;
    el.classList.add('fade');
    setTimeout(() => {
      if (!document.getElementById('wherelbl')) return;
      el.textContent = V.tr ? V.tr(SEARCH_HINTS[hintIdx]) : SEARCH_HINTS[hintIdx];
      el.classList.remove('fade');
    }, 180);
  }, 3200);

  V.views.book = () => {
    if (needCustAuth()) return viewCustomerAuth();
    V.endPhone();
    const p = T.pickup, a = activeRide();
    const top5 = topFivePlaces();
    const recent = read('vira_recent', []).map((rp, i) => ({ p: rp, i })).filter(x => !top5.some(s => V.straightKm(s.p, x.p) < .05)).slice(0, 2);
    const markers = [];
    if (T.me) markers.push(pt('me', T.me));
    if (p && (!T.me || V.straightKm(p, T.me) > .05)) markers.push(pt('pickup', p));
    (S.nearRiders || []).slice(0, 12).forEach((r, i) => {
      if (r && r.lat != null && r.lng != null) markers.push({ id: 'nr' + i, type: 'rider', lat: r.lat, lng: r.lng });
    });
    const u = cust(), fname = u ? u.name.trim().split(/\s+/)[0] : '', hw = savedHomeWork();
    const refOn = S.settings.ref_enabled !== false, refAmt = S.settings.ref_discount ?? 10;
    const myCode = (u && u.referral_code) || '';
    const myBal = Number((u && u.ref_balance) || 0);
    const shareUrl = 'https://viraride.vercel.app/' + (myCode ? '?ref=' + encodeURIComponent(myCode) : '');
    const refText = `🏍️ VIRA Ride ব্যবহার করুন! বেলদা ও আশেপাশে দ্রুত ও নিরাপদ বাইক রাইড। সাইন-আপ করার সময় আমার রেফারেল কোড ${myCode} ব্যবহার করুন!\nঅ্যাপ লিংক: ${shareUrl}`;
    const nearCnt = (S.nearRiders || []).length;
    return {
      map: { markers, fit: p ? [[p.lat, p.lng]] : [], fitKey: 'home:' + (p ? p.lat.toFixed(5) + p.lng.toFixed(5) : S.settings.center_lat), zoom: p ? 15 : 14 },
      html: `${top()}<section class="sheet"><button class="locate" data-act="locate" aria-label="আমার অবস্থান">${icon('target')}</button>
        ${V.ads ? V.ads.tickerHtml() : ''}
        <div class="greet"><div><b>${greetingText()}${fname ? ', ' + esc(fname) : ''}!</b><small>আপনার পরবর্তী যাত্রা কোথায়?</small></div><span class="livepill"><i></i>${nearCnt ? nearCnt + ' ' : ''}রাইডার প্রস্তুত</span></div>
        ${a ? `<a class="live" href="#rides"><i></i><span><b>${headline(a)[0]}</b><small>${esc(a.drop_loc)}</small></span>দেখুন ›</a>` : ''}
        <button class="where shine" data-act="where">${icon('search')}<span id="wherelbl">${SEARCH_HINTS[hintIdx]}</span></button>
        <button class="pickrow" data-act="edit" data-id="pickup"><i></i><span><small>পিকআপ</small><b>${p ? esc(p.name) : T.gpsTried === 'busy' ? 'অবস্থান খোঁজা হচ্ছে…' : 'পিকআপ বেছে নিন'}</b></span><em>বদলান</em></button>
        ${p && !inArea(p) ? '<p class="warn">পিকআপ আমাদের সার্ভিস এলাকার বাইরে।</p>' : ''}
        <div class="svcs">
          <button type="button" data-act="svc" data-id="bike"><span>🏍️</span><b>বাইক রাইড</b><small>৩–৫ মিনিটে</small></button>
          <button type="button" data-act="svc" data-id="later"><span>🕒</span><b>শিডিউল</b><small>আগাম বুকিং</small></button>
          <button type="button" data-act="svc" data-id="parcel"><span>📦</span><b>পার্সেল</b><small>দ্রুত ডেলিভারি</small></button>
        </div>
        <div class="hwrow">
          <button type="button" class="hwbtn" data-act="hw" data-id="home"><span>🏠</span><div><b>বাড়ি</b><small>${hw.home ? esc(hw.home.name) : 'সেট করুন'}</small></div></button>
          <button type="button" class="hwbtn" data-act="hw" data-id="work"><span>💼</span><div><b>অফিস</b><small>${hw.work ? esc(hw.work.name) : 'সেট করুন'}</small></div></button>
        </div>
        ${top5.length ? `<div class="chips">${top5.map(x => `<button data-act="quick" data-id="saved:${x.idx}">${icon('pin')}${esc(x.p.name)}</button>`).join('')}</div>` : ''}
        ${recent.map(x => placeRow(x.p, x.i, 'recent', 'quick')).join('')}
        ${V.ads ? V.ads.bannersHtml() : ''}
        <div class="carousel">
          <div class="offer-slide s1"><b>⚡ সর্বনিম্ন ভাড়া ${money(S.settings.base_fare)}</b><small>${S.settings.base_km} km পর্যন্ত ${money(S.settings.base_fare)}, তারপর ₹${esc(S.settings.per_km)}/km</small></div>
          ${refOn ? `<div class="offer-slide s2"><b>🎁 রেফার করলে ${money(refAmt)} ছাড়</b><small>বন্ধুদের শেয়ার করুন ও প্রতি রাইডে বাঁচান</small></div>` : ''}
          <div class="offer-slide s3"><b>🛡️ ভেরিফায়েড লোকাল রাইডার</b><small>লাইভ ম্যাপ ট্র্যাকিং ও ২৪/৭ SOS সাপোর্ট</small></div>
        </div>
        ${refOn && myCode ? `<div class="refcard"><div><b>🎁 বন্ধুদের রেফার করুন</b><small>আপনার কোড: <b>${esc(myCode)}</b>${myBal > 0 ? ` · ব্যালেন্স: <b>${money(myBal)}</b>` : ''}</small></div><div style="display:flex;gap:6px"><button type="button" class="pill" data-act="copy-ref" data-id="${esc(myCode)}">কপি</button><a class="pill solid" ${ext} href="${wa('', refText)}">শেয়ার</a></div></div>` : ''}
        <div class="promo"><img src="hero.jpg" alt=""><div><b>Ride Smart. <em>Ride VIRA.</em></b><small>বেলদা ও আশেপাশে দ্রুত ও নিরাপদ বাইক রাইড</small></div></div>
      </section>`
    };
  };
  async function loadHomeLive() {
    if (V.DEMO) return;
    const [nr, tp] = await Promise.all([
      api.rpc('customer', 'nearby_riders').catch(() => null),
      api.rpc('customer', 'top_places').catch(() => null)
    ]);
    if (Array.isArray(nr)) S.nearRiders = nr;
    if (Array.isArray(tp)) S.topPlaces = tp;
  }
  V.enter.book = () => {
    try { const sp = new URLSearchParams(location.search); const rf = sp.get('ref'); if (rf) { T.inviteRef = rf.trim().toUpperCase().slice(0, 12); if (needCustAuth()) T.authTab = 'register'; } } catch (e) {}
    if (needCustAuth()) return;
    const u0 = cust();
    if (u0 && !V.DEMO) api.rpc('customer', 'customer_profile', { p_phone: u0.phone, p_token: u0.token }).then(pr => {
      if (pr && pr.phone) { ls.set(CUST_KEY, JSON.stringify(Object.assign({}, u0, pr))); if (route() === 'book') render(); }
    }).catch(() => {});
    loadHomeLive().then(() => { if (route() === 'book') render(); });
    if (V.ads) V.ads.load('customer').then(() => { if (route() === 'book') { render(); setTimeout(() => V.ads.showPopup(), 600); } });
    V.endPhone();
    if (!T.pickup && !T.gpsTried) {
      T.gpsTried = 'busy';
      useGps('pickup', true).then(() => { T.gpsTried = true; if (route() === 'book') render(); });
    }
  };

  /* ---------- স্মার্ট সার্চ ইঞ্জিন (ফাজি + বাংলা/বাংলিশ + ভয়েস + কম্প্যাক্ট লেআউট) ---------- */
  const SEARCH_ALIASES = {
    stn: 'station', stsn: 'station', statn: 'station', 'স্টেশন': 'station',
    hosp: 'hospital', hsptl: 'hospital', hspl: 'hospital', 'হাসপাতাল': 'hospital',
    clg: 'college', colg: 'college', coleg: 'college', 'কলেজ': 'college',
    schl: 'school', skul: 'school', skl: 'school', 'স্কুল': 'school', 'বিদ্যালয়': 'school', 'একাডেমি': 'academy',
    bazar: 'market', bazaar: 'market', bzr: 'market', mkt: 'market', mrkt: 'market', 'বাজার': 'market', 'মার্কেট': 'market',
    bs: 'bus', 'বাস': 'bus', stnd: 'stand', 'স্ট্যান্ড': 'stand',
    mandir: 'temple', mondir: 'temple', tample: 'temple', tmple: 'temple', 'মন্দির': 'temple',
    masjid: 'mosque', mosjid: 'mosque', 'মসজিদ': 'mosque',
    mor: 'more', 'মোড়': 'more', chowk: 'more', chawk: 'more', 'চক': 'more',
    rd: 'road', rod: 'road', 'রোড': 'road',
    rly: 'railway', rail: 'railway', 'রেল': 'railway',
    'বেলদা': 'belda', blda: 'belda', 'দাঁতন': 'dantan', 'কেশিয়াড়ি': 'keshiary', keshiari: 'keshiary',
    'নারায়ণগড়': 'narayangarh', 'সবং': 'sabang', 'এগরা': 'egra', 'খড়গপুর': 'kharagpur', kgp: 'kharagpur',
    'মেদিনীপুর': 'medinipur', midnapore: 'medinipur',
    'ব্যাংক': 'bank', 'ব্যাঙ্ক': 'bank', ps: 'police', thana: 'police', 'থানা': 'police',
    po: 'post', 'পোস্ট': 'post', 'পাম্প': 'pump', 'ঘাট': 'ghat', 'পাড়া': 'para', 'গ্রাম': 'gram', 'হাট': 'hat',
    bdo: 'block', 'ব্লক': 'block', 'ক্লিনিক': 'clinic', 'নার্সিং': 'nursing',
    'বাড়ি': 'home', bari: 'home', 'অফিস': 'office', work: 'office'
  };
  function normSearch(s) {
    return String(s || '').normalize('NFC').toLowerCase()
      .replace(/[.,/\-_()|:@#!?'"`]+/g, ' ')
      .split(/\s+/).filter(Boolean)
      .map(w => SEARCH_ALIASES[w] || w)
      .join(' ');
  }
  function looseKey(s) {
    return s.replace(/aa+/g, 'a').replace(/ee+/g, 'i').replace(/oo+/g, 'u')
      .replace(/ph/g, 'f').replace(/sh/g, 's').replace(/kh/g, 'k').replace(/gh/g, 'g')
      .replace(/bh/g, 'b').replace(/dh/g, 'd').replace(/th/g, 't').replace(/ch/g, 'c');
  }
  function editDist(a, b, maxD) {
    if (Math.abs(a.length - b.length) > maxD) return maxD + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]; let rowMin = i;
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
        cur.push(v); if (v < rowMin) rowMin = v;
      }
      if (rowMin > maxD) return maxD + 1;
      prev = cur;
    }
    return prev[b.length];
  }
  function smartScore(qRaw, nameRaw) {
    const qr = String(qRaw || '').trim().toLowerCase(), nr = String(nameRaw || '').trim().toLowerCase();
    if (!qr || !nr) return 0;
    if (nr === qr) return 120;
    if (nr.startsWith(qr)) return 96;
    const qn = normSearch(qr), nn = normSearch(nr);
    if (!qn || !nn) return 0;
    if (nn === qn) return 115;
    if (nn.startsWith(qn)) return 92;
    const nWords = nn.split(' '), qWords = qn.split(' ');
    if (nWords.some(w => w.startsWith(qn))) return 82;
    if (nr.includes(qr) || nn.includes(qn)) return 68;
    const ql = looseKey(qn), nl = looseKey(nn);
    if (nl.startsWith(ql)) return 74;
    if (nl.includes(ql)) return 60;
    const nlWords = nl.split(' ');
    let matched = 0, pts = 0;
    for (const qw of qWords) {
      const qwl = looseKey(qw);
      let best = 0;
      for (let k = 0; k < nWords.length; k++) {
        const nw = nWords[k], nwl = nlWords[k];
        if (nw === qw || nwl === qwl) best = Math.max(best, 26);
        else if (nw.startsWith(qw) || nwl.startsWith(qwl)) best = Math.max(best, 22);
        else if (qw.length >= 2 && (nw.includes(qw) || nwl.includes(qwl))) best = Math.max(best, 16);
        else if (qw.length >= 3) {
          const maxD = qw.length >= 6 ? 2 : 1;
          const d = Math.min(editDist(qw, nw.slice(0, qw.length + maxD), maxD), editDist(qwl, nwl.slice(0, qwl.length + maxD), maxD));
          if (d <= maxD) best = Math.max(best, d === 1 ? 15 : 11);
        }
      }
      if (best > 0) { matched++; pts += best; }
    }
    if (matched === qWords.length && matched > 0) return Math.min(78, 30 + pts);
    if (qWords.length > 1 && matched >= Math.ceil(qWords.length * 0.6)) return Math.min(52, 18 + pts);
    return 0;
  }
  function smartLocalSearch(q) {
    const refPt = T.pickup || T.me || center();
    const localHits = read('vira_place_hits', {});
    const globalHits = {};
    (S.topPlaces || []).forEach(x => { if (x && x.n) globalHits[x.n.toLowerCase()] = Number(x.h) || 0; });
    const out = [];
    const pushIf = (p, idx, kind, bonus) => {
      const sc = smartScore(q, p.name + (p.sub ? ' ' + p.sub : ''));
      if (sc <= 0) return;
      const hits = (globalHits[(p.name || '').toLowerCase()] || 0) * 2 + (Number(localHits[p.name]) || 0);
      const km = refPt && p.lat != null ? V.straightKm(refPt, p) : 10;
      const prox = Math.max(0, 8 - km * 0.5);
      out.push({ p, i: idx, kind, score: sc + Math.min(18, hits * 1.5) + prox + (bonus || 0) });
    };
    const hw = savedHomeWork();
    if (hw.home) pushIf({ name: 'বাড়ি · ' + hw.home.name, sub: hw.home.sub || '', lat: hw.home.lat, lng: hw.home.lng }, 'home', 'hw', 10);
    if (hw.work) pushIf({ name: 'অফিস · ' + hw.work.name, sub: hw.work.sub || '', lat: hw.work.lat, lng: hw.work.lng }, 'work', 'hw', 10);
    saved().forEach((p, i) => pushIf(p, i, 'saved', 4));
    read('vira_recent', []).forEach((p, i) => {
      if (!out.some(x => V.straightKm(x.p, p) < .06)) pushIf(p, i, 'recent', 2);
    });
    return out.sort((a, b) => b.score - a.score).slice(0, 12);
  }
  let voiceRec = null;
  function startVoice(field) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { toast('এই ব্রাউজারে ভয়েস সার্চ সাপোর্ট নেই'); return; }
    try { if (voiceRec) voiceRec.abort(); } catch (e) {}
    T.field = field;
    const rec = voiceRec = new SR();
    const lg = V.lang ? V.lang() : 'bn';
    rec.lang = lg === 'en' ? 'en-IN' : lg === 'hi' ? 'hi-IN' : 'bn-IN';
    rec.interimResults = false; rec.maxAlternatives = 1;
    const btn = document.querySelector(`.qmic[data-id="${field}"]`);
    if (btn) btn.classList.add('listening');
    toast('🎤 বলুন, শোনা হচ্ছে…');
    rec.onresult = ev => {
      const txt = ev.results && ev.results[0] && ev.results[0][0] ? ev.results[0][0].transcript.trim() : '';
      if (txt) {
        const inp = document.getElementById('q-' + field);
        if (inp) { inp.value = txt; inp.focus(); }
        typed(txt);
      }
    };
    rec.onerror = () => toast('ভয়েস শোনা যায়নি, আবার চেষ্টা করুন');
    rec.onend = () => { if (btn) btn.classList.remove('listening'); voiceRec = null; };
    try { rec.start(); } catch (e) { if (btn) btn.classList.remove('listening'); toast('ভয়েস সার্চ চালু হয়নি'); }
  }
  function quickLocBar() {
    return `<div class="quick-loc"><button type="button" class="qlbtn" data-act="gps">${icon('target')}<span>বর্তমান অবস্থান</span></button><button type="button" class="qlbtn" data-act="onmap">${icon('map')}<span>ম্যাপে বেছে নিন</span></button></div>`;
  }
  function resultsHtml() {
    const q = T.query.trim();
    if (q) {
      const local = smartLocalSearch(q);
      const online = Array.isArray(T.results) ? T.results.filter(r => !local.some(x => V.straightKm(x.p, r) < .08)) : null;
      return `${local.length ? `<h4>সাজেশন ও জনপ্রিয় জায়গা</h4>${local.map(x => placeRow(x.p, x.i, x.kind, 'choose')).join('')}` : ''}
        ${q.length >= 3 ? `<h4>ম্যাপের ফলাফল</h4>${T.searching ? '<p class="hint">খোঁজা হচ্ছে…</p>' : online === null ? '' : online.length ? online.map((p, i) => placeRow(p, T.results.indexOf(p), 'found', 'choose')).join('') : !local.length ? '<p class="hint">কিছু পাওয়া যায়নি। নিচে "ম্যাপে বেছে নিন" ব্যবহার করুন।</p>' : '<p class="hint">আর কোনো ফলাফল নেই।</p>'}` : !local.length ? '<p class="hint">ম্যাপে খুঁজতে কমপক্ষে ৩টি অক্ষর লিখুন</p>' : ''}
        ${quickLocBar()}`;
    }
    const own = topFivePlaces().map(x => ({ p: x.p, i: x.idx }));
    const recent = read('vira_recent', []);
    return `${quickLocBar()}
      ${own.length ? `<h4>জনপ্রিয় জায়গা</h4>${own.map(x => placeRow(x.p, x.i, 'saved', 'choose')).join('')}` : ''}
      ${recent.length ? `<h4>সাম্প্রতিক</h4>${recent.map((p, i) => placeRow(p, i, 'recent', 'choose')).join('')}` : ''}`;
  }
  const showResults = () => { const el = $('#results'); if (el) el.innerHTML = V.tr ? V.tr(resultsHtml()) : resultsHtml(); };
  let searchT, seq = 0;
  function typed(text) {
    T.query = text; T[T.field] = null; T.quote = null;
    clearTimeout(searchT); const n = ++seq, q = text.trim();
    T.results = null; T.searching = q.length >= 3; showResults();
    if (q.length < 3) return;
    searchT = setTimeout(async () => {
      let res = [];
      try { res = await V.geo.search(q, area()); } catch (e) { toast(msg(e)); }
      if (n !== seq) return;
      T.results = res; T.searching = false; showResults();
    }, 380);
  }
  V.views.search = () => {
    if (needCustAuth()) return viewCustomerAuth();
    const box = (f, label) => `<label class="qbox ${f}"><i></i><input id="q-${f}" data-q="${f}" autocomplete="off" aria-label="${label}" placeholder="${label}" value="${esc(T.field === f && T.query ? T.query : T[f] ? T[f].name : '')}">${T[f] ? `<button type="button" data-act="clear" data-id="${f}" aria-label="মুছুন">✕</button>` : ''}<button type="button" class="qmic" data-act="voice" data-id="${f}" aria-label="ভয়েস সার্চ">🎤</button></label>`;
    return { html: `<div class="page">${header(T.phone ? 'ফোন বুকিং' : 'আপনার যাত্রা')}<div class="qwrap">${box('pickup', 'পিকআপ কোথা থেকে?')}${box('drop', 'কোথায় যাবেন?')}</div>
      <div id="results">${resultsHtml()}</div>${T.pickup && T.drop ? '<button class="btn big pad" data-act="next">দূরত্ব ও ভাড়া দেখুন</button>' : ''}</div>` };
  };
  V.enter.search = () => { T.query = ''; T.results = null; T.searching = false; setTimeout(() => { const e = $('#q-' + T.field); if (e && !T[T.field]) e.focus(); }, 60); };

  /* ---------- ম্যাপে পিন ---------- */
  let pinT, pinSeq = 0;
  function pinMoved(c) {
    const P = T.pin; if (!P) return;
    if (P.place && V.straightKm(P.place, c) < .008) return;
    P.place = null; P.at = c; const n = ++pinSeq; clearTimeout(pinT);
    const set = (a, b, ok) => { const x = $('#pinname'), y = $('#pinsub'), z = $('#pinok'); if (x) x.textContent = V.tr ? V.tr(a) : a; if (y) y.textContent = V.tr ? V.tr(b) : b; if (z) z.disabled = !ok; };
    set('জায়গার নাম খোঁজা হচ্ছে…', '', false);
    pinT = setTimeout(async () => {
      let p; try { p = await V.geo.reverse(c.lat, c.lng); } catch (e) { p = { name: 'ম্যাপে বাছা জায়গা', sub: `${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}`, lat: c.lat, lng: c.lng }; }
      if (n !== pinSeq || T.pin !== P) return;
      const coords = `${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}`;
      P.place = p; set(p.name, p.sub && p.sub !== coords ? `${p.sub} · ${coords}` : coords, true);
    }, 600);
  }
  V.openPin = (target, init) => {
    const cur = (init && init.lat != null && init.lng != null) ? init : (target !== 'place' && T[target] || T.pickup || T.me || center());
    const coords = `${Number(cur.lat).toFixed(5)}, ${Number(cur.lng).toFixed(5)}`;
    const editIdx = init && init.idx != null ? Number(init.idx) : null;
    const editName = init && init.name ? String(init.name) : '';
    T.pin = {
      target, start: { lat: Number(cur.lat), lng: Number(cur.lng) }, id: Date.now(),
      editIdx, editName,
      place: editIdx != null ? { name: editName, sub: coords, lat: Number(cur.lat), lng: Number(cur.lng) } : null
    };
    go('pin', target !== 'place' && route() === 'quote');
  };
  V.views.pin = () => {
    if (needCustAuth()) return viewCustomerAuth();
    const P = T.pin; if (!P) { setTimeout(() => go('book', true)); return null; }
    const isEditPlace = P.target === 'place' && P.editIdx != null;
    const title = P.target === 'pickup' ? 'পিকআপ পয়েন্ট ঠিক করুন' : P.target === 'drop' ? 'গন্তব্য ঠিক করুন' : P.target === 'home' ? 'বাড়ির ঠিকানা সেট করুন' : P.target === 'work' ? 'অফিসের ঠিকানা সেট করুন' : isEditPlace ? 'জনপ্রিয় জায়গা এডিট করুন' : 'নতুন জনপ্রিয় জায়গা';
    return {
      pin: P.target,
      map: { markers: [], fit: [[P.start.lat, P.start.lng]], fitKey: 'pin:' + P.id, zoom: 17, onMove: pinMoved },
      html: `<div class="float-top"><button class="fab" data-act="back" aria-label="পিছনে">${icon('back')}</button><span class="tip">ম্যাপ সরিয়ে পিন বসান</span><button class="fab" data-act="pingps" aria-label="আমার অবস্থান">${icon('target')}</button></div>
        <div class="centerpin ${P.target}" aria-hidden="true"><b></b><i></i></div>
        <section class="sheet"><h2>${title}</h2>
        <form data-form="pinjump" style="display:flex;gap:8px;margin-bottom:8px"><input id="pincoord" data-keep style="flex:1;margin:0;font-size:14px" placeholder="কোঅর্ডিনেট (22.071, 87.336) বা DIGIPIN" aria-label="কোঅর্ডিনেট বা DIGIPIN"><button class="btn" style="padding:10px 14px;white-space:nowrap">পিন করুন</button></form>
        <div class="addr"><b id="pinname">${esc(P.place ? P.place.name : 'জায়গার নাম খোঁজা হচ্ছে…')}</b><small id="pinsub">${esc(P.place ? P.place.sub : '')}</small></div>
        ${P.target === 'place' ? `<input id="pinlabel" data-keep maxlength="60" value="${esc(P.editName || '')}" placeholder="জায়গার নাম, যেমন: বেলদা হাসপাতাল" aria-label="জায়গার নাম">` : ''}
        <button class="btn big" id="pinok" data-act="pinok" ${P.place ? '' : 'disabled'}>${isEditPlace ? 'আপডেট সেভ করুন' : 'এই জায়গা কনফার্ম করুন'}</button></section>`
    };
  };

  /* ---------- দূরত্ব, ভাড়া ও কনফার্ম ---------- */
  const dtLocal = ms => { const d = new Date(ms - new Date().getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };
  const field = (k, label, attrs) => `<label>${label}<input id="f-${k}" data-f="${k}" value="${esc(T.form[k])}" ${attrs || ''}></label>`;
  const seg = (act, value, items) => `<div class="seg">${items.map(([v, l]) => `<button type="button" data-act="${act}" data-id="${v}" class="${value === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  V.views.quote = () => {
    if (needCustAuth()) return viewCustomerAuth();
    const a = T.pickup, b = T.drop;
    if (!a || !b) { setTimeout(() => go(V.APP_HOME, true)); return null; }
    const q = T.quote || { loading: true }, f = T.form, s = S.settings;
    const ready = q.km !== undefined && !q.loading && !q.error;
    const problem = !inArea(a) ? V.ERR.outside_area : V.straightKm(a, b) < .05 ? V.ERR.same_place : ready && q.km > s.max_km ? `${s.max_km} km-এর বেশি দূরত্বের জন্য সরাসরি কল করুন।` : '';
    const rawFare = ready ? fareFor(q.km) : 0;
    const nChg = ready && nightCharge ? nightCharge(rawFare, f.later && f.at ? f.at : null) : 0;
    const subFare = rawFare + nChg;
    const uNow = T.phone ? null : cust(), refBal = Number((uNow && uNow.ref_balance) || 0);
    const minRefFare = Number(s.ref_min_fare ?? 30), minRefKm = Number(s.ref_min_km ?? 2);
    const refEligible = ready && !T.phone && refBal > 0 && subFare >= minRefFare && Number(q.km) >= minRefKm;
    const promoDisc = ready && f.promoApplied ? Math.min(Math.max(0, subFare - 10), Number(f.promoApplied.discount || 0)) : 0;
    const refDisc = refEligible && f.use_ref ? Math.min(refBal, Math.max(0, subFare - promoDisc - 10)) : 0;
    const discAmt = promoDisc + refDisc;
    const fare = ready ? Math.max(10, subFare - discAmt) : 0;
    const isParcel = f.service === 'parcel';
    const nightNotice = nChg > 0 ? `<div class="warn" style="margin:6px 0">🌙 রাতের সময় (${String(s.night_start ?? 22).padStart(2, '0')}:00–${String(s.night_end ?? 5).padStart(2, '0')}:00) হওয়ায় +${money(nChg)} নাইট চার্জ যুক্ত হয়েছে।</div>` : '';
    const breakHtml = `${nightNotice}<div class="farebreak">
      <div><span>মূল রাইড ভাড়া (${q.km} km)</span><b>${money(rawFare)}</b></div>
      ${nChg > 0 ? `<div class="night"><span>🌙 নাইট চার্জ${s.night_type === 'percent' ? ' (' + s.night_val + '%)' : ''}</span><b>+${money(nChg)}</b></div>` : ''}
      ${promoDisc > 0 ? `<div class="disc"><span>🎟️ প্রোমো (${esc(f.promoApplied.code)})</span><b>−${money(promoDisc)}</b></div>` : ''}
      ${refDisc > 0 ? `<div class="disc"><span>🎁 ওয়ালেট ডিসকাউন্ট</span><b>−${money(refDisc)}</b></div>` : ''}
      <div class="tot"><span>মোট প্রদেয় ভাড়া</span><b>${money(fare)}</b></div></div>`;
    const promoHtml = f.promoApplied
      ? `<div class="promo-bar"><span>✓ প্রোমো <b>${esc(f.promoApplied.code)}</b> (−${money(promoDisc)})</span><button type="button" class="link red" data-act="clear-promo">সরান</button></div>`
      : f.promoOpen
        ? `<div class="promo-mini"><input id="f-promo" data-f="promo" maxlength="24" value="${esc(f.promo || '')}" placeholder="প্রোমো কোড লিখুন" aria-label="প্রোমো কোড"><button type="button" class="btn" data-act="apply-promo">অ্যাপ্লাই</button><button type="button" class="btn ghost" data-act="toggle-promo">✕</button></div>`
        : `<div class="promo-bar"><span>🎟️ প্রোমো কোড আছে?</span><button type="button" class="link" data-act="toggle-promo">যোগ করুন</button></div>`;
    const refBalHtml = !T.phone && refBal > 0
      ? (refEligible
        ? `<label class="check" style="margin:6px 0;font-size:13px"><input type="checkbox" data-act="toggle-refbal" ${f.use_ref ? 'checked' : ''}> 🎁 ওয়ালেট ডিসকাউন্ট প্রযোজ্য (${money(refDisc)} ছাড়)</label>`
        : `<p class="hint" style="margin:4px 0;font-size:12px">🎁 ওয়ালেট ডিসকাউন্ট (${money(refBal)}) ন্যূনতম ${money(minRefFare)} ভাড়া ও ${minRefKm} km দূরত্বের বুকিংয়ে প্রযোজ্য।</p>`)
      : '';
    const parcelBox = isParcel ? `<div class="card" style="margin:8px 0;background:var(--soft2)"><h4 style="margin-top:0">📦 পার্সেল রিসিভারের তথ্য (যিনি গ্রহণ করবেন)</h4>
      ${field('receiver_name', 'রিসিভারের নাম', 'required minlength="2" maxlength="60" placeholder="যার কাছে পার্সেল যাবে তার নাম"')}
      ${field('receiver_phone', 'রিসিভারের মোবাইল নম্বর', 'required inputmode="numeric" maxlength="10" pattern="[6-9][0-9]{9}" placeholder="১০ সংখ্যার মোবাইল নম্বর"')}
      </div>` : '';
    let body;
    if (problem) body = `<p class="warn">${problem}</p><div class="row"><button class="btn ghost" data-act="edit" data-id="drop">জায়গা বদলান</button><a class="btn" href="${tel(s.phone)}">কল করুন</a></div>`;
    else if (q.error) body = `<p class="warn">${esc(q.error)}</p><div class="row"><button class="btn ghost" data-act="retry">আবার চেষ্টা</button><a class="btn" href="${tel(s.phone)}">ফোনে বুক করুন</a></div>`;
    else if (!ready) body = '<div class="loading"><i></i><p>রাস্তা ধরে দূরত্ব বের করা হচ্ছে…</p></div>';
    else body = `<div class="ridecard"><span class="bikeic">${isParcel ? '📦' : icon('bike')}</span><span><b>${isParcel ? 'VIRA পার্সেল ডেলিভারি' : 'VIRA বাইক'}</b><small><strong>${q.km} km</strong> · প্রায় ${q.mins} মিনিট${nChg > 0 ? ' · 🌙 নাইট' : ''}</small></span><em>${money(fare)}</em></div>
      ${breakHtml}
      <form data-form="book">
      ${seg('set-svc', isParcel ? 'parcel' : 'bike', [['bike', '🏍️ বাইক রাইড'], ['parcel', '📦 পার্সেল']])}
      ${parcelBox}
      ${seg('later', f.later ? '1' : '0', [['0', 'এখনই'], ['1', 'পরে']])}${f.later ? field('at', 'কখন যাবেন?', `type="datetime-local" min="${dtLocal(Date.now())}" max="${dtLocal(Date.now() + 30 * 86400000)}" required`) : ''}
      ${seg('pay', f.pay, [['cash', 'ক্যাশ'], ['upi', 'UPI']])}
      ${promoHtml}${refBalHtml}
      <button type="button" class="link" data-act="more">${f.more ? '− কম দেখান' : '+ রাইডারের জন্য নোট'}</button>
      ${f.more ? field('note', isParcel ? 'পার্সেলের বিবরণ / নোট' : 'রাইডারের জন্য নোট', 'maxlength="300" placeholder="ল্যান্ডমার্ক, পার্সেলের বিবরণ…"') : ''}
      ${T.phone ? `<div class="two">${field('name', 'কাস্টমারের নাম', 'required maxlength="60" autocomplete="name"')}${field('phone', 'মোবাইল নম্বর', 'required inputmode="numeric" maxlength="10" pattern="[6-9][0-9]{9}" autocomplete="tel-national"')}</div>` : ''}
      <button class="btn big confirm">${T.phone ? 'বুকিং যোগ করুন' : isParcel ? 'পার্সেল বুকিং কনফার্ম করুন' : 'বুকিং কনফার্ম করুন'} · ${money(fare)}</button></form>
      <p class="hint center">${s.free_wait_mins || 5} মিনিট ফ্রি ওয়েটিং${s.wait_per_min ? `, তারপর ₹${s.wait_per_min}/মিনিট` : ''}</p>`;
    return {
      map: { markers: [pt('pickup', a), pt('drop', b)], path: ready ? q.path : null, fit: (ready ? q.path : []).concat([[a.lat, a.lng], [b.lat, b.lng]]), fitKey: 'quote:' + key(a, b) + ready },
      html: `<div class="float-top"><button class="fab" data-act="back" aria-label="পিছনে">${icon('back')}</button></div>
        <section class="sheet tall">${trip({ pickup: a.name, drop_loc: b.name }, 'edit')}${body}</section>`
    };
  };
  V.enter.quote = () => {
    setTimeout(getQuote);
    api.rpc('customer', 'get_settings').then(s => { if (s) { S.settings = s; if (route() === 'quote') render(); } }).catch(() => {});
    const u = cust();
    if (u && !V.DEMO) api.rpc('customer', 'customer_profile', { p_phone: u.phone, p_token: u.token }).then(pr => {
      if (pr && pr.phone) { ls.set(CUST_KEY, JSON.stringify(Object.assign({}, u, pr))); if (route() === 'quote') render(); }
    }).catch(() => {});
  };

  V.forms.pinjump = () => {
    const P = T.pin; if (!P) return;
    const pt = V.parseLocInput(val('pincoord'));
    if (!pt) { toast('সঠিক কোঅর্ডিনেট (যেমন: 22.0714, 87.3369) বা ১০ অক্ষরের DIGIPIN দিন'); return; }
    P.place = null;
    V.map.recenter(pt, 18);
    pinMoved({ lat: pt.lat, lng: pt.lng });
    toast(pt.kind === 'digipin' ? `DIGIPIN ${pt.code}-এ পিন বসানো হয়েছে` : 'কোঅর্ডিনেটে পিন বসানো হয়েছে');
  };
  V.forms.clogin = async () => {
    const u = await api.rpc('customer', 'customer_login', { p_phone: val('c-phone'), p_password: document.getElementById('c-pass').value });
    if (!u || !u.ok) throw new Error((u && u.error) || 'bad_login');
    ls.set(CUST_KEY, JSON.stringify({ name: u.name, phone: u.phone, token: u.token, email: u.email || null, dob: u.dob || null, address: u.address || null, emergency_contact: u.emergency_contact || null, photo_url: u.photo_url || null, referral_code: u.referral_code || null, ref_balance: Number(u.ref_balance || 0) }));
    toast('স্বাগতম, ' + u.name + '!'); V.enter.book(); render();
  };
  V.forms.cregister = async () => {
    const pw = document.getElementById('c-pass').value, pw2 = document.getElementById('c-pass2').value;
    if (pw !== pw2) throw new Error('pass_mismatch');
    const u = await api.rpc('customer', 'customer_register', {
      p_name: val('c-name'), p_phone: val('c-phone'), p_password: pw,
      p_email: val('c-email') || null, p_dob: val('c-dob') || null,
      p_address: val('c-addr') || null, p_emergency: val('c-emg') || null, p_ref_code: val('c-refcode').toUpperCase() || null
    });
    ls.set(CUST_KEY, JSON.stringify(u)); toast('অ্যাকাউন্ট তৈরি হয়েছে!'); V.enter.book(); render();
  };
  V.forms.cprofile = async () => {
    const u = cust(); if (!u) return;
    const args = {
      p_phone: u.phone, p_token: u.token, p_name: val('cp-name'),
      p_email: val('cp-email') || null, p_dob: val('cp-dob') || null,
      p_address: val('cp-addr') || null, p_emergency: val('cp-emg') || null
    };
    if (T.custPhotoDraft !== undefined) args.p_photo = T.custPhotoDraft;
    const out = await api.rpc('customer', 'customer_update_profile', args);
    ls.set(CUST_KEY, JSON.stringify(out));
    T.custPhotoDraft = undefined;
    toast('প্রোফাইল আপডেট হয়েছে!'); render();
  };
  V.forms['recv-verify'] = async form => {
    const bid = form.dataset.id, rt = form.dataset.rt, ph = val('rv-phone');
    const res = await api.rpc('customer', 'receiver_parcel_view', { p_id: bid, p_rtoken: rt, p_phone: ph });
    if (!res || !res.ok) throw new Error((res && res.error) || 'রিসিভারের মোবাইল নম্বর মেলেনি');
    T.recvData = { bid, data: res }; render();
  };
    V.forms['forgot-req'] = async () => {
    const ph = val('fp-phone');
    const res = await api.rpc('customer', 'customer_request_reset_otp', { p_phone: ph });
    if (!res || !res.ok) throw new Error((res && res.error) || 'bad_phone');
    toast('OTP পাঠানো হয়েছে! SMS / WhatsApp চেক করুন।');
    modal(`<h3>🔑 নতুন পাসওয়ার্ড সেট করুন</h3><p class="hint">মোবাইল: <b>${esc(ph)}</b> · ৬ সংখ্যার OTP দিন (১০ মিনিট বৈধ)</p>
      <form data-form="forgot-set" data-id="${esc(ph)}">
        <label>৬ সংখ্যার OTP<input id="fp-otp" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" required placeholder="123456"></label>
        ${pwField('fp-new', 'নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)', 'required minlength="8" maxlength="72" autocomplete="new-password" placeholder="অক্ষর ও সংখ্যা মিলিয়ে লিখুন"')}
        ${pwField('fp-new2', 'পাসওয়ার্ড আবার লিখুন', 'required minlength="8" maxlength="72" autocomplete="new-password"')}
        <button class="btn big">পাসওয়ার্ড রিসেট ও লগইন</button>
      </form>`);
  };
  V.forms['forgot-set'] = async form => {
    const ph = form.dataset.id, pw = document.getElementById('fp-new').value, pw2 = document.getElementById('fp-new2').value;
    if (pw !== pw2) throw new Error('pass_mismatch');
    const u = await api.rpc('customer', 'customer_reset_password_otp', { p_phone: ph, p_otp: val('fp-otp'), p_new: pw });
    if (!u || !u.ok) throw new Error((u && u.error) || 'wrong_otp');
    ls.set(CUST_KEY, JSON.stringify({ name: u.name, phone: u.phone, token: u.token, email: u.email || null, dob: u.dob || null, address: u.address || null, emergency_contact: u.emergency_contact || null, photo_url: u.photo_url || null, referral_code: u.referral_code || null, ref_balance: Number(u.ref_balance || 0) }));
    V.closeModal(); toast('পাসওয়ার্ড রিসেট ও লগইন সম্পন্ন!'); V.enter.book(); render();
  };
  V.forms.chpass = async () => {
    const u = cust(); if (!u) return;
    const oldPw = document.getElementById('cp-old').value, newPw = document.getElementById('cp-new').value, newPw2 = document.getElementById('cp-new2').value;
    if (newPw !== newPw2) throw new Error('pass_mismatch');
    const out = await api.rpc('customer', 'customer_change_password', { p_phone: u.phone, p_token: u.token, p_old: oldPw, p_new: newPw });
    ls.set(CUST_KEY, JSON.stringify(out));
    ['cp-old', 'cp-new', 'cp-new2'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    toast('পাসওয়ার্ড বদলানো হয়েছে!');
  };
  V.forms.book = async () => {
    const a = T.pickup, b = T.drop, q = T.quote, f = T.form, phone = T.phone, u = phone ? null : cust();
    if (!phone && !u) { render(); return; }
    if (!q || q.km === undefined || q.key !== key(a, b)) return;
    const cname = phone ? f.name.trim() : u.name, cphone = phone ? f.phone.trim() : u.phone;
    const args = { p_name: cname, p_phone: cphone, p_pickup: a.name.slice(0, 200), p_drop: b.name.slice(0, 200), p_km: q.km, p_mins: q.mins,
      p_lat: a.lat, p_lng: a.lng, p_dlat: b.lat, p_dlng: b.lng, p_when: f.later && f.at ? new Date(f.at).toISOString() : null,
      p_note: f.note.trim() || null, p_ref: null, p_pay: f.pay, p_promo: (f.promoApplied && f.promoApplied.code) || null,
      p_service: f.service === 'parcel' ? 'parcel' : 'bike',
      p_receiver_name: f.service === 'parcel' ? f.receiver_name.trim() : null,
      p_receiver_phone: f.service === 'parcel' ? f.receiver_phone.trim() : null,
      p_use_ref: !phone && !!f.use_ref, p_token: u ? u.token : null };
    const out = await api.rpc(phone ? 'admin' : 'customer', 'create_booking', args);
    const path = q.path.filter((_, i, l) => i % Math.ceil(l.length / 200) === 0 || i === l.length - 1);
    if (phone) {
      V.endPhone(); S.adminVer = null; S.adminTab = 'bookings'; S.filter = 'live';
      toast('বুকিং যোগ হলো · ' + out.code); go('admin', true); return;
    }
    if (u && out && out.ref_used > 0) { ls.set(CUST_KEY, JSON.stringify(Object.assign({}, u, { ref_balance: Math.max(0, Number(u.ref_balance || 0) - Number(out.ref_used || 0)) }))); }
    resetTrip();
    ls.set(RIDES_KEY, JSON.stringify([{ id: out.id, token: out.token, path }].concat(myRides()).slice(0, 20)));
    if (V.sfx) V.sfx('booked');
    if (V.confetti) V.confetti();
    T.track = out.id; T.list = false; S.rides = [];
    S.pending = `<div class="center"><div class="tick">✓</div><h3>বুকিং কনফার্ম হয়েছে</h3><p>${esc(out.code)} · ${args.p_km} km · <b>${money(out.fare)}</b></p></div>
      <a class="btn wa big" ${ext} data-act="close" href="${wa(S.settings.phone, `নতুন বুকিং ${out.code}\nনাম: ${args.p_name}\nমোবাইল: ${args.p_phone}\nপিকআপ: ${args.p_pickup}\n${mapPoint(a.lat, a.lng)}\nগন্তব্য: ${args.p_drop}\n${mapPoint(b.lat, b.lng)}\n${args.p_km} km | ${money(out.fare)}\nসময়: ${args.p_when ? when(args.p_when) : 'এখনই'}`)}">${icon('chat')} WhatsApp-এও জানান</a><button class="btn ghost big" data-act="close">রাইড ট্র্যাক করুন</button>`;
    go('rides', true);
  };

  /* ---------- রাইড ট্র্যাকিং ---------- */
  V.polls.rides = { ms: 5000, run: async () => {
    const mine = myRides().slice(0, 8), old = Object.fromEntries(S.rides.map(b => [b.id, b]));
    const got = await Promise.all(mine.map(m => {
      const o = old[m.id];
      if (o && (o.status === 'cancelled' || (o.status === 'completed' && o.rating))) return o;
      return api.rpc('customer', 'track_booking', { p_id: m.id, p_token: m.token });
    }));
    const freshRides = got.filter(Boolean);
    freshRides.forEach(b => {
      const prev = old[b.id]; if (!prev) return;
      if (['new', 'forwarded'].includes(prev.status) && b.status === 'accepted') { if (V.sfx) V.sfx('accepted'); toast('🔔 রাইডার আপনার রাইড গ্রহণ করেছেন!'); }
      else if (['new', 'forwarded'].includes(prev.status) && b.status === 'cancelled' && !autoCancelDone.has(b.id)) {
        autoCancelDone.add(b.id);
        modal(`<div class="center"><div style="font-size:44px;margin-bottom:6px">😔</div><h3>কোনো রাইডার অ্যাভেলেবল নেই</h3><p class="note" style="margin:10px 0 14px">দুঃখিত, এই মুহূর্তে কোনো রাইডার অ্যাভেলেবল না থাকায় আপনার বুকিং (${esc(b.code)}) বাতিল করা হয়েছে। অনুগ্রহ করে একটু পরে আবার চেষ্টা করুন।</p><button class="btn big" data-act="close">ঠিক আছে</button></div>`);
      }
      else if (!prev.arrived_at && b.arrived_at && b.status === 'accepted') { if (V.sfx) V.sfx('arrived'); toast('🔔 রাইডার পিকআপ পয়েন্টে পৌঁছে গেছেন!'); }
      else if (prev.status !== 'completed' && b.status === 'completed') { if (V.sfx) V.sfx('done'); }
    });
    S.rides = freshRides;
    if (mine.length && !S.rides.length) ls.set(RIDES_KEY, '[]');
  } };
  V.polls.book = { ms: 15000, run: async () => { await loadHomeLive(); if (myRides().length) await V.polls.rides.run(); } };

  function riderBox(b) {
    const r = b.rider; if (!r) return '';
    return `<div class="person">${ava(r.name, r.photo_url)}<div><b>${esc(r.name)} ${r.verified ? '<span class="vbadge">✓ Verified</span>' : ''}</b><span class="plate">${esc(r.vehicle_no)}</span>${r.bike_model ? `<small>${esc(r.bike_model)}</small>` : ''}</div>
      ${r.phone ? `<a class="round" href="${tel(r.phone)}" aria-label="রাইডারকে কল">${icon('phone')}</a><a class="round g" ${ext} href="${wa('', `আমি VIRA Ride-এ যাচ্ছি (${b.code})\nরাইডার: ${r.name}, ${r.vehicle_no}\n${b.pickup} → ${b.drop_loc}`)}" aria-label="যাত্রার তথ্য শেয়ার">${icon('go')}</a>` : ''}</div>`;
  }
  function headline(b) {
    const r = b.rider || {}, has = r.lat != null;
    const age = has ? Math.floor((Date.now() - new Date(r.loc_at)) / 60000) : 0;
    const far = to => { if (!has) return 'রাইডারের লাইভ অবস্থান এখনো পাওয়া যায়নি'; if (age >= 2) return `রাইডারের শেষ অবস্থান ${age} মিনিট আগের`; const dst = to === 'আপনার থেকে' ? { lat: b.pickup_lat, lng: b.pickup_lng } : { lat: b.drop_lat, lng: b.drop_lng }; return dst.lat != null && dst.lng != null ? `${to} প্রায় ${kmText(V.straightKm(r, dst))} (সোজা দূরত্ব)` : 'রাইডারের লাইভ অবস্থান চালু আছে'; };
    if (b.status === 'accepted') return b.arrived_at ? ['রাইডার পৌঁছে গেছেন', 'যাচাই করে OTP বলুন'] : ['রাইডার আসছেন', far('আপনার থেকে')];
    if (b.status === 'started') return ['রাইড চলছে', far('গন্তব্য')];
    return ['রাইডার খোঁজা হচ্ছে', 'বুকিং পাওয়া গেছে, আপনার জন্য রাইডার ঠিক করা হচ্ছে'];
  }
  function history() {
    return S.rides.map(b => `<article class="card"><div class="head"><span><b>${esc(b.code)}</b><small>${when(b.created_at)}</small></span>${chip(b.status, b.status === 'new' ? 'রাইডার খোঁজা হচ্ছে' : '')}</div>${trip(b)}
      <div class="meta"><span>${esc(b.km)} km</span><b>${money(b.fare)}</b>${OPEN.includes(b.status) ? `<button class="pill solid" data-act="track" data-id="${esc(b.id)}">ট্র্যাক করুন</button>` : b.status === 'completed' ? `<div style="display:flex;gap:6px">${b.pod_photo ? `<button class="pill" data-act="view-pod" data-id="${esc(b.id)}">📸 প্রুফ</button>` : ''}<button class="pill" data-act="receipt" data-id="${esc(b.id)}">🧾 রিসিপ্ট</button></div>` : ''}</div>
      ${b.status === 'completed' ? `<div class="stars">${[1, 2, 3, 4, 5].map(n => `<button data-act="rate" data-id="${esc(b.id)}" data-n="${n}" ${b.rating ? 'disabled' : ''} class="${b.rating >= n ? 'on' : ''}" aria-label="${n} star">★</button>`).join('')}</div>${b.rating ? '' : '<p class="hint center">রাইড কেমন লাগলো?</p>'}` : ''}</article>`).join('');
  }
  V.views.rides = () => {
    if (needCustAuth()) return viewCustomerAuth();
    const b = !T.list && (S.rides.find(x => x.id === T.track && OPEN.includes(x.status)) || activeRide());
    if (!b) {
      const doneR = S.rides.filter(x => x.status === 'completed'), totKm = doneR.reduce((t, x) => t + (Number(x.km) || 0), 0).toFixed(1);
      const sumBar = S.rides.length ? `<div class="stats"><div><b>${S.rides.length}</b>মোট রাইড</div><div><b>${doneR.length}</b>সম্পন্ন</div><div><b>${totKm} km</b>মোট দূরত্ব</div></div>` : '';
      const body = !myRides().length ? '<div class="empty"><img src="rider.jpg" alt=""><h2>এখনো কোনো রাইড নেই</h2><a class="btn" href="#book">প্রথম রাইড বুক করুন</a></div>'
        : !S.rides.length ? `<div class="empty"><p>${S.error ? esc(S.error) : 'লোড হচ্ছে…'}</p></div>` : sumBar + history() + '<a class="btn big pad" href="#book">নতুন রাইড</a>';
      return { html: `<div class="page">${header('আমার রাইড', 'home')}${body}</div>` };
    }
    const local = myRides().find(m => m.id === b.id) || {}, r = b.rider || {};
    const A = { lat: b.pickup_lat, lng: b.pickup_lng }, B = { lat: b.drop_lat, lng: b.drop_lng };
    const markers = [pt('pickup', A), pt('drop', B)];
    const hasR = r.lat != null; if (hasR) markers.push(pt('rider', r));
    const fit = hasR ? [[r.lat, r.lng], b.status === 'started' ? [B.lat, B.lng] : [A.lat, A.lng]] : (local.path || []).concat([[A.lat, A.lng], [B.lat, B.lng]]);
    const [h, sub] = headline(b), searching = ['new', 'forwarded'].includes(b.status);
    return {
      map: { markers, path: local.path, fit, fitKey: `ride:${b.id}:${b.status}:${hasR}` },
      html: `<div class="float-top"><button class="fab" data-act="home" aria-label="হোম">${icon('back')}</button><span></span><button class="pill solid" data-act="allrides">সব রাইড</button></div>
        <section class="sheet tall"><div class="status ${searching ? 'searching' : ''}">${searching ? '<div class="radar"><i></i><i></i><span>🏍️</span></div>' : ''}<div><h2>${h}</h2><p>${sub}</p></div>${searching ? '<div class="bar"><i></i></div>' : ''}</div>
        ${searching && !b.scheduled_at ? (() => { const rem = Math.max(0, 120 - Math.floor((Date.now() - new Date(b.created_at)) / 1000)); const mm = String(Math.floor(rem / 60)).padStart(2, '0'), ss = String(rem % 60).padStart(2, '0'); return `<div class="tbar ${rem <= 15 ? 'red' : ''}" data-ctimer="${esc(b.created_at)}" data-cid="${esc(b.id)}"><span>⏱️ রাইডার খোঁজার সময় বাকি</span><b>${mm}:${ss}</b></div>`; })() : ''}
        ${searching && b.fare_req_amount && Number(b.fare_req_amount) > Number(b.fare) ? `<div class="card" style="margin:8px 0;border-color:#f59e0b;background:#fffbeb"><b>💰 রাইডার ভাড়া বাড়ানোর অনুরোধ করেছেন</b><p class="note" style="margin:4px 0 8px">প্রস্তাবিত নতুন ভাড়া: <b>${money(b.fare_req_amount)}</b> (আগের ভাড়া ${money(b.fare)})</p><button class="btn big" data-act="accept-fare" data-id="${esc(b.id)}">নতুন ভাড়া (${money(b.fare_req_amount)}) মেনে নিন</button></div>` : ''}
        ${b.scheduled_at ? `<p class="hint">${icon('clock')} ${when(b.scheduled_at)}</p>` : ''}
        ${riderBox(b)}
        ${b.otp && b.status === 'accepted' ? `<div class="otp"><span>রাইড শুরুর OTP<small>রাইডার এলে তবেই বলুন</small></span><b>${esc(b.otp)}</b></div>` : ''}
        ${b.service_type === 'parcel' && b.receiver_name ? `<div class="warn" style="margin:6px 0">📦 <b>পার্সেল রিসিভার:</b> ${esc(b.receiver_name)} · <a class="link" style="padding:0" href="${tel(b.receiver_phone)}">${esc(b.receiver_phone)}</a>${b.receiver_token ? `<div style="margin-top:6px"><a class="btn wa" style="width:100%;padding:9px 12px;font-size:13px" ${ext} href="${wa(b.receiver_phone, `📦 আপনার নামে একটি VIRA পার্সেল আসছে (${b.code})।\nআপনার সিক্রেট Delivery OTP দেখতে নিচের লিংকে ক্লিক করে আপনার মোবাইল নম্বর ভেরিফাই করুন:\nhttps://viraride.vercel.app/#receive?id=${b.id}&rt=${b.receiver_token}`)}">📲 রিসিভারকে সিক্রেট OTP লিংক পাঠান</a></div>` : ''}</div>` : ''}${trip(b)}<div class="meta"><span>${esc(b.code)}</span><span>${esc(b.km)} km</span><b>${money(b.fare)}</b><span>${b.pay_pref === 'upi' ? 'UPI' : 'ক্যাশ'}</span></div>
        <a class="btn wa" ${ext} href="${wa(S.settings.phone, `VIRA Ride বুকিং ${b.code}\n${b.pickup} → ${b.drop_loc}\n${b.km} km | ${money(b.fare)}`)}">${icon('chat')} VIRA-কে WhatsApp</a>
        <div class="row">${b.status !== 'started' ? `<button class="btn ghost" data-act="cancel-ask" data-id="${esc(b.id)}">বাতিল করুন</button>` : ''}<button class="btn danger" data-act="sos">${icon('alert')} SOS</button></div></section>`
    };
  };

  /* ---------- তথ্য পেজ ---------- */
  const page = (title, body) => ({ html: `<div class="page">${header(title, 'home')}${body}</div>` });
  V.views.fare = () => {
    const s = S.settings, kms = [3, 4, 5, 6, 8, 10, 15, 20, 25, 30].filter(k => k > s.base_km && k <= s.max_km);
    return page('ভাড়ার তালিকা', `<div class="fares"><div><span>${s.base_km} km পর্যন্ত</span><b>${money(s.base_fare)}</b><small>সর্বনিম্ন ভাড়া</small></div><div><span>${s.base_km} km-এর বেশি</span><b>₹${esc(s.per_km)}/km</b><small>মোট দূরত্ব × ₹${esc(s.per_km)}</small></div></div>
      <table><thead><tr><th>দূরত্ব</th><th>ভাড়া</th></tr></thead><tbody><tr><td>${s.base_km} km পর্যন্ত</td><td>${money(s.base_fare)}</td></tr>${kms.map(k => `<tr><td>${k} km</td><td>${money(fareFor(k))}</td></tr>`).join('')}</tbody></table>
      <p class="hint pad">দূরত্ব ম্যাপের রাস্তা ধরে হিসাব হয়। ওয়েটিং চার্জ লাগতে পারে। লম্বা বা বিশেষ রাইডের জন্য সরাসরি যোগাযোগ করুন।</p>`);
  };
  const RULES = [['হেলমেট পরুন', 'রাইড চলার সময় সবসময় হেলমেট পরবেন।'], ['সঠিক তথ্য দিন', 'পিকআপ, গন্তব্য ও মোবাইল নম্বর ঠিক দিন।'], ['সময়ে থাকুন', 'পিকআপ পয়েন্টে তৈরি থাকুন।'], ['একজনই পিলিয়ন', 'একটি বাইকে একজন যাত্রী।'], ['রাইডার যাচাই করুন', 'নাম ও গাড়ির নম্বর মিলিয়ে নিন।'], ['নিয়ম মানুন', 'ট্রাফিক নিয়ম মানুন, বেপরোয়া চালানো নয়।'],
    ['আরামদায়ক পোশাক', 'লম্বা ওড়না বা ঝুলন্ত ব্যাগ সামলে রাখুন।'], ['নেশা নয়', 'অ্যালকোহল বা ড্রাগ নিয়ে থাকলে রাইড বুক করবেন না।'], ['জিনিস সামলান', 'নিজের জিনিস নিজের কাছে রাখুন; হারালে আমরা দায়ী নই।'], ['ফোন চালু রাখুন', 'সাহায্যের জন্য ফোন অন রাখুন।'], ['সম্মান দিন', 'রাইডারের সাথে ভদ্র ব্যবহার করুন।'], ['সমস্যা জানান', 'কোনো সমস্যা হলে সাথে সাথে জানান।']];
  V.views.receive = () => {
    const qs = (location.hash.split('?')[1] || '');
    const sp = new URLSearchParams(qs), bid = sp.get('id') || '', rt = sp.get('rt') || '';
    if (!bid || !rt) return { html: `<div class="page gate"><img class="glogo" src="logo.jpg" alt="VIRA Ride"><div class="card center"><h3>পার্সেল লিংক সঠিক নয়</h3><p class="hint">অনুগ্রহ করে সঠিক রিসিভার লিংক ব্যবহার করুন।</p></div></div>` };
    const rv = T.recvData && T.recvData.bid === bid ? T.recvData.data : null;
    if (!rv) {
      return { html: `<div class="page gate"><img class="glogo" src="logo.jpg" alt="VIRA Ride"><h1 class="center">📦 পার্সেল রিসিভার ভেরিফিকেশন</h1>
        <p class="hint center" style="margin-bottom:14px">আপনার সিক্রেট Delivery OTP দেখতে আপনার মোবাইল নম্বর যাচাই করুন</p>
        <form class="card" data-form="recv-verify" data-id="${esc(bid)}" data-rt="${esc(rt)}">
          <label>রিসিভারের মোবাইল নম্বর<input id="rv-phone" inputmode="numeric" maxlength="10" pattern="[6-9][0-9]{9}" required placeholder="১০ সংখ্যার মোবাইল নম্বর"></label>
          <button class="btn big">🔐 সিক্রেট Delivery OTP দেখুন</button>
        </form></div>` };
    }
    const r = rv.rider;
    return { html: `<div class="page gate"><img class="glogo" src="logo.jpg" alt="VIRA Ride"><div class="card">
      <div class="head"><span><b>📦 পার্সেল ${esc(rv.code)}</b><small>রিসিভার: ${esc(rv.receiver_name)}</small></span>${chip(rv.status)}</div>
      ${rv.delivery_otp ? `<div class="otp"><span>সিক্রেট Delivery OTP<small>পার্সেল হাতে পেয়ে তবেই রাইডারকে বলুন</small></span><b>${esc(rv.delivery_otp)}</b></div>` : ''}
      ${trip(rv)}
      <p class="note">প্রেরক (Sender): <b>${esc(rv.customer_name)}</b></p>
      ${r ? `<div class="person">${ava(r.name, r.photo_url)}<div><b>${esc(r.name)} ${r.verified ? '<span class="vbadge">✓ Verified</span>' : ''}</b><span class="plate">${esc(r.vehicle_no)}</span></div>${r.phone ? `<a class="round" href="${tel(r.phone)}" aria-label="রাইডারকে কল">${icon('phone')}</a>` : ''}</div>` : '<p class="hint">রাইডার নির্ধারণ করা হচ্ছে…</p>'}
      ${rv.pod_photo ? `<h4 style="margin-top:12px">📸 ডেলিভারি প্রুফ ছবি</h4><img class="pod-thumb" src="${esc(rv.pod_photo)}" alt="Delivery Proof">${rv.pod_expires_at ? `<p class="hint">ছবিটি ${when(rv.pod_expires_at)} এর পর অটোমেটিক ডিলিট হবে।</p>` : ''}` : ''}
    </div></div>` };
  };
  V.views.terms = () => {
    const lang = V.lang ? V.lang() : 'bn', s = S.settings;
    const minF = s.ref_min_fare ?? 30, minKm = s.ref_min_km ?? 2;
    const T_DATA = {
      en: {
        h: 'Terms & Privacy Policy',
        sec: [
          ['1. Ride & Booking Terms', ['All fares are calculated by road distance using map routing. Night charges (if active) and waiting charges beyond free waiting minutes may apply.', 'Please verify rider name, bike number, and share OTP only when the rider arrives at pickup.', 'Frequent cancellations or fake bookings may lead to account suspension.']],
          ['2. Parcel Delivery Policy', ['Sender must provide accurate Receiver Name and Mobile Number.', 'Illegal, hazardous, fragile, cash, or high-value items are strictly prohibited.', 'VIRA Ride is not liable for improperly packed or prohibited goods.']],
          ['3. Referral & Promo Discount Terms', ['Referral codes are unique alphanumeric codes verified by Admin before wallet rewards are credited.', `Approved wallet discounts automatically apply on eligible bookings (minimum fare ₹${minF} and minimum distance ${minKm} km).`, 'Promo codes are subject to expiry, usage limits, minimum fare/distance, and cannot be redeemed for cash.']],
          ['4. Privacy Policy', ['We collect your name, mobile number, optional profile details, and live location solely to provide ride booking, live tracking, receipts, and SOS safety support.', 'Your password is stored encrypted. We never sell your personal information to third parties.']]
        ]
      },
      hi: {
        h: 'नियम, शर्तें और गोपनीयता नीति',
        sec: [
          ['1. राइड और बुकिंग नियम', ['किराया मैप की सड़क दूरी के अनुसार तय होता है। नाइट चार्ज (चालू होने पर) और फ्री वेटिंग समय के बाद अतिरिक्त वेटिंग चार्ज लग सकता है।', 'राइडर का नाम व गाड़ी नंबर जांचकर ही OTP बताएं।', 'बार-बार फर्जी बुकिंग या कैंसल करने पर अकाउंट बंद किया जा सकता है।']],
          ['2. पार्सल डिलीवरी नीति', ['पार्सल भेजने वाले को रिसीवर का सही नाम और मोबाइल नंबर देना अनिवार्य है।', 'अवैध, खतरनाक, नकद या कीमती सामान भेजना सख्त मना है।', 'खराब पैकिंग या प्रतिबंधित वस्तुओं के नुकसान के लिए VIRA Ride जिम्मेदार नहीं होगा।']],
          ['3. रेफरल और प्रोमो डिस्काउंट नियम', ['रेफरल कोड से साइन-अप के बाद एडमिन की स्वीकृति पर ही वॉलेट में रिवॉर्ड जुड़ता है।', `स्वीकृत वॉलेट डिस्काउंट न्यूनतम ₹${minF} किराया और ${minKm} km दूरी की बुकिंग पर स्वतः लागू होता है।`, 'प्रोमो कोड समय सीमा, न्यूनतम किराया/दूरी और उपयोग सीमा के अधीन हैं।']],
          ['4. गोपनीयता नीति (Privacy Policy)', ['आपका नाम, मोबाइल नंबर, प्रोफ़ाइल विवरण और लाइव लोकेशन केवल राइड बुकिंग, ट्रैकिंग, रसीद और SOS सुरक्षा के लिए उपयोग किए जाते हैं।', 'आपका पासवर्ड एन्क्रिप्टेड रहता है और आपका डेटा किसी तीसरे पक्ष को नहीं बेचा जाता।']]
        ]
      },
      bn: {
        h: 'নিয়মাবলি ও গোপনীয়তা নীতি',
        sec: [
          ['১. রাইড ও বুকিং নিয়মাবলি', ['ভাড়া ম্যাপের রাস্তার দূরত্ব অনুযায়ী হিসাব হয়। নাইট চার্জ (চালু থাকলে) ও ফ্রি ওয়েটিং সময়ের পর অতিরিক্ত ওয়েটিং চার্জ প্রযোজ্য হতে পারে।', 'রাইডার পিকআপে এলে নাম ও গাড়ির নম্বর মিলিয়ে তবেই OTP দেবেন।', 'বারবার ভুয়া বুকিং বা অকারণে বাতিল করলে অ্যাকাউন্ট বন্ধ করা হতে পারে।']],
          ['২. পার্সেল ডেলিভারি নীতিমালা', ['পার্সেল বুকিংয়ের সময় রিসিভারের সঠিক নাম ও মোবাইল নম্বর দেওয়া বাধ্যতামূলক।', 'অবৈধ, দাহ্য, ভঙ্গুর, নগদ টাকা বা অতি মূল্যবান জিনিস পার্সেল করা সম্পূর্ণ নিষিদ্ধ।', 'সঠিকভাবে প্যাক না করা বা নিষিদ্ধ পণ্যের ক্ষতির জন্য VIRA Ride দায়ী থাকবে না।']],
          ['৩. রেফারেল ও প্রোমো ডিসকাউন্টের শর্তাবলি', ['বন্ধু আপনার রেফারেল কোড দিয়ে সাইন-আপ করলে অ্যাডমিনের যাচাই ও অনুমোদনের পরই পুরস্কার ওয়ালেটে যুক্ত হবে।', `অনুমোদিত ওয়ালেট ডিসকাউন্ট ন্যূনতম ₹${minF} ভাড়া এবং ${minKm} km দূরত্বের বুকিংয়ে স্বয়ংক্রিয়ভাবে প্রযোজ্য হবে।`, 'প্রোমো কোড মেয়াদ, ন্যূনতম ভাড়া/দূরত্ব ও ব্যবহারের সীমার অধীন এবং নগদ টাকায় রূপান্তরযোগ্য নয়।']],
          ['৪. গোপনীয়তা নীতি (Privacy Policy)', ['আপনার নাম, মোবাইল নম্বর, প্রোফাইল তথ্য ও লাইভ লোকেশন শুধুমাত্র রাইড বুকিং, লাইভ ট্র্যাকিং, রিসিপ্ট ও SOS নিরাপত্তার কাজে ব্যবহৃত হয়।', 'আপনার পাসওয়ার্ড এনক্রিপ্টেড অবস্থায় নিরাপদ থাকে এবং কোনো তৃতীয় পক্ষের কাছে তথ্য বিক্রি করা হয় না।']]
        ]
      }
    }[lang];
    return page(T_DATA.h, T_DATA.sec.map(([t, items]) => `<div class="card policy-card"><h3>${esc(t)}</h3><ul>${items.map(i => `<li>${esc(i)}</li>`).join('')}</ul></div>`).join(''));
  };
  V.views.safety = () => page('নিরাপত্তার নিয়ম', `<ol class="rules">${RULES.map((r, i) => `<li><span>${i + 1}</span><div><b>${r[0]}</b><p>${r[1]}</p></div></li>`).join('')}</ol><button class="btn danger big pad" data-act="sos">${icon('alert')} Emergency SOS</button>`);
  V.views.settings = () => {
    if (needCustAuth()) return viewCustomerAuth();
    const u = cust();
    const th = V.getTheme ? V.getTheme() : 'light';
    const lang = V.lang ? V.lang() : 'bn';
    const dlH = lang === 'en' ? 'Download App' : lang === 'hi' ? 'ऐप डाउनलोड' : 'অ্যাপ ডাউনলোড';
    const dlSub = lang === 'en' ? 'Tap below to download or update the latest VIRA Ride Android app.' : lang === 'hi' ? 'लेटेस्ट VIRA Ride Android ऐप डाउनलोड या अपडेट करने के लिए नीचे टैप करें।' : 'লেটেস্ট VIRA Ride Android অ্যাপ ডাউনলোড বা আপডেট করতে নিচের বাটনে চাপুন।';
    const dlBtn = lang === 'en' ? 'Download VIRA Ride App' : lang === 'hi' ? 'VIRA Ride ऐप डाउनलोड करें' : 'VIRA Ride অ্যাপ ডাউনলোড করুন';
    return page('ভাষা ও সেটিংস', `<div class="card"><h2 style="margin-bottom:8px">থিম (Theme)</h2><div class="seg"><button type="button" data-act="set-theme" data-id="light" class="${th === 'light' ? 'on' : ''}">☀️ লাইট মোড</button><button type="button" data-act="set-theme" data-id="dark" class="${th === 'dark' ? 'on' : ''}">🌙 ডার্ক মোড</button></div></div><div class="card"><h2 style="margin-bottom:8px">ভাষা (Language)</h2><p class="hint" style="margin-top:0">অ্যাপের ভাষা বেছে নিন</p>${V.langPicker ? V.langPicker() : ''}</div>
      <div class="card"><h2 style="margin-bottom:8px">📲 ${dlH}</h2><p class="hint" style="margin-top:0">${dlSub}</p><a class="btn big" ${ext} href="https://viraride.vercel.app/">📲 ${dlBtn}</a></div>
      ${u ? `<form class="card" data-form="cprofile"><h2 style="margin-bottom:10px">আমার প্রোফাইল</h2>
        <div class="center">${ava(u.name, T.custPhotoDraft !== undefined ? T.custPhotoDraft : u.photo_url, 'lg')}
          <label class="photo-pick">📷 প্রোফাইল ছবি আপলোড<input id="cp-photo" type="file" accept="image/*" hidden></label>
        </div>
        <label>পুরো নাম<input id="cp-name" data-keep required minlength="2" maxlength="60" value="${esc(u.name)}"></label>
        <label>মোবাইল নম্বর<input value="${esc(u.phone)}" disabled></label>
        <label>ইমেল (ঐচ্ছিক)<input id="cp-email" data-keep type="email" maxlength="120" value="${esc(u.email || '')}" placeholder="example@gmail.com"></label>
        <label>জন্ম তারিখ (ঐচ্ছিক)<input id="cp-dob" data-keep type="date" value="${esc(u.dob || '')}"></label>
        <label>ঠিকানা (ঐচ্ছিক)<input id="cp-addr" data-keep maxlength="250" value="${esc(u.address || '')}" placeholder="গ্রাম / এলাকা, পোস্ট অফিস"></label>
        <label>ইমার্জেন্সি কন্টাক্ট নম্বর (ঐচ্ছিক)<input id="cp-emg" data-keep inputmode="numeric" maxlength="14" value="${esc(u.emergency_contact || '')}" placeholder="পরিবারের মোবাইল নম্বর"></label>
        <button class="btn big">প্রোফাইল সেভ করুন</button>
        <button type="button" class="btn danger big" data-act="cust-logout">লগআউট</button></form>
      <form class="card" data-form="chpass"><h2 style="margin-bottom:10px">পাসওয়ার্ড বদলান</h2>
        ${pwField('cp-old', 'পুরোনো পাসওয়ার্ড', 'required autocomplete="current-password"')}
        ${pwField('cp-new', 'নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)', 'required minlength="8" maxlength="72" autocomplete="new-password" placeholder="অক্ষর ও সংখ্যা মিলিয়ে লিখুন"')}
        ${pwField('cp-new2', 'নতুন পাসওয়ার্ড আবার লিখুন', 'required minlength="8" maxlength="72" autocomplete="new-password"')}
        <button class="btn big">পাসওয়ার্ড আপডেট করুন</button></form>` : ''}`);
  };
  const CUST_ISSUES = ['রাইডার বেশি টাকা চেয়েছে', 'ঠিক জায়গায় নামায়নি', 'রাইডারের ব্যবহার খারাপ', 'জিনিসপত্র হারিয়েছে', 'অ্যাপ / পেমেন্ট সমস্যা', 'অন্যান্য সমস্যা'];
  const TK_ST = { open: ['খোলা', 'new'], in_progress: ['দেখা হচ্ছে', 'forwarded'], resolved: ['সমাধান হয়েছে', 'completed'] };
  V.views.support = () => {
    if (needCustAuth()) return viewCustomerAuth();
    const tks = S.custTickets || [];
    return page('কাস্টমার সাপোর্ট', `<form class="card" data-form="csupport"><h2 style="margin-bottom:8px">🎧 আপনার সমস্যা জানান</h2>
      <p class="hint" style="margin-top:0">আমাদের সাপোর্ট টিম দ্রুত সমাধান করবে।</p>
      <label>সমস্যার ধরন<select id="cs-cat">${CUST_ISSUES.map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join('')}</select></label>
      <label>রাইড কোড (ঐচ্ছিক)<input id="cs-code" data-keep maxlength="20" placeholder="যেমন: VR-1001"></label>
      <label>বিস্তারিত লিখুন<textarea id="cs-msg" data-keep rows="3" required minlength="3" maxlength="600" placeholder="কী সমস্যা হয়েছে বিস্তারিত লিখুন…"></textarea></label>
      <button class="btn big">অভিযোগ পাঠান</button></form>
      <h2>আমার সাপোর্ট টিকিট (${tks.length})</h2>
      ${tks.length ? tks.map(t => { const st = TK_ST[t.status] || TK_ST.open; return `<article class="card"><div class="head"><span><b>${esc(t.ticket_no)} · ${esc(t.category)}</b><small>${when(t.created_at)}${t.booking_code ? ' · ' + esc(t.booking_code) : ''}</small></span>${chip(st[1], st[0])}</div><p class="note">${esc(t.message)}</p>${t.admin_reply ? `<div class="warn" style="margin-bottom:0"><b>সাপোর্ট টিমের উত্তর:</b> ${esc(t.admin_reply)}</div>` : ''}</article>`; }).join('') : '<p class="hint center">এখনো কোনো সাপোর্ট টিকিট নেই।</p>'}`);
  };
  V.enter.settings = () => {
    T.custPhotoDraft = undefined;
    const u = cust();
    if (u) api.rpc('customer', 'customer_profile', { p_phone: u.phone, p_token: u.token }).then(p => {
      if (p && p.phone) { ls.set(CUST_KEY, JSON.stringify(Object.assign({}, u, p))); if (route() === 'settings') render(); }
    }).catch(() => {});
  };
  V.enter.support = () => { const u = cust(); if (u) api.rpc('customer', 'my_tickets', { p_role: 'customer', p_phone: u.phone }).then(r => { S.custTickets = r || []; if (route() === 'support') render(); }).catch(() => {}); };
  V.forms.csupport = async () => {
    const u = cust(); if (!u) return;
    await api.rpc('customer', 'create_ticket', { p_role: 'customer', p_name: u.name, p_phone: u.phone, p_category: val('cs-cat'), p_message: val('cs-msg'), p_booking_code: val('cs-code') || null });
    ['cs-code', 'cs-msg'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    toast('আপনার অভিযোগ সাপোর্ট টিমের কাছে পাঠানো হয়েছে!');
    V.enter.support();
  };
  V.views.contact = () => {
    const p = S.settings.phone;
    return page('যোগাযোগ', `<a class="contact g" ${ext} href="${wa(p, 'নমস্কার VIRA Ride, আমার একটা প্রশ্ন আছে।')}">${icon('chat')}<span>WhatsApp-এ চ্যাট<b>${esc(p)}</b></span></a>
      <a class="contact y" href="${tel(p)}">${icon('phone')}<span>এখনই কল করুন<b>${esc(p)}</b></span></a>
      <div class="card"><p><b>সাপোর্ট:</b> 9:00 AM – 10:00 PM (প্রতিদিন)</p><p><b>সার্ভিস এলাকা:</b> বেলদা ও আশেপাশে ${esc(S.settings.radius_km)} km</p><p class="hint">বেলদা · নারায়ণগড় · কেশিয়াড়ি · দাঁতন · সবং · এগরা</p></div>
      <img class="wide" src="rider.jpg" alt="VIRA Ride রাইডার">`);
  };

  Object.assign(V.act, {
    menu: () => { const u = cust(); modal(`<img class="mlogo" src="logo.jpg" alt="VIRA Ride">${u ? `<div class="person" style="margin:6px 0 12px;padding-bottom:10px;border-bottom:1px solid var(--line)">${ava(u.name, u.photo_url)}<div><b>${esc(u.name)}</b><span>${esc(u.phone)}</span></div></div>` : ''}${[['book', 'bike', 'রাইড বুক করুন'], ['rides', 'list', 'আমার রাইড'], ['fare', 'rupee', 'ভাড়ার তালিকা'], ['safety', 'shield', 'নিরাপত্তা'], ['support', 'chat', 'সাপোর্ট'], ['contact', 'phone', 'যোগাযোগ'], ['terms', 'list', 'নিয়মাবলি ও নীতিমালা'], ['settings', 'gear', 'সেটিংস']]
      .map(([h, i, l]) => `<button class="mitem" data-act="open" data-id="${h}">${icon(i)}${l}</button>`).join('')}${u ? `<button class="mitem" style="color:var(--r)" data-act="cust-logout">${icon('user')}লগআউট</button>` : ''}<p class="hint">Your Ride, Our Responsibility.</p>`, 'drawer'); },
    cauth: id => { T.authTab = id; render(); },
    'toggle-pw': id => { const e = document.getElementById(id); if (e) e.type = e.type === 'password' ? 'text' : 'password'; },
    'demo-cust': async () => { const u = await api.rpc('customer', 'customer_login', { p_phone: '9000000099', p_password: 'Demo1234' }); if (!u || !u.ok) throw new Error((u && u.error) || 'bad_login'); ls.set(CUST_KEY, JSON.stringify({ name: u.name, phone: u.phone, token: u.token, email: u.email || null, dob: u.dob || null, address: u.address || null, emergency_contact: u.emergency_contact || null, photo_url: u.photo_url || null, referral_code: u.referral_code || null, ref_balance: Number(u.ref_balance || 0) })); toast('ডেমো কাস্টমার লগইন হয়েছে'); V.enter.book(); render(); },
    'cust-logout': () => { V.closeModal(); ls.del(CUST_KEY); resetTrip(); S.rides = []; go('book'); render(); toast('লগআউট হয়েছে'); },
    open: id => { V.closeModal(); if (id === 'rides') T.list = false; go(id); },
    home: () => go('book'),
    locate: async () => { if (await useGps('pickup')) { V.map.refit(); render(); } },
    where: () => { T.field = T.pickup ? 'drop' : 'pickup'; T.drop = null; T.quote = null; go('search'); },
    svc: id => {
      T.form.later = id === 'later';
      T.form.service = id === 'parcel' ? 'parcel' : 'bike';
      T.field = T.pickup ? 'drop' : 'pickup'; T.drop = null; T.quote = null; go('search');
    },
    'set-svc': id => { T.form.service = id === 'parcel' ? 'parcel' : 'bike'; render(); },
    'toggle-refbal': (id, el) => { T.form.use_ref = !!(el && el.checked); render(); },
    'copy-ref': id => { V.copy(id, 'রেফারেল কোড কপি হয়েছে: ' + id); },
    hw: id => {
      const p = savedHomeWork()[id];
      if (!p) return V.openPin(id);
      setPlace('drop', p);
      if (T.pickup) { fromSearch = false; go('quote'); } else { T.field = 'pickup'; go('search'); }
    },
    edit: id => {
      T.field = id; T[id] = null; T.quote = null;
      if (route() === 'quote' && fromSearch) window.history.back(); else go('search', route() === 'quote');
    },
    quick: id => {
      const [kind, i] = id.split(':'); const p = (kind === 'saved' ? saved() : read('vira_recent', []))[i];
      if (!p) return;
      setPlace('drop', p); if (T.pickup) { fromSearch = false; go('quote'); } else { T.field = 'pickup'; go('search'); }
    },
    choose: id => { const [kind, i] = id.split(':'); const p = kind === 'hw' ? savedHomeWork()[i] : (kind === 'saved' ? saved() : kind === 'recent' ? read('vira_recent', []) : T.results)[i]; if (p) { setPlace(T.field, p); next(); } },
    voice: id => startVoice(id || T.field),
    clear: id => { T[id] = null; T.field = id; T.query = ''; T.results = null; T.quote = null; render(); const e = $('#q-' + id); e.value = ''; e.focus(); },
    gps: async () => { const f = T.field; if (await useGps(f)) next(); },
    onmap: () => V.openPin(T.field),
    next: () => toQuote(),
    pingps: async () => { toast('অবস্থান খোঁজা হচ্ছে…'); const g = await V.locate(); T.me = g; V.map.recenter(g, 17); },
    pinok: async () => {
      const P = T.pin; if (!P || !P.place) return;
      if (P.target === 'place') return V.savePlace(P.place);
      if (P.target === 'home' || P.target === 'work') { setHomeWork(P.target, P.place); T.pin = null; toast(P.target === 'home' ? 'বাড়ির ঠিকানা সেভ হয়েছে!' : 'অফিসের ঠিকানা সেভ হয়েছে!'); go('book', true); return; }
      setPlace(P.target, P.place); T.pin = null; next();
    },
    retry: () => { T.quote = null; getQuote(); render(); },
    later: id => { T.form.later = id === '1'; render(); },
    pay: id => { T.form.pay = id; render(); },
    more: () => { T.form.more = !T.form.more; render(); },
    who: () => { T.form.edit = true; render(); },
    track: id => { T.track = id; T.list = false; render(); },
    allrides: () => { T.list = true; render(); window.scrollTo(0, 0); },
    'cancel-ask': id => confirmBox('বুকিং বাতিল করবেন?', 'হ্যাঁ, বাতিল', 'cancel', id),
    cancel: async id => { const m = myRides().find(x => x.id === id); if (!m) return; const ok = await api.rpc('customer', 'customer_cancel', { p_id: id, p_token: m.token }); V.closeModal(); toast(ok ? 'বুকিং বাতিল হয়েছে' : 'এখন আর বাতিল করা যাবে না'); await refresh(); },
    'accept-fare': async id => { const m = myRides().find(x => x.id === id); if (!m) return; const ok = await api.rpc('customer', 'customer_accept_fare', { p_id: id, p_token: m.token }); toast(ok ? 'নতুন ভাড়া অনুমোদন হয়েছে!' : 'আপডেট করা যায়নি'); await refresh(); },
    'forgot-ask': () => modal(`<h3>🔑 পাসওয়ার্ড রিসেট (OTP)</h3><p class="hint">আপনার রেজিস্টার্ড মোবাইল নম্বর দিন।</p>
      <form data-form="forgot-req"><label>মোবাইল নম্বর<input id="fp-phone" inputmode="numeric" maxlength="10" pattern="[6-9][0-9]{9}" required placeholder="১০ সংখ্যার মোবাইল নম্বর"></label><button class="btn big">OTP পাঠান</button></form>`),
    'toggle-promo': () => { T.form.promoOpen = !T.form.promoOpen; render(); },
    'apply-promo': async () => {
      const cd = val('f-promo').toUpperCase();
      if (!cd) { toast('প্রোমো কোড লিখুন'); return; }
      const q = T.quote; if (!q || q.km === undefined) return;
      const u = cust(), raw = fareFor(q.km) + (nightCharge ? nightCharge(fareFor(q.km), T.form.later && T.form.at ? T.form.at : null) : 0);
      const res = await api.rpc('customer', 'validate_promo', { p_code: cd, p_fare: raw, p_km: q.km, p_phone: (u && u.phone) || T.form.phone || null });
      if (!res || !res.ok) { toast((res && res.error) || 'কোড সঠিক নয়'); return; }
      T.form.promo = res.code; T.form.promoApplied = { code: res.code, discount: res.discount }; T.form.promoOpen = false;
      toast(`✓ ${res.code} অ্যাপ্লাই হয়েছে (−${money(res.discount)})`); render();
    },
    'clear-promo': () => { T.form.promo = ''; T.form.promoApplied = null; T.form.promoOpen = false; render(); },
    receipt: async id => {
      const b = S.rides.find(x => x.id === id); if (!b) return;
      const lang = V.lang ? V.lang() : 'bn';
      const L = ({
        en: { title: 'OFFICIAL RIDE RECEIPT', parcel: 'OFFICIAL PARCEL RECEIPT', done: 'COMPLETED', code: 'Receipt No', date: 'Date & Time', cust: 'Customer', mob: 'Mobile', rider: 'Rider', veh: 'Vehicle No', recv: 'Parcel Receiver', pickup: 'PICKUP', drop: 'DESTINATION', dist: 'Distance', pay: 'Payment Mode', cash: 'Cash', upi: 'UPI', base: 'Ride Fare', night: 'Night Charge', wait: 'Waiting Charge', promo: 'Promo Code', refd: 'Wallet Discount', total: 'TOTAL PAID', support: 'Support', thanks: 'Thank you for riding with VIRA Ride!', share: 'Share Receipt', save: 'Download PNG', pdf: 'Save PDF' },
        hi: { title: 'आधिकारिक राइड रसीद', parcel: 'आधिकारिक पार्सल रसीद', done: 'पूर्ण', code: 'रसीद नंबर', date: 'तारीख व समय', cust: 'कस्टमर', mob: 'मोबाइल', rider: 'राइडर', veh: 'गाड़ी नंबर', recv: 'पार्सल रिसीवर', pickup: 'पिकअप', drop: 'गंतव्य', dist: 'दूरी', pay: 'भुगतान माध्यम', cash: 'कैश', upi: 'UPI', base: 'राइड किराया', night: 'नाइट चार्ज', wait: 'वेटिंग चार्ज', promo: 'प्रोमो कोड', refd: 'वॉलेट छूट', total: 'कुल भुगतान', support: 'सपोर्ट', thanks: 'VIRA Ride के साथ यात्रा के लिए धन्यवाद!', share: 'रसीद शेयर करें', save: 'PNG डाउनलोड', pdf: 'PDF सेव' },
        bn: { title: 'অফিশিয়াল রাইড রিসিপ্ট', parcel: 'অফিশিয়াল পার্সেল রিসিপ্ট', done: 'সম্পন্ন', code: 'রিসিপ্ট নম্বর', date: 'তারিখ ও সময়', cust: 'কাস্টমার', mob: 'মোবাইল নম্বর', rider: 'রাইডার', veh: 'গাড়ির নম্বর', recv: 'পার্সেল রিসিভার', pickup: 'পিকআপ', drop: 'গন্তব্য', dist: 'দূরত্ব', pay: 'পেমেন্ট মাধ্যম', cash: 'ক্যাশ', upi: 'UPI', base: 'মূল রাইড ভাড়া', night: 'নাইট চার্জ', wait: 'অতিরিক্ত ওয়েটিং চার্জ', promo: 'প্রোমো কোড', refd: 'ওয়ালেট ডিসকাউন্ট', total: 'মোট পরিশোধিত', support: 'সাপোর্ট', thanks: 'VIRA Ride-এর সাথে যাত্রার জন্য ধন্যবাদ!', share: 'রিসিপ্ট শেয়ার', save: 'ডাউনলোড PNG', pdf: 'PDF সেভ' }
      })[lang] || {};
      const u = cust() || {}, r = b.rider || {};
      const cName = b.customer_name || u.name || '—', cPhone = b.phone || u.phone || '—';
      const baseF = b.base_calc_fare || Math.max(0, Number(b.fare || 0) - Number(b.night_charge || 0) - Number(b.wait_charge || 0) + Number(b.discount_amount || 0));
      const payLbl = (b.pay_mode || b.pay_pref) === 'upi' ? L.upi : L.cash;
      const loc = lang === 'en' ? 'en-IN' : lang === 'hi' ? 'hi-IN' : 'bn-IN';
      const dtStr = new Date(b.completed_at || b.created_at).toLocaleString(loc, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
      const promoAmt = Math.max(0, Number(b.discount_amount || 0) - Number(b.ref_used || 0));

      const dataUrl = await new Promise(resolve => {
        const W = 900, H = 1360, c = document.createElement('canvas'); c.width = W; c.height = H;
        const x = c.getContext('2d');
        const font = lang === 'bn' ? '"Hind Siliguri", sans-serif' : lang === 'hi' ? '"Noto Sans Devanagari", sans-serif' : '"Plus Jakarta Sans", sans-serif';
        const wrap = (txt, maxW, maxLines) => {
          const words = String(txt || '—').split(/\s+/), lines = []; let cur = '';
          for (const w of words) {
            const test = cur ? cur + ' ' + w : w;
            if (x.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; if (lines.length >= maxLines) break; }
            else cur = test;
          }
          if (cur && lines.length < maxLines) lines.push(cur);
          return lines;
        };
        const draw = logoImg => {
          // Background
          x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, W, H);
          // Dark Branded Header
          x.fillStyle = '#111214'; x.fillRect(0, 0, W, 210);
          x.fillStyle = '#FFD400'; x.fillRect(0, 202, W, 8);
          if (logoImg) {
            x.save(); x.beginPath(); x.roundRect(48, 44, 114, 114, 24); x.clip();
            x.drawImage(logoImg, 48, 44, 114, 114); x.restore();
            x.strokeStyle = '#FFD400'; x.lineWidth = 3; x.beginPath(); x.roundRect(48, 44, 114, 114, 24); x.stroke();
          }
          x.fillStyle = '#FFD400'; x.font = '800 44px ' + font; x.fillText('VIRA RIDE', 186, 98);
          x.fillStyle = '#E2E8F0'; x.font = '600 24px ' + font; x.fillText(b.service_type === 'parcel' ? L.parcel : L.title, 186, 138);
          // Status Pill
          x.fillStyle = '#16A34A'; x.beginPath(); x.roundRect(W - 228, 66, 180, 48, 24); x.fill();
          x.fillStyle = '#FFFFFF'; x.font = '800 22px ' + font; x.textAlign = 'center'; x.fillText('✓ ' + L.done, W - 138, 98); x.textAlign = 'left';

          // Receipt Meta Box
          let y = 250;
          x.fillStyle = '#F8FAFC'; x.beginPath(); x.roundRect(48, y, W - 96, 118, 18); x.fill();
          x.strokeStyle = '#CBD5E1'; x.lineWidth = 2; x.stroke();
          x.fillStyle = '#475569'; x.font = '700 20px ' + font;
          x.fillText(L.code, 76, y + 40); x.fillText(L.date, 470, y + 40);
          x.fillStyle = '#0F172A'; x.font = '800 28px ' + font;
          x.fillText(String(b.code || ''), 76, y + 84);
          x.font = '700 24px ' + font; x.fillText(dtStr, 470, y + 84);

          // Customer & Rider Info Grid
          y += 146;
          const infoRows = [
            [L.cust, cName],
            [L.mob, cPhone],
            [L.rider, (r.name || '—') + (r.verified ? ' ✓' : '')],
            [L.veh, r.vehicle_no || '—'],
            [L.dist, `${b.km} km`],
            [L.pay, payLbl]
          ];
          if (b.service_type === 'parcel' && b.receiver_name) infoRows.push([L.recv, `${b.receiver_name} (${b.receiver_phone || ''})`]);
          const boxH = 34 + infoRows.length * 46;
          x.fillStyle = '#FFFFFF'; x.beginPath(); x.roundRect(48, y, W - 96, boxH, 18); x.fill();
          x.strokeStyle = '#CBD5E1'; x.lineWidth = 2; x.stroke();
          infoRows.forEach(([k, v], i) => {
            const ry = y + 44 + i * 46;
            if (i > 0) { x.strokeStyle = '#E2E8F0'; x.lineWidth = 1; x.beginPath(); x.moveTo(72, ry - 30); x.lineTo(W - 72, ry - 30); x.stroke(); }
            x.fillStyle = '#475569'; x.font = '700 22px ' + font; x.fillText(k, 76, ry);
            x.fillStyle = '#0F172A'; x.font = '800 23px ' + font; x.textAlign = 'right'; x.fillText(String(v), W - 76, ry); x.textAlign = 'left';
          });

          // Route Card (Pickup -> Drop)
          y += boxH + 26;
          x.font = '700 23px ' + font;
          const pLines = wrap(b.pickup, W - 190, 2), dLines = wrap(b.drop_loc, W - 190, 2);
          const routeH = 92 + (pLines.length + dLines.length) * 32;
          x.fillStyle = '#F8FAFC'; x.beginPath(); x.roundRect(48, y, W - 96, routeH, 18); x.fill();
          x.strokeStyle = '#CBD5E1'; x.lineWidth = 2; x.stroke();
          // Green dot
          x.fillStyle = '#16A34A'; x.beginPath(); x.arc(88, y + 46, 10, 0, Math.PI * 2); x.fill();
          x.fillStyle = '#475569'; x.font = '800 18px ' + font; x.fillText(L.pickup, 116, y + 38);
          x.fillStyle = '#0F172A'; x.font = '700 23px ' + font;
          pLines.forEach((ln, idx) => x.fillText(ln, 116, y + 68 + idx * 32));
          const dy = y + 52 + pLines.length * 32 + 18;
          x.strokeStyle = '#94A3B8'; x.setLineDash([6, 6]); x.lineWidth = 3; x.beginPath(); x.moveTo(88, y + 60); x.lineTo(88, dy + 6); x.stroke(); x.setLineDash([]);
          x.fillStyle = '#DC2626'; x.fillRect(78, dy + 4, 20, 20);
          x.fillStyle = '#475569'; x.font = '800 18px ' + font; x.fillText(L.drop, 116, dy + 16);
          x.fillStyle = '#0F172A'; x.font = '700 23px ' + font;
          dLines.forEach((ln, idx) => x.fillText(ln, 116, dy + 46 + idx * 32));

          // Fare Breakdown Card
          y += routeH + 26;
          const fRows = [[L.base, money(baseF), '#0F172A']];
          if (b.night_charge > 0) fRows.push([L.night, '+' + money(b.night_charge), '#D97706']);
          if (b.wait_charge > 0) fRows.push([L.wait, '+' + money(b.wait_charge), '#D97706']);
          if (b.promo_code && promoAmt > 0) fRows.push([`${L.promo} (${b.promo_code})`, '-' + money(promoAmt), '#16A34A']);
          else if (b.promo_code) fRows.push([`${L.promo} (${b.promo_code})`, '-' + money(b.discount_amount || 0), '#16A34A']);
          if (b.ref_used > 0) fRows.push([L.refd, '-' + money(b.ref_used), '#16A34A']);
          const fBoxH = 112 + fRows.length * 42;
          x.fillStyle = '#FEF9C3'; x.beginPath(); x.roundRect(48, y, W - 96, fBoxH, 20); x.fill();
          x.strokeStyle = '#FFD400'; x.lineWidth = 3; x.stroke();
          fRows.forEach(([k, v, col], i) => {
            const fy = y + 44 + i * 42;
            x.fillStyle = '#334155'; x.font = '700 22px ' + font; x.fillText(k, 76, fy);
            x.fillStyle = col; x.font = '800 24px ' + font; x.textAlign = 'right'; x.fillText(v, W - 76, fy); x.textAlign = 'left';
          });
          const ty = y + fBoxH - 36;
          x.strokeStyle = '#CA8A04'; x.lineWidth = 2; x.beginPath(); x.moveTo(72, ty - 42); x.lineTo(W - 72, ty - 42); x.stroke();
          x.fillStyle = '#111214'; x.font = '800 28px ' + font; x.fillText(L.total, 76, ty);
          x.font = '800 38px ' + font; x.textAlign = 'right'; x.fillText(money(b.fare), W - 76, ty + 4); x.textAlign = 'left';

          // Footer
          x.fillStyle = '#475569'; x.font = '700 20px ' + font; x.textAlign = 'center';
          x.fillText(`${L.support}: +91 ${S.settings.phone}  ·  viraride.vercel.app`, W / 2, H - 64);
          x.fillStyle = '#0F172A'; x.font = '800 22px ' + font;
          x.fillText(L.thanks, W / 2, H - 30);
          resolve(c.toDataURL('image/png'));
        };
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => draw(img);
        img.onerror = () => draw(null);
        img.src = 'icon-192.png';
      });
      T.lastReceipt = { code: b.code, dataUrl, title: `${L.title} (${b.code})` };
      modal(`<img class="rc-preview" src="${dataUrl}" alt="${esc(L.title)}">
        <div class="row no-print"><button type="button" class="btn wa grow" data-act="share-rc">📤 ${esc(L.share)}</button><button type="button" class="btn dark" data-act="dl-rc">⬇️ ${esc(L.save)}</button><button type="button" class="btn ghost" data-act="print-rc">🖨️ ${esc(L.pdf)}</button></div>`);
    },
    'share-rc': async () => {
      const rc = T.lastReceipt; if (!rc) return;
      try {
        const res = await fetch(rc.dataUrl); const blob = await res.blob();
        const file = new File([blob], `VIRA-Receipt-${rc.code}.png`, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: rc.title });
          return;
        }
      } catch (e) { if (e && e.name === 'AbortError') return; }
      const a = document.createElement('a'); a.href = rc.dataUrl; a.download = `VIRA-Receipt-${rc.code}.png`; document.body.appendChild(a); a.click(); a.remove();
      toast('রিসিপ্ট ইমেজ ডাউনলোড হয়েছে — WhatsApp-এ ফাইল হিসেবে পাঠান');
    },
    'dl-rc': () => {
      const rc = T.lastReceipt; if (!rc) return;
      const a = document.createElement('a'); a.href = rc.dataUrl; a.download = `VIRA-Receipt-${rc.code}.png`; document.body.appendChild(a); a.click(); a.remove();
      toast('রিসিপ্ট সেভ হয়েছে!');
    },
    'print-rc': () => { window.print(); },
    'view-pod': id => {
      const b = S.rides.find(x => x.id === id); if (!b || !b.pod_photo) return;
      modal(`<h3>📸 ডেলিভারি প্রুফ (${esc(b.code)})</h3><img class="pod-thumb" style="max-height:60dvh" src="${esc(b.pod_photo)}" alt="Delivery Proof">${b.pod_expires_at ? `<p class="hint center">এই ছবিটি ${when(b.pod_expires_at)} এর পর অটোমেটিক মুছে যাবে।</p>` : ''}<button class="btn big" data-act="close">বন্ধ করুন</button>`);
    },
    rate: async (id, el) => { const m = myRides().find(x => x.id === id); if (!m) return; const n = Number(el.dataset.n); await api.rpc('customer', 'rate_booking', { p_id: id, p_token: m.token, p_stars: n }); if (n === 5 && V.confetti) V.confetti(); toast('ধন্যবাদ!'); await refresh(); }
  });

  document.addEventListener('input', e => {
    const f = e.target.dataset.f, q = e.target.dataset.q;
    if (f) { T.form[f] = e.target.value; if (f === 'name' || f === 'phone') T.form.edit = true; if (f === 'at' && route() === 'quote') render(); }
    if (q) { T.field = q; typed(e.target.value); }
    if (e.target.id === 'c-pass') {
      const m = $('#pw-meter'); if (m) {
        const [s, lbl] = pwScore(e.target.value);
        m.dataset.s = s;
        const txt = lbl || 'অক্ষর ও সংখ্যা মিলিয়ে কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড দিন';
        m.querySelector('small').textContent = V.tr ? V.tr(txt) : txt;
      }
    }
  });
  document.addEventListener('change', async e => {
    if (e.target.id === 'cp-photo' && e.target.files && e.target.files[0]) {
      try { T.custPhotoDraft = await compressImage(e.target.files[0], 160); toast('ছবি সিলেক্ট হয়েছে — সেভ বাটনে চাপুন'); render(); }
      catch (err) { toast(msg(err)); }
    }
  });
  document.addEventListener('focusin', e => {
    const q = e.target.dataset && e.target.dataset.q;
    if (q && T.field !== q) { T.field = q; const v = e.target.value.trim(); if (!T[q] && v) typed(v); else { T.query = ''; T.results = null; showResults(); } }
  });
  window.addEventListener('hashchange', () => { if (route() === 'rides' && T.list && !S.pending) T.list = false; });

  const autoCancelDone = new Set();
  setInterval(async () => {
    if (V.APP !== 'customer') return;
    document.querySelectorAll('[data-ctimer]').forEach(el => {
      const rem = Math.max(0, 120 - Math.floor((Date.now() - new Date(el.dataset.ctimer)) / 1000));
      el.classList.toggle('red', rem <= 15);
      const b = el.querySelector('b'); if (b) b.textContent = String(Math.floor(rem / 60)).padStart(2, '0') + ':' + String(rem % 60).padStart(2, '0');
    });
    const list = S.rides

 || [];
    for (const r of list) {
      if (!['new', 'forwarded'].includes(r.status) || r.scheduled_at) continue;
      const age = Math.floor((Date.now() - new Date(r.created_at)) / 1000);
      if (age >= 120 && !autoCancelDone.has(r.id)) {
        autoCancelDone.add(r.id);
        const m = myRides().find(x => x.id === r.id);
        if (!m) continue;
        try {
          const ok = await api.rpc('customer', 'customer_cancel', { p_id: r.id, p_token: m.token });
          if (ok) {
            await refresh();
            modal(`<div class="center"><div style="font-size:44px;margin-bottom:6px">😔</div><h3>কোনো রাইডার অ্যাভেলেবল নেই</h3><p class="note" style="margin:10px 0 14px">২ মিনিটের মধ্যে কোনো রাইডার সাড়া না দেওয়ায় আপনার বুকিং (${esc(r.code)}) অটোমেটিক বাতিল করা হয়েছে। অনুগ্রহ করে একটু পরে আবার চেষ্টা করুন।</p><button class="btn big" data-act="close">ঠিক আছে</button></div>`);
          }
        } catch (e) {}
      }
    }
  }, 1000);

})();
