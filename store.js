/* Data layer: Live (Supabase) অথবা Demo (এই browser-এর ভেতরে) */
(function () {
  'use strict';
  const cfg = window.VIRA_CONFIG || {};
  const V = window.V = window.V || {};
  const mem = {};
  const ls = {
    get(k) { try { const v = localStorage.getItem(k); return v === null ? (mem[k] ?? null) : v; } catch (e) { return mem[k] ?? null; } },
    set(k, v) { mem[k] = v; try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
    del(k) { delete mem[k]; try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };
  window.viraLS = ls;

  /* ---------------- LIVE ---------------- */
  function liveApi() {
    let lib;
    const clients = {};
    function load() {
      if (window.supabase) return Promise.resolve();
      return lib || (lib = new Promise((ok, no) => {
        const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js';
        s.onload = ok;
        s.onerror = () => { lib = null; s.remove(); no(new Error('network')); };
        document.head.appendChild(s);
      }));
    }
    async function client(role) {
      await load();
      const keep = role !== 'customer';
      return clients[role] || (clients[role] = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY, {
        auth: { storageKey: 'vira-' + role, persistSession: keep, autoRefreshToken: keep, detectSessionInUrl: false }
      }));
    }
    return {
      mode: 'live',
      async rpc(role, fn, args) {
        const c = await client(role);
        const { data, error } = await c.rpc(fn, args || {});
        if (error) throw new Error(error.message || 'network');
        return data;
      },
      async login(role, email, password) {
        const c = await client(role);
        const { error } = await c.auth.signInWithPassword({ email, password });
        if (error) throw new Error(error.message);
      },
      async register(email, password) {
        const c = await client('rider');
        const { data, error } = await c.auth.signUp({ email, password });
        if (error) throw new Error(error.message);
        if (!data.session) throw new Error('confirm_email');
      },
      async hasSession(role) {
        const c = await client(role);
        const { data } = await c.auth.getSession();
        return !!data.session;
      },
      async logout(role) { const c = await client(role); await c.auth.signOut(); },
      async subscribe(role, tables, onChange) {
        try {
          const c = await client(role);
          let t;
          const bump = () => { clearTimeout(t); t = setTimeout(() => { try { onChange(); } catch (e) {} }, 400); };
          let ch = c.channel('vira-rt-' + role);
          (tables || ['bookings']).forEach(tb => {
            ch = ch.on('postgres_changes', { event: '*', schema: 'public', table: tb }, bump);
          });
          ch.subscribe();
          return () => { try { c.removeChannel(ch); } catch (e) {} };
        } catch (e) { return () => {}; }
      }
    };
  }

  /* ---------------- DEMO ---------------- */
  function demoApi() {
    const KEY = 'vira_demo_v2';
    const uid = () => 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const now = () => new Date().toISOString();
    const fail = (m) => { throw new Error(m); };
    const OPEN = ['new', 'forwarded', 'accepted', 'started'];
    function seed() {
      const s = {
        rev: 1, seq: 1001,
        settings: { base_fare: 20, base_km: 2, per_km: 8, max_km: 30, commission_pct: 15, phone: '9332773228', auto_forward: false, daily_target: 10, daily_bonus: 100, free_wait_mins: 5, wait_per_min: 2, ref_enabled: true, ref_discount: 10, ref_min_fare: 30, ref_min_km: 2, night_enabled: false, night_start: 22, night_end: 5, night_type: 'percent', night_val: 20, dispatch_radius_km: 5, pod_expiry_days: 7,
          center_lat: 22.071444, center_lng: 87.336914, radius_km: 30,
          places: [{ n: 'বেলদা স্টেশন', lat: 22.071444, lng: 87.336914 }, { n: 'বেলদা কলেজ', lat: 22.0753023, lng: 87.3296615 }] },
        locations: {},
        customers: [{ name: 'Demo Customer', phone: '9000000099', referral_code: 'VRDM1099', ref_balance: 20, password: 'Demo1234', failed: 0, locked_until: 0, token: uid(), created_at: now() }],
        referrals: [],
        campaigns: [{ id: 'demo-ad-1', title: 'স্বাগতম অফার! প্রথম রাইডে ₹১০ ছাড়', body: 'বন্ধুদের রেফার করুন আর প্রতি রাইডে বাঁচান। সীমিত সময়ের অফার!', kind: 'banner', target: 'customer', media_url: '', cta_text: 'এখনই কল করুন', cta_url: 'tel:+919332773228', active: true, starts_at: null, ends_at: null, views: 24, clicks: 6, created_at: now() }],
        targets: [{ id: 'demo-t1', title: 'দৈনিক বোনাস', period: 'daily', target_rides: 10, bonus_amount: 100, active: true, created_at: now() }],
        promos: [{ id: 'demo-p1', code: 'VIRA10', discount_type: 'flat', discount_val: 10, max_discount: 50, min_fare: 20, max_uses: 100, used_count: 0, active: true, expires_at: null, created_at: now() }],
        reset_otps: [],
        tickets: [],
        commission_payments: [{ id: 'cp1', rider_id: 'demo-r1', amount: 20, note: 'ক্যাশ জমা', created_at: now() }],
        riders: [1, 2, 3].map(n => ({ id: 'demo-r' + n, name: 'Demo Rider ' + n, phone: '900000000' + n, vehicle_no: 'WB-34-VR-100' + n,
          upi_id: n === 1 ? 'virarider1@upi' : '', bike_model: n === 1 ? 'Honda Shine (Black)' : 'Hero Splendor', dl_no: n === 1 ? 'WB34-2021004512' : '', verified: n === 1,
          approved: n < 3, blocked: false, online: n < 3, online_since: n < 3 ? now() : null, online_mins_today: n === 1 ? 85 : 30, created_at: now() })),
        bookings: []
      };
      add(s, { p_name: 'Demo Customer', p_phone: '9000000099', p_pickup: 'বেলদা স্টেশন', p_drop: 'বেলদা কলেজ', p_km: 1.2, p_mins: 4,
        p_lat: 22.071444, p_lng: 87.336914, p_dlat: 22.0753023, p_dlng: 87.3296615 });
      return s;
    }
    const fare = (st, km) => km <= st.base_km ? st.base_fare : Math.max(st.base_fare, Math.round(km * st.per_km));
    function add(s, a) {
      const b = { id: uid(), token: uid(), code: 'VR-' + s.seq++, customer_name: a.p_name, phone: a.p_phone, pickup: a.p_pickup,
        pickup_lat: a.p_lat, pickup_lng: a.p_lng, drop_loc: a.p_drop, drop_lat: a.p_dlat, drop_lng: a.p_dlng, minutes: a.p_mins || 0,
        pay_pref: a.p_pay === 'upi' ? 'upi' : 'cash', arrived_at: null, km: a.p_km, fare: fare(s.settings, a.p_km),
        scheduled_at: a.p_when || null, note: a.p_note || null, ref_phone: a.p_ref || null,
        status: 'new', offered_to: null, rider_id: null, pay_mode: null, commission: 0,
        rating: null, otp: String(Math.floor(1000 + Math.random() * 9000)), tries: 0, skipped: [], created_at: now() };
      s.bookings.unshift(b);
      return b;
    }
    function read() {
      try { const s = JSON.parse(ls.get(KEY)); if (s && s.settings) return s; } catch (e) { /* reseed */ }
      const s = seed(); ls.set(KEY, JSON.stringify(s)); return s;
    }
    const session = (role) => ls.get('vira_demo_session_' + role);

    const fns = {
      get_settings: s => s.settings,
      customer_register(s, a) {
        const name = String(a.p_name || '').trim(), phone = String(a.p_phone || '').trim(), pw = String(a.p_password || '');
        const email = String(a.p_email || '').trim() || null, dob = String(a.p_dob || '').trim() || null;
        const address = String(a.p_address || '').trim() || null, emergency_contact = String(a.p_emergency || '').trim() || null;
        if (name.length < 2 || name.length > 60) fail('bad_name');
        if (!/^[6-9]\d{9}$/.test(phone)) fail('bad_phone');
        if (pw.length < 8 || pw.length > 72 || !/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) fail('weak_pass');
        s.customers = s.customers || [];
        if (s.customers.some(c => c.phone === phone)) fail('customer_exists');
        const tok = uid();
        s.customers.push({ name, phone, email, dob, address, emergency_contact, photo_url: null, password: pw, failed: 0, locked_until: 0, token: tok, created_at: now() });
        return { name, phone, token: tok, email, dob, address, emergency_contact, photo_url: null };
      },
      customer_profile(s, a) {
        const c = (s.customers || []).find(x => x.phone === String(a.p_phone || '').trim() && x.token === a.p_token);
        if (!c) return null;
        return { name: c.name, phone: c.phone, email: c.email || null, dob: c.dob || null, address: c.address || null, emergency_contact: c.emergency_contact || null, photo_url: c.photo_url || null, referral_code: c.referral_code || 'VRDEMO01', ref_balance: c.ref_balance || 0 };
      },
      customer_update_profile(s, a) {
        const c = (s.customers || []).find(x => x.phone === String(a.p_phone || '').trim() && x.token === a.p_token);
        if (!c) fail('bad_login');
        const nm = String(a.p_name || '').trim(); if (nm.length < 2 || nm.length > 60) fail('bad_name');
        c.name = nm;
        c.email = String(a.p_email || '').trim() || null;
        c.dob = String(a.p_dob || '').trim() || null;
        c.address = String(a.p_address || '').trim() || null;
        c.emergency_contact = String(a.p_emergency || '').trim() || null;
        if (a.p_photo !== undefined && a.p_photo !== null) c.photo_url = String(a.p_photo || '').trim() || null;
        return { name: c.name, phone: c.phone, token: c.token, email: c.email, dob: c.dob, address: c.address, emergency_contact: c.emergency_contact, photo_url: c.photo_url };
      },
      customer_login(s, a) {
        const phone = String(a.p_phone || '').trim(), pw = String(a.p_password || '');
        const c = (s.customers || []).find(x => x.phone === phone);
        if (!c) return { ok: false, error: 'bad_login' };
        if (c.locked_until && c.locked_until > Date.now()) return { ok: false, error: 'account_locked' };
        if (c.password !== pw) {
          c.failed = (c.failed || 0) + 1;
          if (c.failed >= 5) { c.failed = 0; c.locked_until = Date.now() + 15 * 60000; return { ok: false, error: 'account_locked' }; }
          return { ok: false, error: 'bad_login' };
        }
        c.failed = 0; c.locked_until = 0; c.token = uid();
        return { ok: true, name: c.name, phone: c.phone, token: c.token, email: c.email || null, dob: c.dob || null, address: c.address || null, emergency_contact: c.emergency_contact || null, photo_url: c.photo_url || null };
      },
      customer_change_password(s, a) {
        const phone = String(a.p_phone || '').trim(), oldPw = String(a.p_old || ''), newPw = String(a.p_new || '');
        const c = (s.customers || []).find(x => x.phone === phone && x.token === a.p_token);
        if (!c) fail('bad_login');
        if (c.password !== oldPw) fail('old_pass_wrong');
        if (newPw.length < 8 || newPw.length > 72 || !/[A-Za-z]/.test(newPw) || !/[0-9]/.test(newPw)) fail('weak_pass');
        c.password = newPw; c.token = uid();
        return { name: c.name, phone: c.phone, token: c.token };
      },
      create_booking(s, a, role) {
        if (!/^[6-9]\d{9}$/.test(a.p_phone)) fail('bad_phone');
        const st = s.settings;
        if ([a.p_lat, a.p_lng, a.p_dlat, a.p_dlng].some(v => typeof v !== 'number')) fail('bad_place');
        if (V.straightKm({ lat: st.center_lat, lng: st.center_lng }, { lat: a.p_lat, lng: a.p_lng }) > st.radius_km) fail('outside_area');
        const straight = V.straightKm({ lat: a.p_lat, lng: a.p_lng }, { lat: a.p_dlat, lng: a.p_dlng });
        if (straight < 0.05) fail('same_place');
        if (!(a.p_km > 0) || a.p_km < straight * 0.7 - 0.5 || a.p_km > straight * 4 + 5) fail('bad_km');
        if (a.p_km > st.max_km) fail('too_far');
        if (a.p_ref && (!/^[6-9]\d{9}$/.test(a.p_ref) || a.p_ref === a.p_phone)) fail('bad_ref');
        if (a.p_when && (new Date(a.p_when) < Date.now() - 600000 || new Date(a.p_when) > Date.now() + 30 * 86400000)) fail('bad_time');
        if (role !== 'admin' && s.bookings.filter(b => b.phone === a.p_phone && OPEN.includes(b.status) && Date.now() - new Date(b.created_at) < 3600000).length >= 3) fail('too_many');
        const b = add(s, a);
        return { id: b.id, token: b.token, code: b.code, fare: b.fare };
      },
      track_booking(s, a) {
        const b = s.bookings.find(x => x.id === a.p_id && x.token === a.p_token);
        if (!b) return null;
        const r = s.riders.find(x => x.id === b.rider_id);
        const show = r && ['accepted', 'started', 'completed'].includes(b.status);
        return { ...b, token: undefined, otp: ['new', 'forwarded', 'accepted'].includes(b.status) ? b.otp : null,
          rider: show ? Object.assign({ name: r.name, phone: b.status !== 'completed' ? r.phone : null, vehicle_no: r.vehicle_no, bike_model: r.bike_model || '', verified: !!r.verified, photo_url: r.photo_url || null },
            b.status !== 'completed' && s.locations[r.id] ? { lat: s.locations[r.id].lat, lng: s.locations[r.id].lng, loc_at: s.locations[r.id].at } : {}) : null };
      },
      customer_cancel(s, a) {
        const b = s.bookings.find(x => x.id === a.p_id && x.token === a.p_token);
        if (!b || !['new', 'forwarded', 'accepted'].includes(b.status)) return false;
        b.status = 'cancelled'; b.cancelled_by = 'customer'; return true;
      },
      customer_accept_fare(s, a) {
        const b = s.bookings.find(x => x.id === a.p_id && x.token === a.p_token);
        if (!b || !b.fare_req_amount || !['new', 'forwarded'].includes(b.status)) return false;
        b.fare = Number(b.fare_req_amount); b.fare_req_amount = null; return true;
      },
      rider_fare_request(s, a) {
        const r = me(s), b = s.bookings.find(x => x.id === a.p_id);
        if (!b || b.status !== 'forwarded' || !(Number(a.p_fare) > 0)) return false;
        b.fare_req_amount = Math.round(Number(a.p_fare)); b.fare_req_rider = r.name; b.fare_req_at = now(); return true;
      },
      rate_booking(s, a) {
        const b = s.bookings.find(x => x.id === a.p_id && x.token === a.p_token);
        if (!b || b.status !== 'completed' || b.rating) return false;
        b.rating = a.p_stars; return true;
      },
      app_role: (s, a, role) => session(role) ? role : 'none',

      admin_version: s => String(s.rev),
      get_campaigns(s, a) {
        const tgt = a.p_target || 'customer', t = Date.now();
        return (s.campaigns || []).filter(c => c.active && (c.target === tgt || c.target === 'both') && (!c.starts_at || new Date(c.starts_at) <= t) && (!c.ends_at || new Date(c.ends_at) >= t));
      },
      campaign_hit(s, a) {
        const c = (s.campaigns || []).find(x => x.id === a.p_id && x.active);
        if (!c) return false;
        if (a.p_event === 'click') c.clicks = (c.clicks || 0) + 1; else c.views = (c.views || 0) + 1;
        return true;
      },
      admin_save_campaign(s, a) {
        const title = String(a.p_title || '').trim();
        if (title.length < 2 || title.length > 120) fail('bad_settings');
        if (!['popup', 'banner', 'video', 'ticker'].includes(a.p_kind) || !['customer', 'rider', 'both'].includes(a.p_target)) fail('bad_settings');
        s.campaigns = s.campaigns || [];
        const data = { title, body: String(a.p_body || '').trim() || null, kind: a.p_kind, target: a.p_target,
          media_url: String(a.p_media_url || '').trim() || null, cta_text: String(a.p_cta_text || '').trim() || null,
          cta_url: String(a.p_cta_url || '').trim() || null, active: !!a.p_active, starts_at: a.p_starts_at || null, ends_at: a.p_ends_at || null };
        if (a.p_id) {
          const c = s.campaigns.find(x => x.id === a.p_id);
          if (!c) return null;
          Object.assign(c, data); return c;
        }
        const c = Object.assign({ id: uid(), views: 0, clicks: 0, created_at: now() }, data);
        s.campaigns.unshift(c); return c;
      },
      admin_toggle_campaign(s, a) {
        const c = (s.campaigns || []).find(x => x.id === a.p_id);
        if (!c) return false;
        c.active = !!a.p_active; return true;
      },
      admin_delete_campaign(s, a) {
        s.campaigns = (s.campaigns || []).filter(x => x.id !== a.p_id); return true;
      },
      rider_update_profile(s, a) {
        const r = s.riders.find(x => x.id === session('rider')); if (!r) return false;
        r.upi_id = String(a.p_upi || '').trim() || null;
        r.bike_model = String(a.p_bike || '').trim() || null;
        r.dl_no = String(a.p_dl || '').trim().toUpperCase() || null;
        return true;
      },
      rider_request_profile_update(s, a) {
        const r = s.riders.find(x => x.id === session('rider')); if (!r) return false;
        const req = {
          name: String(a.p_name || '').trim() || null,
          vehicle_no: String(a.p_vehicle || '').trim().toUpperCase() || null,
          upi_id: String(a.p_upi || '').trim() || null,
          bike_model: String(a.p_bike || '').trim() || null,
          dl_no: String(a.p_dl || '').trim().toUpperCase() || null,
          email: String(a.p_email || '').trim() || null,
          dob: String(a.p_dob || '').trim() || null,
          address: String(a.p_address || '').trim() || null,
          emergency_contact: String(a.p_emergency || '').trim() || null
        };
        if (a.p_photo !== undefined && a.p_photo !== null) req.photo_url = String(a.p_photo || '').trim() || null;
        r.pending_profile = req; r.pending_profile_at = now(); r.pending_reject_reason = null;
        return true;
      },
      admin_review_rider_profile(s, a) {
        const r = s.riders.find(x => x.id === a.p_rider); if (!r || !r.pending_profile) return false;
        const req = r.pending_profile;
        if (a.p_approve) {
          if (req.name) r.name = req.name;
          if (req.vehicle_no) r.vehicle_no = req.vehicle_no;
          ['upi_id', 'bike_model', 'dl_no', 'email', 'dob', 'address', 'emergency_contact', 'photo_url'].forEach(k => { if (k in req) r[k] = req[k]; });
          r.pending_profile = null; r.pending_profile_at = null; r.pending_reject_reason = null;
        } else {
          r.pending_profile = null; r.pending_profile_at = null;
          r.pending_reject_reason = String(a.p_reason || '').trim() || 'অ্যাডমিন অনুমোদন করেননি';
        }
        return true;
      },
      admin_verify_rider(s, a) {
        const r = s.riders.find(x => x.id === a.p_rider); if (!r) return false;
        r.verified = !!a.p_verified; return true;
      },
      admin_record_commission(s, a) {
        const amt = Math.round(Number(a.p_amount) || 0);
        if (amt <= 0) fail('bad_settings');
        s.commission_payments = s.commission_payments || [];
        s.commission_payments.unshift({ id: uid(), rider_id: a.p_rider, amount: amt, note: String(a.p_note || '').trim() || null, created_at: now() });
        return true;
      },
      admin_save_target(s, a) {
        const title = String(a.p_title || '').trim(), rides = Math.round(Number(a.p_rides) || 0), bonus = Math.round(Number(a.p_bonus) || 0);
        if (title.length < 2 || !['daily', 'weekly'].includes(a.p_period) || rides < 1 || bonus < 0) fail('bad_settings');
        s.targets = s.targets || [];
        const d = { title, period: a.p_period, target_rides: rides, bonus_amount: bonus, active: !!a.p_active };
        if (a.p_id) { const t = s.targets.find(x => x.id === a.p_id); if (!t) return null; Object.assign(t, d); return t; }
        const t = Object.assign({ id: uid(), created_at: now() }, d); s.targets.unshift(t); return t;
      },
      admin_toggle_target(s, a) { const t = (s.targets || []).find(x => x.id === a.p_id); if (!t) return false; t.active = !!a.p_active; return true; },
      admin_delete_target(s, a) { s.targets = (s.targets || []).filter(x => x.id !== a.p_id); return true; },
      admin_save_ref_settings(s, a) {
        const d = Math.round(Number(a.p_discount) || 0);
        if (d < 0 || d > 500) fail('bad_settings');
        s.settings.ref_enabled = !!a.p_enabled; s.settings.ref_discount = d;
        s.settings.ref_min_fare = Math.max(0, Number(a.p_min_fare) || 0);
        s.settings.ref_min_km = Math.max(0, Number(a.p_min_km) || 0);
        return true;
      },
      admin_review_referral(s, a) {
        const rf = (s.referrals || []).find(x => x.id === a.p_id); if (!rf || rf.status !== 'pending') return false;
        if (a.p_approve) {
          const amt = Math.max(0, Number(a.p_amount ?? rf.reward_amount) || 0);
          rf.status = 'approved'; rf.reward_amount = amt;
          const c = (s.customers || []).find(x => x.phone === rf.referrer_phone);
          if (c) c.ref_balance = (c.ref_balance || 0) + amt;
        } else { rf.status = 'rejected'; rf.reward_amount = 0; }
        return true;
      },
      admin_credit_wallet(s, a) {
        const c = (s.customers || []).find(x => x.phone === String(a.p_phone || '').trim()); if (!c) return false;
        c.ref_balance = Math.max(0, (c.ref_balance || 0) + Math.round(Number(a.p_amount) || 0)); return true;
      },
      validate_promo(s, a) {
        const cd = String(a.p_code || '').trim().toUpperCase(), fare = Number(a.p_fare) || 0;
        const pr = (s.promos || []).find(x => x.code.toUpperCase() === cd);
        if (!pr || !pr.active) return { ok: false, error: 'এই প্রোমো কোডটি চালু নেই' };
        if (pr.expires_at && new Date(pr.expires_at) < Date.now()) return { ok: false, error: 'প্রোমো কোডের মেয়াদ শেষ হয়েছে' };
        if (pr.max_uses > 0 && pr.used_count >= pr.max_uses) return { ok: false, error: 'প্রোমো কোডের সীমা শেষ হয়েছে' };
        if (fare < pr.min_fare) return { ok: false, error: 'সর্বনিম্ন ভাড়া ₹' + pr.min_fare + ' হতে হবে' };
        let disc = pr.discount_type === 'percent' ? Math.min(pr.max_discount, Math.round(fare * pr.discount_val / 100)) : pr.discount_val;
        disc = Math.max(0, Math.min(disc, Math.max(0, fare - 10)));
        return { ok: true, code: pr.code, discount: disc, type: pr.discount_type, val: pr.discount_val };
      },
      admin_save_promo(s, a) {
        const cd = String(a.p_code || '').trim().toUpperCase(), val = Math.round(Number(a.p_val) || 0);
        if (cd.length < 3 || !/^[A-Z0-9_-]+$/.test(cd) || val < 1) fail('bad_settings');
        s.promos = s.promos || [];
        const d = { code: cd, discount_type: a.p_type === 'percent' ? 'percent' : 'flat', discount_val: val, max_discount: Math.max(1, Number(a.p_max_disc) || 50), min_fare: Math.max(0, Number(a.p_min_fare) || 0), max_uses: Math.max(0, Number(a.p_max_uses) || 100), active: !!a.p_active, expires_at: a.p_expires || null };
        if (a.p_id) { const pr = s.promos.find(x => x.id === a.p_id); if (!pr) return null; Object.assign(pr, d); return pr; }
        const pr = Object.assign({ id: uid(), used_count: 0, created_at: now() }, d); s.promos.unshift(pr); return pr;
      },
      admin_toggle_promo(s, a) { const pr = (s.promos || []).find(x => x.id === a.p_id); if (!pr) return false; pr.active = !!a.p_active; return true; },
      admin_delete_promo(s, a) { s.promos = (s.promos || []).filter(x => x.id !== a.p_id); return true; },
      admin_save_pricing_rules(s, a) {
        Object.assign(s.settings, { night_enabled: !!a.p_night_on, night_start: Number(a.p_night_start) || 22, night_end: Number(a.p_night_end) || 5, night_type: a.p_night_type === 'flat' ? 'flat' : 'percent', night_val: Number(a.p_night_val) || 0, free_wait_mins: Number(a.p_free_wait) || 5, wait_per_min: Number(a.p_wait_per_min) || 0, dispatch_radius_km: Number(a.p_dispatch_km) || 5 });
        return true;
      },
      customer_request_reset_otp(s, a) {
        const ph = String(a.p_phone || '').trim();
        if (!/^[6-9]\d{9}$/.test(ph)) fail('bad_phone');
        if (!(s.customers || []).some(c => c.phone === ph)) return { ok: false, error: 'এই নম্বরে কোনো অ্যাকাউন্ট পাওয়া যায়নি' };
        s.reset_otps = (s.reset_otps || []).filter(x => x.phone !== ph);
        s.reset_otps.unshift({ phone: ph, otp: String(Math.floor(100000 + Math.random() * 900000)), expires_at: new Date(Date.now() + 600000).toISOString(), tries: 0, created_at: now() });
        return { ok: true };
      },
      customer_reset_password_otp(s, a) {
        const ph = String(a.p_phone || '').trim(), pw = String(a.p_new || '');
        if (pw.length < 8 || pw.length > 72 || !/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) fail('weak_pass');
        const rec = (s.reset_otps || []).find(x => x.phone === ph);
        if (!rec || new Date(rec.expires_at) < Date.now()) return { ok: false, error: 'OTP-র মেয়াদ শেষ হয়েছে, আবার OTP নিন' };
        if (rec.otp !== String(a.p_otp || '').trim()) { rec.tries++; return { ok: false, error: 'wrong_otp' }; }
        const c = (s.customers || []).find(x => x.phone === ph); if (!c) return { ok: false, error: 'bad_login' };
        c.password = pw; c.failed = 0; c.locked_until = 0; c.token = uid();
        s.reset_otps = (s.reset_otps || []).filter(x => x.phone !== ph);
        return { ok: true, name: c.name, phone: c.phone, token: c.token, email: c.email || null, dob: c.dob || null, address: c.address || null, emergency_contact: c.emergency_contact || null, photo_url: c.photo_url || null };
      },
      create_ticket(s, a) {
        const msg = String(a.p_message || '').trim(), cat = String(a.p_category || '').trim();
        if (msg.length < 3 || cat.length < 2) fail('bad_note');
        s.tickets = s.tickets || [];
        const tk = { id: uid(), ticket_no: 'SUP-' + (101 + s.tickets.length), role: a.p_role, user_name: a.p_name, user_phone: a.p_phone, booking_code: a.p_booking_code || null, category: cat, message: msg, status: 'open', admin_reply: null, replied_at: null, created_at: now() };
        s.tickets.unshift(tk); return tk;
      },
      my_tickets: (s, a) => (s.tickets || []).filter(t => t.role === a.p_role && t.user_phone === a.p_phone),
      admin_reply_ticket(s, a) {
        const t = (s.tickets || []).find(x => x.id === a.p_id); if (!t) return false;
        t.status = a.p_status; t.admin_reply = String(a.p_reply || '').trim() || null; t.replied_at = now(); return true;
      },
      admin_data: s => ({ settings: s.settings, campaigns: s.campaigns || [], targets: s.targets || [], promos: s.promos || [], referrals: s.referrals || [], reset_otps: (s.reset_otps || []).filter(o => new Date(o.expires_at) > Date.now()), tickets: s.tickets || [], commission_payments: s.commission_payments || [], customers: (s.customers || []).map(c => ({ phone: c.phone, name: c.name, email: c.email || null, dob: c.dob || null, address: c.address || null, emergency_contact: c.emergency_contact || null, photo_url: c.photo_url || null, referral_code: c.referral_code || 'VRDEMO01', referred_by: c.referred_by || null, ref_balance: c.ref_balance || 0, created_at: c.created_at, locked_until: c.locked_until ? new Date(c.locked_until).toISOString() : null, failed_attempts: c.failed || 0 })), riders: s.riders, bookings: s.bookings.map(b => ({ ...b, token: undefined, skips: b.skipped.length })) }),
      admin_user_history(s, a) {
        const list = a.p_kind === 'rider' ? s.bookings.filter(b => b.rider_id === a.p_key) : s.bookings.filter(b => b.phone === a.p_key);
        return list.map(b => { const r = s.riders.find(x => x.id === b.rider_id); return { ...b, token: undefined, otp: undefined, rider_name: r ? r.name : '' }; });
      },
      admin_reset_rider_pass(s, a) {
        const pw = String(a.p_new || '');
        if (pw.length < 6 || pw.length > 72) fail('weak_pass');
        return s.riders.some(x => x.id === a.p_rider);
      },
      admin_reset_customer_pass(s, a) {
        const pw = String(a.p_new || '');
        if (pw.length < 8 || pw.length > 72 || !/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) fail('weak_pass');
        const c = (s.customers || []).find(x => x.phone === String(a.p_phone || '').trim());
        if (!c) return false;
        c.password = pw; c.failed = 0; c.locked_until = 0; c.token = uid();
        return true;
      },
      admin_locations: s => Object.entries(s.locations).map(([id, l]) => ({ id, ...l })),
      admin_save_places(s, a) {
        if (!Array.isArray(a.p_places) || a.p_places.length > 1000 || a.p_places.some(x => !String(x.n || '').trim() || typeof x.lat !== 'number' || typeof x.lng !== 'number')) fail('bad_settings');
        s.settings.places = a.p_places.map(x => ({ n: String(x.n).trim(), lat: x.lat, lng: x.lng })); return true;
      },
      admin_forward(s, a) {
        const b = s.bookings.find(x => x.id === a.p_id);
        if (a.p_rider && !s.riders.some(r => r.id === a.p_rider && r.approved && !r.blocked)) fail('bad_rider');
        if (!b || !['new', 'forwarded', 'accepted'].includes(b.status)) return false;
        Object.assign(b, { status: 'forwarded', offered_to: a.p_rider || null, rider_id: null, tries: 0, skipped: [], arrived_at: null, forwarded_at: now() }); return true;
      },
      admin_edit(s, a) {
        const b = s.bookings.find(x => x.id === a.p_id);
        if (!(a.p_km > 0 && a.p_km <= 500 && a.p_fare >= 0)) fail('bad_km');
        if (!b || !OPEN.includes(b.status)) return false;
        b.km = a.p_km; b.fare = a.p_fare; return true;
      },
      admin_cancel(s, a) {
        const b = s.bookings.find(x => x.id === a.p_id);
        if (!b || !OPEN.includes(b.status)) return false;
        b.status = 'cancelled'; b.cancelled_by = 'admin'; return true;
      },
      admin_complete(s, a) {
        const b = s.bookings.find(x => x.id === a.p_id);
        if (!b || !['accepted', 'started'].includes(b.status)) return false;
        Object.assign(b, { status: 'completed', completed_at: now(), pay_mode: a.p_pay === 'upi' ? 'upi' : 'cash',
          commission: b.rider_id ? Math.round(b.fare * s.settings.commission_pct / 100) : 0 }); return true;
      },
      admin_set_rider(s, a) {
        const r = s.riders.find(x => x.id === a.p_rider);
        if (!r) return false;
        r.approved = a.p_approved; r.blocked = a.p_blocked;
        if (a.p_blocked || !a.p_approved) {
          r.online = false;
          delete s.locations[r.id];
          s.bookings.forEach(b => {
            if ((b.rider_id === r.id && b.status === 'accepted') || (b.offered_to === r.id && b.status === 'forwarded'))
              Object.assign(b, { status: 'new', rider_id: null, offered_to: null, arrived_at: null });
          });
        }
        return true;
      },
      admin_save_settings(s, a) {
        if (!/^[6-9]\d{9}$/.test(a.p_phone) || [a.p_base_fare, a.p_base_km, a.p_per_km, a.p_commission].some(v => !(v >= 0)) || !(a.p_max_km > 0) || a.p_commission > 100 || !(a.p_radius >= 1 && a.p_radius <= 200)) fail('bad_settings');
        s.settings = { ...s.settings, radius_km: a.p_radius, base_fare: a.p_base_fare, base_km: a.p_base_km, per_km: a.p_per_km, max_km: a.p_max_km,
          commission_pct: a.p_commission, phone: a.p_phone, auto_forward: a.p_auto }; return true;
      },

      rider_register(s, a) {
        if (!/^[6-9]\d{9}$/.test(a.p_phone)) fail('bad_phone');
        if (s.riders.some(r => r.phone === a.p_phone)) fail('phone_used');
        const r = { id: uid(), name: a.p_name, phone: a.p_phone, vehicle_no: a.p_vehicle.toUpperCase(), approved: false, blocked: false, online: false, created_at: now() };
        s.riders.push(r); ls.set('vira_demo_session_rider', r.id); return true;
      },
      rider_set_online(s, a) {
        const r = me(s); r.online = a.p_on;
        if (!a.p_on && !s.bookings.some(b => b.rider_id === r.id && ['accepted', 'started'].includes(b.status))) delete s.locations[r.id];
        return true;
      },
      rider_ping(s, a) {
        const r = me(s);
        if (!r.online && !s.bookings.some(b => b.rider_id === r.id && ['accepted', 'started'].includes(b.status))) return false;
        s.locations[r.id] = { lat: a.p_lat, lng: a.p_lng, at: now() }; return true;
      },
      rider_arrived(s, a) {
        const r = me(s), b = s.bookings.find(x => x.id === a.p_id && x.rider_id === r.id && x.status === 'accepted' && !x.arrived_at);
        if (!b) return false;
        b.arrived_at = now(); return true;
      },
      rider_home(s) {
        const r = s.riders.find(x => x.id === session('rider'));
        if (!r) return null;
        const ok = r.approved && !r.blocked;
        const pub = b => ({ ...b, token: undefined, otp: undefined, phone: undefined, customer_name: undefined, ref_phone: undefined, direct: b.offered_to === r.id });
        const hist = s.bookings.filter(b => b.rider_id === r.id && b.status === 'completed').sort((x, y) => y.completed_at.localeCompare(x.completed_at));
        const totComm = hist.reduce((t, b) => t + (b.commission || 0), 0);
        const pays = (s.commission_payments || []).filter(p => p.rider_id === r.id);
        const paidComm = pays.reduce((t, p) => t + (p.amount || 0), 0);
        const skips = s.bookings.filter(b => (b.skipped || []).includes(r.id)).length;
        const acc = s.bookings.filter(b => b.rider_id === r.id && ['accepted', 'started', 'completed'].includes(b.status)).length;
        const lb = s.riders.filter(x => x.approved && !x.blocked).map(x => {
          const d = s.bookings.filter(b => b.rider_id === x.id && b.status === 'completed');
          const rt = d.filter(b => b.rating);
          return { name: x.name, rides: d.length, rating: rt.length ? Number((rt.reduce((a, b) => a + b.rating, 0) / rt.length).toFixed(1)) : 0, is_me: x.id === r.id };
        }).sort((a, b) => b.rides - a.rides || b.rating - a.rating).slice(0, 5);
        return {
          me: r, admin_phone: s.settings.phone,
          target: { free_wait: s.settings.free_wait_mins || 5 },
          targets: (s.targets || []).filter(t => t.active),
          wallet: { total: totComm, paid: paidComm, due: Math.max(0, totComm - paidComm), payments: pays.slice(0, 20) },
          stats: { accepted: acc, skipped: skips, online_mins: (r.online_mins_today || 0) },
          leaderboard: lb,
          offers: s.bookings.filter(b => ok && r.online && (b.status === 'forwarded' || (b.status === 'new' && !b.scheduled_at && Date.now() - new Date(b.created_at) >= 10000)) && (!b.offered_to || b.offered_to === r.id) && !b.skipped.includes(r.id)).map(b => ({ ...pub(b), customer_name: b.customer_name, phone: b.phone, forwarded_at: b.forwarded_at || new Date(new Date(b.created_at).getTime() + 10000).toISOString(), fare_req_amount: b.fare_req_amount, fare_req_rider: b.fare_req_rider })).reverse(),
          active: s.bookings.filter(b => ok && b.rider_id === r.id && ['accepted', 'started'].includes(b.status)).map(b => ({ ...b, token: undefined, otp: undefined })),
          history: hist
        };
      },
      rider_accept(s, a) {
        const r = me(s), b = s.bookings.find(x => x.id === a.p_id);
        if (!r.online) return { ok: false, error: 'offline' };
        if (!b || b.status !== 'forwarded' || (b.offered_to && b.offered_to !== r.id)) return { ok: false, error: 'taken' };
        const soon = x => !x.scheduled_at || new Date(x.scheduled_at) < Date.now() + 3600000;
        if (soon(b) && s.bookings.some(x => x.rider_id === r.id && (x.status === 'started' || (x.status === 'accepted' && soon(x))))) return { ok: false, error: 'busy' };
        b.status = 'accepted'; b.rider_id = r.id; return { ok: true };
      },
      rider_skip(s, a) {
        const r = me(s), b = s.bookings.find(x => x.id === a.p_id);
        if (!b || b.status !== 'forwarded' || (b.offered_to && b.offered_to !== r.id)) return false;
        b.skipped.push(r.id);
        if (b.offered_to === r.id) { b.status = 'new'; b.offered_to = null; }
        return true;
      },
      rider_release(s, a) {
        const r = me(s), b = s.bookings.find(x => x.id === a.p_id && x.rider_id === r.id && x.status === 'accepted');
        if (!b) return false;
        Object.assign(b, { status: 'new', rider_id: null, offered_to: null, arrived_at: null }); b.skipped.push(r.id); return true;
      },
      rider_start(s, a) {
        const r = me(s), b = s.bookings.find(x => x.id === a.p_id && x.rider_id === r.id && x.status === 'accepted');
        if (!b) return { ok: false, error: 'taken' };
        if (b.tries >= 5) return { ok: false, error: 'locked' };
        if (b.otp !== String(a.p_otp).trim()) { b.tries++; return { ok: false, error: 'wrong_otp' }; }
        if (s.bookings.some(x => x.rider_id === r.id && x.status === 'started')) return { ok: false, error: 'busy' };
        b.status = 'started'; b.started_at = now(); return { ok: true };
      },
      rider_complete(s, a) {
        const r = me(s), b = s.bookings.find(x => x.id === a.p_id && x.rider_id === r.id && x.status === 'started');
        if (!b) return false;
        Object.assign(b, { status: 'completed', completed_at: now(), pay_mode: a.p_pay, commission: Math.round(b.fare * s.settings.commission_pct / 100) }); return true;
      }
    };
    function me(s) {
      const r = s.riders.find(x => x.id === session('rider'));
      if (!r || !r.approved || r.blocked) fail('not_approved');
      return r;
    }
    const READ = ['get_settings', 'get_campaigns', 'my_tickets', 'validate_promo', 'receiver_parcel_view', 'customer_profile', 'track_booking', 'app_role', 'admin_version', 'admin_data', 'admin_user_history', 'admin_locations', 'rider_home'];
    const QUIET = ['rider_ping', 'campaign_hit']; // admin-এর list বারবার refresh না করার জন্য
    return {
      mode: 'demo',
      async rpc(role, fn, args) {
        const s = read();
        const out = fns[fn](s, args || {}, role);
        if (!READ.includes(fn)) { if (!QUIET.includes(fn)) s.rev++; s.bookings = s.bookings.slice(0, 200); ls.set(KEY, JSON.stringify(s)); }
        return out === undefined ? null : JSON.parse(JSON.stringify(out));
      },
      async login(role, id) { ls.set('vira_demo_session_' + role, id || '1'); },
      async register() {},
      async hasSession(role) { return !!session(role); },
      async logout(role) { ls.del('vira_demo_session_' + role); },
      riders() { return read().riders; },
      reset() { ls.del(KEY); ls.del('vira_demo_session_admin'); ls.del('vira_demo_session_rider'); ls.del('vira_customer_demo'); ls.del('vira_rides_demo'); ls.del('vira_recent'); }
    };
  }

  window.viraApi = cfg.SUPABASE_URL && cfg.SUPABASE_KEY ? liveApi() : demoApi();
})();
