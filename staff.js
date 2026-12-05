/* অ্যাডমিন ও রাইডার */
(function () {
  'use strict';
  const V = window.V, { api, DEMO, S, $, esc, money, when, kmText, OPEN, icon, msg, route, go, fareFor, center, tel, wa, ext, nav, mapPoint, chip, trip, header, ava, compressImage, toast, modal, closeModal, confirmBox, copy, render, refresh, watch, alertBtn } = V;
  Object.assign(S, { adminTab: 'bookings', filter: 'live', peopleTab: 'customers', peopleQ: '', placeQ: '', placePage: 0, repTab: 'report', riderTab: 'rides', riderAuth: 'login', locations: [], locAt: 0, preview: null });
  function hasLocalSession(role) {
    try {
      if (DEMO) return !!(V.ls && V.ls.get('vira_demo_session_' + role));
      const raw = localStorage.getItem('vira-' + role);
      if (!raw) return false;
      const p = JSON.parse(raw);
      return !!(p && (p.access_token || (p.currentSession && p.currentSession.access_token)));
    } catch (e) { return false; }
  }
  if (V.APP === 'admin' && hasLocalSession('admin')) S.authed.admin = true;
  if (V.APP === 'rider' && hasLocalSession('rider')) S.authed.rider = true;

  const today = d => d && new Date(d).toDateString() === new Date().toDateString();
  const sum = (a, k) => a.reduce((t, x) => t + (Number(x[k]) || 0), 0);
  const val = id => document.getElementById(id).value.trim();
  const appIcon = () => V.APP === 'admin' ? 'icon-admin-192.png' : 'icon-rider-192.png';
  const head = (title, right) => `<div class="shead"><img src="${appIcon()}" alt="VIRA"><h1>${title}</h1>${right || ''}</div>`;
  const page = (title, body, right) => ({ html: `<div class="page">${head(title, right)}${body}</div>` });
  const appBigIcon = () => V.APP === 'admin' ? 'icon-admin-512.png' : 'icon-rider-512.png';
  const loading = title => S.error
    ? page(title, `<div class="empty"><p>${esc(S.error)}</p>${!DEMO ? '<button class="btn ghost" data-act="logout">লগআউট</button>' : ''}</div>`)
    : { html: `<div class="bootload ${V.APP === 'admin' ? 'sp-admin' : 'sp-rider'}"><div class="sp-grid"></div><div class="sp-orbit"><span class="sp-r1"></span><span class="sp-r2"></span><div class="sp-logo"><img src="${appBigIcon()}" alt="VIRA"></div></div><div class="sp-tag">${V.APP === 'admin' ? 'VIRA ADMIN' : 'VIRA RIDER'}</div><div class="sp-bar"><i></i></div><p class="sp-sub">লোড হচ্ছে…</p></div>` };
  const gate = (title, body) => ({ html: `<div class="page gate"><div class="shead"><img src="${appIcon()}" alt="VIRA"><h1>${title}</h1></div><img class="glogo" src="${appBigIcon()}" alt="VIRA">${body}<div class="card"><p class="hint" style="margin:0 0 8px">অ্যাপের ভাষা বেছে নিন</p>${V.langPicker ? V.langPicker() : ''}</div></div>` });
  const emailForm = (form, label) => `<form class="card" data-form="${form}"><label>ইমেল<input id="l-email" data-keep type="email" required autocomplete="username"></label><label>পাসওয়ার্ড<input id="l-pass" data-keep type="password" required minlength="6" autocomplete="current-password"></label><button class="btn big">${label}</button></form>`;
  const stats = list => `<div class="stats">${list.map(([v, l, hot]) => `<div class="${hot ? 'hot' : ''}"><b>${v}</b>${l}</div>`).join('')}</div>`;
  const has = (b, k) => b[k + '_lat'] != null;
  const point = (b, k) => ({ lat: b[k + '_lat'], lng: b[k + '_lng'] });
  const directions = (b, k) => has(b, k) ? nav(b[k + '_lat'], b[k + '_lng']) : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(k === 'drop' ? b.drop_loc : b.pickup);
  const meta = b => `<div class="meta"><span>${esc(b.km)} km${b.minutes ? ' · ' + esc(b.minutes) + ' মিনিট' : ''}</span><b>${money(b.fare)}</b><span>${b.pay_pref === 'upi' ? 'UPI' : 'ক্যাশ'}</span></div>`;
  const person = (name, phone, text) => `<div class="person"><div class="ava">${esc(name[0])}</div><div><b>${esc(name)}</b><span>${esc(phone)}</span></div><a class="round" href="${tel(phone)}" aria-label="কল">${icon('phone')}</a><a class="round g" ${ext} href="${wa(phone, text)}" aria-label="WhatsApp">${icon('chat')}</a></div>`;
  const parcelInfo = b => b && b.service_type === 'parcel' ? `<div class="reqbox" style="margin:6px 0;display:flex;align-items:center;justify-content:space-between;gap:8px"><div><b>📦 পার্সেল ডেলিভারি</b>${b.receiver_name ? `<small style="display:block">রিসিভার: <b>${esc(b.receiver_name)}</b>${b.receiver_phone ? ' · ' + esc(b.receiver_phone) : ''}</small>` : ''}</div>${b.receiver_phone ? `<a class="round" href="${tel(b.receiver_phone)}" aria-label="রিসিভারকে কল">${icon('phone')}</a>` : ''}</div>` : '';

  async function act(role, fn, args, ok) {
    const out = await api.rpc(role, fn, args);
    if (out === false || (out && out.ok === false)) toast(msg(new Error((out && out.error) || 'taken')));
    else if (ok) toast(ok);
    closeModal(); S.adminVer = null; await refresh(); return out;
  }

  /* ================= অ্যাডমিন ================= */
  const riderOf = id => S.admin.riders.find(x => x.id === id);
  const riderName = id => (riderOf(id) || {}).name || '';
  const findB = id => S.admin.bookings.find(b => b.id === id);
  const activeRiders = () => S.admin.riders.filter(r => r.approved && !r.blocked);
  const busyRider = id => S.admin.bookings.some(b => b.rider_id === id && ['accepted', 'started'].includes(b.status));
  const locOf = id => S.locations.find(l => l.id === id);
  const ago = at => { const m = Math.floor((Date.now() - new Date(at)) / 60000); return m < 1 ? 'এইমাত্র' : m < 60 ? m + ' মিনিট আগে' : 'অনেকক্ষণ আগে'; };
  const rideMsg = b => `VIRA Ride ${b.code}\nপিকআপ: ${b.pickup}${has(b, 'pickup') ? '\n' + mapPoint(b.pickup_lat, b.pickup_lng) : ''}\nগন্তব্য: ${b.drop_loc}${has(b, 'drop') ? '\n' + mapPoint(b.drop_lat, b.drop_lng) : ''}\n${b.km} km | ভাড়া ${money(b.fare)}\nসময়: ${b.scheduled_at ? when(b.scheduled_at) : 'এখনই'}${b.note ? '\nনোট: ' + b.note : ''}\nঅ্যাপে Accept করুন।`;
  const FILTERS = { live: ['চালু', b => OPEN.includes(b.status)], new: ['নতুন', b => b.status === 'new'], run: ['রাইডে', b => ['accepted', 'started'].includes(b.status)], completed: ['শেষ', b => b.status === 'completed'], cancelled: ['বাতিল', b => b.status === 'cancelled'] };

  const autoFwdDone = new Set(), escalatedDone = new Set();
  function adminCard(b) {
    const open = OPEN.includes(b.status), waiting = ['new', 'forwarded'].includes(b.status), id = esc(b.id);
    const age = Math.max(0, Math.floor((Date.now() - new Date(b.created_at)) / 1000));
    const escalated = waiting && !b.scheduled_at && age >= 70;
    const urgent = waiting && !b.scheduled_at && age >= 10;
    const rem10 = Math.max(0, 10 - age), rem50 = Math.max(0, 120 - age);
    const state = b.status === 'forwarded' ? chip(b.status, b.offered_to ? esc(riderName(b.offered_to)) + '-কে পাঠানো' : 'সব রাইডারকে পাঠানো') : chip(b.status);
    const admTimer = waiting && !b.scheduled_at ? (escalated
      ? `<div class="tbar red" data-admtimer="${esc(b.created_at)}" data-admst="${esc(b.status)}"><span>🚨 কেউ অ্যাক্সেপ্ট করেনি! ব্যাকএন্ড সিদ্ধান্ত নিন</span><b>${rem50}s</b></div>
         <div class="row" style="margin:0 0 10px"><button class="btn" data-act="pick" data-id="${id}">রাইডার অ্যাসাইন</button><button class="btn danger" data-act="no-rider-cancel" data-id="${id}">রাইডার নেই · বাতিল</button></div>`
      : urgent
        ? `<div class="tbar red" data-admtimer="${esc(b.created_at)}" data-admst="${esc(b.status)}"><span>🔴 রাইডারদের কাছে আছে (১০ সেকেন্ড পার)</span><b>${Math.max(0, 70 - age)}s</b></div>`
        : `<div class="tbar" data-admtimer="${esc(b.created_at)}" data-admst="${esc(b.status)}"><span>⏱️ অটো-ব্রডকাস্ট হবে</span><b>${rem10}s</b></div>`) : '';
    const fareReqBox = waiting && b.fare_req_amount ? `<div class="warn" style="margin:6px 0"><b>💰 ভাড়া বাড়ানোর অনুরোধ:</b> ${esc(b.fare_req_rider || 'রাইডার')} ${money(b.fare_req_amount)} চেয়েছেন <button class="pill solid" style="margin-left:6px" data-act="approve-fare" data-id="${id}" data-n="${Number(b.fare_req_amount)}">অনুমোদন (${money(b.fare_req_amount)})</button></div>` : '';
    return `<article class="card b-${b.status}${urgent ? ' urgent-blink' : ''}" data-acard="${id}" data-acreated="${esc(b.created_at)}" data-await="${waiting && !b.scheduled_at ? 1 : 0}"><div class="head"><span><b>${esc(b.code)}</b><small>${when(b.created_at)}</small></span>${state}</div>${admTimer}${fareReqBox}
      ${person(b.customer_name, b.phone, `নমস্কার, VIRA Ride থেকে বলছি। বুকিং ${b.code}`)}
      ${parcelInfo(b)}
      ${trip(b)}${meta(b)}
      ${has(b, 'pickup') && has(b, 'drop') ? `<div class="links"><a ${ext} href="${mapPoint(b.pickup_lat, b.pickup_lng)}">${icon('pin')} পিকআপ ম্যাপ</a><a ${ext} href="https://www.google.com/maps/dir/?api=1&origin=${Number(b.pickup_lat)},${Number(b.pickup_lng)}&destination=${Number(b.drop_lat)},${Number(b.drop_lng)}">${icon('map')} পুরো রাস্তা</a></div>` : ''}
      ${b.scheduled_at ? `<p class="note warn">${icon('clock')} সময়: ${when(b.scheduled_at)}</p>` : ''}
      ${b.note ? `<p class="note">নোট: ${esc(b.note)}</p>` : ''}${b.promo_code ? `<p class="note">🎟️ প্রোমো: <b>${esc(b.promo_code)}</b> (−${money(b.discount_amount || 0)})</p>` : ''}${b.ref_phone ? `<p class="note">🎁 রেফার: ${esc(b.ref_phone)}${b.discount_amount && !b.promo_code ? ' (অটো ছাড় −' + money(b.discount_amount) + ')' : ''}</p>` : ''}${b.night_charge > 0 ? `<p class="note">🌙 নাইট চার্জ: +${money(b.night_charge)}</p>` : ''}${b.wait_charge > 0 ? `<p class="note">⏱️ ওয়েটিং চার্জ: +${money(b.wait_charge)}</p>` : ''}
      ${b.rider_id ? `<p class="note">রাইডার: <b>${esc(riderName(b.rider_id))}</b>${b.arrived_at && b.status === 'accepted' ? ' · পিকআপে পৌঁছেছেন' : ''}${b.rating ? ' · ' + '★'.repeat(b.rating) : ''}</p>` : ''}
      ${b.skips && waiting ? `<p class="note warn">${esc(b.skips)} জন রাইডার নেননি</p>` : ''}
      ${open && b.status !== 'started' ? `<p class="note">OTP: <b>${esc(b.otp)}</b> (ফোন বুকিং হলে কাস্টমারকে জানান)</p>` : ''}
      ${open && b.service_type === 'parcel' && b.delivery_otp ? `<div class="reqbox" style="margin:6px 0"><b>🔐 সিক্রেট Delivery OTP: ${esc(b.delivery_otp)}</b>${b.receiver_phone ? ` <a class="pill solid" style="margin-left:6px" ${ext} href="${wa(b.receiver_phone, `📦 আপনার নামে একটি VIRA পার্সেল আসছে (${b.code})।\nআপনার সিক্রেট Delivery OTP: ${b.delivery_otp}\nরাইডার পার্সেল নিয়ে এলে তবেই এই OTP দেবেন।`)}">📲 রিসিভারকে WhatsApp</a>` : ''}</div>` : ''}
      ${b.pod_photo ? `<button type="button" class="pill" style="margin:6px 0" data-act="admin-pod" data-id="${id}">📸 ডেলিভারি প্রুফ ছবি দেখুন</button>` : ''}
      ${waiting ? `<button class="btn big" data-act="broadcast" data-id="${id}">${b.status === 'new' ? 'সব রাইডারকে পাঠান' : 'আবার সবাইকে পাঠান'}</button>` : ''}
      ${open ? `<div class="acts">${b.status !== 'started' ? `<button data-act="pick" data-id="${id}">${b.rider_id ? 'রাইডার বদলান' : 'রাইডার বাছুন'}</button>` : ''}<button data-act="fare-edit" data-id="${id}">ভাড়া</button><a ${ext} href="${wa('', rideMsg(b))}">শেয়ার</a>
        ${['accepted', 'started'].includes(b.status) ? `<button class="yes" data-act="done-ask" data-id="${id}">শেষ</button>` : ''}<button class="red" data-act="acancel-ask" data-id="${id}">বাতিল</button></div>` : ''}</article>`;
  }

  function adminBookings() {
    const B = S.admin.bookings, done = B.filter(b => b.status === 'completed' && today(b.completed_at)), fresh = B.filter(b => b.status === 'new').length;
    const list = B.filter(FILTERS[S.filter][1]).slice(0, 100);
    const openTk = (S.admin.tickets || []).filter(t => t.status !== 'resolved').length;
    return page('বুকিং', `<div class="bar2">${alertBtn()}<div style="display:flex;gap:6px"><button class="pill ${openTk ? 'on' : ''}" data-act="go-sup">🎧${openTk ? ' ' + openTk : ''}</button><button class="pill" data-act="go-ads">📢 অ্যাড</button><button class="pill solid" data-act="phonebook">＋ ফোন</button></div></div>
      ${stats([[B.filter(b => today(b.created_at)).length, 'আজ বুকিং'], [fresh, 'নতুন', fresh], [activeRiders().filter(r => r.online).length, 'অনলাইন রাইডার'], [money(sum(done, 'fare')), 'আজ ভাড়া'], [money(sum(done, 'commission')), 'আজ কমিশন'], [done.length, 'আজ শেষ']])}
      <div class="filters">${Object.keys(FILTERS).map(k => `<button data-act="filter" data-id="${k}" class="${S.filter === k ? 'on' : ''}">${FILTERS[k][0]} <i>${B.filter(FILTERS[k][1]).length}</i></button>`).join('')}</div>
      ${list.length ? list.map(adminCard).join('') : '<div class="empty"><p>এখানে কোনো বুকিং নেই।</p></div>'}`, '<span class="role">অ্যাডমিন</span>');
  }

  function adminMap() {
    const riders = activeRiders(), waiting = S.admin.bookings.filter(b => ['new', 'forwarded'].includes(b.status) && has(b, 'pickup'));
    const markers = [];
    riders.forEach(r => { const l = locOf(r.id); if (l) markers.push({ id: 'r' + r.id, type: 'rider', lat: l.lat, lng: l.lng, label: r.name.slice(0, 14), dim: !r.online && !busyRider(r.id) || Date.now() - new Date(l.at) > 300000 }); });
    waiting.forEach(b => markers.push({ id: 'b' + b.id, type: 'pickup', lat: b.pickup_lat, lng: b.pickup_lng, label: b.code }));
    const shown = riders.filter(r => r.online || busyRider(r.id));
    return {
      map: { markers, fit: markers.map(m => [m.lat, m.lng]), fitKey: 'adm:' + markers.map(m => m.id).join(), zoom: 14 },
      html: `<div class="float-top"><span class="tip">${shown.length} জন রাইডার সক্রিয় · ${waiting.length} বুকিং অপেক্ষায়</span></div><section class="sheet low">
        ${waiting.map(b => `<div class="mini"><span><b>${esc(b.code)} · ${money(b.fare)}</b><small>${esc(b.pickup)}</small></span><button class="pill solid" data-act="pick" data-id="${esc(b.id)}">রাইডার দিন</button></div>`).join('')}
        ${shown.map(r => { const l = locOf(r.id); return `<button class="mini" data-act="focus" data-id="${esc(r.id)}"><span><b>${esc(r.name)}</b><small>${esc(r.vehicle_no)} · ${l ? ago(l.at) : 'অবস্থান পাওয়া যায়নি'}</small></span>${chip(busyRider(r.id) ? 'started' : 'completed', busyRider(r.id) ? 'রাইডে' : 'ফাঁকা')}</button>`; }).join('') || '<p class="hint center">এখন কোনো রাইডার অনলাইন নেই।</p>'}</section>`
    };
  }

  function allCustomers() {
    const map = {};
    (S.admin.customers || []).forEach(c => {
      map[c.phone] = { phone: c.phone, name: c.name, email: c.email || '', dob: c.dob || '', address: c.address || '', emergency_contact: c.emergency_contact || '', photo_url: c.photo_url || '', referral_code: c.referral_code || '', referred_by: c.referred_by || '', ref_balance: Number(c.ref_balance || 0), created_at: c.created_at, locked_until: c.locked_until, registered: true };
    });
    S.admin.bookings.forEach(b => {
      if (!map[b.phone]) map[b.phone] = { phone: b.phone, name: b.customer_name, email: '', dob: '', address: '', emergency_contact: '', photo_url: '', created_at: b.created_at, locked_until: null, registered: false };
    });
    return Object.values(map).sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
  }
  const kvBox = rows => {
    const list = rows.filter(x => x && x[1]);
    return list.length ? `<div class="kvlist">${list.map(([k, v, isTel]) => `<div class="kv"><span>${k}</span><b>${isTel ? `<a class="link" style="padding:0" href="${tel(v)}">${esc(v)}</a>` : esc(v)}</b></div>`).join('')}</div>` : '';
  };
  const REQ_LABELS = [
    ['name', 'নাম'], ['vehicle_no', 'বাইকের নম্বর'], ['upi_id', 'UPI ID'], ['bike_model', 'বাইকের মডেল ও রঙ'],
    ['dl_no', 'ড্রাইভিং লাইসেন্স'], ['email', 'ইমেল'], ['dob', 'জন্ম তারিখ'], ['address', 'ঠিকানা'], ['emergency_contact', 'ইমার্জেন্সি নম্বর']
  ];
  function pendingReqBox(r) {
    const req = r && r.pending_profile;
    if (!req || typeof req !== 'object') return '';
    const id = esc(r.id);
    const diffs = REQ_LABELS.filter(([k]) => (k in req) && String(req[k] ?? '') !== String(r[k] ?? '')).map(([k, lbl]) =>
      `<div class="diffrow"><span>${lbl}</span><b>${esc(r[k] || '—')} → ${esc(req[k] || '—')}</b></div>`).join('');
    const photoChg = req.photo_url && req.photo_url !== r.photo_url
      ? `<div class="diffrow" style="align-items:center"><span>নতুন প্রোফাইল ছবি</span>${ava(req.name || r.name, req.photo_url)}</div>` : '';
    return `<div class="reqbox"><h4>⏳ প্রোফাইল / KYC পরিবর্তনের অনুরোধ</h4>
      <small style="display:block;margin-bottom:6px;opacity:.8">${r.pending_profile_at ? when(r.pending_profile_at) : ''}</small>
      ${photoChg}${diffs || '<p class="note" style="margin:4px 0">নতুন তথ্য অনুমোদনের অপেক্ষায়।</p>'}
      <div class="row" style="margin-top:8px"><button class="btn" data-act="rpro-approve" data-id="${id}">✓ অনুমোদন করুন</button><button class="btn danger" data-act="rpro-reject-ask" data-id="${id}">✕ বাতিল করুন</button></div></div>`;
  }
  function csvCell(v) {
    const s = String(v ?? '').replace(/\r?\n/g, ' ').replace(/^[=+\-@]/, "'$&");
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function downloadCsv(filename, rows) {
    const csv = '\uFEFF' + rows.map(r => r.map(csvCell).join(',')).join('\r\n');
    try {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast('ফাইল ডাউনলোড হয়েছে: ' + filename);
    } catch (e) { copy(csv, 'CSV কপি হলো'); }
  }
  async function exportUserCsv(kind, key) {
    const hist = await api.rpc('admin', 'admin_user_history', { p_kind: kind, p_key: key }) || [];
    const done = hist.filter(b => b.status === 'completed'), canc = hist.filter(b => b.status === 'cancelled');
    let title, phone, extra;
    if (kind === 'rider') {
      const r = riderOf(key) || { name: 'Rider', phone: '', vehicle_no: '', created_at: '' };
      title = r.name; phone = r.phone; extra = ['Login Email', r.login_email || r.email || '', 'Vehicle No', r.vehicle_no, 'Bike Model', r.bike_model || '', 'UPI', r.upi_id || '', 'DL', r.dl_no || '', 'DOB', r.dob || '', 'Address', r.address || '', 'Emergency', r.emergency_contact || '', 'Joined', when(r.created_at)];
    } else {
      const c = allCustomers().find(x => x.phone === key) || { name: 'Customer', phone: key, created_at: '' };
      title = c.name; phone = c.phone; extra = ['Account', c.registered ? 'Registered' : 'Phone Booking', 'Email', c.email || '', 'DOB', c.dob || '', 'Address', c.address || '', 'Emergency', c.emergency_contact || '', 'Joined', when(c.created_at)];
    }
    const rows = [
      ['VIRA Ride - User Report'],
      ['Role', kind === 'rider' ? 'Rider' : 'Customer', 'Name', title, 'Mobile', phone, ...extra],
      ['Total Rides', hist.length, 'Completed', done.length, 'Cancelled', canc.length, 'Total Fare (INR)', sum(done, 'fare'), 'Commission (INR)', sum(done, 'commission')],
      [],
      ['Code', 'Date & Time', 'Status', 'Customer', 'Customer Phone', 'Rider', 'Pickup', 'Drop', 'KM', 'Fare (INR)', 'Commission (INR)', 'Payment', 'Cancelled By', 'Rating', 'Note']
    ].concat(hist.map(b => [
      b.code, when(b.created_at), b.status, b.customer_name, b.phone, b.rider_name || riderName(b.rider_id),
      b.pickup, b.drop_loc, b.km, b.fare, b.commission, b.pay_mode || b.pay_pref || '', b.cancelled_by || '', b.rating || '', b.note || ''
    ]));
    const safe = (title || key).replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 24);
    downloadCsv(`VIRA_${kind}_${safe}_${phone || key}.csv`, rows);
  }
  async function showUserDetail(kind, key) {
    const hist = await api.rpc('admin', 'admin_user_history', { p_kind: kind, p_key: key }) || [];
    const done = hist.filter(b => b.status === 'completed'), canc = hist.filter(b => b.status === 'cancelled');
    let headHtml = '', resetBtn = '', infoHtml = '';
    if (kind === 'rider') {
      const r = riderOf(key); if (!r) return;
      headHtml = `<div class="person">${ava(r.name, r.photo_url)}<div><b>${esc(r.name)} ${r.verified ? '<span class="vbadge">✓ Verified</span>' : ''}</b><span>${esc(r.phone)} · ${esc(r.vehicle_no)}</span></div></div>`;
      infoHtml = kvBox([
        ['মোবাইল (লগইন)', r.phone, true],
        ['ইমেল (লগইন)', r.login_email || r.email || 'দেওয়া হয়নি'],
        ['বাইকের নম্বর', r.vehicle_no],
        ['বাইকের মডেল', r.bike_model || 'দেওয়া হয়নি'],
        ['UPI ID', r.upi_id || 'দেওয়া হয়নি'],
        ['ড্রাইভিং লাইসেন্স', r.dl_no || 'দেওয়া হয়নি'],
        ['জন্ম তারিখ', r.dob || 'দেওয়া হয়নি'],
        ['ঠিকানা', r.address || 'দেওয়া হয়নি'],
        ['ইমার্জেন্সি নম্বর', r.emergency_contact || 'দেওয়া হয়নি', !!r.emergency_contact],
        ['যোগদানের তারিখ', when(r.created_at)]
      ]) + pendingReqBox(r);
      resetBtn = `<button class="btn ghost big" data-act="rider-reset-ask" data-id="${esc(r.id)}">🔑 রাইডারের পাসওয়ার্ড রিসেট</button>`;
    } else {
      const c = allCustomers().find(x => x.phone === key); if (!c) return;
      const locked = c.locked_until && new Date(c.locked_until) > Date.now();
      headHtml = `<div class="person">${ava(c.name, c.photo_url)}<div><b>${esc(c.name)}</b><span>${esc(c.phone)} · ${c.registered ? (locked ? 'লক আছে' : 'রেজিস্টার্ড') : 'ফোন বুকিং'}</span></div></div>`;
      infoHtml = kvBox([
        ['মোবাইল (লগইন)', c.phone, true],
        ['ইমেল', c.email || 'দেওয়া হয়নি'],
        ['জন্ম তারিখ', c.dob || 'দেওয়া হয়নি'],
        ['ঠিকানা', c.address || 'দেওয়া হয়নি'],
        ['ইমার্জেন্সি নম্বর', c.emergency_contact || 'দেওয়া হয়নি', !!c.emergency_contact],
        ['রেফারেল কোড', c.referral_code || '—'],
        ['রেফারেল ব্যালেন্স', money(c.ref_balance || 0)],
        ['যার রেফারে যুক্ত', c.referred_by || 'সরাসরি'],
        ['অ্যাকাউন্ট ধরন', c.registered ? (locked ? 'লক আছে' : 'রেজিস্টার্ড') : 'ফোন বুকিং'],
        ['যোগদানের তারিখ', when(c.created_at)]
      ]);
      if (c.registered) resetBtn = `<button class="btn ghost big" data-act="cust-reset-ask" data-id="${esc(c.phone)}">🔑 পাসওয়ার্ড রিসেট / আনলক</button>`;
    }
    const listHtml = hist.length ? hist.map(b => `<div class="mini"><span><b>${esc(b.code)} · ${esc(b.pickup)} → ${esc(b.drop_loc)}</b><small>${when(b.created_at)} · ${esc(b.km)} km · ${money(b.fare)}${b.cancelled_by ? ' · বাতিল: ' + esc(b.cancelled_by) : ''}</small></span>${chip(b.status)}</div>`).join('')
      : '<p class="hint center">এখনো কোনো রাইড নেই।</p>';
    modal(`<h3>${kind === 'rider' ? 'রাইডারের সম্পূর্ণ তথ্য' : 'কাস্টমারের সম্পূর্ণ তথ্য'}</h3>${headHtml}${infoHtml}
      ${stats([[hist.length, 'মোট রাইড'], [done.length, 'সম্পন্ন'], [canc.length, 'বাতিল']])}
      <button class="btn big" data-act="dl-user" data-id="${esc(kind + ':' + key)}">⬇ সম্পূর্ণ ফাইল ডাউনলোড (CSV)</button>
      ${resetBtn}
      <h4 style="margin-top:14px">সব রাইডের ইতিহাস (${hist.length})</h4>${listHtml}`);
  }

  function adminRiders() {
    const q = (S.peopleQ || '').trim().toLowerCase();
    const isCust = S.peopleTab === 'customers';
    const C = allCustomers(), R = S.admin.riders.slice().sort((a, b) => (!!b.pending_profile - !!a.pending_profile) || (a.approved - b.approved) || (b.online - a.online));
    const pendReq = R.filter(r => !!r.pending_profile).length;
    const fC = q ? C.filter(c => c.name.toLowerCase().includes(q) || c.phone.includes(q) || (c.email || '').toLowerCase().includes(q) || (c.address || '').toLowerCase().includes(q) || (c.emergency_contact || '').includes(q)) : C;
    const fR = q ? R.filter(r => r.name.toLowerCase().includes(q) || r.phone.includes(q) || r.vehicle_no.toLowerCase().includes(q) || (r.login_email || r.email || '').toLowerCase().includes(q) || (r.address || '').toLowerCase().includes(q)) : R;
    const searchBar = `<div class="seg pad" style="margin-top:12px"><button type="button" data-act="ptab" data-id="customers" class="${isCust ? 'on' : ''}">কাস্টমার (${C.length})</button><button type="button" data-act="ptab" data-id="riders" class="${isCust ? '' : 'on'}">রাইডার (${R.length})${pendReq ? ' · ' + pendReq + '⏳' : ''}</button></div>
      <div style="margin:0 16px 8px"><input id="people-q" data-keep type="search" value="${esc(S.peopleQ)}" placeholder="নাম, মোবাইল বা ইমেল দিয়ে খুঁজুন…" aria-label="নাম বা মোবাইল নম্বর দিয়ে খুঁজুন"></div>`;
    if (isCust) {
      return page('কাস্টমার ও রাইডার', `${searchBar}
        ${fC.length ? fC.map(c => {
          const all = S.admin.bookings.filter(b => b.phone === c.phone);
          const d = all.filter(b => b.status === 'completed'), cn = all.filter(b => b.status === 'cancelled');
          const locked = c.locked_until && new Date(c.locked_until) > Date.now();
          const st = locked ? ['লক আছে', 'cancelled'] : c.registered ? ['রেজিস্টার্ড', 'completed'] : ['ফোন বুকিং', 'off'];
          const ph = esc(c.phone);
          const details = [c.referral_code ? '🎁 ' + esc(c.referral_code) + (c.ref_balance > 0 ? ' (' + money(c.ref_balance) + ')' : '') : '', c.email ? '✉️ ' + esc(c.email) : '', c.dob ? '🎂 ' + esc(c.dob) : '', c.emergency_contact ? '🆘 ' + esc(c.emergency_contact) : '', c.address ? '📍 ' + esc(c.address) : ''].filter(Boolean).join(' · ');
          const rotp = (S.admin.reset_otps || []).find(o => o.phone === c.phone);
          return `<article class="card${rotp ? ' b-new' : ''}"><div class="person">${ava(c.name, c.photo_url)}<div><b>${esc(c.name)}</b><span>${ph}</span></div>${chip(st[1], st[0])}</div>
            ${details ? `<p class="note" style="margin:4px 0 6px">${details}</p>` : ''}
            ${rotp ? `<div class="reqbox" style="margin:6px 0"><b>🔑 পাসওয়ার্ড রিসেট OTP: ${esc(rotp.otp)}</b> <a class="pill solid" style="margin-left:6px" ${ext} href="${wa(c.phone, `VIRA Ride পাসওয়ার্ড রিসেট OTP: ${rotp.otp} (১০ মিনিট বৈধ)। কাউকে শেয়ার করবেন না।`)}">📲 WhatsApp-এ পাঠান</a></div>` : ''}
            <div class="meta"><span>মোট ${all.length}</span><span>শেষ ${d.length}</span><span>বাতিল ${cn.length}</span><b>${money(sum(d, 'fare'))}</b></div>
            <div class="acts"><a href="${tel(c.phone)}">কল</a><button data-act="user-detail" data-id="customer:${ph}">সব তথ্য</button><button class="yes" data-act="dl-user" data-id="customer:${ph}">⬇ ডাউনলোড</button>${c.registered ? `<button data-act="wallet-ask" data-id="${ph}">🎁 ওয়ালেট</button><button data-act="cust-reset-ask" data-id="${ph}">🔑 পাসওয়ার্ড</button>` : ''}</div></article>`;
        }).join('') : '<div class="empty"><p>কোনো কাস্টমার পাওয়া যায়নি।</p></div>'}`);
    }
    return page('কাস্টমার ও রাইডার', `${searchBar}${!DEMO ? '<button class="btn ghost pad" data-act="copy-link">রাইডার যোগ দেওয়ার লিংক কপি করুন</button>' : ''}
      ${fR.length ? fR.map(r => {
        const all = S.admin.bookings.filter(b => b.rider_id === r.id);
        const d = all.filter(b => b.status === 'completed'), cn = all.filter(b => b.status === 'cancelled'), stars = d.filter(b => b.rating);
        const st = r.blocked ? ['ব্লক', 'cancelled'] : !r.approved ? ['অনুমোদন বাকি', 'new'] : r.online ? ['অনলাইন', 'completed'] : ['অফলাইন', 'off'];
        const id = esc(r.id);
        const paidC = sum((S.admin.commission_payments || []).filter(p => p.rider_id === r.id), 'amount'), dueC = Math.max(0, sum(d, 'commission') - paidC);
        const emailVal = r.login_email || r.email || '';
        const details = [emailVal ? '✉️ ' + esc(emailVal) : '', r.dob ? '🎂 ' + esc(r.dob) : '', r.emergency_contact ? '🆘 ' + esc(r.emergency_contact) : '', r.upi_id ? '💳 ' + esc(r.upi_id) : '', r.dl_no ? '🪪 ' + esc(r.dl_no) : '', r.address ? '📍 ' + esc(r.address) : ''].filter(Boolean).join(' · ');
        return `<article class="card${r.pending_profile ? ' b-new' : ''}"><div class="person">${ava(r.name, r.photo_url)}<div><b>${esc(r.name)} ${r.verified ? '<span class="vbadge">✓ Verified</span>' : ''}</b><span>${esc(r.phone)} · ${esc(r.vehicle_no)}${r.bike_model ? ' · ' + esc(r.bike_model) : ''}</span></div>${chip(st[1], st[0])}</div>
          ${details ? `<p class="note" style="margin:4px 0 6px">${details}</p>` : ''}
          ${pendingReqBox(r)}
          <div class="meta"><span>মোট ${all.length}</span><span>শেষ ${d.length}</span><span>বাতিল ${cn.length}</span><b>${money(sum(d, 'fare'))}</b><span>বকেয়া কমিশন: ${money(dueC)}</span><span>${stars.length ? '★ ' + (sum(stars, 'rating') / stars.length).toFixed(1) : ''}</span></div>
          <div class="acts"><a href="${tel(r.phone)}">কল</a><button data-act="user-detail" data-id="rider:${id}">সব তথ্য</button><button class="yes" data-act="dl-user" data-id="rider:${id}">⬇ ডাউনলোড</button><button data-act="comm-ask" data-id="${id}">💰 কমিশন জমা</button><button data-act="rider-reset-ask" data-id="${id}">🔑 পাসওয়ার্ড</button><button data-act="verify-rider" data-id="${id}" data-n="${r.verified ? '0' : '1'}">${r.verified ? 'Unverify' : '✓ Verify'}</button>${!r.approved || r.blocked ? `<button class="yes" data-act="rider-set" data-id="${id}">${r.blocked ? 'আনব্লক' : 'অনুমোদন দিন'}</button>` : ''}${!r.blocked ? `<button class="red" data-act="block-ask" data-id="${id}">ব্লক</button>` : ''}</div></article>`;
      }).join('') : '<div class="empty"><p>কোনো রাইডার পাওয়া যায়নি।</p></div>'}`);
  }

  const KIND_L = { popup: 'পপআপ', banner: 'ব্যানার', video: 'ভিডিও', ticker: 'নোটিশ বার' };
  const TGT_L = { customer: 'কাস্টমার', rider: 'রাইডার', both: 'কাস্টমার ও রাইডার' };
  function adFormModal(c) {
    const x = c || { id: '', title: '', body: '', kind: 'popup', target: 'customer', media_url: '', cta_text: '', cta_url: '', active: true, starts_at: '', ends_at: '' };
    const dt = v => v ? new Date(new Date(v) - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
    modal(`<h3>${x.id ? 'অ্যাড এডিট করুন' : 'নতুন অ্যাড / পপআপ তৈরি করুন'}</h3><form data-form="campaign" data-id="${esc(x.id)}">
      <label>অ্যাডের ধরন<select id="ad-kind">${Object.entries(KIND_L).map(([k, l]) => `<option value="${k}" ${x.kind === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label>কোন অ্যাপে দেখাবে?<select id="ad-target">${Object.entries(TGT_L).map(([k, l]) => `<option value="${k}" ${x.target === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label>শিরোনাম (Title)<input id="ad-title" required minlength="2" maxlength="120" value="${esc(x.title)}" placeholder="যেমন: পুজো স্পেশাল অফার ₹১০ ছাড়!"></label>
      <label>বিস্তারিত মেসেজ (ঐচ্ছিক)<textarea id="ad-body" rows="3" maxlength="500" placeholder="অফার বা ঘোষণার বিস্তারিত লিখুন…">${esc(x.body || '')}</textarea></label>
      <label>ছবি বা ভিডিও লিংক (ঐচ্ছিক)<input id="ad-media" type="url" value="${esc(x.media_url || '')}" placeholder="Instagram, Facebook, YouTube, MP4 বা ছবির লিংক"></label>
      <div class="grid"><label>বাটনের লেখা (ঐচ্ছিক)<input id="ad-ctat" maxlength="40" value="${esc(x.cta_text || '')}" placeholder="যেমন: কল করুন"></label>
      <label>বাটনের লিংক (ঐচ্ছিক)<input id="ad-ctau" value="${esc(x.cta_url || '')}" placeholder="https:// বা tel:+91..."></label></div>
      <div class="grid"><label>শুরুর সময় (ঐচ্ছিক)<input id="ad-start" type="datetime-local" value="${dt(x.starts_at)}"></label>
      <label>শেষের সময় (ঐচ্ছিক)<input id="ad-end" type="datetime-local" value="${dt(x.ends_at)}"></label></div>
      <label class="check"><input type="checkbox" id="ad-active" ${x.active ? 'checked' : ''}> এখনই পাবলিশ করুন (অ্যাপে দেখাবে)</label>
      <button class="btn big">${x.id ? 'আপডেট ও পাবলিশ করুন' : 'পাবলিশ করুন'}</button></form>`);
  }
  function targetFormModal(t) {
    const x = t || { id: '', title: '', period: 'daily', target_rides: 10, bonus_amount: 100, active: true };
    modal(`<h3>${x.id ? 'টার্গেট এডিট করুন' : 'নতুন রাইডার টার্গেট তৈরি করুন'}</h3><form data-form="target" data-id="${esc(x.id)}">
      <label>টার্গেটের নাম<input id="tg-title" required minlength="2" maxlength="80" value="${esc(x.title)}" placeholder="যেমন: দৈনিক বোনাস বা সাপ্তাহিক চ্যালেঞ্জ"></label>
      <label>সময়কাল<select id="tg-period"><option value="daily" ${x.period === 'daily' ? 'selected' : ''}>দৈনিক (আজ)</option><option value="weekly" ${x.period === 'weekly' ? 'selected' : ''}>সাপ্তাহিক (৭ দিন)</option></select></label>
      <div class="grid"><label>কতটি রাইড?<input id="tg-rides" type="number" min="1" step="1" required value="${esc(x.target_rides)}"></label>
      <label>বোনাস (₹)<input id="tg-bonus" type="number" min="0" step="1" required value="${esc(x.bonus_amount)}"></label></div>
      <label class="check"><input type="checkbox" id="tg-active" ${x.active ? 'checked' : ''}> এখনই পাবলিশ করুন (রাইডার অ্যাপে দেখাবে)</label>
      <button class="btn big">${x.id ? 'আপডেট করুন' : 'পাবলিশ করুন'}</button></form>`);
  }
  function promoFormModal(pr) {
    const x = pr || { id: '', code: '', discount_type: 'flat', discount_val: 10, max_discount: 50, min_fare: 20, min_km: 0, allowed_phone: '', max_uses: 100, active: true, expires_at: '' };
    const dt = v => v ? new Date(new Date(v) - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
    modal(`<h3>${x.id ? 'প্রোমো কোড এডিট করুন' : 'নতুন প্রোমো কোড তৈরি করুন'}</h3><form data-form="promo" data-id="${esc(x.id)}">
      <label>প্রোমো কোড (ইংরেজি অক্ষর/সংখ্যা)<input id="pm-code" required minlength="3" maxlength="24" value="${esc(x.code)}" placeholder="যেমন: VIRA10 বা PUJA20" style="text-transform:uppercase"></label>
      <div class="grid"><label>ছাড়ের ধরন<select id="pm-type"><option value="flat" ${x.discount_type === 'flat' ? 'selected' : ''}>ফিক্সড ₹</option><option value="percent" ${x.discount_type === 'percent' ? 'selected' : ''}>শতাংশ (%)</option></select></label>
      <label>ছাড়ের মান (₹ বা %)<input id="pm-val" type="number" min="1" step="1" required value="${esc(x.discount_val)}"></label></div>
      <div class="grid"><label>সর্বোচ্চ ছাড় (₹)<input id="pm-maxd" type="number" min="1" step="1" required value="${esc(x.max_discount)}"></label>
      <label>সর্বনিম্ন ভাড়া (₹)<input id="pm-minf" type="number" min="0" step="1" required value="${esc(x.min_fare)}"></label></div>
      <div class="grid"><label>সর্বনিম্ন দূরত্ব (km)<input id="pm-mink" type="number" min="0" step="0.5" required value="${esc(x.min_km || 0)}"></label>
      <label>নির্দিষ্ট কাস্টমার (ঐচ্ছিক)<input id="pm-phone" inputmode="numeric" maxlength="10" value="${esc(x.allowed_phone || '')}" placeholder="সবার জন্য ফাঁকা রাখুন"></label></div>
      <div class="grid"><label>সর্বোচ্চ ব্যবহার (0 = আনলিমিটেড)<input id="pm-uses" type="number" min="0" step="1" required value="${esc(x.max_uses)}"></label>
      <label>মেয়াদ শেষ (ঐচ্ছিক)<input id="pm-exp" type="datetime-local" value="${dt(x.expires_at)}"></label></div>
      <label class="check"><input type="checkbox" id="pm-active" ${x.active ? 'checked' : ''}> এখনই চালু করুন</label>
      <button class="btn big">${x.id ? 'আপডেট করুন' : 'প্রোমো সেভ করুন'}</button></form>`);
  }
  function adminReport() {
    const adsMode = S.repTab === 'ads', tgMode = S.repTab === 'targets', pmMode = S.repTab === 'promos', rfMode = S.repTab === 'referrals', supMode = S.repTab === 'support';
    const C = S.admin.campaigns || [], TG = S.admin.targets || [], PM = S.admin.promos || [], RF = S.admin.referrals || [], TK = S.admin.tickets || [];
    const openTk = TK.filter(t => t.status !== 'resolved').length;
    const tabs = `<div class="filters" style="padding-top:12px"><button type="button" data-act="reptab" data-id="report" class="${!adsMode && !tgMode && !pmMode && !rfMode && !supMode ? 'on' : ''}">রিপোর্ট</button><button type="button" data-act="reptab" data-id="ads" class="${adsMode ? 'on' : ''}">📢 অ্যাড</button><button type="button" data-act="reptab" data-id="targets" class="${tgMode ? 'on' : ''}">🎯 টার্গেট</button><button type="button" data-act="reptab" data-id="promos" class="${pmMode ? 'on' : ''}">🎟️ প্রোমো</button><button type="button" data-act="reptab" data-id="referrals" class="${rfMode ? 'on' : ''}">🎁 রেফারেল (${RF.length})</button><button type="button" data-act="reptab" data-id="support" class="${supMode ? 'on' : ''}">🎧 সাপোর্ট${openTk ? ' (' + openTk + ')' : ''}</button></div>`;
    if (rfMode) {
      const pendRf = RF.filter(x => x.status === 'pending').length;
      const appRf = RF.filter(x => x.status === 'approved' || x.status === 'rewarded');
      const sortedRf = RF.slice().sort((a, b) => ((b.status === 'pending') - (a.status === 'pending')) || String(b.created_at || '').localeCompare(String(a.created_at || '')));
      return page('রেফারেল অনুমোদন ও হিস্ট্রি', `${tabs}
        ${stats([[RF.length, 'মোট রেফারেল'], [pendRf, 'অনুমোদন বাকি', pendRf], [money(sum(appRf, 'reward_amount')), 'মোট পুরস্কার']])}
        ${sortedRf.length ? sortedRf.map(x => {
          const isP = x.status === 'pending', isR = x.status === 'rejected', id = esc(x.id);
          const stChip = isP ? chip('new', 'অনুমোদন বাকি') : isR ? chip('cancelled', 'বাতিল') : chip('completed', '+' + money(x.reward_amount));
          return `<article class="card${isP ? ' b-new' : ''}"><div class="head"><span><b>🎁 ${esc(x.referrer_code)}</b><small>${when(x.created_at)}</small></span>${stChip}</div>
            <div class="kvlist">
              <div class="kv"><span>কে রেফার করেছে</span><b>${esc(x.referrer_name)} (${esc(x.referrer_phone)})</b></div>
              <div class="kv"><span>কাকে রেফার করেছে</span><b>${esc(x.referred_name)} (${esc(x.referred_phone)})</b></div>
              <div class="kv"><span>স্ট্যাটাস</span><b>${isP ? '⏳ আপনার অনুমোদনের অপেক্ষায়' : isR ? '✕ বাতিল করা হয়েছে' : '✓ অনুমোদিত ও ওয়ালেটে যুক্ত'}</b></div>
            </div>
            ${isP ? `<div class="promo-mini" style="margin-top:8px"><input id="rf-rew-${id}" type="number" min="0" max="500" value="${esc(x.reward_amount || S.admin.settings.ref_discount || 10)}" aria-label="পুরস্কার (₹)"><button class="btn" data-act="ref-approve" data-id="${id}">✓ অনুমোদন (₹)</button><button class="btn danger" data-act="ref-reject" data-id="${id}">✕ বাতিল</button></div>` : ''}
          </article>`;
        }).join('') : '<div class="empty"><p>এখনো কোনো রেফারেল অনুরোধ নেই।</p></div>'}`);
    }
    if (pmMode) {
      return page('প্রোমো কোড', `${tabs}
        <button class="btn big pad" data-act="pm-new">＋ নতুন প্রোমো কোড তৈরি করুন</button>
        ${PM.length ? PM.map(x => {
          const id = esc(x.id);
          const lbl = x.discount_type === 'percent' ? `${x.discount_val}% (সর্বোচ্চ ${money(x.max_discount)})` : money(x.discount_val) + ' ফ্ল্যাট';
          return `<article class="card ${x.active ? 'b-new' : ''}"><div class="head"><span><b>🎟️ ${esc(x.code)}</b><small>${lbl} · ন্যূনতম ভাড়া ${money(x.min_fare)}</small></span>${chip(x.active ? 'completed' : 'off', x.active ? 'চালু' : 'বন্ধ')}</div>
            <div class="meta"><span>ব্যবহৃত: ${x.used_count || 0}${x.max_uses ? '/' + x.max_uses : ''}</span>${x.expires_at ? `<span>মেয়াদ: ${when(x.expires_at)}</span>` : '<span>মেয়াদ: চলমান</span>'}</div>
            <div class="acts"><button class="${x.active ? '' : 'yes'}" data-act="pm-toggle" data-id="${id}" data-n="${x.active ? '0' : '1'}">${x.active ? 'বন্ধ করুন' : 'চালু করুন'}</button><button data-act="pm-edit" data-id="${id}">এডিট</button><button class="red" data-act="pm-del-ask" data-id="${id}">মুছুন</button></div></article>`;
        }).join('') : '<div class="empty"><p>কোনো প্রোমো কোড নেই। নতুন কোড তৈরি করুন।</p></div>'}`);
    }
    if (supMode) {
      const TK_ST = { open: ['খোলা', 'new'], in_progress: ['দেখা হচ্ছে', 'forwarded'], resolved: ['সমাধান হয়েছে', 'completed'] };
      return page('সাপোর্ট ইনবক্স', `${tabs}
        ${stats([[TK.length, 'মোট টিকিট'], [openTk, 'সমাধান বাকি', openTk], [TK.length - openTk, 'সমাধান হয়েছে']])}
        ${TK.length ? TK.map(t => {
          const st = TK_ST[t.status] || TK_ST.open, id = esc(t.id);
          return `<article class="card ${t.status === 'open' ? 'b-new' : ''}"><div class="head"><span><b>${esc(t.ticket_no)} · ${t.role === 'rider' ? '🏍️ রাইডার' : '👤 কাস্টমার'}</b><small>${when(t.created_at)}${t.booking_code ? ' · ' + esc(t.booking_code) : ''}</small></span>${chip(st[1], st[0])}</div>
            ${person(t.user_name, t.user_phone, `নমস্কার, VIRA Ride সাপোর্ট টিম থেকে বলছি (${t.ticket_no})।`)}
            <p class="note"><b>বিষয়:</b> ${esc(t.category)}</p><p class="note">${esc(t.message)}</p>
            ${t.admin_reply ? `<div class="warn"><b>আপনার উত্তর:</b> ${esc(t.admin_reply)}</div>` : ''}
            <div class="acts"><button class="yes" data-act="tk-reply" data-id="${id}">💬 উত্তর দিন / সমাধান করুন</button></div></article>`;
        }).join('') : '<div class="empty"><p>কোনো সাপোর্ট অভিযোগ নেই।</p></div>'}`);
    }
    if (tgMode) {
      return page('রাইডার টার্গেট', `${tabs}
        <button class="btn big pad" data-act="tg-new">＋ নতুন রাইডার টার্গেট তৈরি করুন</button>
        ${TG.length ? TG.map(x => {
          const id = esc(x.id);
          return `<article class="card ${x.active ? 'b-new' : ''}"><div class="head"><span><b>🎯 ${esc(x.title)}</b><small>${x.period === 'weekly' ? 'সাপ্তাহিক (৭ দিন)' : 'দৈনিক (আজ)'}</small></span>${chip(x.active ? 'completed' : 'off', x.active ? 'পাবলিশড' : 'বন্ধ')}</div>
            <div class="meta"><span>${x.target_rides} রাইড</span><b>${money(x.bonus_amount)} বোনাস</b></div>
            <div class="acts"><button class="${x.active ? '' : 'yes'}" data-act="tg-toggle" data-id="${id}" data-n="${x.active ? '0' : '1'}">${x.active ? 'বন্ধ করুন' : 'পাবলিশ করুন'}</button><button data-act="tg-edit" data-id="${id}">এডিট</button><button class="red" data-act="tg-del-ask" data-id="${id}">মুছুন</button></div></article>`;
        }).join('') : '<div class="empty"><p>কোনো রাইডার টার্গেট নেই। নতুন টার্গেট তৈরি করুন।</p></div>'}`);
    }
    if (adsMode) {
      const liveCount = C.filter(c => c.active).length;
      return page('অ্যাড ও প্রোমো', `${tabs}
        ${stats([[C.length, 'মোট অ্যাড'], [liveCount, 'চালু আছে', liveCount], [sum(C, 'views') + ' / ' + sum(C, 'clicks'), 'ভিউ / ক্লিক']])}
        <button class="btn big pad" data-act="ad-new">＋ নতুন অ্যাড / পপআপ / ভিডিও তৈরি করুন</button>
        ${C.length ? C.map(c => {
          const id = esc(c.id), ctr = c.views ? Math.round((c.clicks || 0) * 100 / c.views) + '%' : '0%';
          return `<article class="card ${c.active ? 'b-new' : ''}"><div class="head"><span><b>${esc(c.title)}</b><small>${KIND_L[c.kind] || c.kind} · ${TGT_L[c.target] || c.target}</small></span>${chip(c.active ? 'completed' : 'off', c.active ? 'পাবলিশড' : 'বন্ধ')}</div>
            ${c.body ? `<p class="note">${esc(c.body)}</p>` : ''}
            ${c.media_url ? `<p class="note">🎬 মিডিয়া লিংক যুক্ত আছে</p>` : ''}
            ${c.starts_at || c.ends_at ? `<p class="note">🕒 ${c.starts_at ? when(c.starts_at) : 'এখন'} → ${c.ends_at ? when(c.ends_at) : 'চলমান'}</p>` : ''}
            <div class="meta"><span>👁️ ${c.views || 0} ভিউ</span><span>👆 ${c.clicks || 0} ক্লিক</span><span>CTR ${ctr}</span></div>
            <div class="acts"><button data-act="ad-prev" data-id="${id}">প্রিভিউ</button><button class="${c.active ? '' : 'yes'}" data-act="ad-toggle" data-id="${id}" data-n="${c.active ? '0' : '1'}">${c.active ? 'বন্ধ করুন' : 'পাবলিশ করুন'}</button><button data-act="ad-edit" data-id="${id}">এডিট</button><button class="red" data-act="ad-del-ask" data-id="${id}">মুছুন</button></div></article>`;
        }).join('') : '<div class="empty"><p>এখনো কোনো অ্যাড বা পপআপ তৈরি হয়নি।</p></div>'}`);
    }
    const done = S.admin.bookings.filter(b => b.status === 'completed');
    const days = [...Array(7)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); const x = done.filter(b => new Date(b.completed_at).toDateString() === d.toDateString()); return { l: d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' }), n: x.length, f: sum(x, 'fare'), c: sum(x, 'commission') }; });
    const max = Math.max(1, ...days.map(d => d.f));
    return page('রিপোর্ট', `${tabs}<h2>গত ৭ দিন</h2>${stats([[sum(days, 'n'), 'রাইড'], [money(sum(days, 'f')), 'মোট ভাড়া'], [money(sum(days, 'c')), 'কমিশন']])}
      <div class="card chart">${days.map(d => `<div><span>${d.l}</span><i><u style="width:${d.f / max * 100}%"></u></i><b>${money(d.f)} · ${d.n}</b></div>`).join('')}</div>
      <button class="btn big pad" data-act="export">৩১ দিনের হিসাব কপি করুন (Excel/Sheets)</button>`);
  }

  function adminSetup() {
    const s = S.admin.settings, places = s.places || [];
    const n = (id, l, v, step) => `<label>${l}<input id="${id}" data-keep type="number" step="${step || 1}" min="0" value="${esc(v)}" required></label>`;
    return page('সেটিং', `<h2>ভাষা (Language)</h2><div class="card"><p class="hint" style="margin:0 0 8px">অ্যাপের ভাষা বেছে নিন</p>${V.langPicker ? V.langPicker() : ''}</div><h2>ভাড়া ও সার্ভিস এলাকা</h2><form class="card" data-form="settings">
      <div class="grid">${n('c-bf', 'সর্বনিম্ন ভাড়া ₹', s.base_fare)}${n('c-bk', 'সর্বনিম্ন km', s.base_km, 'any')}${n('c-pk', 'প্রতি km ₹', s.per_km, 'any')}${n('c-mk', 'সর্বোচ্চ ট্রিপ km', s.max_km, 'any')}${n('c-cm', 'কমিশন %', s.commission_pct, 'any')}${n('c-rad', 'সার্ভিস এলাকা km', s.radius_km, 'any')}</div>
      <label>VIRA ফোন<input id="c-ph" data-keep inputmode="numeric" maxlength="10" value="${esc(s.phone)}" required></label>
      <label class="check"><input type="checkbox" id="c-auto" data-keep ${s.auto_forward ? 'checked' : ''}> অটো-ফরওয়ার্ড: নতুন বুকিং সাথে সাথে সব রাইডারের কাছে যাবে</label>
      <button class="btn big">সেভ করুন</button></form>
      <h2>🎁 রেফারেল ও ডিসকাউন্ট শর্তাবলি</h2><form class="card" data-form="refset">
        <label class="check"><input type="checkbox" id="rf-on" data-keep ${s.ref_enabled !== false ? 'checked' : ''}> কাস্টমার অ্যাপে রেফারেল প্রোগ্রাম চালু রাখুন</label>
        <label>ডিফল্ট রেফার পুরস্কার (₹)<input id="rf-amt" data-keep type="number" min="0" max="500" step="1" value="${esc(s.ref_discount ?? 10)}" required></label>
        <div class="grid">
          <label>ডিসকাউন্টের ন্যূনতম ভাড়া (₹)<input id="rf-minf" data-keep type="number" min="0" max="5000" step="1" value="${esc(s.ref_min_fare ?? 30)}" required></label>
          <label>ডিসকাউন্টের ন্যূনতম দূরত্ব (km)<input id="rf-mink" data-keep type="number" min="0" max="100" step="0.5" value="${esc(s.ref_min_km ?? 2)}" required></label>
        </div>
        <button class="btn big">রেফার সেটিং সেভ করুন</button></form>
      <h2>🌙 নাইট চার্জ, ওয়েটিং ও স্মার্ট ডিসপ্যাচ</h2><form class="card" data-form="pricingrules">
        <label class="check"><input type="checkbox" id="pr-non" data-keep ${s.night_enabled ? 'checked' : ''}> নাইট চার্জ চালু করুন (IST সময় অনুযায়ী)</label>
        <div class="grid">
          <label>নাইট শুরু (ঘণ্টা, 0–23)<input id="pr-nst" data-keep type="number" min="0" max="23" value="${esc(s.night_start ?? 22)}" required></label>
          <label>নাইট শেষ (ঘণ্টা, 0–23)<input id="pr-nen" data-keep type="number" min="0" max="23" value="${esc(s.night_end ?? 5)}" required></label>
        </div>
        <div class="grid">
          <label>নাইট চার্জ ধরন<select id="pr-nt"><option value="percent" ${(s.night_type || 'percent') === 'percent' ? 'selected' : ''}>শতাংশ (%)</option><option value="flat" ${s.night_type === 'flat' ? 'selected' : ''}>ফিক্সড (₹)</option></select></label>
          <label>নাইট চার্জ মান (% বা ₹)<input id="pr-nv" data-keep type="number" min="0" max="500" value="${esc(s.night_val ?? 20)}" required></label>
        </div>
        <div class="grid">
          <label>ফ্রি ওয়েটিং (মিনিট)<input id="pr-fw" data-keep type="number" min="0" max="60" value="${esc(s.free_wait_mins ?? 5)}" required></label>
          <label>অতিরিক্ত ওয়েটিং (₹/মিনিট)<input id="pr-wpm" data-keep type="number" min="0" max="100" value="${esc(s.wait_per_min ?? 2)}" required></label>
        </div>
        <label>স্মার্ট ডিসপ্যাচ রেডিয়াস (km — কাছের রাইডারকে প্রথম ২০ সেকেন্ড অগ্রাধিকার)<input id="pr-dkm" data-keep type="number" step="0.5" min="0.5" max="50" value="${esc(s.dispatch_radius_km ?? 5)}" required></label>
        <label>ডেলিভারি প্রুফ (PoD) ছবির মেয়াদ (দিন — এরপর অটো ডিলিট হবে)<input id="pr-pod" data-keep type="number" min="1" max="90" step="1" value="${esc(s.pod_expiry_days ?? 7)}" required></label>
        <button class="btn big">নাইট ও ডিসপ্যাচ সেটিং সেভ করুন</button></form>
      <h2>জনপ্রিয় জায়গা (ম্যাপ পিন · ${places.length})</h2><div class="card">
        ${places.length ? `<input id="place-q" data-keep type="search" value="${esc(S.placeQ || '')}" placeholder="🔍 জায়গার নাম দিয়ে খুঁজুন…" aria-label="জায়গার নাম দিয়ে খুঁজুন" style="margin:0 0 8px">` : ''}
        ${(() => {
          const pq = (S.placeQ || '').trim().toLowerCase();
          const terms = pq ? pq.split(/\s+/).filter(Boolean) : [];
          const indexed = places.map((p, idx) => ({ p, idx })).filter(x => {
            if (!terms.length) return true;
            const nm = String(x.p.n || '').toLowerCase();
            return terms.every(t => nm.includes(t));
          });
          const perPage = 5, totalPages = Math.max(1, Math.ceil(indexed.length / perPage));
          const pg = Math.max(0, Math.min(S.placePage || 0, totalPages - 1));
          const slice = indexed.slice(pg * perPage, pg * perPage + perPage);
          const rowsHtml = slice.length
            ? slice.map(({ p, idx }) => `<div class="placeline">${icon('pin')}<b>${esc(p.n)}</b><a ${ext} href="${mapPoint(p.lat, p.lng)}">দেখুন</a><button class="editbtn" data-act="place-edit" data-id="${idx}">এডিট</button><button data-act="place-ask" data-id="${idx}">মুছুন</button></div>`).join('')
            : `<p class="hint center">${pq ? 'এই নামে কোনো জায়গা পাওয়া যায়নি।' : 'কোনো জায়গা নেই।'}</p>`;
          const pagerHtml = indexed.length > perPage
            ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:10px 0 4px;padding-top:8px;border-top:1px solid var(--line)">
                <button type="button" class="pill" data-act="place-page" data-id="${pg - 1}" ${pg <= 0 ? 'disabled' : ''}>◀ আগের</button>
                <small style="color:var(--mut);font-weight:700">${pg + 1} / ${totalPages} (${indexed.length})</small>
                <button type="button" class="pill" data-act="place-page" data-id="${pg + 1}" ${pg >= totalPages - 1 ? 'disabled' : ''}>পরের ▶</button>
              </div>`
            : '';
          return rowsHtml + pagerHtml;
        })()}
        <button class="btn big" data-act="place-add">＋ ম্যাপে পিন বসিয়ে জায়গা যোগ করুন</button>
        <button class="btn dark big" data-act="place-bulk">📥 ফাইল আপলোড (Excel / CSV / PDF)</button></div>
      <p class="note pad">${V.geo.trial ? '⚠️ ম্যাপ এখন পরীক্ষামূলক ফ্রি সার্ভারে চলছে। ব্যবসা শুরুর আগে config.js-এ Geoapify key বসান।' : '✓ ম্যাপ Geoapify key দিয়ে চলছে।'}</p>
      <div class="row pad">${alertBtn()}<button class="btn ghost" data-act="logout">লগআউট</button></div>
      ${DEMO ? '<button class="btn ghost pad" data-act="reset">ডেমো ডেটা মুছে নতুন করুন</button>' : ''}`);
  }

  V.views.admin = () => {
    if (V.endPhone) V.endPhone();
    if (!S.authed.admin) return gate('অ্যাডমিন লগইন', DEMO ? '<div class="card"><p>ডেমোতে পাসওয়ার্ড লাগবে না।</p><button class="btn big" data-act="demo-admin">অ্যাডমিন প্যানেল খুলুন</button></div>' : emailForm('admin', 'লগইন'));
    if (!S.admin) return loading('অ্যাডমিন');
    return ({ bookings: adminBookings, map: adminMap, riders: adminRiders, report: adminReport, setup: adminSetup }[S.adminTab])();
  };
  V.polls.admin = { ms: 4000, run: async () => {
    S.authed.admin = await api.hasSession('admin');
    if (!S.authed.admin) { S.admin = null; return; }
    if (!DEMO && !S.admin && await api.rpc('admin', 'app_role') !== 'admin') throw new Error('not_admin');
    const ver = await api.rpc('admin', 'admin_version');
    if (!S.admin || ver !== S.adminVer) { S.admin = await api.rpc('admin', 'admin_data'); S.adminVer = ver; S.settings = S.admin.settings; }
    if (S.adminTab === 'map' && Date.now() - S.locAt > 8000) { S.locations = await api.rpc('admin', 'admin_locations') || []; S.locAt = Date.now(); }
    watch(S.admin.bookings.filter(b => b.status === 'new').map(b => b.id), 'নতুন বুকিং এসেছে!');
  } };

  function loadExtScript(url, check) {
    if (check()) return Promise.resolve();
    return new Promise((ok, no) => {
      const s = document.createElement('script'); s.src = url;
      s.onload = () => check() ? ok() : no(new Error('লাইব্রেরি লোড হয়নি'));
      s.onerror = () => no(new Error('ইন্টারনেট সংযোগ পরীক্ষা করুন'));
      document.head.appendChild(s);
    });
  }
  function parsePlacesRows(rows) {
    const out = [], seen = new Set();
    const pushIfValid = (name, lat, lng) => {
      const n = String(name || '').replace(/^["']|["']$/g, '').trim().slice(0, 60);
      const la = Number(lat), ln = Number(lng);
      if (!n || !Number.isFinite(la) || !Number.isFinite(ln)) return;
      if (Math.abs(la) > 90 || Math.abs(ln) > 180 || (la === 0 && ln === 0)) return;
      const key = n.toLowerCase() + '|' + la.toFixed(5) + '|' + ln.toFixed(5);
      if (seen.has(key)) return;
      seen.add(key); out.push({ n, lat: Number(la.toFixed(6)), lng: Number(ln.toFixed(6)) });
    };
    rows.forEach(r => {
      if (!Array.isArray(r) || !r.length) return;
      const cells = r.map(x => String(x ?? '').trim()).filter(x => x !== '');
      if (cells.length < 2) return;
      // Skip header rows
      if (/^(name|place|location|area|নাম|জায়গা)$/i.test(cells[0]) && /(lat|lng|lon|coord)/i.test(cells.join(' '))) return;
      if (cells.length >= 3 && !Number.isNaN(Number(cells[1])) && !Number.isNaN(Number(cells[2]))) {
        return pushIfValid(cells[0], cells[1], cells[2]);
      }
      // Handle Name + "lat, lng" in 2nd cell or any line containing two decimal coords
      const line = cells.join(' ');
      const m = line.match(/(-?\d{1,2}\.\d{3,})[\s,;:/]+(-?\d{1,3}\.\d{3,})/);
      if (m) {
        const namePart = line.slice(0, m.index).replace(/[,;:|\-]+$/, '').trim() || line.slice(m.index + m[0].length).replace(/^[,;:|\-]+/, '').trim();
        if (namePart) pushIfValid(namePart, m[1], m[2]);
      }
    });
    return out;
  }
  function parseCsvText(txt) {
    return String(txt || '').split(/\r?\n/).map(line => {
      const cells = []; let cur = '', q = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
        else if ((ch === ',' || ch === '\t') && !q) { cells.push(cur); cur = ''; }
        else cur += ch;
      }
      cells.push(cur); return cells;
    });
  }
  async function parsePlacesFile(file) {
    const nm = (file.name || '').toLowerCase();
    if (/\.(xlsx|xls)$/i.test(nm)) {
      await loadExtScript('https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js', () => !!window.XLSX);
      const buf = await file.arrayBuffer();
      const wb = window.XLSX.read(buf, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = window.XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
      return parsePlacesRows(rows);
    }
    if (/\.pdf$/i.test(nm)) {
      await loadExtScript('https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js', () => !!window.pdfjsLib);
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
      const buf = await file.arrayBuffer();
      const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
      const lines = [];
      for (let p = 1; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p);
        const tc = await page.getTextContent();
        const byY = {};
        tc.items.forEach(it => {
          const y = Math.round((it.transform && it.transform[5]) || 0);
          (byY[y] = byY[y] || []).push(it.str);
        });
        Object.keys(byY).sort((a, b) => Number(b) - Number(a)).forEach(y => lines.push([byY[y].join(' ')]));
      }
      return parsePlacesRows(lines);
    }
    const text = await file.text();
    return parsePlacesRows(parseCsvText(text));
  }
  function openBulkPlacesModal() {
    const items = S.bulkPlaces || [];
    const prev = items.length
      ? `<div class="warn" style="margin:8px 0">✅ <b>${items.length}টি বৈধ জায়গা পাওয়া গেছে</b></div>
         <div style="max-height:190px;overflow-y:auto;border:1.5px solid var(--line);border-radius:12px;padding:6px 10px;margin:8px 0;font-size:12px">
           ${items.slice(0, 60).map((x, i) => `<div class="placeline" style="padding:5px 0"><span>${i + 1}. <b>${esc(x.n)}</b></span><small style="color:var(--mut)">${x.lat.toFixed(5)}, ${x.lng.toFixed(5)}</small></div>`).join('')}
           ${items.length > 60 ? `<p class="hint center">… এবং আরও ${items.length - 60}টি জায়গা</p>` : ''}
         </div>
         <div class="row"><button class="btn grow" data-act="bulk-save" data-id="merge">আগেরগুলোর সাথে যোগ করুন</button><button class="btn danger" data-act="bulk-save" data-id="replace">সব রিপ্লেস</button></div>`
      : '';
    modal(`<h3>📥 বাল্ক ম্যাপ পিন আপলোড</h3>
      <p class="hint" style="margin-top:0">Excel (.xlsx/.xls), CSV বা PDF ফাইল আপলোড করুন। প্রতিটি লাইনে <b>নাম, Latitude, Longitude</b> থাকলেই অটোমেটিক সেভ হয়ে যাবে।</p>
      <button type="button" class="btn ghost big" data-act="bulk-sample" style="margin-bottom:8px">📄 স্যাম্পল ফাইল ডাউনলোড (CSV / Excel)</button>
      <label class="photo-pick" style="display:flex;justify-content:center;padding:12px;border-radius:14px;width:100%">📂 Excel / CSV / PDF ফাইল বেছে নিন<input id="bulk-places-file" type="file" accept=".csv,.xlsx,.xls,.pdf,.txt" hidden></label>
      ${prev}
      <button type="button" class="btn ghost big" data-act="close">বন্ধ করুন</button>`);
  }

  V.savePlace = async p => {
    const name = ($('#pinlabel').value.trim() || p.name).slice(0, 60);
    const cur = ((S.admin && S.admin.settings.places) || S.settings.places || []).slice();
    const editIdx = S.trip && S.trip.pin && S.trip.pin.editIdx != null ? Number(S.trip.pin.editIdx) : null;
    if (editIdx != null && editIdx >= 0 && editIdx < cur.length) cur[editIdx] = { n: name, lat: p.lat, lng: p.lng };
    else cur.push({ n: name, lat: p.lat, lng: p.lng });
    await api.rpc('admin', 'admin_save_places', { p_places: cur });
    S.settings = Object.assign({}, S.settings, { places: cur }); if (S.admin) S.admin.settings = S.settings;
    S.adminVer = null; S.trip.pin = null; toast(editIdx != null ? 'জায়গা আপডেট হলো' : 'জায়গা যোগ হলো'); window.history.back();
  };

  /* ================= রাইডার ================= */
  let gpsId = null, fix = null, gpsBad = false, sent = { at: 0 };
  function gpsStop() { if (gpsId !== null) navigator.geolocation.clearWatch(gpsId); gpsId = null; }
  function ping() {
    if (!fix || gpsId === null) return;
    const age = Date.now() - sent.at;
    if (age < 8000 || (age < 45000 && V.straightKm(sent, fix) < .025)) return;
    sent = { lat: fix.lat, lng: fix.lng, at: Date.now() };
    api.rpc('rider', 'rider_ping', { p_lat: fix.lat, p_lng: fix.lng }).catch(() => { sent.at = 0; });
  }
  function gpsSync(on) {
    if (!on) { gpsStop(); sent = { at: 0 }; gpsBad = false; return; }
    if (!navigator.geolocation) { gpsBad = true; return; }
    if (gpsId === null) gpsId = navigator.geolocation.watchPosition(
      p => { gpsBad = false; fix = { lat: p.coords.latitude, lng: p.coords.longitude }; ping(); if (route() === 'rider') render(); },
      err => { if (err.code === 1 || !fix) { gpsBad = true; fix = null; } if (err.code === 1) gpsStop(); if (route() === 'rider') render(); },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 });
    ping();
  }

  const paths = {};
  function pathFor(b) {
    if (!has(b, 'pickup') || !has(b, 'drop')) return null;
    if (paths[b.id] === undefined) {
      paths[b.id] = null;
      V.geo.route(point(b, 'pickup'), point(b, 'drop')).then(r => { paths[b.id] = r.path; if (route() === 'rider') render(); }).catch(() => { paths[b.id] = []; });
    }
    return paths[b.id];
  }

  const offerSeenAt = {}, pausedOffers = {};
  function offerStartMs(b) {
    if (b.forwarded_at) return new Date(b.forwarded_at).getTime();
    if (!offerSeenAt[b.id]) offerSeenAt[b.id] = Date.now();
    return offerSeenAt[b.id];
  }
  function offerCard(b, selected, noPreview) {
    const id = esc(b.id);
    const startMs = offerStartMs(b);
    const elapsed = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
    const paused = !!pausedOffers[b.id];
    const rem30 = Math.max(0, 30 - elapsed);
    const rem60 = Math.max(0, 60 - elapsed);
    const urgent = !paused && elapsed >= 30;
    const estMins = Number(b.minutes) || Math.max(1, Math.round((Number(b.km) || 1) * 3));
    const timerBar = paused
      ? `<div class="tbar wait" data-otimer="${id}" data-ostart="${startMs}" data-opaused="1"><span>⏳ কনফার্মেশনের অপেক্ষায় (Waiting for Confirmation)</span><b>পজ</b></div>`
      : urgent
        ? `<div class="tbar red" data-otimer="${id}" data-ostart="${startMs}" data-opaused="0"><span>${rem60 > 0 ? '🔴 ৩০ সেকেন্ড পার! দ্রুত সিদ্ধান্ত নিন' : '⏱️ সময় শেষ'}</span><b>${rem60}s</b></div>`
        : `<div class="tbar" data-otimer="${id}" data-ostart="${startMs}" data-opaused="0"><span>⏱️ কনফার্ম করার সময় বাকি</span><b>${rem30}s</b></div>`;
    return `<article class="card offer ${selected ? 'sel' : ''}${urgent ? ' urgent-blink' : ''}" data-ocard="${id}" data-ostart="${startMs}" data-opaused="${paused ? 1 : 0}"><div class="head"><strong>${money(b.fare)}</strong>${chip('new', b.service_type === 'parcel' ? '📦 পার্সেল' : b.direct ? 'শুধু আপনার জন্য' : 'নতুন রাইড')}</div>
      ${parcelInfo(b)}
      ${timerBar}
      <div class="metrics"><span><b>${esc(b.km)} km</b>দূরত্ব</span><span><b>~${estMins} মিনিট</b>আনুমানিক সময়</span><span><b>${fix && has(b, 'pickup') ? kmText(V.straightKm(fix, point(b, 'pickup'))) : (b.pay_pref === 'upi' ? 'UPI' : 'ক্যাশ')}</b>${fix && has(b, 'pickup') ? 'পিকআপ (সোজা)' : 'পেমেন্ট'}</span></div>
      <div class="trip"><p class="from"><span class="trip-lbl">পিকআপ</span>${esc(b.pickup)}</p><p class="to"><span class="trip-lbl">গন্তব্য</span>${esc(b.drop_loc)}</p></div>
      ${has(b, 'pickup') && has(b, 'drop') ? `<div class="links"><a ${ext} href="${mapPoint(b.pickup_lat, b.pickup_lng)}">${icon('pin')} পিকআপ ম্যাপ</a><a ${ext} href="https://www.google.com/maps/dir/?api=1&origin=${Number(b.pickup_lat)},${Number(b.pickup_lng)}&destination=${Number(b.drop_lat)},${Number(b.drop_lng)}">${icon('map')} পুরো রাস্তা</a></div>` : ''}
      ${b.scheduled_at ? `<p class="note warn">${icon('clock')} ${when(b.scheduled_at)}</p>` : ''}${b.note ? `<p class="note">নোট: ${esc(b.note)}</p>` : ''}
      ${b.fare_req_amount ? `<p class="note warn">💰 ভাড়া বাড়ানোর অনুরোধ পাঠানো হয়েছে: <b>${money(b.fare_req_amount)}</b></p>` : ''}
      <div class="offer-tools"><button type="button" class="callbtn" data-act="call-offer" data-id="${id}">📞 কাস্টমারকে কল</button><button type="button" class="farebtn" data-act="req-fare" data-id="${id}">💰 ভাড়া বাড়ান</button></div>
      <div class="row"><button class="btn ghost" data-act="skip" data-id="${id}">নেব না</button>${selected || noPreview ? '' : `<button class="btn ghost" data-act="preview" data-id="${id}">ম্যাপ</button>`}<button class="btn grow" data-act="accept" data-id="${id}">Accept করুন</button></div></article>`;
  }
  const fmtWait = (at, freeM) => {
    const sec = Math.max(0, Math.floor((Date.now() - new Date(at)) / 1000)), m = Math.floor(sec / 60), s = sec % 60;
    const t = String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    const extra = m >= freeM ? m - freeM + 1 : 0;
    return [t, extra > 0 ? `+${extra} মিনিট অতিরিক্ত ওয়েটিং` : `${freeM} মিনিট ফ্রি ওয়েটিং`, extra > 0];
  };
  function activeCard(b) {
    const id = esc(b.id), on = b.status === 'started', k = on ? 'drop' : 'pickup';
    const me = S.rider && S.rider.me, freeW = (S.rider && S.rider.target && S.rider.target.free_wait) || 5;
    const qrChips = !on ? `<div class="qmsgs">${['আমি ২ মিনিটে আসছি।', 'আমি পিকআপ পয়েন্টে দাঁড়িয়ে আছি।', 'দয়া করে কল রিসিভ করুন।'].map(m =>
      `<a ${ext} href="${wa(b.phone, `VIRA Ride (${b.code}): ${m}`)}">${m.replace('।', '')}</a>`).join('')}</div>` : '';
    const waitBox = !on && b.arrived_at ? (() => { const [t, note, over] = fmtWait(b.arrived_at, freeW); return `<div class="waitbox ${over ? 'over' : ''}" data-wait="${esc(b.arrived_at)}" data-free="${freeW}">⏱️ অপেক্ষা: <b>${t}</b> <small>${note}</small></div>`; })() : '';
    const qrBtn = on && me && me.upi_id ? `<button class="btn ghost big" data-act="show-qr" data-id="${id}">📲 কাস্টমারকে UPI QR দেখান (${money(b.fare)})</button>` : '';
    return `<article class="card active"><div class="head"><b>${esc(b.code)}</b>${chip(b.status, on ? 'রাইড চলছে' : b.arrived_at ? 'কাস্টমারের OTP নিন' : 'পিকআপে যান')}</div>
      ${person(b.customer_name, b.phone, `নমস্কার, আমি VIRA Ride-এর রাইডার। বুকিং ${b.code}`)}
      ${parcelInfo(b)}
      ${qrChips}${waitBox}
      ${trip(b)}${b.note ? `<p class="note">নোট: ${esc(b.note)}</p>` : ''}${b.scheduled_at ? `<p class="note warn">${icon('clock')} ${when(b.scheduled_at)}</p>` : ''}${meta(b)}${b.wait_charge > 0 ? `<p class="note warn">⏱️ অতিরিক্ত ওয়েটিং চার্জ (+${money(b.wait_charge)}) ভাড়ায় যোগ হয়েছে</p>` : ''}
      <a class="btn dark" ${ext} href="${directions(b, k)}">${icon('go')} ${on ? 'গন্তব্যে' : 'পিকআপে'} ন্যাভিগেশন</a>
      ${on ? `<p class="center bigfare">কাস্টমার থেকে নিন <b>${money(b.fare)}</b></p>${qrBtn}${b.service_type === 'parcel' ? `<div class="reqbox" style="margin:8px 0"><h4>📦 পার্সেল ডেলিভারি ভেরিফিকেশন</h4>
          <label>রিসিভারের ৪ সংখ্যার সিক্রেট Delivery OTP<input id="dotp-${id}" data-keep inputmode="numeric" maxlength="4" pattern="[0-9]{4}" placeholder="রিসিভারের OTP লিখুন"></label>
          <div class="center">${S.podDraft && S.podDraft[b.id] ? `<img class="pod-thumb" src="${esc(S.podDraft[b.id])}" alt="PoD">` : ''}
            <label class="photo-pick">📸 ${S.podDraft && S.podDraft[b.id] ? 'ছবি বদলান' : 'ডেলিভারি প্রুফ ছবি তুলুন (বাধ্যতামূলক)'}<input type="file" accept="image/*" capture="environment" data-pod="${id}" hidden></label>
          </div>
          <div class="row"><button class="btn grow" data-act="finish-parcel" data-id="${id}" data-n="cash">ক্যাশ · ডেলিভারি শেষ</button><button class="btn grow" data-act="finish-parcel" data-id="${id}" data-n="upi">UPI · ডেলিভারি শেষ</button></div></div>` : `<div class="row"><button class="btn grow" data-act="finish" data-id="${id}" data-n="cash">ক্যাশ পেয়েছি</button><button class="btn grow" data-act="finish" data-id="${id}" data-n="upi">UPI পেয়েছি</button></div>`}`
        : `${b.arrived_at ? '' : `<button class="btn big" data-act="arrived" data-id="${id}">পিকআপে পৌঁছে গেছি</button>`}<form class="otpform" data-form="start" data-id="${id}"><input id="otp-${id}" data-keep inputmode="numeric" maxlength="4" pattern="[0-9]{4}" required placeholder="OTP" aria-label="কাস্টমারের OTP"><button class="btn">রাইড শুরু</button></form>
        <button class="link red" data-act="release-ask" data-id="${id}">এই রাইড ছেড়ে দিন</button>`}
      <button class="btn danger big" data-act="sos">${icon('alert')} SOS</button></article>`;
  }
  setInterval(async () => {
    document.querySelectorAll('[data-wait]').forEach(el => {
      const [t, note, over] = fmtWait(el.dataset.wait, Number(el.dataset.free) || 5);
      el.classList.toggle('over', over);
      const b = el.querySelector('b'), s = el.querySelector('small');
      if (b) b.textContent = t; if (s) s.textContent = V.tr ? V.tr(note) : note;
    });
    // Admin 10s auto-broadcast -> 70s (1m10s) escalation back to Admin for final 50s decision
    if (V.APP === 'admin' && S.admin && S.admin.bookings) {
      let needReRender = false;
      document.querySelectorAll('[data-admtimer]').forEach(el => {
        const age = Math.max(0, Math.floor((Date.now() - new Date(el.dataset.admtimer)) / 1000));
        const rem10 = Math.max(0, 10 - age), rem70 = Math.max(0, 70 - age), rem50 = Math.max(0, 120 - age);
        const card = el.closest('[data-acard]');
        const sp = el.querySelector('span'), b = el.querySelector('b');
        if (age >= 70) {
          el.classList.add('red');
          if (card) card.classList.add('urgent-blink');
          if (sp) sp.textContent = V.tr ? V.tr('🚨 কেউ অ্যাক্সেপ্ট করেনি! ব্যাকএন্ড সিদ্ধান্ত নিন') : '🚨 কেউ অ্যাক্সেপ্ট করেনি! ব্যাকএন্ড সিদ্ধান্ত নিন';
          if (b) b.textContent = rem50 + 's';
        } else if (age >= 10) {
          el.classList.add('red');
          if (card) card.classList.add('urgent-blink');
          if (sp) sp.textContent = V.tr ? V.tr('🔴 রাইডারদের কাছে আছে (১০ সেকেন্ড পার)') : '🔴 রাইডারদের কাছে আছে (১০ সেকেন্ড পার)';
          if (b) b.textContent = rem70 + 's';
        } else {
          if (b) b.textContent = rem10 + 's';
        }
      });
      for (const b of S.admin.bookings) {
        if (!['new', 'forwarded'].includes(b.status) || b.scheduled_at) continue;
        const age = Math.floor((Date.now() - new Date(b.created_at)) / 1000);
        if (b.status === 'new' && age >= 10 && !autoFwdDone.has(b.id)) {
          autoFwdDone.add(b.id);
          try {
            await api.rpc('admin', 'admin_forward', { p_id: b.id, p_rider: null });
            toast(`⏱️ ১০ সেকেন্ড পার — ${b.code} সব রাইডারকে ব্রডকাস্ট হয়েছে!`);
            S.adminVer = null; await refresh();
          } catch (e) {}
        } else if (age >= 70 && age < 125 && !escalatedDone.has(b.id)) {
          escalatedDone.add(b.id);
          if (V.ring) V.ring('কেউ অ্যাক্সেপ্ট করেনি!', `${b.code} — ৫০ সেকেন্ডের মধ্যে সিদ্ধান্ত নিন`);
          toast(`🚨 ${b.code} কেউ অ্যাক্সেপ্ট করেনি! ৫০ সেকেন্ডের মধ্যে সিদ্ধান্ত নিন`);
          needReRender = true;
        }
      }
      if (needReRender) render();
    }
    // Rider 30s normal timer -> red blink after 30s, stays up to 60s (1 min)
    if (V.APP === 'rider') {
      document.querySelectorAll('[data-otimer]').forEach(el => {
        if (el.dataset.opaused === '1') return;
        const startMs = Number(el.dataset.ostart) || Date.now();
        const elapsed = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
        const rem30 = Math.max(0, 30 - elapsed);
        const rem60 = Math.max(0, 60 - elapsed);
        const card = el.closest('[data-ocard]');
        const sp = el.querySelector('span'), b = el.querySelector('b');
        if (elapsed >= 30) {
          el.classList.add('red');
          if (card) card.classList.add('urgent-blink');
          if (sp) sp.textContent = V.tr ? V.tr(rem60 > 0 ? '🔴 ৩০ সেকেন্ড পার! দ্রুত সিদ্ধান্ত নিন' : '⏱️ সময় শেষ') : (rem60 > 0 ? '🔴 ৩০ সেকেন্ড পার! দ্রুত সিদ্ধান্ত নিন' : '⏱️ সময় শেষ');
          if (b) b.textContent = rem60 + 's';
        } else {
          if (b) b.textContent = rem30 + 's';
        }
      });
    }
  }, 1000);

  function riderHome() {
    const me = S.rider.me, t = S.rider.history.filter(b => today(b.completed_at));
    const active = S.rider.active, offers = (S.rider.offers || []).filter(b => b.scheduled_at || pausedOffers[b.id] || (Date.now() - offerStartMs(b)) < 65000);
    const cur = active.find(b => b.status === 'started') || active[0];
    const sel = cur ? null : offers.find(b => b.id === S.preview) || offers[0];
    const show = cur || offers.find(b => b.id === S.preview) || sel;
    const tracking = me.online || active.length > 0;
    const markers = [], fit = [];
    let path = null;
    if (fix && tracking) { markers.push({ id: 'me', type: 'rider', lat: fix.lat, lng: fix.lng }); if (!show || cur) fit.push([fix.lat, fix.lng]); }
    if (show && has(show, 'pickup') && has(show, 'drop')) {
      path = pathFor(show);
      markers.push({ id: 'pickup', type: 'pickup', lat: show.pickup_lat, lng: show.pickup_lng }, { id: 'drop', type: 'drop', lat: show.drop_lat, lng: show.drop_lng });
      fit.push([show.pickup_lat, show.pickup_lng], [show.drop_lat, show.drop_lng]);
      if (path) fit.push(...path);
    }
    return {
      map: { markers, path, fit, fitKey: ['rd', show ? show.id : 'idle', show ? show.status : '', !!(path && path.length), !!(fix && tracking)].join(':'), zoom: 15 },
      html: `<div class="float-top"><span class="tip">আজ আয় ${money(sum(t, 'fare') - sum(t, 'commission'))} · ${t.length} রাইড</span>${alertBtn()}</div><section class="sheet tall">
        ${V.ads ? V.ads.tickerHtml() : ''}
        <button class="online ${me.online ? 'on' : ''}" data-act="online" data-id="${me.online ? 0 : 1}" aria-pressed="${me.online}"><span><b>${me.online ? 'আপনি অনলাইন' : 'আপনি অফলাইন'}</b><small>${me.online ? 'নতুন রাইড এলে জানানো হবে' : 'রাইড পেতে এখানে চাপুন'}</small></span><i></i></button>
        ${(S.rider.targets || []).map(tg => { const week = tg.period === 'weekly', cur = week ? S.rider.history.filter(b => Date.now() - new Date(b.completed_at) < 7 * 86400000).length : t.length, pct = Math.min(100, Math.round(cur * 100 / Math.max(1, tg.target_rides))); return `<div class="goal ${cur >= tg.target_rides ? 'done' : ''}"><div class="head" style="margin-bottom:6px"><b>🎯 ${esc(tg.title)}: ${cur}/${tg.target_rides} রাইড</b><span>${cur >= tg.target_rides ? '🎉 ' + money(tg.bonus_amount) + ' আনলক!' : money(tg.bonus_amount) + ' বোনাস'}</span></div><i><u style="width:${pct}%"></u></i></div>`; }).join('')}
        ${V.ads ? V.ads.bannersHtml() : ''}
        ${tracking && gpsBad ? '<p class="warn">Location বন্ধ। Permission দিন, না হলে কাস্টমার ও অ্যাডমিন আপনাকে ম্যাপে দেখতে পাবেন না।</p>' : ''}
        ${active.map(activeCard).join('')}
        ${offers.length ? `<h4>${cur ? 'আরও অনুরোধ' : 'নতুন রাইড'} (${offers.length})</h4>${offers.map(b => offerCard(b, show === b, !!cur)).join('')}` : cur ? '' : `<p class="hint center">${me.online ? 'অপেক্ষা করুন… নতুন রাইড এখানে আসবে।' : 'অফলাইন থাকলে রাইড আসবে না।'}</p>`}</section>`
    };
  }

  const profileFields = () => `<label>পুরো নাম<input id="r-name" data-keep required maxlength="60"></label><label>মোবাইল<input id="r-phone" data-keep required inputmode="numeric" maxlength="10" pattern="[6-9][0-9]{9}"></label><label>বাইকের নম্বর<input id="r-veh" data-keep required maxlength="20" placeholder="WB 33 A 1234"></label>
    <details class="optbox"><summary>＋ অতিরিক্ত তথ্য (ঐচ্ছিক — পরে প্রোফাইল থেকেও দিতে পারবেন)</summary>
      <label>জন্ম তারিখ (ঐচ্ছিক)<input id="r-dob" data-keep type="date"></label>
      <label>ঠিকানা (ঐচ্ছিক)<input id="r-addr" data-keep maxlength="250" placeholder="গ্রাম / এলাকা, পোস্ট অফিস"></label>
      <label>ইমার্জেন্সি কন্টাক্ট নম্বর (ঐচ্ছিক)<input id="r-emg" data-keep inputmode="numeric" maxlength="14" placeholder="পরিবারের মোবাইল নম্বর"></label>
    </details>`;
  V.views.rider = () => {
    if (!S.authed.rider) {
      if (DEMO) return gate('রাইডার লগইন', `<div class="card"><p>ডেমো: যেকোনো রাইডার হিসেবে ঢুকুন</p>${api.riders().map(r => `<button class="mini" data-act="demo-rider" data-id="${esc(r.id)}"><span><b>${esc(r.name)}</b><small>${esc(r.vehicle_no)}</small></span>${chip(r.approved ? 'completed' : 'new', r.approved ? 'অনুমোদিত' : 'বাকি')}</button>`).join('')}</div>`);
      const reg = S.riderAuth === 'register';
      return gate(reg ? 'রাইডার হিসেবে যোগ দিন' : 'রাইডার লগইন', `<div class="seg pad"><button data-act="rauth" data-id="login" class="${reg ? '' : 'on'}">লগইন</button><button data-act="rauth" data-id="register" class="${reg ? 'on' : ''}">নতুন রাইডার</button></div>
        ${reg ? `<form class="card" data-form="register">${profileFields()}<label>ইমেল<input id="l-email" data-keep type="email" required></label><label>পাসওয়ার্ড (কমপক্ষে ৬)<input id="l-pass" data-keep type="password" minlength="6" required></label><button class="btn big">যোগ দিন</button></form>` : emailForm('rider', 'লগইন')}`);
    }
    if (S.rider === null) return loading('রাইডার');
    if (!S.rider.me) return gate('রাইডারের তথ্য', `<form class="card" data-form="profile">${profileFields()}<button class="btn big">জমা দিন</button></form><button class="btn ghost pad" data-act="logout">লগআউট</button>`);
    const me = S.rider.me;
    if (!me.approved || me.blocked) return gate('রাইডার', `<div class="empty"><h2>${me.blocked ? 'অ্যাকাউন্ট বন্ধ আছে' : 'অ্যাডমিনের অনুমোদনের অপেক্ষায়'}</h2><a class="btn" href="${tel(S.rider.admin_phone)}">অ্যাডমিনকে কল করুন</a><button class="btn ghost" data-act="logout">লগআউট</button></div>`);
    const H = S.rider.history, t = H.filter(b => today(b.completed_at));
    if (S.riderTab === 'earn') {
      const w = S.rider.wallet || { total: 0, paid: 0, due: 0, payments: [] }, tg = S.rider.target || { rides: 10, bonus: 100 };
      const cashT = sum(t.filter(b => b.pay_mode !== 'upi'), 'fare'), upiT = sum(t.filter(b => b.pay_mode === 'upi'), 'fare');
      const days = [...Array(7)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); const x = H.filter(b => new Date(b.completed_at).toDateString() === d.toDateString()); return { l: d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' }), n: x.length, f: sum(x, 'fare') - sum(x, 'commission') }; });
      const maxD = Math.max(1, ...days.map(d => d.f)), lb = S.rider.leaderboard || [];
      return page('আমার আয়', `<h2>আজকের হিসাব</h2>${stats([[t.length, 'রাইড'], [money(sum(t, 'fare') - sum(t, 'commission')), 'আপনার আয়'], [money(cashT) + ' / ' + money(upiT), 'ক্যাশ / UPI']])}
        ${(S.rider.targets || []).map(x => { const week = x.period === 'weekly', cur = week ? H.filter(b => Date.now() - new Date(b.completed_at) < 7 * 86400000).length : t.length; return `<div class="card"><b>🎯 ${esc(x.title)} (${cur}/${x.target_rides} রাইড)</b><small>${week ? 'সাপ্তাহিক (৭ দিন)' : 'দৈনিক (আজ)'} · টার্গেট পূরণে ${money(x.bonus_amount)} বোনাস</small><div class="goal" style="margin:8px 0 0;padding:0;background:none;border:0"><i><u style="width:${Math.min(100, Math.round(cur * 100 / Math.max(1, x.target_rides)))}%"></u></i></div></div>`; }).join('')}
        <h2>কমিশন ওয়ালেট</h2>${stats([[money(w.total), 'মোট কমিশন'], [money(w.paid), 'জমা দেওয়া'], [money(w.due), 'বকেয়া বাকি', w.due > 0]])}
        ${w.payments && w.payments.length ? `<div class="card"><b>সাম্প্রতিক কমিশন জমা</b>${w.payments.slice(0, 5).map(p => `<div class="placeline"><b>${money(p.amount)}</b><small>${when(p.created_at)}${p.note ? ' · ' + esc(p.note) : ''}</small></div>`).join('')}</div>` : ''}
        <h2>গত ৭ দিনের আয়</h2><div class="card chart">${days.map(d => `<div><span>${d.l}</span><i><u style="width:${d.f / maxD * 100}%"></u></i><b>${money(d.f)} · ${d.n}</b></div>`).join('')}</div>
        ${lb.length ? `<h2>🏆 সাপ্তাহিক টপ রাইডার</h2><div class="card">${lb.map((x, i) => `<div class="placeline"><span>${['🥇', '🥈', '🥉'][i] || (i + 1) + '.'}</span><b>${esc(x.name)}${x.is_me ? ' (আপনি)' : ''}</b><small>${x.rides} রাইড${x.rating ? ' · ★' + x.rating : ''}</small></div>`).join('')}</div>` : ''}
        <h2>রাইড হিস্ট্রি (${H.length})</h2>
        ${H.slice(0, 50).map(b => `<div class="mini"><span><b>${esc(b.pickup)} → ${esc(b.drop_loc)}</b><small>${when(b.completed_at)} · ${esc(b.km)} km · ${b.pay_mode === 'upi' ? 'UPI' : 'ক্যাশ'}${b.rating ? ' · ' + '★'.repeat(b.rating) : ''}</small></span><b>${money(b.fare)}</b></div>`).join('') || '<p class="hint center">এখনো কোনো রাইড শেষ হয়নি।</p>'}`);
    }
    if (S.riderTab === 'support') {
      const R_ISSUES = ['কাস্টমার পিকআপে আসছে না', 'কাস্টমার টাকা দিচ্ছে না', 'কাস্টমারের ব্যবহার খারাপ', 'বেশি দূর নিয়ে যাওয়ার চেষ্টা করছে', 'ভাড়া / কমিশন সমস্যা', 'অন্যান্য সমস্যা'];
      const TK_ST = { open: ['খোলা', 'new'], in_progress: ['দেখা হচ্ছে', 'forwarded'], resolved: ['সমাধান হয়েছে', 'completed'] };
      const tks = S.riderTickets || [];
      return page('রাইডার সাপোর্ট', `<a class="contact y" href="${tel(S.rider.admin_phone)}">${icon('phone')}<span>অ্যাডমিনকে কল করুন<b>${esc(S.rider.admin_phone)}</b></span></a>
        <a class="contact g" ${ext} href="${wa(S.rider.admin_phone, `নমস্কার অ্যাডমিন, আমি রাইডার ${me.name} (${me.phone})। আমার সাহায্যের প্রয়োজন।`)}">${icon('chat')}<span>অ্যাডমিনকে WhatsApp<b>${esc(S.rider.admin_phone)}</b></span></a>
        <form class="card" data-form="rsupport"><h2 style="margin-bottom:8px">🎧 সাপোর্ট টিমকে জানান</h2>
        <p class="hint" style="margin-top:0">যেকোনো সমস্যায় সরাসরি অ্যাডমিন টিমের সাহায্য নিন।</p>
        <label>সমস্যার ধরন<select id="rs-cat">${R_ISSUES.map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join('')}</select></label>
        <label>বুকিং কোড (ঐচ্ছিক)<input id="rs-code" data-keep maxlength="20" placeholder="যেমন: VR-1001"></label>
        <label>বিস্তারিত লিখুন<textarea id="rs-msg" data-keep rows="3" required minlength="3" maxlength="600" placeholder="কী সমস্যা হয়েছে লিখুন…"></textarea></label>
        <button class="btn big">অভিযোগ পাঠান</button></form>
        <h2>আমার সাপোর্ট টিকিট (${tks.length})</h2>
        ${tks.length ? tks.map(t => { const st = TK_ST[t.status] || TK_ST.open; return `<article class="card"><div class="head"><span><b>${esc(t.ticket_no)} · ${esc(t.category)}</b><small>${when(t.created_at)}${t.booking_code ? ' · ' + esc(t.booking_code) : ''}</small></span>${chip(st[1], st[0])}</div><p class="note">${esc(t.message)}</p>${t.admin_reply ? `<div class="warn" style="margin-bottom:0"><b>সাপোর্ট টিমের উত্তর:</b> ${esc(t.admin_reply)}</div>` : ''}</article>`; }).join('') : '<p class="hint center">এখনো কোনো সাপোর্ট টিকিট নেই।</p>'}`);
    }
    if (S.riderTab === 'profile') {
      const st = S.rider.stats || { accepted: 0, skipped: 0, online_mins: 0 };
      const totReq = st.accepted + st.skipped, accPct = totReq ? Math.round(st.accepted * 100 / totReq) + '%' : '100%';
      const rated = H.filter(b => b.rating), avgR = rated.length ? '★ ' + (sum(rated, 'rating') / rated.length).toFixed(1) : 'নতুন';
      const hrs = Math.floor((st.online_mins || 0) / 60), mns = (st.online_mins || 0) % 60;
      const pend = me.pending_profile || null;
      const curVal = k => (pend && pend[k] != null) ? pend[k] : (me[k] || '');
      const previewPhoto = S.riderPhotoDraft !== undefined ? S.riderPhotoDraft : (pend && pend.photo_url ? pend.photo_url : me.photo_url);
      return page('প্রোফাইল', `<div class="card center">${ava(me.name, previewPhoto, 'lg')}
        <label class="photo-pick">📷 প্রোফাইল ছবি আপলোড<input id="rp-photo" type="file" accept="image/*" hidden></label>
        <h2>${esc(me.name)} ${me.verified ? '<span class="vbadge">✓ Verified</span>' : ''}</h2><p>${esc(me.phone)}</p><span class="plate">${esc(me.vehicle_no)}</span>${me.bike_model ? `<p class="hint">${esc(me.bike_model)}</p>` : ''}</div>
      ${stats([[hrs + 'ঘ ' + mns + 'মি', 'আজ অনলাইন'], [avgR, 'গড় রেটিং'], [accPct, 'অ্যাক্সেপ্ট রেট']])}
      ${pend ? `<div class="card warn" style="margin:10px 16px">⏳ আপনার প্রোফাইল / UPI / KYC পরিবর্তনের অনুরোধ অ্যাডমিনের অনুমোদনের অপেক্ষায় আছে। অনুমোদন হলেই এটি আপডেট হবে।</div>` : ''}
      ${!pend && me.pending_reject_reason ? `<div class="card" style="margin:10px 16px;border-color:var(--r);color:var(--r)"><b>❌ শেষ পরিবর্তন অনুরোধ বাতিল হয়েছে:</b> ${esc(me.pending_reject_reason)}</div>` : ''}
      <form class="card" data-form="rpro"><h2 style="margin-bottom:4px">প্রোফাইল, UPI ও ডকুমেন্ট (KYC)</h2>
        <p class="hint" style="margin:0 0 10px">কোনো পরিবর্তন করলে অনুরোধ অ্যাডমিনের কাছে যাবে এবং অনুমোদনের পর আপডেট হবে।</p>
        <label>পুরো নাম<input id="rp-name" data-keep required minlength="2" maxlength="60" value="${esc(curVal('name'))}"></label>
        <label>বাইকের নম্বর<input id="rp-veh" data-keep required maxlength="20" value="${esc(curVal('vehicle_no'))}"></label>
        <label>আপনার UPI ID (অটো QR কোডের জন্য)<input id="rp-upi" data-keep value="${esc(curVal('upi_id'))}" placeholder="যেমন: name@ybl বা 9876543210@upi"></label>
        <label>বাইকের মডেল ও রঙ<input id="rp-bike" data-keep maxlength="60" value="${esc(curVal('bike_model'))}" placeholder="যেমন: Honda Shine (Black)"></label>
        <label>ড্রাইভিং লাইসেন্স নম্বর<input id="rp-dl" data-keep maxlength="30" value="${esc(curVal('dl_no'))}" placeholder="যেমন: WB34-2021004512"></label>
        <label>ইমেল (ঐচ্ছিক)<input id="rp-email" data-keep type="email" maxlength="120" value="${esc(curVal('email'))}" placeholder="example@gmail.com"></label>
        <label>জন্ম তারিখ (ঐচ্ছিক)<input id="rp-dob" data-keep type="date" value="${esc(curVal('dob'))}"></label>
        <label>ঠিকানা (ঐচ্ছিক)<input id="rp-addr" data-keep maxlength="250" value="${esc(curVal('address'))}" placeholder="গ্রাম / এলাকা, পোস্ট অফিস"></label>
        <label>ইমার্জেন্সি কন্টাক্ট নম্বর (ঐচ্ছিক)<input id="rp-emg" data-keep inputmode="numeric" maxlength="14" value="${esc(curVal('emergency_contact'))}" placeholder="পরিবারের মোবাইল নম্বর"></label>
        <button class="btn big">পরিবর্তন অনুরোধ পাঠান</button></form>
      <div class="card"><h2 style="margin-bottom:8px">ভাষা (Language)</h2><p class="hint" style="margin-top:0">অ্যাপের ভাষা বেছে নিন</p>${V.langPicker ? V.langPicker() : ''}</div>
      <button type="button" class="btn ghost big pad" data-act="rider-terms">📜 রাইডার নিয়মাবলি ও গোপনীয়তা নীতি</button>
      <div class="row pad">${alertBtn()}<button class="btn ghost" data-act="logout">লগআউট</button></div>`);
    }
    return riderHome();
  };
  V.polls.rider = { ms: 6000, run: async () => {
    S.authed.rider = await api.hasSession('rider');
    if (!S.authed.rider) { S.rider = null; gpsSync(false); return; }
    S.rider = (await api.rpc('rider', 'rider_home')) || { me: null };
    const me = S.rider.me;
    gpsSync(!!(me && me.approved && !me.blocked && (me.online || S.rider.active.length)));
    watch((S.rider.offers || []).map(b => b.id), 'নতুন রাইড এসেছে!');
  } };

  /* ---------- নিচের মেনু ---------- */
  V.navItems = r => {
    const btn = (act, id, ic, label, on, badge) => `<button data-act="${act}" data-id="${id}" class="${on ? 'on' : ''}">${icon(ic)}<span>${label}</span>${badge ? `<em>${badge}</em>` : ''}</button>`;
    if (r === 'admin' && S.authed.admin && S.admin) {
      const n = S.admin.bookings.filter(b => b.status === 'new').length, p = S.admin.riders.filter(x => (!x.approved && !x.blocked) || !!x.pending_profile).length;
      return [['bookings', 'list', 'বুকিং', n], ['map', 'map', 'লাইভ ম্যাপ'], ['riders', 'users', 'লোকজন', p], ['report', 'chart', 'রিপোর্ট'], ['setup', 'gear', 'সেটিং']]
        .map(([h, i, l, c]) => btn('atab', h, i, l, S.adminTab === h, c));
    }
    if (r === 'rider' && S.authed.rider && S.rider && S.rider.me && S.rider.me.approved && !S.rider.me.blocked)
      return [['rides', 'bike', 'রাইড'], ['earn', 'rupee', 'আয়'], ['support', 'chat', 'সাপোর্ট'], ['profile', 'user', 'প্রোফাইল']].map(([h, i, l]) => btn('rtab', h, i, l, S.riderTab === h));
    return [];
  };

  Object.assign(V.act, {
    atab: id => { S.adminTab = id; S.locAt = 0; closeModal(); V.map.refit(); render(); window.scrollTo(0, 0); if (id === 'map') refresh(); },
    rtab: id => { S.riderTab = id; V.map.refit(); if (id === 'support' && S.rider && S.rider.me) api.rpc('rider', 'my_tickets', { p_role: 'rider', p_phone: S.rider.me.phone }).then(r => { S.riderTickets = r || []; render(); }).catch(() => {}); render(); window.scrollTo(0, 0); },
    rauth: id => { S.riderAuth = id; render(); },
    filter: id => { S.filter = id; render(); },
    ptab: id => { S.peopleTab = id; render(); },
    reptab: id => { S.repTab = id; render(); },
    'go-ads': () => { S.adminTab = 'report'; S.repTab = 'ads'; render(); window.scrollTo(0, 0); },
    'go-sup': () => { S.adminTab = 'report'; S.repTab = 'support'; render(); window.scrollTo(0, 0); },
    'tk-reply': id => {
      const t = (S.admin.tickets || []).find(x => x.id === id); if (!t) return;
      modal(`<h3>${esc(t.ticket_no)} : উত্তর দিন</h3><p class="hint">${esc(t.user_name)} (${esc(t.user_phone)}) · ${esc(t.category)}</p>
        <form data-form="tkreply" data-id="${esc(id)}">
        <label>অবস্থা (Status)<select id="tk-st"><option value="in_progress" ${t.status === 'in_progress' ? 'selected' : ''}>দেখা হচ্ছে</option><option value="resolved" ${t.status === 'resolved' ? 'selected' : ''}>সমাধান হয়েছে</option><option value="open" ${t.status === 'open' ? 'selected' : ''}>খোলা</option></select></label>
        <label>সাপোর্ট টিমের উত্তর<textarea id="tk-ans" rows="3" required maxlength="500" placeholder="সমাধান বা উত্তর লিখুন…">${esc(t.admin_reply || '')}</textarea></label>
        <button class="btn big">উত্তর পাঠান</button></form>`);
    },
    'ad-new': () => adFormModal(null),
    'ad-edit': id => { const c = (S.admin.campaigns || []).find(x => x.id === id); if (c) adFormModal(c); },
    'ad-prev': id => { const c = (S.admin.campaigns || []).find(x => x.id === id); if (c && V.ads) V.ads.showPopup(c); },
    'ad-toggle': (id, el) => act('admin', 'admin_toggle_campaign', { p_id: id, p_active: el.dataset.n === '1' }, el.dataset.n === '1' ? 'অ্যাড পাবলিশ হয়েছে!' : 'অ্যাড বন্ধ করা হয়েছে'),
    'ad-del-ask': id => confirmBox('এই অ্যাডটি মুছে ফেলবেন?', 'মুছুন', 'ad-del', id),
    'ad-del': id => act('admin', 'admin_delete_campaign', { p_id: id }, 'অ্যাড মুছে ফেলা হয়েছে'),
    'tg-new': () => targetFormModal(null),
    'tg-edit': id => { const x = (S.admin.targets || []).find(t => t.id === id); if (x) targetFormModal(x); },
    'tg-toggle': (id, el) => act('admin', 'admin_toggle_target', { p_id: id, p_active: el.dataset.n === '1' }, el.dataset.n === '1' ? 'টার্গেট পাবলিশ হয়েছে!' : 'টার্গেট বন্ধ করা হয়েছে'),
    'tg-del-ask': id => confirmBox('এই টার্গেটটি মুছে ফেলবেন?', 'মুছুন', 'tg-del', id),
    'tg-del': id => act('admin', 'admin_delete_target', { p_id: id }, 'টার্গেট মুছে ফেলা হয়েছে'),
    'pm-new': () => promoFormModal(null),
    'pm-edit': id => { const x = (S.admin.promos || []).find(t => t.id === id); if (x) promoFormModal(x); },
    'pm-toggle': (id, el) => act('admin', 'admin_toggle_promo', { p_id: id, p_active: el.dataset.n === '1' }, el.dataset.n === '1' ? 'প্রোমো কোড চালু হয়েছে!' : 'প্রোমো কোড বন্ধ করা হয়েছে'),
    'pm-del-ask': id => confirmBox('এই প্রোমো কোডটি মুছে ফেলবেন?', 'মুছুন', 'pm-del', id),
    'pm-del': id => act('admin', 'admin_delete_promo', { p_id: id }, 'প্রোমো কোড মুছে ফেলা হয়েছে'),
    'ref-approve': id => { const el = document.getElementById('rf-rew-' + id); const amt = el ? Math.round(Number(el.value) || 0) : null; return act('admin', 'admin_review_referral', { p_id: id, p_approve: true, p_amount: amt }, 'রেফারেল অনুমোদিত ও কাস্টমারের ওয়ালেটে যুক্ত হয়েছে!'); },
    'ref-reject': id => act('admin', 'admin_review_referral', { p_id: id, p_approve: false, p_amount: 0 }, 'রেফারেল অনুরোধ বাতিল করা হয়েছে'),
    'wallet-ask': ph => { const c = allCustomers().find(x => x.phone === ph); if (!c) return; modal(`<h3>🎁 কাস্টমার ডিসকাউন্ট ওয়ালেট</h3><p class="hint">${esc(c.name)} (${esc(ph)}) · বর্তমান ব্যালেন্স: <b>${money(c.ref_balance || 0)}</b></p><form data-form="walletcredit" data-id="${esc(ph)}"><label>টাকা যোগ বা বিয়োগ করুন (₹ — যেমন: 20 বা -10)<input id="wc-amt" type="number" min="-5000" max="5000" step="1" required placeholder="যেমন: 20"></label><button class="btn big">ওয়ালেট আপডেট করুন</button></form>`); },
    'rider-terms': () => {
      const lang = V.lang ? V.lang() : 'bn';
      const RT = {
        en: { h: 'Rider Terms & Privacy Policy', s: [['1. Rider Conduct & Safety', ['Always wear a helmet and carry a spare helmet for the passenger.', 'Verify customer OTP before starting any ride and follow all traffic rules.', 'Treat customers and parcel recipients respectfully; misbehavior or overcharging may result in account suspension.']], ['2. Earnings, Commission & KYC', ['Platform commission is tracked in your Commission Wallet and must be settled regularly with Admin.', 'Profile, UPI, Bike, or Driving License changes require Admin approval before taking effect.']], ['3. Privacy & Live Location', ['Your live GPS location is shared only while Online or on an active ride so customers and dispatch can track trips safely.', 'Your KYC details are kept secure and used strictly for rider verification.']]] },
        hi: { h: 'राइडर नियम और गोपनीयता नीति', s: [['1. सुरक्षा और व्यवहार', ['हमेशा हेलमेट पहनें और ट्रैफिक नियमों का पालन करें।', 'राइड शुरू करने से पहले कस्टमर से OTP अवश्य जांचें।', 'कस्टमर या पार्सल रिसीवर के साथ विनम्र व्यवहार करें; अधिक किराया मांगने पर अकाउंट बंद हो सकता है।']], ['2. कमाई, कमीशन और KYC', ['प्लेटफॉर्म कमीशन आपके वॉलेट में जुड़ता है जिसे नियमित रूप से एडमिन के पास जमा करना होगा।', 'प्रोफ़ाइल, UPI या ड्राइविंग लाइसेंस में बदलाव एडमिन की स्वीकृति के बाद लागू होते हैं।']], ['3. गोपनीयता और लाइव लोकेशन', ['आपकी लाइव GPS लोकेशन केवल ऑनलाइन या एक्टिव राइड के दौरान ही शेयर होती है।', 'आपके KYC दस्तावेज़ सुरक्षित रखे जाते हैं।']]] },
        bn: { h: 'রাইডার নিয়মাবলি ও গোপনীয়তা নীতি', s: [['১. নিরাপত্তা ও আচরণবিধি', ['সবসময় হেলমেট পরুন এবং ট্রাফিক নিয়ম মেনে বাইক চালান।', 'রাইড শুরু করার আগে কাস্টমারের OTP যাচাই করা বাধ্যতামূলক।', 'কাস্টমার বা পার্সেল রিসিভারের সাথে ভদ্র ব্যবহার করুন; অতিরিক্ত ভাড়া দাবি করলে অ্যাকাউন্ট ব্লক হতে পারে।']], ['২. আয়, কমিশন ও KYC নিয়ম', ['প্রতি রাইডের কমিশন আপনার কমিশন ওয়ালেটে হিসাব হয়, যা নিয়মিত অ্যাডমিনের কাছে জমা দিতে হবে।', 'প্রোফাইল, UPI বা ড্রাইভিং লাইসেন্স পরিবর্তনের অনুরোধ অ্যাডমিনের অনুমোদনের পরই আপডেট হয়।']], ['৩. গোপনীয়তা ও লাইভ লোকেশন', ['আপনি অনলাইন বা অ্যাক্টিভ রাইডে থাকলেই কেবল লাইভ GPS লোকেশন ব্যবহৃত হয়।', 'আপনার KYC ও ব্যক্তিগত তথ্য সম্পূর্ণ নিরাপদ রাখা হয়।']]] }
      }[lang];
      modal(`<h3>📜 ${esc(RT.h)}</h3>${RT.s.map(([t, l]) => `<div class="policy-card" style="margin:10px 0"><h3>${esc(t)}</h3><ul>${l.map(i => `<li>${esc(i)}</li>`).join('')}</ul></div>`).join('')}<button class="btn big" data-act="close">বুঝেছি</button>`);
    },
    'user-detail': id => { const i = id.indexOf(':'); return showUserDetail(id.slice(0, i), id.slice(i + 1)); },
    'dl-user': id => { const i = id.indexOf(':'); return exportUserCsv(id.slice(0, i), id.slice(i + 1)); },
    'rider-reset-ask': id => {
      const r = riderOf(id); if (!r) return;
      modal(`<h3>🔑 রাইডারের পাসওয়ার্ড রিসেট</h3><p class="hint"><b>${esc(r.name)}</b> · ${esc(r.phone)}${r.login_email || r.email ? '<br>লগইন ইমেল: <b>' + esc(r.login_email || r.email) + '</b>' : ''}</p>
        <form data-form="rider-reset" data-id="${esc(id)}">
          <label>নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)<input id="rr-pass" required minlength="6" maxlength="72" placeholder="নতুন পাসওয়ার্ড লিখুন"></label>
          <button class="btn big">পাসওয়ার্ড রিসেট করুন</button>
        </form>`);
    },
        'cust-reset-ask': ph => modal(`<h3>পাসওয়ার্ড রিসেট / আনলক</h3><p class="hint">মোবাইল: <b>${esc(ph)}</b> (নিরাপত্তার জন্য পুরোনো পাসওয়ার্ড এনক্রিপ্টেড থাকে, তাই নতুন পাসওয়ার্ড সেট করুন)</p><form data-form="cust-reset" data-id="${esc(ph)}"><label>নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)<input id="ar-pass" required minlength="8" maxlength="72" placeholder="অক্ষর ও সংখ্যা মিলিয়ে লিখুন"></label><button class="btn big">রিসেট ও আনলক করুন</button></form>`),
    'demo-admin': async () => { await api.login('admin'); await refresh(); },
    'demo-rider': async id => { await api.login('rider', id); S.seen = null; await refresh(); },
    logout: async () => {
      const r = route();
      if (r === 'rider') {
        const me = S.rider && S.rider.me;
        if (me && me.online && me.approved && !me.blocked) { try { await api.rpc('rider', 'rider_set_online', { p_on: false }); } catch (e) { /* logout anyway */ } }
        gpsSync(false); fix = null;
      }
      await api.logout(r); S[r] = null; S.authed[r] = false; S.adminVer = null; S.seen = null; S.error = ''; document.title = 'VIRA Ride'; render();
    },
    broadcast: id => act('admin', 'admin_forward', { p_id: id, p_rider: null }, 'সব অনলাইন রাইডারকে পাঠানো হলো' + (activeRiders().some(r => r.online) ? '' : ' (এখন কেউ অনলাইন নেই!)')),
    pick: async id => {
      S.locations = await api.rpc('admin', 'admin_locations') || []; S.locAt = Date.now();
      const b = findB(id); if (!b) return;
      const far = r => { const l = locOf(r.id); return l && has(b, 'pickup') ? V.straightKm(l, point(b, 'pickup')) : Infinity; };
      const R = activeRiders().sort((a, c) => (c.online - a.online) || (busyRider(a.id) - busyRider(c.id)) || (far(a) - far(c)) || 0);
      modal(`<h3>${esc(b.code)} : রাইডার বাছুন</h3>${R.map(r => `<div class="mini"><span><b><i class="dot ${r.online ? 'on' : ''}"></i>${esc(r.name)}</b><small>${esc(r.vehicle_no)} · ${busyRider(r.id) ? 'রাইডে আছেন' : r.online ? 'ফাঁকা' : 'অফলাইন'}${far(r) < Infinity ? ` · ${kmText(far(r))} দূরে (${ago(locOf(r.id).at)})` : ''}</small></span>
        <a class="round g" ${ext} data-act="close" href="${wa(r.phone, rideMsg(b))}" aria-label="WhatsApp">${icon('chat')}</a><button class="pill solid" data-act="assign" data-id="${esc(id)}" data-n="${esc(r.id)}">পাঠান</button></div>`).join('') || '<p>কোনো অনুমোদিত রাইডার নেই।</p>'}`);
    },
    assign: (id, el) => act('admin', 'admin_forward', { p_id: id, p_rider: el.dataset.n }, 'রাইডারকে পাঠানো হলো'),
    focus: id => { const l = locOf(id); if (l) V.map.recenter(l, 16); else toast('এই রাইডারের অবস্থান পাওয়া যায়নি'); },
    'fare-edit': id => { const b = findB(id); if (!b) return; modal(`<h3>${esc(b.code)} : দূরত্ব ও ভাড়া</h3><form data-form="fare" data-id="${esc(id)}"><label>দূরত্ব (km)<input id="e-km" type="number" step="any" min="0.1" value="${esc(b.km)}" required></label><label>ভাড়া (₹)<input id="e-fare" type="number" min="0" step="1" value="${esc(b.fare)}" required></label><p class="note">km বদলালে ভাড়া নিজে হিসাব হবে।</p><button class="btn big">সেভ</button></form>`); },
    'done-ask': id => { const b = findB(id); if (!b) return; modal(`<h3>${esc(b.code)} : রাইড শেষ করবেন?</h3><p class="hint">ভাড়া ${money(b.fare)} · পেমেন্ট মাধ্যম বাছুন</p><div class="row"><button class="btn grow" data-act="done" data-id="${esc(id)}" data-n="cash">ক্যাশ</button><button class="btn grow" data-act="done" data-id="${esc(id)}" data-n="upi">UPI</button></div><button class="btn ghost big" data-act="close">বাতিল</button>`); },
    done: (id, el) => act('admin', 'admin_complete', { p_id: id, p_pay: el && el.dataset.n === 'upi' ? 'upi' : 'cash' }, 'রাইড শেষ'),
    'acancel-ask': id => confirmBox('এই বুকিং বাতিল করবেন?', 'হ্যাঁ, বাতিল', 'acancel', id),
    acancel: id => act('admin', 'admin_cancel', { p_id: id }, 'বাতিল হলো'),
    'block-ask': id => confirmBox('এই রাইডারকে ব্লক করবেন?', 'ব্লক', 'block', id),
    block: id => act('admin', 'admin_set_rider', { p_rider: id, p_approved: true, p_blocked: true }, 'ব্লক হলো'),
    'rider-set': id => { const r = riderOf(id); return act('admin', 'admin_set_rider', { p_rider: id, p_approved: true, p_blocked: false }, r && r.blocked ? 'রাইডার আনব্লক হয়েছে' : 'রাইডার অনুমোদিত'); },
    'verify-rider': (id, el) => act('admin', 'admin_verify_rider', { p_rider: id, p_verified: el.dataset.n === '1' }, el.dataset.n === '1' ? 'রাইডার Verified হয়েছে ✓' : 'Verification সরানো হয়েছে'),
    'comm-ask': id => { const r = riderOf(id); if (!r) return; modal(`<h3>${esc(r.name)} : কমিশন জমা</h3><form data-form="comm" data-id="${esc(id)}"><label>জমা টাকার পরিমাণ (₹)<input id="cm-amt" type="number" min="1" step="1" required placeholder="যেমন: 100"></label><label>নোট (ঐচ্ছিক)<input id="cm-note" maxlength="100" placeholder="ক্যাশ / UPI"></label><button class="btn big">জমা সেভ করুন</button></form>`); },
    'show-qr': id => {
      const b = S.rider && S.rider.active.find(x => x.id === id), me = S.rider && S.rider.me;
      if (!b || !me || !me.upi_id) return;
      const upiUrl = `upi://pay?pa=${encodeURIComponent(me.upi_id)}&pn=${encodeURIComponent(me.name)}&am=${encodeURIComponent(b.fare)}&cu=INR&tn=${encodeURIComponent('VIRA ' + b.code)}`;
      modal(`<div class="center"><h3>UPI পেমেন্ট QR</h3><p class="bigfare" style="margin:4px 0"><b>${money(b.fare)}</b></p><img class="qrim" src="https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(upiUrl)}" alt="UPI QR"><p class="hint">UPI ID: <b>${esc(me.upi_id)}</b><br>GPay / PhonePe / Paytm দিয়ে স্ক্যান করুন</p></div><button class="btn big" data-act="finish" data-id="${esc(id)}" data-n="upi">UPI পেয়েছি · রাইড শেষ</button>`);
    },
    phonebook: () => V.startPhone(),
    'place-add': () => V.openPin('place'),
    'place-page': id => { S.placePage = Math.max(0, Number(id) || 0); render(); },
        'place-bulk': () => { S.bulkPlaces = []; openBulkPlacesModal(); },
    'bulk-sample': () => {
      downloadCsv('VIRA_Popular_Places_Sample.csv', [
        ['Name', 'Latitude', 'Longitude'],
        ['Belda Station', '22.071444', '87.336914'],
        ['Belda College', '22.075302', '87.329662'],
        ['Belda Hospital', '22.078500', '87.332100']
      ]);
    },
    'bulk-save': async mode => {
      const items = S.bulkPlaces || [];
      if (!items.length) { toast('আগে একটি ফাইল আপলোড করুন'); return; }
      let nextList;
      if (mode === 'replace') {
        nextList = items.slice(0, 1000);
      } else {
        const cur = ((S.admin && S.admin.settings.places) || S.settings.places || []).slice();
        const exists = new Set(cur.map(x => String(x.n || '').trim().toLowerCase()));
        items.forEach(x => { if (!exists.has(x.n.toLowerCase())) { cur.push(x); exists.add(x.n.toLowerCase()); } });
        nextList = cur.slice(0, 1000);
      }
      await act('admin', 'admin_save_places', { p_places: nextList }, `${items.length}টি জায়গা ম্যাপ পিনে সেভ হয়েছে!`);
      S.bulkPlaces = [];
    },
        'place-edit': id => { const pl = S.admin && S.admin.settings.places[Number(id)]; if (!pl) return; V.openPin('place', { lat: pl.lat, lng: pl.lng, name: pl.n, idx: Number(id) }); },
    'rpro-approve': id => act('admin', 'admin_review_rider_profile', { p_rider: id, p_approve: true, p_reason: null }, 'রাইডারের প্রোফাইল / KYC অনুমোদন ও আপডেট হয়েছে!'),
    'rpro-reject-ask': id => modal(`<h3>পরিবর্তন অনুরোধ বাতিল করবেন?</h3><form data-form="rpro-reject" data-id="${esc(id)}"><label>বাতিলের কারণ (ঐচ্ছিক)<input id="rj-why" maxlength="160" placeholder="যেমন: ড্রাইভিং লাইসেন্স নম্বর সঠিক নয়"></label><button class="btn danger big">অনুরোধ বাতিল করুন</button></form>`),
    'place-ask': id => { const p = S.admin && S.admin.settings.places[id]; if (!p) return; confirmBox(`"${esc(p.n)}" মুছবেন?`, 'মুছুন', 'place-del', id); },
    'place-del': id => {
      const list = S.admin.settings.places.filter((_, i) => i !== Number(id));
      return act('admin', 'admin_save_places', { p_places: list }, 'মুছে ফেলা হলো');
    },
    'copy-link': () => copy(new URL('rider.html', location.href).href, 'রাইডার অ্যাপের লিংক কপি হলো'),
    export: () => {
      const clean = v => String(v ?? '').replace(/[\t\r\n]+/g, ' ').replace(/^[=+\-@]/, "'$&");
      const rows = [['Code', 'Date', 'Customer', 'Phone', 'Pickup', 'Drop', 'KM', 'Fare', 'Commission', 'Rider', 'Payment']].concat(
        S.admin.bookings.filter(b => b.status === 'completed').map(b => [b.code, when(b.completed_at), b.customer_name, b.phone, b.pickup, b.drop_loc, b.km, b.fare, b.commission, riderName(b.rider_id), b.pay_mode]));
      copy(rows.map(r => r.map(clean).join('\t')).join('\n'), `${rows.length - 1}টি রাইড কপি হলো`);
    },
    reset: () => { api.reset(); gpsSync(false); S.admin = null; S.rider = null; S.authed = {}; S.rides = []; S.adminVer = null; S.seen = null; if (S.trip) { S.trip.pickup = S.trip.drop = null; S.trip.gpsTried = false; } go(V.APP_HOME); toast('ডেমো নতুন হলো'); api.rpc('customer', 'get_settings').then(s => { S.settings = s; render(); }); },
    online: id => act('rider', 'rider_set_online', { p_on: id === '1' }),
    preview: id => { S.preview = id; render(); const sh = $('.sheet'); if (sh) sh.scrollTop = 0; },
    accept: async id => { delete pausedOffers[id]; const o = await act('rider', 'rider_accept', { p_id: id }, 'রাইড আপনার! কাস্টমারকে কল করুন'); if (o && o.ok && V.sfx) V.sfx('accepted'); return o; },
    'call-offer': id => {
      const b = S.rider && S.rider.offers.find(x => x.id === id); if (!b) return;
      pausedOffers[id] = true;
      toast('টাইমার পজ করা হয়েছে · কনফার্মেশনের অপেক্ষায়');
      render();
      if (b.phone) window.location.href = tel(b.phone);
    },
    'req-fare': id => {
      const b = S.rider && S.rider.offers.find(x => x.id === id); if (!b) return;
      const curF = Math.round(Number(b.fare) || 0);
      modal(`<h3>💰 ভাড়া বাড়ানোর অনুরোধ</h3><p class="note">বর্তমান ভাড়া: <b>${money(curF)}</b> (${esc(b.km)} km)</p><form data-form="riderfare" data-id="${esc(id)}">
        <div class="row" style="margin:8px 0 12px"><button type="button" class="pill" data-act="rf-add" data-id="${curF + 10}">+₹10 (${money(curF + 10)})</button><button type="button" class="pill" data-act="rf-add" data-id="${curF + 20}">+₹20 (${money(curF + 20)})</button><button type="button" class="pill" data-act="rf-add" data-id="${curF + 30}">+₹30 (${money(curF + 30)})</button></div>
        <label>নতুন ভাড়া লিখুন (₹)<input id="rf-new" type="number" min="${curF + 1}" step="1" required value="${curF + 10}"></label>
        <button class="btn big">অনুরোধ পাঠান</button></form>`);
    },
    'rf-add': id => { const el = $('#rf-new'); if (el) el.value = id; },
    'approve-fare': (id, el) => {
      const b = findB(id); if (!b) return;
      const nf = Math.round(Number(el.dataset.n) || b.fare);
      return act('admin', 'admin_edit', { p_id: id, p_km: Number(b.km), p_fare: nf }, 'নতুন ভাড়া অনুমোদন হয়েছে!');
    },
    'no-rider-cancel': id => act('admin', 'admin_cancel', { p_id: id }, 'কাস্টমারকে "রাইডার নেই" জানিয়ে বাতিল করা হয়েছে'),
    skip: id => act('rider', 'rider_skip', { p_id: id }),
    arrived: id => act('rider', 'rider_arrived', { p_id: id }, 'কাস্টমারকে জানানো হলো'),
    'release-ask': id => confirmBox('রাইড ছেড়ে দেবেন? অ্যাডমিন অন্য কাউকে পাঠাবেন।', 'ছেড়ে দিন', 'release', id),
    release: id => act('rider', 'rider_release', { p_id: id }),
    'admin-pod': id => {
      const b = findB(id); if (!b || !b.pod_photo) return;
      modal(`<h3>📸 ডেলিভারি প্রুফ (${esc(b.code)})</h3><img class="pod-thumb" style="max-height:60dvh" src="${esc(b.pod_photo)}" alt="Delivery Proof">${b.pod_expires_at ? `<p class="hint center">এই ছবিটি ${when(b.pod_expires_at)} এর পর অটোমেটিক ডিলিট হবে।</p>` : ''}<button class="btn big" data-act="close">বন্ধ করুন</button>`);
    },
    'finish-parcel': async (id, el) => {
      const otp = optVal('dotp-' + id), photo = S.podDraft && S.podDraft[id];
      if (!/^[0-9]{4}$/.test(otp)) { toast('রিসিভারের ৪ সংখ্যার সঠিক Delivery OTP দিন'); return; }
      if (!photo) { toast('পার্সেল ডেলিভারির প্রমাণ ছবি (Photo) তুলুন'); return; }
      const o = await act('rider', 'rider_complete', { p_id: id, p_pay: el.dataset.n, p_delivery_otp: otp, p_pod_photo: photo }, 'পার্সেল ডেলিভারি সম্পন্ন হয়েছে!');
      if (o && o.ok !== false) { if (S.podDraft) delete S.podDraft[id]; if (V.sfx) V.sfx('done'); }
      return o;
    },
    finish: async (id, el) => { const o = await act('rider', 'rider_complete', { p_id: id, p_pay: el.dataset.n }, 'রাইড শেষ!'); if (o && o.ok !== false && V.sfx) V.sfx('done'); return o; }
  });

  const optVal = id => { const e = document.getElementById(id); return e ? e.value.trim() : ''; };
  const profile = () => ({ p_name: val('r-name'), p_phone: val('r-phone'), p_vehicle: val('r-veh'), p_email: optVal('l-email') || null, p_dob: optVal('r-dob') || null, p_address: optVal('r-addr') || null, p_emergency: optVal('r-emg') || null });
  Object.assign(V.forms, {
    admin: async () => { await api.login('admin', val('l-email'), val('l-pass')); S.admin = null; await refresh(); },
    rider: async () => { await api.login('rider', val('l-email'), val('l-pass')); S.rider = null; S.seen = null; await refresh(); },
    register: async () => { const p = profile(); if (!(await api.hasSession('rider'))) await api.register(val('l-email'), val('l-pass')); await api.rpc('rider', 'rider_register', p); await refresh(); },
    profile: async () => { await api.rpc('rider', 'rider_register', profile()); await refresh(); },
    rpro: async () => {
      const args = {
        p_name: optVal('rp-name'), p_vehicle: optVal('rp-veh'),
        p_upi: optVal('rp-upi'), p_bike: optVal('rp-bike'), p_dl: optVal('rp-dl'),
        p_email: optVal('rp-email'), p_dob: optVal('rp-dob'), p_address: optVal('rp-addr'), p_emergency: optVal('rp-emg')
      };
      if (S.riderPhotoDraft !== undefined) args.p_photo = S.riderPhotoDraft;
      const out = await act('rider', 'rider_request_profile_update', args, 'পরিবর্তন অনুরোধ অ্যাডমিনের কাছে পাঠানো হয়েছে!');
      if (out) S.riderPhotoDraft = undefined;
    },
    'rpro-reject': form => act('admin', 'admin_review_rider_profile', { p_rider: form.dataset.id, p_approve: false, p_reason: optVal('rj-why') || null }, 'অনুরোধ বাতিল করা হয়েছে'),
    comm: form => act('admin', 'admin_record_commission', { p_rider: form.dataset.id, p_amount: Math.round(Number(val('cm-amt'))), p_note: val('cm-note') }, 'কমিশন জমা রেকর্ড হয়েছে!'),
    start: async form => { const id = form.dataset.id; const o = await act('rider', 'rider_start', { p_id: id, p_otp: val('otp-' + id) }); if (o && o.ok && o.wait_charge > 0) toast(`রাইড শুরু! অতিরিক্ত ওয়েটিং চার্জ +${money(o.wait_charge)} যুক্ত হয়েছে`); },
    campaign: form => act('admin', 'admin_save_campaign', {
      p_id: form.dataset.id || null, p_title: val('ad-title'), p_body: val('ad-body') || null,
      p_kind: val('ad-kind'), p_target: val('ad-target'), p_media_url: val('ad-media') || null,
      p_cta_text: val('ad-ctat') || null, p_cta_url: val('ad-ctau') || null,
      p_active: $('#ad-active').checked,
      p_starts_at: val('ad-start') ? new Date(val('ad-start')).toISOString() : null,
      p_ends_at: val('ad-end') ? new Date(val('ad-end')).toISOString() : null
    }, 'অ্যাড সেভ ও পাবলিশ হয়েছে!'),
    target: form => act('admin', 'admin_save_target', {
      p_id: form.dataset.id || null, p_title: val('tg-title'), p_period: val('tg-period'),
      p_rides: Math.round(Number(val('tg-rides'))), p_bonus: Math.round(Number(val('tg-bonus'))), p_active: $('#tg-active').checked
    }, 'টার্গেট সেভ হয়েছে!'),
    'cust-reset': form => act('admin', 'admin_reset_customer_pass', { p_phone: form.dataset.id, p_new: val('ar-pass') }, 'পাসওয়ার্ড রিসেট ও আনলক হয়েছে'),
    'rider-reset': form => act('admin', 'admin_reset_rider_pass', { p_rider: form.dataset.id, p_new: val('rr-pass') }, 'রাইডারের পাসওয়ার্ড রিসেট হয়েছে!'),
    fare: form => act('admin', 'admin_edit', { p_id: form.dataset.id, p_km: Number(val('e-km')), p_fare: Math.round(Number(val('e-fare'))) }, 'সেভ হলো'),
    riderfare: form => act('rider', 'rider_fare_request', { p_id: form.dataset.id, p_fare: Math.round(Number(val('rf-new'))) }, 'ভাড়া বাড়ানোর অনুরোধ পাঠানো হয়েছে!'),
    refset: () => act('admin', 'admin_save_ref_settings', { p_enabled: $('#rf-on').checked, p_discount: Math.round(Number(val('rf-amt'))), p_min_fare: Math.round(Number(val('rf-minf'))), p_min_km: Number(val('rf-mink')) }, 'রেফার ও ডিসকাউন্ট শর্তাবলি সেভ হয়েছে!'),
    walletcredit: form => act('admin', 'admin_credit_wallet', { p_phone: form.dataset.id, p_amount: Math.round(Number(val('wc-amt'))) }, 'কাস্টমারের ওয়ালেট ব্যালেন্স আপডেট হয়েছে!'),
    promo: form => act('admin', 'admin_save_promo', {
      p_id: form.dataset.id || null, p_code: val('pm-code').toUpperCase(), p_type: val('pm-type'),
      p_val: Math.round(Number(val('pm-val'))), p_max_disc: Math.round(Number(val('pm-maxd'))),
      p_min_fare: Math.round(Number(val('pm-minf'))), p_max_uses: Math.round(Number(val('pm-uses'))),
      p_active: $('#pm-active').checked, p_expires: val('pm-exp') ? new Date(val('pm-exp')).toISOString() : null,
      p_min_km: Number(val('pm-mink')) || 0, p_allowed_phone: optVal('pm-phone') || null
    }, 'প্রোমো কোড সেভ হয়েছে!'),
    pricingrules: () => act('admin', 'admin_save_pricing_rules', {
      p_night_on: $('#pr-non').checked, p_night_start: Math.round(Number(val('pr-nst'))),
      p_night_end: Math.round(Number(val('pr-nen'))), p_night_type: val('pr-nt'),
      p_night_val: Math.round(Number(val('pr-nv'))), p_free_wait: Math.round(Number(val('pr-fw'))),
      p_wait_per_min: Math.round(Number(val('pr-wpm'))), p_dispatch_km: Number(val('pr-dkm')), p_pod_days: Math.round(Number(val('pr-pod'))) || 7
    }, 'নাইট ও স্মার্ট ডিসপ্যাচ সেটিং সেভ হয়েছে!'),
    tkreply: form => act('admin', 'admin_reply_ticket', { p_id: form.dataset.id, p_status: val('tk-st'), p_reply: val('tk-ans') }, 'উত্তর পাঠানো হয়েছে!'),
    rsupport: async () => {
      const me = S.rider && S.rider.me; if (!me) return;
      await api.rpc('rider', 'create_ticket', { p_role: 'rider', p_name: me.name, p_phone: me.phone, p_category: val('rs-cat'), p_message: val('rs-msg'), p_booking_code: val('rs-code') || null });
      ['rs-code', 'rs-msg'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
      toast('আপনার অভিযোগ সাপোর্ট টিমের কাছে পাঠানো হয়েছে!');
      S.riderTickets = (await api.rpc('rider', 'my_tickets', { p_role: 'rider', p_phone: me.phone })) || []; render();
    },
    settings: () => act('admin', 'admin_save_settings', { p_base_fare: Math.round(Number(val('c-bf'))), p_base_km: Number(val('c-bk')), p_per_km: Number(val('c-pk')), p_max_km: Number(val('c-mk')), p_commission: Number(val('c-cm')), p_phone: val('c-ph'), p_auto: $('#c-auto').checked, p_radius: Number(val('c-rad')) }, 'সেটিং সেভ হলো')
  });
  document.addEventListener('input', e => { if (e.target.id === 'e-km' && e.target.value !== '') $('#e-fare').value = fareFor(Number(e.target.value) || 0); if (e.target.id === 'people-q') { S.peopleQ = e.target.value; render(); } if (e.target.id === 'place-q') { S.placeQ = e.target.value; S.placePage = 0; render(); } });
  document.addEventListener('change', async e => {
    if (e.target.id === 'bulk-places-file' && e.target.files && e.target.files[0]) {
      try {
        toast('ফাইল পড়া হচ্ছে…');
        const parsed = await parsePlacesFile(e.target.files[0]);
        if (!parsed.length) { toast('কোনো বৈধ Name, Latitude, Longitude পাওয়া যায়নি'); return; }
        S.bulkPlaces = parsed; openBulkPlacesModal();
        toast(`${parsed.length}টি জায়গা পাওয়া গেছে!`);
      } catch (err) { toast(msg(err)); }
      return;
    }
        const podId = e.target.dataset && e.target.dataset.pod;
    if (podId && e.target.files && e.target.files[0]) {
      try { S.podDraft = S.podDraft || {}; S.podDraft[podId] = await compressImage(e.target.files[0], 480); toast('ডেলিভারি প্রুফ ছবি যুক্ত হয়েছে!'); render(); }
      catch (err) { toast(msg(err)); }
      return;
    }
    if (e.target.id === 'rp-photo' && e.target.files && e.target.files[0]) {
      try { S.riderPhotoDraft = await compressImage(e.target.files[0], 160); toast('ছবি সিলেক্ট হয়েছে — পরিবর্তন অনুরোধ পাঠান বাটনে চাপুন'); render(); }
      catch (err) { toast(msg(err)); }
    }
  });
  window.addEventListener('hashchange', () => { if (route() !== 'rider') gpsSync(false); });

})();
