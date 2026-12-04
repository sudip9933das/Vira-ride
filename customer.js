/* কাস্টমার: ম্যাপ → পিকআপ/গন্তব্য → রাস্তার দূরত্ব → কনফার্ম → লাইভ ট্র্যাকিং */
(function () {
  'use strict';
  const V = window.V, { api, ls, S, $, esc, money, when, kmText, OPEN, icon, msg, route, go, fareFor, center, tel, wa, ext, mapPoint, chip, trip, header, toast, modal, confirmBox, render, refresh } = V;
  const RIDES_KEY = 'vira_rides_' + api.mode;
  const read = (k, d) => { try { return JSON.parse(ls.get(k)) || d; } catch (e) { return d; } };
  const myRides = () => read(RIDES_KEY, []);
  const CUST_KEY = 'vira_customer_' + api.mode;
  const cust = () => { const c = read(CUST_KEY, null); return c && c.name && c.token && /^[6-9]\d{9}$/.test(c.phone) ? c : null; };
  const needCustAuth = () => V.APP === 'customer' && !cust();
  const blank = () => ({ later: false, at: '', note: '', ref: '', pay: 'cash', more: false });
  const T = S.trip = { pickup: null, drop: null, quote: null, field: 'drop', authTab: 'login', form: Object.assign({ name: '', phone: '', edit: false }, blank()),
    results: null, query: '', searching: false, pin: null, gpsTried: false, me: null, track: null, list: false, phone: false };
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
        <button class="btn big">${reg ? 'অ্যাকাউন্ট খুলুন' : 'লগইন করুন'}</button>
      </form>
      ${V.DEMO ? '<button type="button" class="btn ghost big pad" data-act="demo-cust">ডেমো কাস্টমার হিসেবে ঢুকুন</button>' : ''}
      <div class="card"><p class="hint" style="margin:0 0 8px">অ্যাপের ভাষা বেছে নিন</p>${V.langPicker ? V.langPicker() : ''}</div>
      <p class="hint center pad">নিরাপদ এনক্রিপ্টেড পাসওয়ার্ড ও ৫ বার ভুলে অটো-লক সুরক্ষা যুক্ত।</p></div>` };
  }
  const area = () => ({ lat: S.settings.center_lat, lng: S.settings.center_lng, radius: S.settings.radius_km });
  const inArea = p => V.straightKm(center(), p) <= S.settings.radius_km;
  const pt = (type, p) => ({ id: type, type, lat: p.lat, lng: p.lng });
  const key = (a, b) => [a.lat, a.lng, b.lat, b.lng].map(n => n.toFixed(5)).join(',');

  function remember(p) {
    const list = read('vira_recent', []).filter(x => V.straightKm(x, p) > .05);
    ls.set('vira_recent', JSON.stringify([{ name: p.name, sub: p.sub || '', lat: p.lat, lng: p.lng }].concat(list).slice(0, 5)));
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
  let fromSearch = false; // ভাড়ার স্ক্রিনের আগে সার্চ স্ক্রিন আছে কিনা
  const toQuote = () => { const viaPin = route() === 'pin'; fromSearch = true; go('quote', viaPin); };
  function next() {
    if (T.pickup && T.drop) return toQuote();
    T.field = T.pickup ? 'drop' : 'pickup';
    if (route() === 'search') { render(); const e = $('#q-' + T.field); if (e) e.focus(); }
    else window.history.back(); // পিন স্ক্রিন থেকে সার্চে ফেরা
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

  /* ---------- হোম ---------- */
  const top = () => `<div class="float-top"><button class="fab" data-act="menu" aria-label="মেনু">${icon('menu')}</button><img class="brand" src="logo.jpg" alt="VIRA Ride"><a class="fab" href="${tel(S.settings.phone)}" aria-label="কল করুন">${icon('phone')}</a></div>`;
  const placeRow = (p, i, kind, act) => `<button type="button" class="place" data-act="${act}" data-id="${kind}:${i}"><span class="pic">${icon(kind === 'recent' ? 'clock' : 'pin')}</span><span><b>${esc(p.name || p.n)}</b>${p.sub ? `<small>${esc(p.sub)}</small>` : ''}</span>${T.pickup ? `<em>${kmText(V.straightKm(T.pickup, p))}</em>` : ''}</button>`;
  const saved = () => (S.settings.places || []).map(p => ({ name: p.n, lat: p.lat, lng: p.lng, sub: '' }));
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
    const quick = saved().slice(0, 6);
    const recent = read('vira_recent', []).map((p, i) => ({ p, i })).filter(x => !quick.some(s => V.straightKm(s, x.p) < .05)).slice(0, 3);
    const markers = []; if (p) markers.push(pt('pickup', p)); else if (T.me) markers.push(pt('me', T.me));
    const u = cust(), fname = u ? u.name.trim().split(/\s+/)[0] : '', hw = savedHomeWork();
    const refOn = S.settings.ref_enabled !== false, refAmt = S.settings.ref_discount ?? 10;
    const shareUrl = location.origin + location.pathname;
    const refText = `🏍️ VIRA Ride ব্যবহার করুন! বেলদা ও আশেপাশে দ্রুত ও নিরাপদ বাইক রাইড। আমার রেফার নম্বর ${u ? u.phone : ''} ব্যবহার করলে পরের রাইডে ₹${refAmt} ছাড়!
অ্যাপ লিংক: ${shareUrl}`;
    return {
      map: { markers, fit: p ? [[p.lat, p.lng]] : [], fitKey: 'home:' + (p ? p.lat.toFixed(5) + p.lng.toFixed(5) : S.settings.center_lat), zoom: p ? 16 : 14 },
      html: `${top()}<section class="sheet"><button class="locate" data-act="locate" aria-label="আমার অবস্থান">${icon('target')}</button>
        ${V.ads ? V.ads.tickerHtml() : ''}
        <div class="greet"><div><b>${greetingText()}${fname ? ', ' + esc(fname) : ''}!</b><small>আপনার পরবর্তী যাত্রা কোথায়?</small></div><span class="livepill"><i></i>রাইডার প্রস্তুত</span></div>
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
        ${quick.length ? `<div class="chips">${quick.map((x, i) => `<button data-act="quick" data-id="saved:${i}">${icon('pin')}${esc(x.name)}</button>`).join('')}</div>` : ''}
        ${recent.map(x => placeRow(x.p, x.i, 'recent', 'quick')).join('')}
        ${V.ads ? V.ads.bannersHtml() : ''}
        <div class="carousel">
          <div class="offer-slide s1"><b>⚡ সর্বনিম্ন ভাড়া ${money(S.settings.base_fare)}</b><small>${S.settings.base_km} km পর্যন্ত ${money(S.settings.base_fare)}, তারপর ₹${esc(S.settings.per_km)}/km</small></div>
          ${refOn ? `<div class="offer-slide s2"><b>🎁 রেফার করলে ${money(refAmt)} ছাড়</b><small>বন্ধুদের শেয়ার করুন ও প্রতি রাইডে বাঁচান</small></div>` : ''}
          <div class="offer-slide s3"><b>🛡️ ভেরিফায়েড লোকাল রাইডার</b><small>লাইভ ম্যাপ ট্র্যাকিং ও ২৪/৭ SOS সাপোর্ট</small></div>
        </div>
        ${refOn ? `<div class="refcard"><div><b>🎁 বন্ধুদের রেফার করুন</b><small>আপনার রেফার নম্বর: <b>${u ? esc(u.phone) : ''}</b></small></div><a class="pill solid" ${ext} href="${wa('', refText)}">শেয়ার করুন</a></div>` : ''}
        <div class="promo"><img src="hero.jpg" alt=""><div><b>Ride Smart. <em>Ride VIRA.</em></b><small>বেলদা ও আশেপাশে দ্রুত ও নিরাপদ বাইক রাইড</small></div></div>
      </section>`
    };
  };
  V.enter.book = () => {
    if (needCustAuth()) return;
    if (V.ads) V.ads.load('customer').then(() => { if (route() === 'book') { render(); setTimeout(() => V.ads.showPopup(), 600); } });
    V.endPhone();
    if (!T.pickup && !T.gpsTried) {
      T.gpsTried = 'busy';
      useGps('pickup', true).then(() => { T.gpsTried = true; if (route() === 'book') render(); });
    }
  };

  /* ---------- সার্চ ---------- */
  function resultsHtml() {
    const q = T.query.trim().toLowerCase();
    const own = saved().map((p, i) => ({ p, i })).filter(x => !q || x.p.name.toLowerCase().includes(q));
    const recent = q ? [] : read('vira_recent', []);
    return `<button class="place" data-act="gps"><span class="pic y">${icon('target')}</span><span><b>বর্তমান অবস্থান</b></span></button>
      <button class="place" data-act="onmap"><span class="pic y">${icon('map')}</span><span><b>ম্যাপে বেছে নিন</b><small>পিন সরিয়ে ঠিক জায়গা দিন</small></span></button>
      ${own.length ? `<h4>জনপ্রিয় জায়গা</h4>${own.map(x => placeRow(x.p, x.i, 'saved', 'choose')).join('')}` : ''}
      ${recent.length ? `<h4>সাম্প্রতিক</h4>${recent.map((p, i) => placeRow(p, i, 'recent', 'choose')).join('')}` : ''} ${q.length >= 3 ? `<h4>ম্যাপের ফলাফল</h4>${T.searching ? '<p class="hint">খোঁজা হচ্ছে…</p>' : T.results === null ? '' : T.results.length ? T.results.map((p, i) => placeRow(p, i, 'found', 'choose')).join('') : '<p class="hint">কিছু পাওয়া যায়নি
