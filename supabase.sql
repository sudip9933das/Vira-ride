-- VIRA Ride : Supabase database setup
-- Supabase > SQL Editor-এ এই পুরো ফাইল paste করে Run করুন। (একাধিকবার Run করা যাবে)

create extension if not exists pgcrypto;
create sequence if not exists public.rev_seq;
create sequence if not exists public.booking_code_seq start 1001;

create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  base_fare int not null default 20,
  base_km numeric not null default 2,
  per_km numeric not null default 8,
  max_km numeric not null default 30,
  commission_pct numeric not null default 15,
  phone text not null default '9332773228',
  auto_forward boolean not null default false
);
insert into public.settings(id) values (1) on conflict do nothing;

create table if not exists public.customers (
  phone text primary key,
  name text not null,
  password_hash text,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  session_token uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now()
);
alter table public.customers add column if not exists password_hash text;
alter table public.customers add column if not exists failed_attempts int not null default 0;
alter table public.customers add column if not exists locked_until timestamptz;
alter table public.customers add column if not exists session_token uuid not null default gen_random_uuid();

create table if not exists public.admins (
  user_id uuid primary key references auth.users on delete cascade
);

create table if not exists public.riders (
  id uuid primary key references auth.users on delete cascade,
  name text not null,
  phone text not null unique,
  vehicle_no text not null,
  approved boolean not null default false,
  blocked boolean not null default false,
  online boolean not null default false,
  created_at timestamptz not null default now(),
  rev bigint not null default 0
);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('VR-' || nextval('public.booking_code_seq')),
  customer_name text not null,
  phone text not null,
  pickup text not null,
  pickup_lat double precision,
  pickup_lng double precision,
  drop_loc text not null,
  km numeric not null,
  fare int not null,
  scheduled_at timestamptz,
  note text,
  ref_phone text,
  status text not null default 'new'
    check (status in ('new','forwarded','accepted','started','completed','cancelled')),
  offered_to uuid references public.riders(id),
  rider_id uuid references public.riders(id),
  pay_mode text,
  commission int not null default 0,
  rating int check (rating between 1 and 5),
  cancelled_by text,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  rev bigint not null default 0
);
-- একজন rider একসাথে একটাই ride চালাতে পারবে
create unique index if not exists one_started_ride on public.bookings(rider_id) where status = 'started';
create index if not exists bookings_created on public.bookings(created_at desc);
create index if not exists bookings_phone on public.bookings(phone, created_at desc);

create table if not exists public.booking_secrets (
  booking_id uuid primary key references public.bookings on delete cascade,
  token uuid not null default gen_random_uuid(),
  otp text not null,
  tries int not null default 0
);

create table if not exists public.booking_skips (
  booking_id uuid references public.bookings on delete cascade,
  rider_id uuid references public.riders on delete cascade,
  primary key (booking_id, rider_id)
);

-- ম্যাপ: সার্ভিস এলাকা, জনপ্রিয় জায়গা, drop location, rider-এর live location
alter table public.settings add column if not exists center_lat double precision not null default 22.071444;
alter table public.settings add column if not exists center_lng double precision not null default 87.336914;
alter table public.settings add column if not exists radius_km numeric not null default 30;
alter table public.settings add column if not exists places jsonb not null default
  '[{"n":"বেলদা স্টেশন","lat":22.071444,"lng":87.336914},{"n":"বেলদা কলেজ","lat":22.0753023,"lng":87.3296615}]'::jsonb;
alter table public.bookings add column if not exists drop_lat double precision;
alter table public.bookings add column if not exists drop_lng double precision;
alter table public.bookings add column if not exists minutes int;
alter table public.bookings add column if not exists pay_pref text;
alter table public.bookings add column if not exists arrived_at timestamptz;
create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text,
  kind text not null default 'popup' check (kind in ('popup','banner','video','ticker')),
  target text not null default 'customer' check (target in ('customer','rider','both')),
  media_url text,
  cta_text text,
  cta_url text,
  active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  views int not null default 0,
  clicks int not null default 0,
  created_at timestamptz not null default now(),
  rev bigint not null default 0
);
create table if not exists public.rider_locations (
  rider_id uuid primary key references public.riders on delete cascade,
  lat double precision not null,
  lng double precision not null,
  at timestamptz not null default now()
);
-- পুরোনো version-এর function সরানো
drop function if exists public.create_booking(text,text,text,text,numeric,double precision,double precision,timestamptz,text,text);
drop function if exists public.admin_save_settings(int,numeric,numeric,numeric,numeric,text,boolean);

create or replace function public.bump_rev() returns trigger language plpgsql
set search_path = public as $$
begin new.rev := nextval('public.rev_seq'); return new; end $$;
drop trigger if exists bookings_rev on public.bookings;
create trigger bookings_rev before insert or update on public.bookings for each row execute function public.bump_rev();
drop trigger if exists riders_rev on public.riders;
create trigger riders_rev before insert or update on public.riders for each row execute function public.bump_rev();
drop trigger if exists campaigns_rev on public.campaigns;
create trigger campaigns_rev before insert or update on public.campaigns for each row execute function public.bump_rev();

-- ===== Security: কোনো table সরাসরি পড়া/লেখা যাবে না, সব function দিয়ে =====
alter table public.settings enable row level security;
alter table public.admins enable row level security;
alter table public.riders enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_secrets enable row level security;
alter table public.booking_skips enable row level security;
alter table public.customers enable row level security;
alter table public.campaigns enable row level security;
alter table public.rider_locations enable row level security;
revoke all on public.settings, public.customers, public.campaigns, public.admins, public.riders, public.bookings,
  public.booking_secrets, public.booking_skips, public.rider_locations from anon, authenticated;

create or replace function public.is_admin() returns boolean language sql stable security definer
set search_path = public as $$ select exists(select 1 from admins where user_id = auth.uid()) $$;

create or replace function public.need_admin() returns void language plpgsql security definer
set search_path = public as $$ begin if not is_admin() then raise exception 'not_admin'; end if; end $$;

create or replace function public.rider_ok() returns boolean language sql stable security definer
set search_path = public as $$ select exists(select 1 from riders where id = auth.uid() and approved and not blocked) $$;

create or replace function public.haversine_km(a_lat double precision, a_lng double precision, b_lat double precision, b_lng double precision)
returns double precision language sql immutable set search_path = public as $$
  select 12742 * asin(least(1, sqrt(power(sin(radians(b_lat - a_lat) / 2), 2)
    + cos(radians(a_lat)) * cos(radians(b_lat)) * power(sin(radians(b_lng - a_lng) / 2), 2)))) $$;

-- ===== Public / Customer =====
drop function if exists public.customer_register(text,text,text);
drop function if exists public.customer_login(text,text);

create or replace function public.customer_register(p_name text, p_phone text, p_password text) returns json language plpgsql security definer
set search_path = public, extensions as $$
declare nm text := trim(coalesce(p_name,'')); ph text := trim(coalesce(p_phone,'')); pw text := coalesce(p_password,''); tok uuid := gen_random_uuid();
begin
  if length(nm) < 2 or length(nm) > 60 then raise exception 'bad_name'; end if;
  if ph !~ '^[6-9][0-9]{9}$' then raise exception 'bad_phone'; end if;
  if length(pw) < 8 or length(pw) > 72 or pw !~ '[A-Za-z]' or pw !~ '[0-9]' then raise exception 'weak_pass'; end if;
  if exists(select 1 from customers where phone = ph) then raise exception 'customer_exists'; end if;
  insert into customers(phone, name, password_hash, session_token) values (ph, nm, crypt(pw, gen_salt('bf', 10)), tok);
  return json_build_object('name', nm, 'phone', ph, 'token', tok);
end $$;

create or replace function public.customer_login(p_phone text, p_password text) returns json language plpgsql security definer
set search_path = public, extensions as $$
declare c customers; ph text := trim(coalesce(p_phone,'')); pw text := coalesce(p_password,''); tok uuid; tries int;
begin
  select * into c from customers where phone = ph for update;
  if c.phone is null or c.password_hash is null then return json_build_object('ok', false, 'error', 'bad_login'); end if;
  if c.locked_until is not null and c.locked_until > now() then return json_build_object('ok', false, 'error', 'account_locked'); end if;
  if c.password_hash <> crypt(pw, c.password_hash) then
    tries := coalesce(c.failed_attempts, 0) + 1;
    if tries >= 5 then
      update customers set failed_attempts = 0, locked_until = now() + interval '15 minutes' where phone = ph;
      return json_build_object('ok', false, 'error', 'account_locked');
    else
      update customers set failed_attempts = tries where phone = ph;
      return json_build_object('ok', false, 'error', 'bad_login');
    end if;
  end if;
  tok := gen_random_uuid();
  update customers set failed_attempts = 0, locked_until = null, session_token = tok where phone = ph;
  return json_build_object('ok', true, 'name', c.name, 'phone', c.phone, 'token', tok);
end $$;

create or replace function public.customer_change_password(p_phone text, p_token uuid, p_old text, p_new text) returns json language plpgsql security definer
set search_path = public, extensions as $$
declare c customers; ph text := trim(coalesce(p_phone,'')); pw text := coalesce(p_new,''); tok uuid;
begin
  select * into c from customers where phone = ph and session_token = p_token for update;
  if c.phone is null or c.password_hash is null then raise exception 'bad_login'; end if;
  if c.password_hash <> crypt(coalesce(p_old,''), c.password_hash) then raise exception 'old_pass_wrong'; end if;
  if length(pw) < 8 or length(pw) > 72 or pw !~ '[A-Za-z]' or pw !~ '[0-9]' then raise exception 'weak_pass'; end if;
  tok := gen_random_uuid();
  update customers set password_hash = crypt(pw, gen_salt('bf', 10)), session_token = tok where phone = ph;
  return json_build_object('name', c.name, 'phone', c.phone, 'token', tok);
end $$;
create or replace function public.get_settings() returns json language sql stable security definer
set search_path = public as $$
  select json_build_object('base_fare',base_fare,'base_km',base_km,'per_km',per_km,'max_km',max_km,
    'commission_pct',commission_pct,'phone',phone,'auto_forward',auto_forward,
    'center_lat',center_lat,'center_lng',center_lng,'radius_km',radius_km,'places',places) from settings where id = 1 $$;

create or replace function public.create_booking(
  p_name text, p_phone text, p_pickup text, p_drop text, p_km numeric,
  p_lat double precision, p_lng double precision, p_dlat double precision, p_dlng double precision,
  p_mins int default null, p_when timestamptz default null, p_note text default null, p_ref text default null, p_pay text default 'cash'
) returns json language plpgsql security definer set search_path = public as $$
declare s settings; b bookings; sec booking_secrets; straight double precision;
begin
  select * into s from settings where id = 1;
  p_name := trim(coalesce(p_name,'')); p_pickup := trim(coalesce(p_pickup,'')); p_drop := trim(coalesce(p_drop,''));
  p_note := nullif(trim(coalesce(p_note,'')),''); p_ref := nullif(trim(coalesce(p_ref,'')),'');
  if length(p_name) < 2 or length(p_name) > 60 then raise exception 'bad_name'; end if;
  if coalesce(p_phone,'') !~ '^[6-9][0-9]{9}$' then raise exception 'bad_phone'; end if;
  if length(p_pickup) < 2 or length(p_pickup) > 200 or length(p_drop) < 2 or length(p_drop) > 200 then raise exception 'bad_place'; end if;
  if p_lat is null or p_lng is null or p_dlat is null or p_dlng is null
     or not (p_lat between -90 and 90 and p_dlat between -90 and 90 and p_lng between -180 and 180 and p_dlng between -180 and 180)
     then raise exception 'bad_place'; end if;
  if haversine_km(s.center_lat, s.center_lng, p_lat, p_lng) > s.radius_km then raise exception 'outside_area'; end if;
  straight := haversine_km(p_lat, p_lng, p_dlat, p_dlng);
  if straight < 0.05 then raise exception 'same_place'; end if;
  -- রাস্তার দূরত্ব সোজা দূরত্বের সাথে মেলে কিনা যাচাই
  if p_km is null or p_km <= 0 or p_km < straight * 0.7 - 0.5 or p_km > straight * 4 + 5 then raise exception 'bad_km'; end if;
  if p_km > s.max_km then raise exception 'too_far'; end if;
  if length(p_note) > 300 then raise exception 'bad_note'; end if;
  if p_ref is not null and (p_ref !~ '^[6-9][0-9]{9}$' or p_ref = p_phone) then raise exception 'bad_ref'; end if;
  if p_when is not null and (p_when < now() - interval '10 minutes' or p_when > now() + interval '30 days') then raise exception 'bad_time'; end if;
  if not is_admin() then
    -- spam আটকানো
    perform pg_advisory_xact_lock(727274);
    if (select count(*) from bookings where phone = p_phone and status in ('new','forwarded','accepted','started')
          and created_at > now() - interval '1 hour') >= 3
       or (select count(*) from bookings where created_at > now() - interval '1 minute') >= 20
    then raise exception 'too_many'; end if;
  end if;
  insert into bookings(customer_name,phone,pickup,pickup_lat,pickup_lng,drop_loc,drop_lat,drop_lng,km,minutes,fare,scheduled_at,note,ref_phone,pay_pref,status)
  values (p_name,p_phone,p_pickup,p_lat,p_lng,p_drop,p_dlat,p_dlng,p_km, least(greatest(coalesce(p_mins,0),0),600),
    case when p_km <= s.base_km then s.base_fare else greatest(s.base_fare, round(p_km * s.per_km))::int end,
    p_when,p_note,p_ref, case when p_pay = 'upi' then 'upi' else 'cash' end, case when s.auto_forward then 'forwarded' else 'new' end)
  returning * into b;
  insert into booking_secrets(booking_id,otp) values (b.id, (floor(random()*9000)+1000)::int::text) returning * into sec;
  return json_build_object('id',b.id,'token',sec.token,'code',b.code,'fare',b.fare);
end $$;

create or replace function public.track_booking(p_id uuid, p_token uuid) returns json language sql stable security definer
set search_path = public as $$
  select json_build_object('id',b.id,'code',b.code,'status',b.status,'pickup',b.pickup,'drop_loc',b.drop_loc,
    'pickup_lat',b.pickup_lat,'pickup_lng',b.pickup_lng,'drop_lat',b.drop_lat,'drop_lng',b.drop_lng,'minutes',b.minutes,
    'km',b.km,'fare',b.fare,'scheduled_at',b.scheduled_at,'created_at',b.created_at,'rating',b.rating,'pay_mode',b.pay_mode,
    'pay_pref',b.pay_pref,'arrived_at',b.arrived_at,
    'otp', case when b.status in ('new','forwarded','accepted') then s.otp end,
    'rider', case when r.id is not null and b.status in ('accepted','started','completed')
       then json_build_object('name',r.name,'phone', case when b.status <> 'completed' then r.phone end,'vehicle_no',r.vehicle_no,
         'lat', case when b.status <> 'completed' then l.lat end, 'lng', case when b.status <> 'completed' then l.lng end,
         'loc_at', case when b.status <> 'completed' then l.at end) end)
  from bookings b join booking_secrets s on s.booking_id = b.id left join riders r on r.id = b.rider_id
    left join rider_locations l on l.rider_id = r.id
  where b.id = p_id and s.token = p_token $$;

create or replace function public.customer_cancel(p_id uuid, p_token uuid) returns boolean language plpgsql security definer
set search_path = public as $$
begin
  update bookings set status='cancelled', cancelled_by='customer'
   where id = p_id and status in ('new','forwarded','accepted')
     and exists(select 1 from booking_secrets where booking_id = p_id and token = p_token);
  return found;
end $$;

create or replace function public.rate_booking(p_id uuid, p_token uuid, p_stars int) returns boolean language plpgsql security definer
set search_path = public as $$
begin
  update bookings set rating = p_stars
   where id = p_id and status='completed' and rating is null and p_stars between 1 and 5
     and exists(select 1 from booking_secrets where booking_id = p_id and token = p_token);
  return found;
end $$;

create or replace function public.app_role() returns text language sql stable security definer
set search_path = public as $$
  select case when is_admin() then 'admin' when exists(select 1 from riders where id = auth.uid()) then 'rider' else 'none' end $$;

-- ===== Admin =====
create or replace function public.admin_version() returns text language plpgsql stable security definer
set search_path = public as $$
begin perform need_admin();
  return (select count(*)||':'||coalesce(sum(rev),0) from bookings) || '|' || (select count(*)||':'||coalesce(sum(rev),0) from riders) || '|' || (select count(*) from customers) || '|' || (select count(*)||':'||coalesce(sum(rev),0) from campaigns);
end $$;

create or replace function public.admin_data() returns json language plpgsql stable security definer
set search_path = public as $$
begin perform need_admin();
  return json_build_object(
    'settings', get_settings(),
    'customers', coalesce((select json_agg(json_build_object('phone',c.phone,'name',c.name,'created_at',c.created_at,'locked_until',c.locked_until,'failed_attempts',c.failed_attempts) order by c.created_at desc) from customers c), '[]'::json),
    'campaigns', coalesce((select json_agg(c order by c.created_at desc) from campaigns c), '[]'::json),
    'riders', coalesce((select json_agg(r order by r.created_at) from riders r), '[]'::json),
    'bookings', coalesce((select json_agg(x order by x.created_at desc) from (
        select b.*, s.otp, (select count(*) from booking_skips k where k.booking_id = b.id) as skips
        from bookings b join booking_secrets s on s.booking_id = b.id
        where b.status in ('new','forwarded','accepted','started') or b.created_at > now() - interval '31 days'
        order by b.created_at desc limit 1000) x), '[]'::json));
end $$;

create or replace function public.admin_user_history(p_kind text, p_key text) returns json language plpgsql stable security definer
set search_path = public as $$
begin perform need_admin();
  if p_kind = 'rider' then
    return coalesce((select json_agg(x order by x.created_at desc) from (
      select b.*, r.name as rider_name from bookings b left join riders r on r.id = b.rider_id
      where b.rider_id::text = p_key order by b.created_at desc limit 2000) x), '[]'::json);
  else
    return coalesce((select json_agg(x order by x.created_at desc) from (
      select b.*, r.name as rider_name from bookings b left join riders r on r.id = b.rider_id
      where b.phone = p_key order by b.created_at desc limit 2000) x), '[]'::json);
  end if;
end $$;

create or replace function public.admin_reset_customer_pass(p_phone text, p_new text) returns boolean language plpgsql security definer
set search_path = public, extensions as $$
declare pw text := coalesce(p_new,''); ph text := trim(coalesce(p_phone,''));
begin perform need_admin();
  if length(pw) < 8 or length(pw) > 72 or pw !~ '[A-Za-z]' or pw !~ '[0-9]' then raise exception 'weak_pass'; end if;
  update customers set password_hash = crypt(pw, gen_salt('bf', 10)), failed_attempts = 0, locked_until = null, session_token = gen_random_uuid() where phone = ph;
  return found;
end $$;

create or replace function public.get_campaigns(p_target text default 'customer') returns json language sql stable security definer
set search_path = public as $$
  select coalesce((select json_agg(x order by x.created_at desc) from (
    select id, title, body, kind, target, media_url, cta_text, cta_url, starts_at, ends_at, created_at
    from campaigns
    where active and target in (p_target, 'both')
      and (starts_at is null or starts_at <= now())
      and (ends_at is null or ends_at >= now())
    order by created_at desc limit 20) x), '[]'::json) $$;

create or replace function public.campaign_hit(p_id uuid, p_event text) returns boolean language plpgsql security definer
set search_path = public as $$
begin
  if p_event = 'click' then
    update campaigns set clicks = clicks + 1 where id = p_id and active;
  else
    update campaigns set views = views + 1 where id = p_id and active;
  end if;
  return found;
end $$;

create or replace function public.admin_save_campaign(
  p_id uuid default null, p_title text default '', p_body text default null,
  p_kind text default 'popup', p_target text default 'customer',
  p_media_url text default null, p_cta_text text default null, p_cta_url text default null,
  p_active boolean default true, p_starts_at timestamptz default null, p_ends_at timestamptz default null
) returns json language plpgsql security definer set search_path = public as $$
declare t text := trim(coalesce(p_title,'')); c campaigns;
begin perform need_admin();
  if length(t) < 2 or length(t) > 120 then raise exception 'bad_settings'; end if;
  if p_kind not in ('popup','banner','video','ticker') or p_target not in ('customer','rider','both') then raise exception 'bad_settings'; end if;
  if p_id is null then
    insert into campaigns(title,body,kind,target,media_url,cta_text,cta_url,active,starts_at,ends_at)
    values (t, nullif(trim(coalesce(p_body,'')),''), p_kind, p_target, nullif(trim(coalesce(p_media_url,'')),''),
      nullif(trim(coalesce(p_cta_text,'')),''), nullif(trim(coalesce(p_cta_url,'')),''), coalesce(p_active,true), p_starts_at, p_ends_at)
    returning * into c;
  else
    update campaigns set title=t, body=nullif(trim(coalesce(p_body,'')),''), kind=p_kind, target=p_target,
      media_url=nullif(trim(coalesce(p_media_url,'')),''), cta_text=nullif(trim(coalesce(p_cta_text,'')),''),
      cta_url=nullif(trim(coalesce(p_cta_url,'')),''), active=coalesce(p_active,true), starts_at=p_starts_at, ends_at=p_ends_at
    where id = p_id returning * into c;
  end if;
  return row_to_json(c);
end $$;

create or replace function public.admin_toggle_campaign(p_id uuid, p_active boolean) returns boolean language plpgsql security definer
set search_path = public as $$
begin perform need_admin();
  update campaigns set active = p_active where id = p_id;
  return found;
end $$;

create or replace function public.admin_delete_campaign(p_id uuid) returns boolean language plpgsql security definer
set search_path = public as $$
begin perform need_admin();
  delete from campaigns where id = p_id;
  return found;
end $$;

create or replace function public.admin_locations() returns json language plpgsql stable security definer
set search_path = public as $$
begin perform need_admin();
  return coalesce((select json_agg(json_build_object('id',rider_id,'lat',lat,'lng',lng,'at',at)) from rider_locations), '[]'::json);
end $$;

create or replace function public.admin_save_places(p_places jsonb) returns boolean language plpgsql security definer
set search_path = public as $$
declare x jsonb; clean jsonb := '[]'::jsonb;
begin perform need_admin();
  if jsonb_typeof(p_places) is distinct from 'array' or jsonb_array_length(p_places) > 30 then raise exception 'bad_settings'; end if;
  for x in select * from jsonb_array_elements(p_places) loop
    if length(trim(coalesce(x->>'n',''))) not between 1 and 60 or jsonb_typeof(x->'lat') is distinct from 'number'
       or jsonb_typeof(x->'lng') is distinct from 'number' or abs((x->>'lat')::numeric) > 90 or abs((x->>'lng')::numeric) > 180
    then raise exception 'bad_settings'; end if;
    clean := clean || jsonb_build_array(jsonb_build_object('n', trim(x->>'n'), 'lat', x->'lat', 'lng', x->'lng'));
  end loop;
  update settings set places = clean where id = 1;
  return true;
end $$;

create or replace function public.admin_forward(p_id uuid, p_rider uuid default null) returns boolean language plpgsql security definer
set search_path = public as $$
begin perform need_admin();
  if p_rider is not null and not exists(select 1 from riders where id=p_rider and approved and not blocked) then raise exception 'bad_rider'; end if;
  update bookings set status='forwarded', offered_to=p_rider, rider_id=null, accepted_at=null, arrived_at=null
   where id = p_id and status in ('new','forwarded','accepted');
  if not found then return false; end if;
  delete from booking_skips where booking_id = p_id;
  update booking_secrets set tries = 0 where booking_id = p_id;
  return true;
end $$;

create or replace function public.admin_edit(p_id uuid, p_km numeric, p_fare int) returns boolean language plpgsql security definer
set search_path = public as $$
begin perform need_admin();
  if p_km is null or p_km <= 0 or p_km > 500 or p_fare is null or p_fare < 0 or p_fare > 100000 then raise exception 'bad_km'; end if;
  update bookings set km=p_km, fare=p_fare where id=p_id and status not in ('completed','cancelled');
  return found;
end $$;

create or replace function public.admin_cancel(p_id uuid) returns boolean language plpgsql security definer
set search_path = public as $$
begin perform need_admin();
  update bookings set status='cancelled', cancelled_by='admin' where id=p_id and status not in ('completed','cancelled');
  return found;
end $$;

create or replace function public.admin_complete(p_id uuid, p_pay text default 'cash') returns boolean language plpgsql security definer
set search_path = public as $$
begin perform need_admin();
  update bookings set status='completed', completed_at=now(), pay_mode = case when p_pay='upi' then 'upi' else 'cash' end,
    commission = case when rider_id is null then 0 else round(fare * (select commission_pct from settings where id=1) / 100)::int end
   where id=p_id and status in ('accepted','started');
  return found;
end $$;

create or replace function public.admin_set_rider(p_rider uuid, p_approved boolean, p_blocked boolean) returns boolean language plpgsql security definer
set search_path = public as $$
begin perform need_admin();
  update riders set approved=p_approved, blocked=p_blocked, online = case when p_blocked or not p_approved then false else online end where id=p_rider;
  if not found then return false; end if;
  if p_blocked or not p_approved then
    delete from rider_locations where rider_id = p_rider;
    update bookings set status='new', rider_id=null, offered_to=null, accepted_at=null, arrived_at=null
     where (rider_id=p_rider and status='accepted') or (offered_to=p_rider and status='forwarded');
  end if;
  return true;
end $$;

create or replace function public.admin_save_settings(p_base_fare int, p_base_km numeric, p_per_km numeric, p_max_km numeric,
  p_commission numeric, p_phone text, p_auto boolean, p_radius numeric) returns boolean language plpgsql security definer
set search_path = public as $$
begin perform need_admin();
  if coalesce(p_base_fare,-1) < 0 or coalesce(p_base_km,-1) < 0 or coalesce(p_per_km,-1) < 0 or coalesce(p_max_km,0) <= 0
     or coalesce(p_commission,-1) not between 0 and 100 or coalesce(p_radius,0) not between 1 and 200 or coalesce(p_phone,'') !~ '^[6-9][0-9]{9}$' then raise exception 'bad_settings'; end if;
  update settings set base_fare=p_base_fare, base_km=p_base_km, per_km=p_per_km, max_km=p_max_km,
    commission_pct=p_commission, phone=p_phone, auto_forward=p_auto, radius_km=p_radius where id=1;
  return true;
end $$;

-- ===== Rider =====
create or replace function public.rider_register(p_name text, p_phone text, p_vehicle text) returns boolean language plpgsql security definer
set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'login_needed'; end if;
  if length(trim(coalesce(p_name,''))) not between 2 and 60 then raise exception 'bad_name'; end if;
  if coalesce(p_phone,'') !~ '^[6-9][0-9]{9}$' then raise exception 'bad_phone'; end if;
  if length(trim(coalesce(p_vehicle,''))) not between 4 and 20 then raise exception 'bad_vehicle'; end if;
  if exists(select 1 from riders where phone=p_phone and id <> auth.uid()) then raise exception 'phone_used'; end if;
  insert into riders(id,name,phone,vehicle_no) values (auth.uid(), trim(p_name), p_phone, upper(trim(p_vehicle)))
  on conflict (id) do nothing;
  return true;
end $$;

create or replace function public.rider_set_online(p_on boolean) returns boolean language plpgsql security definer
set search_path = public as $$
begin
  if not rider_ok() then raise exception 'not_approved'; end if;
  update riders set online=p_on where id=auth.uid();
  if not p_on and not exists(select 1 from bookings where rider_id=auth.uid() and status in ('accepted','started')) then
    delete from rider_locations where rider_id=auth.uid(); end if;
  return true;
end $$;

-- Rider-এর location শুধু online থাকলে বা ride চলাকালীন রাখা হয়
create or replace function public.rider_ping(p_lat double precision, p_lng double precision) returns boolean language plpgsql security definer
set search_path = public as $$
begin
  if not rider_ok() then raise exception 'not_approved'; end if;
  if p_lat is null or p_lng is null or not (p_lat between -90 and 90 and p_lng between -180 and 180) then raise exception 'bad_place'; end if;
  if not exists(select 1 from riders where id=auth.uid() and online)
     and not exists(select 1 from bookings where rider_id=auth.uid() and status in ('accepted','started')) then return false; end if;
  insert into rider_locations(rider_id,lat,lng,at) values (auth.uid(),p_lat,p_lng,now())
  on conflict (rider_id) do update set lat=excluded.lat, lng=excluded.lng, at=excluded.at;
  return true;
end $$;

create or replace function public.rider_arrived(p_id uuid) returns boolean language plpgsql security definer
set search_path = public as $$
begin
  if not rider_ok() then raise exception 'not_approved'; end if;
  update bookings set arrived_at=now() where id=p_id and rider_id=auth.uid() and status='accepted' and arrived_at is null;
  return found;
end $$;

create or replace function public.rider_home() returns json language plpgsql stable security definer
set search_path = public as $$
declare me riders; s settings;
begin
  select * into me from riders where id = auth.uid();
  if me.id is null then return null; end if;
  select * into s from settings where id=1;
  return json_build_object(
    'me', row_to_json(me),
    'admin_phone', s.phone,
    'offers', coalesce((select json_agg(x order by x.created_at) from (
        select id, code, pickup, pickup_lat, pickup_lng, drop_loc, drop_lat, drop_lng, km, minutes, fare, pay_pref, scheduled_at, note, created_at, (offered_to = me.id) is true as direct
        from bookings b where me.approved and not me.blocked and me.online and b.status='forwarded'
          and (b.offered_to is null or b.offered_to = me.id)
          and not exists(select 1 from booking_skips k where k.booking_id=b.id and k.rider_id=me.id)) x), '[]'::json),
    'active', coalesce((select json_agg(x order by x.started_at nulls last, x.scheduled_at nulls first) from (
        select id, code, status, customer_name, phone, pickup, pickup_lat, pickup_lng, drop_loc, drop_lat, drop_lng, km, minutes, fare, pay_pref, arrived_at, scheduled_at, started_at, note
        from bookings where me.approved and not me.blocked and rider_id=me.id and status in ('accepted','started')) x), '[]'::json),
    'history', coalesce((select json_agg(x order by x.completed_at desc) from (
        select code, pickup, drop_loc, km, fare, commission, pay_mode, rating, completed_at
        from bookings where rider_id=me.id and status='completed' and completed_at > now() - interval '31 days'
        order by completed_at desc limit 500) x), '[]'::json));
end $$;

create or replace function public.rider_accept(p_id uuid) returns json language plpgsql security definer
set search_path = public as $$
declare me riders; b bookings;
begin
  select * into me from riders where id=auth.uid() for update;
  if me.id is null or not me.approved or me.blocked then raise exception 'not_approved'; end if;
  if not me.online then return json_build_object('ok',false,'error','offline'); end if;
  select * into b from bookings where id=p_id for update;
  if b.id is null or b.status <> 'forwarded' or (b.offered_to is not null and b.offered_to <> me.id) then
    return json_build_object('ok',false,'error','taken'); end if;
  -- এখনকার (বা ১ ঘণ্টার মধ্যে) ride একটার বেশি নয়
  if coalesce(b.scheduled_at, now()) < now() + interval '1 hour' and exists(
      select 1 from bookings where rider_id=me.id and status in ('accepted','started')
        and (status='started' or coalesce(scheduled_at, now()) < now() + interval '1 hour')) then
    return json_build_object('ok',false,'error','busy'); end if;
  update bookings set status='accepted', rider_id=me.id, accepted_at=now() where id=p_id;
  return json_build_object('ok',true);
end $$;

create or replace function public.rider_skip(p_id uuid) returns boolean language plpgsql security definer
set search_path = public as $$
begin
  if not rider_ok() then raise exception 'not_approved'; end if;
  perform 1 from bookings where id=p_id and status='forwarded' and (offered_to is null or offered_to=auth.uid()) for update;
  if not found then return false; end if;
  insert into booking_skips values (p_id, auth.uid()) on conflict do nothing;
  -- সরাসরি পাঠানো ride না নিলে Admin-এর কাছে ফেরত যাবে
  update bookings set status = case when offered_to = auth.uid() then 'new' else status end,
    offered_to = case when offered_to = auth.uid() then null else offered_to end where id=p_id;
  return true;
end $$;

create or replace function public.rider_release(p_id uuid) returns boolean language plpgsql security definer
set search_path = public as $$
begin
  if not rider_ok() then raise exception 'not_approved'; end if;
  update bookings set status='new', rider_id=null, offered_to=null, accepted_at=null, arrived_at=null
   where id=p_id and rider_id=auth.uid() and status='accepted';
  if not found then return false; end if;
  insert into booking_skips values (p_id, auth.uid()) on conflict do nothing;
  return true;
end $$;

create or replace function public.rider_start(p_id uuid, p_otp text) returns json language plpgsql security definer
set search_path = public as $$
declare sec booking_secrets;
begin
  if not rider_ok() then raise exception 'not_approved'; end if;
  perform 1 from bookings where id=p_id and rider_id=auth.uid() and status='accepted' for update;
  if not found then return json_build_object('ok',false,'error','taken'); end if;
  select * into sec from booking_secrets where booking_id=p_id for update;
  if sec.tries >= 5 then return json_build_object('ok',false,'error','locked'); end if;
  if sec.otp is distinct from trim(p_otp) then
    update booking_secrets set tries = tries + 1 where booking_id=p_id;
    return json_build_object('ok',false,'error','wrong_otp'); end if;
  if exists(select 1 from bookings where rider_id=auth.uid() and status='started') then
    return json_build_object('ok',false,'error','busy'); end if;
  update bookings set status='started', started_at=now() where id=p_id;
  return json_build_object('ok',true);
end $$;

create or replace function public.rider_complete(p_id uuid, p_pay text) returns boolean language plpgsql security definer
set search_path = public as $$
begin
  if not rider_ok() then raise exception 'not_approved'; end if;
  update bookings set status='completed', completed_at=now(), pay_mode = case when p_pay='upi' then 'upi' else 'cash' end,
    commission = round(fare * (select commission_pct from settings where id=1) / 100)::int
   where id=p_id and rider_id=auth.uid() and status='started';
  return found;
end $$;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = any(array['get_settings','customer_register','customer_login','customer_change_password','create_booking','track_booking','customer_cancel','rate_booking',
      'app_role','get_campaigns','campaign_hit','admin_save_campaign','admin_toggle_campaign','admin_delete_campaign','admin_user_history','admin_reset_customer_pass','admin_locations','admin_save_places','rider_ping','rider_arrived','admin_version','admin_data','admin_forward','admin_edit','admin_cancel','admin_complete','admin_set_rider','admin_save_settings',
      'rider_register','rider_set_online','rider_home','rider_accept','rider_skip','rider_release','rider_start','rider_complete'])
  loop execute format('grant execute on function %s to anon, authenticated', f); end loop;
end $$;

-- ===== শেষ ধাপ: নিজেকে Admin বানান =====
-- Authentication > Users > Add user (Auto Confirm) করে, নিচের লাইনে নিজের email দিয়ে আলাদা করে Run করুন:
-- insert into public.admins(user_id) select id from auth.users where email = 'you@gmail.com';


-- ===== Rider Pro Features (UPI QR, Wallet Ledger, Daily Target, KYC, Leaderboard, Shift) =====
alter table public.riders add column if not exists upi_id text;
alter table public.riders add column if not exists bike_model text;
alter table public.riders add column if not exists dl_no text;
alter table public.riders add column if not exists verified boolean not null default false;
alter table public.riders add column if not exists online_since timestamptz;
alter table public.riders add column if not exists online_mins_today int not null default 0;
alter table public.riders add column if not exists online_day date;

alter table public.settings add column if not exists daily_target int not null default 10;
alter table public.settings add column if not exists daily_bonus int not null default 100;
alter table public.settings add column if not exists free_wait_mins int not null default 5;

create table if not exists public.commission_payments (
  id uuid primary key default gen_random_uuid(),
  rider_id uuid not null references public.riders on delete cascade,
  amount int not null check (amount > 0),
  note text,
  created_at timestamptz not null default now()
);
alter table public.commission_payments enable row level security;
revoke all on public.commission_payments from anon, authenticated;

create or replace function public.rider_update_profile(p_upi text default null, p_bike text default null, p_dl text default null) returns boolean language plpgsql security definer
set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'login_needed'; end if;
  update riders set
    upi_id = nullif(trim(coalesce(p_upi,'')),''),
    bike_model = nullif(trim(coalesce(p_bike,'')),''),
    dl_no = nullif(upper(trim(coalesce(p_dl,''))),'')
  where id = auth.uid();
  return found;
end $$;

create or replace function public.admin_verify_rider(p_rider uuid, p_verified boolean) returns boolean language plpgsql security definer
set search_path = public as $$
begin perform need_admin();
  update riders set verified = coalesce(p_verified, false) where id = p_rider;
  return found;
end $$;

create or replace function public.admin_record_commission(p_rider uuid, p_amount int, p_note text default null) returns boolean language plpgsql security definer
set search_path = public as $$
begin perform need_admin();
  if p_amount is null or p_amount <= 0 or p_amount > 1000000 then raise exception 'bad_settings'; end if;
  insert into commission_payments(rider_id, amount, note) values (p_rider, p_amount, nullif(trim(coalesce(p_note,'')),''));
  update riders set rev = nextval('public.rev_seq') where id = p_rider;
  return true;
end $$;

create or replace function public.rider_set_online(p_on boolean) returns boolean language plpgsql security definer
set search_path = public as $$
declare me riders; add_m int := 0; today_d date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not rider_ok() then raise exception 'not_approved'; end if;
  select * into me from riders where id = auth.uid() for update;
  if me.online and not p_on and me.online_since is not null then
    add_m := greatest(0, floor(extract(epoch from (now() - me.online_since)) / 60)::int);
  end if;
  update riders set
    online = p_on,
    online_since = case when p_on then coalesce(online_since, now()) else null end,
    online_day = today_d,
    online_mins_today = case when online_day = today_d then coalesce(online_mins_today, 0) + add_m else add_m end
  where id = auth.uid();
  if not p_on and not exists(select 1 from bookings where rider_id=auth.uid() and status in ('accepted','started')) then
    delete from rider_locations where rider_id=auth.uid(); end if;
  return true;
end $$;

create or replace function public.track_booking(p_id uuid, p_token uuid) returns json language sql stable security definer
set search_path = public as $$
  select json_build_object('id',b.id,'code',b.code,'status',b.status,'pickup',b.pickup,'drop_loc',b.drop_loc,
    'pickup_lat',b.pickup_lat,'pickup_lng',b.pickup_lng,'drop_lat',b.drop_lat,'drop_lng',b.drop_lng,'minutes',b.minutes,
    'km',b.km,'fare',b.fare,'scheduled_at',b.scheduled_at,'created_at',b.created_at,'rating',b.rating,'pay_mode',b.pay_mode,
    'pay_pref',b.pay_pref,'arrived_at',b.arrived_at,
    'otp', case when b.status in ('new','forwarded','accepted') then s.otp end,
    'rider', case when r.id is not null and b.status in ('accepted','started','completed')
       then json_build_object('name',r.name,'phone', case when b.status <> 'completed' then r.phone end,'vehicle_no',r.vehicle_no,
         'bike_model',r.bike_model,'verified',r.verified,
         'lat', case when b.status <> 'completed' then l.lat end, 'lng', case when b.status <> 'completed' then l.lng end,
         'loc_at', case when b.status <> 'completed' then l.at end) end)
  from bookings b join booking_secrets s on s.booking_id = b.id left join riders r on r.id = b.rider_id
    left join rider_locations l on l.rider_id = r.id
  where b.id = p_id and s.token = p_token $$;

create or replace function public.admin_data() returns json language plpgsql stable security definer
set search_path = public as $$
begin perform need_admin();
  return json_build_object(
    'settings', get_settings(),
    'customers', coalesce((select json_agg(json_build_object('phone',c.phone,'name',c.name,'created_at',c.created_at,'locked_until',c.locked_until,'failed_attempts',c.failed_attempts) order by c.created_at desc) from customers c), '[]'::json),
    'campaigns', coalesce((select json_agg(c order by c.created_at desc) from campaigns c), '[]'::json),
    'commission_payments', coalesce((select json_agg(p order by p.created_at desc) from (select * from commission_payments order by created_at desc limit 500) p), '[]'::json),
    'riders', coalesce((select json_agg(r order by r.created_at) from riders r), '[]'::json),
    'bookings', coalesce((select json_agg(x order by x.created_at desc) from (
        select b.*, s.otp, (select count(*) from booking_skips k where k.booking_id = b.id) as skips
        from bookings b join booking_secrets s on s.booking_id = b.id
        where b.status in ('new','forwarded','accepted','started') or b.created_at > now() - interval '31 days'
        order by b.created_at desc limit 1000) x), '[]'::json));
end $$;

create or replace function public.rider_home() returns json language plpgsql stable security definer
set search_path = public as $$
declare me riders; s settings; tot_comm int; paid_comm int; skips_cnt int; acc_cnt int; mins_t int; today_d date := (now() at time zone 'Asia/Kolkata')::date;
begin
  select * into me from riders where id = auth.uid();
  if me.id is null then return null; end if;
  select * into s from settings where id=1;
  select coalesce(sum(commission),0)::int into tot_comm from bookings where rider_id=me.id and status='completed';
  select coalesce(sum(amount),0)::int into paid_comm from commission_payments where rider_id=me.id;
  select count(*)::int into skips_cnt from booking_skips where rider_id=me.id;
  select count(*)::int into acc_cnt from bookings where rider_id=me.id and status in ('accepted','started','completed');
  mins_t := case when me.online_day = today_d then coalesce(me.online_mins_today,0) else 0 end
    + case when me.online and me.online_since is not null then greatest(0, floor(extract(epoch from (now() - me.online_since)) / 60)::int) else 0 end;
  return json_build_object(
    'me', row_to_json(me),
    'admin_phone', s.phone,
    'target', json_build_object('rides', coalesce(s.daily_target,10), 'bonus', coalesce(s.daily_bonus,100), 'free_wait', coalesce(s.free_wait_mins,5)),
    'wallet', json_build_object('total', tot_comm, 'paid', paid_comm, 'due', greatest(0, tot_comm - paid_comm),
      'payments', coalesce((select json_agg(x order by x.created_at desc) from (select id, amount, note, created_at from commission_payments where rider_id=me.id order by created_at desc limit 20) x), '[]'::json)),
    'stats', json_build_object('accepted', acc_cnt, 'skipped', skips_cnt, 'online_mins', mins_t),
    'leaderboard', coalesce((select json_agg(x) from (
      select r.name, count(b.id)::int as rides, round(coalesce(avg(b.rating),0)::numeric, 1) as rating, (r.id = me.id) as is_me
      from riders r join bookings b on b.rider_id = r.id and b.status='completed' and b.completed_at > now() - interval '7 days'
      where r.approved and not r.blocked
      group by r.id, r.name order by rides desc, rating desc limit 5) x), '[]'::json),
    'offers', coalesce((select json_agg(x order by x.created_at) from (
        select id, code, pickup, pickup_lat, pickup_lng, drop_loc, drop_lat, drop_lng, km, minutes, fare, pay_pref, scheduled_at, note, created_at, (offered_to = me.id) is true as direct
        from bookings b where me.approved and not me.blocked and me.online and b.status='forwarded'
          and (b.offered_to is null or b.offered_to = me.id)
          and not exists(select 1 from booking_skips k where k.booking_id=b.id and k.rider_id=me.id)) x), '[]'::json),
    'active', coalesce((select json_agg(x order by x.started_at nulls last, x.scheduled_at nulls first) from (
        select id, code, status, customer_name, phone, pickup, pickup_lat, pickup_lng, drop_loc, drop_lat, drop_lng, km, minutes, fare, pay_pref, arrived_at, scheduled_at, started_at, note
        from bookings where me.approved and not me.blocked and rider_id=me.id and status in ('accepted','started')) x), '[]'::json),
    'history', coalesce((select json_agg(x order by x.completed_at desc) from (
        select code, pickup, drop_loc, km, fare, commission, pay_mode, rating, completed_at
        from bookings where rider_id=me.id and status='completed' and completed_at > now() - interval '31 days'
        order by completed_at desc limit 500) x), '[]'::json));
end $$;

grant execute on function public.rider_update_profile(text,text,text) to anon, authenticated;
grant execute on function public.admin_verify_rider(uuid,boolean) to anon, authenticated;
grant execute on function public.admin_record_commission(uuid,int,text) to anon, authenticated;

-- ===== Dynamic Rider Targets =====
create table if not exists public.rider_targets (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  period text not null default 'daily' check (period in ('daily','weekly')),
  target_rides int not null check (target_rides > 0),
  bonus_amount int not null check (bonus_amount >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  rev bigint not null default 0
);
drop trigger if exists rider_targets_rev on public.rider_targets;
create trigger rider_targets_rev before insert or update on public.rider_targets for each row execute function public.bump_rev();
alter table public.rider_targets enable row level security;
revoke all on public.rider_targets from anon, authenticated;

create or replace function public.admin_save_target(
  p_id uuid default null, p_title text default '', p_period text default 'daily',
  p_rides int default 10, p_bonus int default 100, p_active boolean default true
) returns json language plpgsql security definer set search_path = public as $$
declare t text := trim(coalesce(p_title,'')); row_t rider_targets;
begin perform need_admin();
  if length(t) < 2 or length(t) > 80 or p_period not in ('daily','weekly') or coalesce(p_rides,0) < 1 or coalesce(p_bonus,-1) < 0 then raise exception 'bad_settings'; end if;
  if p_id is null then
    insert into rider_targets(title, period, target_rides, bonus_amount, active) values (t, p_period, p_rides, p_bonus, coalesce(p_active, true)) returning * into row_t;
  else
    update rider_targets set title=t, period=p_period, target_rides=p_rides, bonus_amount=p_bonus, active=coalesce(p_active, true) where id=p_id returning * into row_t;
  end if;
  return row_to_json(row_t);
end $$;

create or replace function public.admin_toggle_target(p_id uuid, p_active boolean) returns boolean language plpgsql security definer
set search_path = public as $$
begin perform need_admin();
  update rider_targets set active = coalesce(p_active, false) where id = p_id;
  return found;
end $$;

create or replace function public.admin_delete_target(p_id uuid) returns boolean language plpgsql security definer
set search_path = public as $$
begin perform need_admin();
  delete from rider_targets where id = p_id;
  return found;
end $$;

create or replace function public.admin_version() returns text language plpgsql stable security definer
set search_path = public as $$
begin perform need_admin();
  return (select count(*)||':'||coalesce(sum(rev),0) from bookings) || '|' || (select count(*)||':'||coalesce(sum(rev),0) from riders)
    || '|' || (select count(*) from customers) || '|' || (select count(*)||':'||coalesce(sum(rev),0) from campaigns)
    || '|' || (select count(*)||':'||coalesce(sum(rev),0) from rider_targets);
end $$;

create or replace function public.admin_data() returns json language plpgsql stable security definer
set search_path = public as $$
begin perform need_admin();
  return json_build_object(
    'settings', get_settings(),
    'customers', coalesce((select json_agg(json_build_object('phone',c.phone,'name',c.name,'created_at',c.created_at,'locked_until',c.locked_until,'failed_attempts',c.failed_attempts) order by c.created_at desc) from customers c), '[]'::json),
    'campaigns', coalesce((select json_agg(c order by c.created_at desc) from campaigns c), '[]'::json),
    'targets', coalesce((select json_agg(t order by t.created_at desc) from rider_targets t), '[]'::json),
    'commission_payments', coalesce((select json_agg(p order by p.created_at desc) from (select * from commission_payments order by created_at desc limit 500) p), '[]'::json),
    'riders', coalesce((select json_agg(r order by r.created_at) from riders r), '[]'::json),
    'bookings', coalesce((select json_agg(x order by x.created_at desc) from (
        select b.*, s.otp, (select count(*) from booking_skips k where k.booking_id = b.id) as skips
        from bookings b join booking_secrets s on s.booking_id = b.id
        where b.status in ('new','forwarded','accepted','started') or b.created_at > now() - interval '31 days'
        order by b.created_at desc limit 1000) x), '[]'::json));
end $$;

create or replace function public.rider_home() returns json language plpgsql stable security definer
set search_path = public as $$
declare me riders; s settings; tot_comm int; paid_comm int; skips_cnt int; acc_cnt int; mins_t int; today_d date := (now() at time zone 'Asia/Kolkata')::date;
begin
  select * into me from riders where id = auth.uid();
  if me.id is null then return null; end if;
  select * into s from settings where id=1;
  select coalesce(sum(commission),0)::int into tot_comm from bookings where rider_id=me.id and status='completed';
  select coalesce(sum(amount),0)::int into paid_comm from commission_payments where rider_id=me.id;
  select count(*)::int into skips_cnt from booking_skips where rider_id=me.id;
  select count(*)::int into acc_cnt from bookings where rider_id=me.id and status in ('accepted','started','completed');
  mins_t := case when me.online_day = today_d then coalesce(me.online_mins_today,0) else 0 end
    + case when me.online and me.online_since is not null then greatest(0, floor(extract(epoch from (now() - me.online_since)) / 60)::int) else 0 end;
  return json_build_object(
    'me', row_to_json(me),
    'admin_phone', s.phone,
    'target', json_build_object('free_wait', coalesce(s.free_wait_mins,5)),
    'targets', coalesce((select json_agg(t order by t.created_at desc) from rider_targets t where t.active), '[]'::json),
    'wallet', json_build_object('total', tot_comm, 'paid', paid_comm, 'due', greatest(0, tot_comm - paid_comm),
      'payments', coalesce((select json_agg(x order by x.created_at desc) from (select id, amount, note, created_at from commission_payments where rider_id=me.id order by created_at desc limit 20) x), '[]'::json)),
    'stats', json_build_object('accepted', acc_cnt, 'skipped', skips_cnt, 'online_mins', mins_t),
    'leaderboard', coalesce((select json_agg(x) from (
      select r.name, count(b.id)::int as rides, round(coalesce(avg(b.rating),0)::numeric, 1) as rating, (r.id = me.id) as is_me
      from riders r join bookings b on b.rider_id = r.id and b.status='completed' and b.completed_at > now() - interval '7 days'
      where r.approved and not r.blocked
      group by r.id, r.name order by rides desc, rating desc limit 5) x), '[]'::json),
    'offers', coalesce((select json_agg(x order by x.created_at) from (
        select id, code, pickup, pickup_lat, pickup_lng, drop_loc, drop_lat, drop_lng, km, minutes, fare, pay_pref, scheduled_at, note, created_at, (offered_to = me.id) is true as direct
        from bookings b where me.approved and not me.blocked and me.online and b.status='forwarded'
          and (b.offered_to is null or b.offered_to = me.id)
          and not exists(select 1 from booking_skips k where k.booking_id=b.id and k.rider_id=me.id)) x), '[]'::json),
    'active', coalesce((select json_agg(x order by x.started_at nulls last, x.scheduled_at nulls first) from (
        select id, code, status, customer_name, phone, pickup, pickup_lat, pickup_lng, drop_loc, drop_lat, drop_lng, km, minutes, fare, pay_pref, arrived_at, scheduled_at, started_at, note
        from bookings where me.approved and not me.blocked and rider_id=me.id and status in ('accepted','started')) x), '[]'::json),
    'history', coalesce((select json_agg(x order by x.completed_at desc) from (
        select code, pickup, drop_loc, km, fare, commission, pay_mode, rating, completed_at
        from bookings where rider_id=me.id and status='completed' and completed_at > now() - interval '31 days'
        order by completed_at desc limit 500) x), '[]'::json));
end $$;

grant execute on function public.admin_save_target(uuid,text,text,int,int,boolean) to anon, authenticated;
grant execute on function public.admin_toggle_target(uuid,boolean) to anon, authenticated;
grant execute on function public.admin_delete_target(uuid) to anon, authenticated;

-- ===== Support Helpdesk + Referral Control + 250 Places =====
create sequence if not exists public.support_seq start 101;
alter table public.settings add column if not exists ref_enabled boolean not null default true;
alter table public.settings add column if not exists ref_discount int not null default 10;

create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_no text not null unique default ('SUP-' || nextval('public.support_seq')),
  role text not null check (role in ('customer','rider')),
  user_name text not null,
  user_phone text not null,
  booking_code text,
  category text not null,
  message text not null,
  status text not null default 'open' check (status in ('open','in_progress','resolved')),
  admin_reply text,
  replied_at timestamptz,
  created_at timestamptz not null default now(),
  rev bigint not null default 0
);
drop trigger if exists support_tickets_rev on public.support_tickets;
create trigger support_tickets_rev before insert or update on public.support_tickets for each row execute function public.bump_rev();
alter table public.support_tickets enable row level security;
revoke all on public.support_tickets from anon, authenticated;

create or replace function public.get_settings() returns json language sql stable security definer
set search_path = public as $$
  select json_build_object('base_fare',base_fare,'base_km',base_km,'per_km',per_km,'max_km',max_km,
    'commission_pct',commission_pct,'phone',phone,'auto_forward',auto_forward,
    'center_lat',center_lat,'center_lng',center_lng,'radius_km',radius_km,'places',places,
    'ref_enabled',coalesce(ref_enabled,true),'ref_discount',coalesce(ref_discount,10)) from settings where id = 1 $$;

create or replace function public.admin_save_ref_settings(p_enabled boolean, p_discount int) returns boolean language plpgsql security definer
set search_path = public as $$
begin perform need_admin();
  if coalesce(p_discount,-1) < 0 or coalesce(p_discount,0) > 500 then raise exception 'bad_settings'; end if;
  update settings set ref_enabled = coalesce(p_enabled, true), ref_discount = coalesce(p_discount, 10) where id = 1;
  return true;
end $$;

create or replace function public.admin_save_places(p_places jsonb) returns boolean language plpgsql security definer
set search_path = public as $$
declare x jsonb; clean jsonb := '[]'::jsonb;
begin perform need_admin();
  if jsonb_typeof(p_places) is distinct from 'array' or jsonb_array_length(p_places) > 250 then raise exception 'bad_settings'; end if;
  for x in select * from jsonb_array_elements(p_places) loop
    if length(trim(coalesce(x->>'n',''))) not between 1 and 60 or jsonb_typeof(x->'lat') is distinct from 'number'
       or jsonb_typeof(x->'lng') is distinct from 'number' or abs((x->>'lat')::numeric) > 90 or abs((x->>'lng')::numeric) > 180
    then raise exception 'bad_settings'; end if;
    clean := clean || jsonb_build_array(jsonb_build_object('n', trim(x->>'n'), 'lat', x->'lat', 'lng', x->'lng'));
  end loop;
  update settings set places = clean where id = 1;
  return true;
end $$;

create or replace function public.create_ticket(
  p_role text, p_name text, p_phone text, p_category text, p_message text, p_booking_code text default null
) returns json language plpgsql security definer set search_path = public as $$
declare nm text := trim(coalesce(p_name,'')); ph text := trim(coalesce(p_phone,'')); cat text := trim(coalesce(p_category,'')); msg text := trim(coalesce(p_message,'')); tk support_tickets;
begin
  if p_role not in ('customer','rider') then raise exception 'bad_settings'; end if;
  if length(nm) < 2 or ph !~ '^[6-9][0-9]{9}$' or length(cat) < 2 or length(msg) < 3 or length(msg) > 600 then raise exception 'bad_note'; end if;
  insert into support_tickets(role, user_name, user_phone, booking_code, category, message)
  values (p_role, nm, ph, nullif(trim(coalesce(p_booking_code,'')),''), cat, msg) returning * into tk;
  return row_to_json(tk);
end $$;

create or replace function public.my_tickets(p_role text, p_phone text) returns json language sql stable security definer
set search_path = public as $$
  select coalesce((select json_agg(x order by x.created_at desc) from (
    select id, ticket_no, role, booking_code, category, message, status, admin_reply, replied_at, created_at
    from support_tickets where role = p_role and user_phone = trim(coalesce(p_phone,''))
    order by created_at desc limit 30) x), '[]'::json) $$;

create or replace function public.admin_reply_ticket(p_id uuid, p_status text, p_reply text) returns boolean language plpgsql security definer
set search_path = public as $$
begin perform need_admin();
  if p_status not in ('open','in_progress','resolved') then raise exception 'bad_settings'; end if;
  update support_tickets set status = p_status, admin_reply = nullif(trim(coalesce(p_reply,'')),''), replied_at = now() where id = p_id;
  return found;
end $$;

create or replace function public.admin_version() returns text language plpgsql stable security definer
set search_path = public as $$
begin perform need_admin();
  return (select count(*)||':'||coalesce(sum(rev),0) from bookings) || '|' || (select count(*)||':'||coalesce(sum(rev),0) from riders)
    || '|' || (select count(*) from customers) || '|' || (select count(*)||':'||coalesce(sum(rev),0) from campaigns)
    || '|' || (select count(*)||':'||coalesce(sum(rev),0) from rider_targets)
    || '|' || (select count(*)||':'||coalesce(sum(rev),0) from support_tickets);
end $$;

create or replace function public.admin_data() returns json language plpgsql stable security definer
set search_path = public as $$
begin perform need_admin();
  return json_build_object(
    'settings', get_settings(),
    'customers', coalesce((select json_agg(json_build_object('phone',c.phone,'name',c.name,'created_at',c.created_at,'locked_until',c.locked_until,'failed_attempts',c.failed_attempts) order by c.created_at desc) from customers c), '[]'::json),
    'campaigns', coalesce((select json_agg(c order by c.created_at desc) from campaigns c), '[]'::json),
    'targets', coalesce((select json_agg(t order by t.created_at desc) from rider_targets t), '[]'::json),
    'tickets', coalesce((select json_agg(t order by t.created_at desc) from (select * from support_tickets order by created_at desc limit 200) t), '[]'::json),
    'commission_payments', coalesce((select json_agg(p order by p.created_at desc) from (select * from commission_payments order by created_at desc limit 500) p), '[]'::json),
    'riders', coalesce((select json_agg(r order by r.created_at) from riders r), '[]'::json),
    'bookings', coalesce((select json_agg(x order by x.created_at desc) from (
        select b.*, s.otp, (select count(*) from booking_skips k where k.booking_id = b.id) as skips
        from bookings b join booking_secrets s on s.booking_id = b.id
        where b.status in ('new','forwarded','accepted','started') or b.created_at > now() - interval '31 days'
        order by b.created_at desc limit 1000) x), '[]'::json));
end $$;

grant execute on function public.admin_save_ref_settings(boolean,int) to anon, authenticated;
grant execute on function public.create_ticket(text,text,text,text,text,text) to anon, authenticated;
grant execute on function public.my_tickets(text,text) to anon, authenticated;
grant execute on function public.admin_reply_ticket(uuid,text,text) to anon, authenticated;

-- ===== v28: Extended User Profiles, Photos, Rider KYC Approval Workflow & Midnight Reset Fix =====
alter table public.customers add column if not exists email text;
alter table public.customers add column if not exists dob text;
alter table public.customers add column if not exists address text;
alter table public.customers add column if not exists emergency_contact text;
alter table public.customers add column if not exists photo_url text;
alter table public.customers add column if not exists rev bigint not null default 0;
drop trigger if exists customers_rev on public.customers;
create trigger customers_rev before insert or update on public.customers for each row execute function public.bump_rev();

alter table public.riders add column if not exists email text;
alter table public.riders add column if not exists dob text;
alter table public.riders add column if not exists address text;
alter table public.riders add column if not exists emergency_contact text;
alter table public.riders add column if not exists photo_url text;
alter table public.riders add column if not exists pending_profile jsonb;
alter table public.riders add column if not exists pending_profile_at timestamptz;
alter table public.riders add column if not exists pending_reject_reason text;

drop function if exists public.customer_register(text,text,text);
create or replace function public.customer_register(
  p_name text, p_phone text, p_password text,
  p_email text default null, p_dob text default null, p_address text default null, p_emergency text default null
) returns json language plpgsql security definer
set search_path = public, extensions as $$
declare nm text := trim(coalesce(p_name,'')); ph text := trim(coalesce(p_phone,'')); pw text := coalesce(p_password,'');
  em text := nullif(trim(coalesce(p_email,'')),''); db text := nullif(trim(coalesce(p_dob,'')),'');
  ad text := nullif(trim(coalesce(p_address,'')),''); ec text := nullif(trim(coalesce(p_emergency,'')),'');
  tok uuid := gen_random_uuid();
begin
  if length(nm) < 2 or length(nm) > 60 then raise exception 'bad_name'; end if;
  if ph !~ '^[6-9][0-9]{9}$' then raise exception 'bad_phone'; end if;
  if length(pw) < 8 or length(pw) > 72 or pw !~ '[A-Za-z]' or pw !~ '[0-9]' then raise exception 'weak_pass'; end if;
  if ec is not null and ec !~ '^[0-9+ -]{7,16}$' then raise exception 'bad_phone'; end if;
  if exists(select 1 from customers where phone = ph) then raise exception 'customer_exists'; end if;
  insert into customers(phone, name, password_hash, session_token, email, dob, address, emergency_contact)
  values (ph, nm, crypt(pw, gen_salt('bf', 10)), tok, left(em, 120), left(db, 20), left(ad, 250), left(ec, 20));
  return json_build_object('name', nm, 'phone', ph, 'token', tok, 'email', em, 'dob', db, 'address', ad, 'emergency_contact', ec, 'photo_url', null);
end $$;

create or replace function public.customer_login(p_phone text, p_password text) returns json language plpgsql security definer
set search_path = public, extensions as $$
declare c customers; ph text := trim(coalesce(p_phone,'')); pw text := coalesce(p_password,''); tok uuid; tries int;
begin
  select * into c from customers where phone = ph for update;
  if c.phone is null or c.password_hash is null then return json_build_object('ok', false, 'error', 'bad_login'); end if;
  if c.locked_until is not null and c.locked_until > now() then return json_build_object('ok', false, 'error', 'account_locked'); end if;
  if c.password_hash <> crypt(pw, c.password_hash) then
    tries := coalesce(c.failed_attempts, 0) + 1;
    if tries >= 5 then
      update customers set failed_attempts = 0, locked_until = now() + interval '15 minutes' where phone = ph;
      return json_build_object('ok', false, 'error', 'account_locked');
    else
      update customers set failed_attempts = tries where phone = ph;
      return json_build_object('ok', false, 'error', 'bad_login');
    end if;
  end if;
  tok := gen_random_uuid();
  update customers set failed_attempts = 0, locked_until = null, session_token = tok where phone = ph;
  return json_build_object('ok', true, 'name', c.name, 'phone', c.phone, 'token', tok,
    'email', c.email, 'dob', c.dob, 'address', c.address, 'emergency_contact', c.emergency_contact, 'photo_url', c.photo_url);
end $$;

create or replace function public.customer_profile(p_phone text, p_token uuid) returns json language sql stable security definer
set search_path = public as $$
  select json_build_object('name', c.name, 'phone', c.phone, 'email', c.email, 'dob', c.dob,
    'address', c.address, 'emergency_contact', c.emergency_contact, 'photo_url', c.photo_url)
  from customers c where c.phone = trim(coalesce(p_phone,'')) and c.session_token = p_token $$;

create or replace function public.customer_update_profile(
  p_phone text, p_token uuid, p_name text,
  p_email text default null, p_dob text default null, p_address text default null,
  p_emergency text default null, p_photo text default null
) returns json language plpgsql security definer
set search_path = public as $$
declare c customers; nm text := trim(coalesce(p_name,'')); ph text := trim(coalesce(p_phone,''));
  em text := nullif(trim(coalesce(p_email,'')),''); db text := nullif(trim(coalesce(p_dob,'')),'');
  ad text := nullif(trim(coalesce(p_address,'')),''); ec text := nullif(trim(coalesce(p_emergency,'')),'');
  pic text := nullif(trim(coalesce(p_photo,'')),'');
begin
  select * into c from customers where phone = ph and session_token = p_token for update;
  if c.phone is null then raise exception 'bad_login'; end if;
  if length(nm) < 2 or length(nm) > 60 then raise exception 'bad_name'; end if;
  if ec is not null and ec !~ '^[0-9+ -]{7,16}$' then raise exception 'bad_phone'; end if;
  if pic is not null and (length(pic) > 220000 or pic !~ '^data:image/(jpeg|jpg|png|webp);base64,') then raise exception 'bad_settings'; end if;
  update customers set
    name = nm,
    email = left(em, 120),
    dob = left(db, 20),
    address = left(ad, 250),
    emergency_contact = left(ec, 20),
    photo_url = case when p_photo is null then photo_url else pic end
  where phone = ph returning * into c;
  return json_build_object('name', c.name, 'phone', c.phone, 'token', c.session_token,
    'email', c.email, 'dob', c.dob, 'address', c.address, 'emergency_contact', c.emergency_contact, 'photo_url', c.photo_url);
end $$;

drop function if exists public.rider_register(text,text,text);
create or replace function public.rider_register(
  p_name text, p_phone text, p_vehicle text,
  p_email text default null, p_dob text default null, p_address text default null, p_emergency text default null
) returns boolean language plpgsql security definer
set search_path = public as $$
declare em text := nullif(trim(coalesce(p_email,'')),''); db text := nullif(trim(coalesce(p_dob,'')),'');
  ad text := nullif(trim(coalesce(p_address,'')),''); ec text := nullif(trim(coalesce(p_emergency,'')),'');
begin
  if auth.uid() is null then raise exception 'login_needed'; end if;
  if length(trim(coalesce(p_name,''))) not between 2 and 60 then raise exception 'bad_name'; end if;
  if coalesce(p_phone,'') !~ '^[6-9][0-9]{9}$' then raise exception 'bad_phone'; end if;
  if length(trim(coalesce(p_vehicle,''))) not between 4 and 20 then raise exception 'bad_vehicle'; end if;
  if ec is not null and ec !~ '^[0-9+ -]{7,16}$' then raise exception 'bad_phone'; end if;
  if exists(select 1 from riders where phone=p_phone and id <> auth.uid()) then raise exception 'phone_used'; end if;
  insert into riders(id, name, phone, vehicle_no, email, dob, address, emergency_contact)
  values (auth.uid(), trim(p_name), p_phone, upper(trim(p_vehicle)), left(em, 120), left(db, 20), left(ad, 250), left(ec, 20))
  on conflict (id) do nothing;
  return true;
end $$;

create or replace function public.rider_request_profile_update(
  p_name text default null, p_vehicle text default null, p_upi text default null, p_bike text default null,
  p_dl text default null, p_email text default null, p_dob text default null,
  p_address text default null, p_emergency text default null, p_photo text default null
) returns boolean language plpgsql security definer
set search_path = public as $$
declare nm text := nullif(trim(coalesce(p_name,'')),''); veh text := nullif(upper(trim(coalesce(p_vehicle,''))),'');
  ec text := nullif(trim(coalesce(p_emergency,'')),''); pic text := nullif(trim(coalesce(p_photo,'')),'');
  req jsonb;
begin
  if auth.uid() is null then raise exception 'login_needed'; end if;
  if nm is not null and (length(nm) < 2 or length(nm) > 60) then raise exception 'bad_name'; end if;
  if veh is not null and (length(veh) < 4 or length(veh) > 20) then raise exception 'bad_vehicle'; end if;
  if ec is not null and ec !~ '^[0-9+ -]{7,16}$' then raise exception 'bad_phone'; end if;
  if pic is not null and (length(pic) > 220000 or pic !~ '^data:image/(jpeg|jpg|png|webp);base64,') then raise exception 'bad_settings'; end if;
  req := jsonb_build_object(
    'name', nm,
    'vehicle_no', veh,
    'upi_id', nullif(trim(coalesce(p_upi,'')),''),
    'bike_model', left(nullif(trim(coalesce(p_bike,'')),''), 60),
    'dl_no', left(nullif(upper(trim(coalesce(p_dl,''))),''), 30),
    'email', left(nullif(trim(coalesce(p_email,'')),''), 120),
    'dob', left(nullif(trim(coalesce(p_dob,'')),''), 20),
    'address', left(nullif(trim(coalesce(p_address,'')),''), 250),
    'emergency_contact', left(ec, 20)
  );
  if p_photo is not null then
    req := req || jsonb_build_object('photo_url', pic);
  end if;
  update riders set
    pending_profile = req,
    pending_profile_at = now(),
    pending_reject_reason = null
  where id = auth.uid();
  return found;
end $$;

create or replace function public.admin_review_rider_profile(
  p_rider uuid, p_approve boolean, p_reason text default null
) returns boolean language plpgsql security definer
set search_path = public as $$
declare r riders; req jsonb;
begin perform need_admin();
  select * into r from riders where id = p_rider for update;
  if r.id is null or r.pending_profile is null then return false; end if;
  req := r.pending_profile;
  if coalesce(p_approve, false) then
    update riders set
      name = coalesce(nullif(trim(req->>'name'),''), name),
      vehicle_no = coalesce(nullif(upper(trim(req->>'vehicle_no')),''), vehicle_no),
      upi_id = case when req ? 'upi_id' then nullif(trim(coalesce(req->>'upi_id','')),'') else upi_id end,
      bike_model = case when req ? 'bike_model' then nullif(trim(coalesce(req->>'bike_model','')),'') else bike_model end,
      dl_no = case when req ? 'dl_no' then nullif(upper(trim(coalesce(req->>'dl_no',''))),'') else dl_no end,
      email = case when req ? 'email' then nullif(trim(coalesce(req->>'email','')),'') else email end,
      dob = case when req ? 'dob' then nullif(trim(coalesce(req->>'dob','')),'') else dob end,
      address = case when req ? 'address' then nullif(trim(coalesce(req->>'address','')),'') else address end,
      emergency_contact = case when req ? 'emergency_contact' then nullif(trim(coalesce(req->>'emergency_contact','')),'') else emergency_contact end,
      photo_url = case when req ? 'photo_url' then nullif(trim(coalesce(req->>'photo_url','')),'') else photo_url end,
      pending_profile = null,
      pending_profile_at = null,
      pending_reject_reason = null
    where id = p_rider;
  else
    update riders set
      pending_profile = null,
      pending_profile_at = null,
      pending_reject_reason = coalesce(nullif(trim(coalesce(p_reason,'')),''), 'অ্যাডমিন অনুমোদন করেননি')
    where id = p_rider;
  end if;
  return true;
end $$;

-- Midnight reset fix (Asia/Kolkata) in rider_set_online & rider_home
create or replace function public.rider_set_online(p_on boolean) returns boolean language plpgsql security definer
set search_path = public as $$
declare me riders; add_m int := 0;
  today_d date := (now() at time zone 'Asia/Kolkata')::date;
  day_start timestamptz := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
begin
  if not rider_ok() then raise exception 'not_approved'; end if;
  select * into me from riders where id = auth.uid() for update;
  if me.online and not p_on and me.online_since is not null then
    add_m := greatest(0, floor(extract(epoch from (now() - greatest(me.online_since, day_start))) / 60)::int);
  end if;
  update riders set
    online = p_on,
    online_since = case when p_on then case when me.online and me.online_day = today_d then coalesce(me.online_since, now()) else now() end else null end,
    online_day = today_d,
    online_mins_today = least(1440, case when me.online_day = today_d then coalesce(me.online_mins_today, 0) + add_m else add_m end)
  where id = auth.uid();
  if not p_on and not exists(select 1 from bookings where rider_id=auth.uid() and status in ('accepted','started')) then
    delete from rider_locations where rider_id=auth.uid(); end if;
  return true;
end $$;

create or replace function public.track_booking(p_id uuid, p_token uuid) returns json language sql stable security definer
set search_path = public as $$
  select json_build_object('id',b.id,'code',b.code,'status',b.status,'pickup',b.pickup,'drop_loc',b.drop_loc,
    'pickup_lat',b.pickup_lat,'pickup_lng',b.pickup_lng,'drop_lat',b.drop_lat,'drop_lng',b.drop_lng,'minutes',b.minutes,
    'km',b.km,'fare',b.fare,'scheduled_at',b.scheduled_at,'created_at',b.created_at,'rating',b.rating,'pay_mode',b.pay_mode,
    'pay_pref',b.pay_pref,'arrived_at',b.arrived_at,
    'otp', case when b.status in ('new','forwarded','accepted') then s.otp end,
    'rider', case when r.id is not null and b.status in ('accepted','started','completed')
       then json_build_object('name',r.name,'phone', case when b.status <> 'completed' then r.phone end,'vehicle_no',r.vehicle_no,
         'bike_model',r.bike_model,'verified',r.verified,'photo_url',r.photo_url,
         'lat', case when b.status <> 'completed' then l.lat end, 'lng', case when b.status <> 'completed' then l.lng end,
         'loc_at', case when b.status <> 'completed' then l.at end) end)
  from bookings b join booking_secrets s on s.booking_id = b.id left join riders r on r.id = b.rider_id
    left join rider_locations l on l.rider_id = r.id
  where b.id = p_id and s.token = p_token $$;

create or replace function public.rider_home() returns json language plpgsql stable security definer
set search_path = public as $$
declare me riders; s settings; tot_comm int; paid_comm int; skips_cnt int; acc_cnt int; mins_t int;
  today_d date := (now() at time zone 'Asia/Kolkata')::date;
  day_start timestamptz := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
begin
  select * into me from riders where id = auth.uid();
  if me.id is null then return null; end if;
  select * into s from settings where id=1;
  select coalesce(sum(commission),0)::int into tot_comm from bookings where rider_id=me.id and status='completed';
  select coalesce(sum(amount),0)::int into paid_comm from commission_payments where rider_id=me.id;
  select count(*)::int into skips_cnt from booking_skips where rider_id=me.id;
  select count(*)::int into acc_cnt from bookings where rider_id=me.id and status in ('accepted','started','completed');
  mins_t := least(1440,
    (case when me.online_day = today_d then coalesce(me.online_mins_today, 0) else 0 end)
    + (case when me.online and me.online_since is not null
        then greatest(0, floor(extract(epoch from (now() - greatest(me.online_since, day_start))) / 60)::int)
        else 0 end));
  return json_build_object(
    'me', row_to_json(me),
    'admin_phone', s.phone,
    'target', json_build_object('free_wait', coalesce(s.free_wait_mins,5)),
    'targets', coalesce((select json_agg(t order by t.created_at desc) from rider_targets t where t.active), '[]'::json),
    'wallet', json_build_object('total', tot_comm, 'paid', paid_comm, 'due', greatest(0, tot_comm - paid_comm),
      'payments', coalesce((select json_agg(x order by x.created_at desc) from (select id, amount, note, created_at from commission_payments where rider_id=me.id order by created_at desc limit 20) x), '[]'::json)),
    'stats', json_build_object('accepted', acc_cnt, 'skipped', skips_cnt, 'online_mins', mins_t),
    'leaderboard', coalesce((select json_agg(x) from (
      select r.name, count(b.id)::int as rides, round(coalesce(avg(b.rating),0)::numeric, 1) as rating, (r.id = me.id) as is_me
      from riders r join bookings b on b.rider_id = r.id and b.status='completed' and b.completed_at > now() - interval '7 days'
      where r.approved and not r.blocked
      group by r.id, r.name order by rides desc, rating desc limit 5) x), '[]'::json),
    'offers', coalesce((select json_agg(x order by x.created_at) from (
        select id, code, customer_name, phone, pickup, pickup_lat, pickup_lng, drop_loc, drop_lat, drop_lng, km, minutes, fare, pay_pref, scheduled_at, note, created_at, (offered_to = me.id) is true as direct
        from bookings b where me.approved and not me.blocked and me.online and b.status='forwarded'
          and (b.offered_to is null or b.offered_to = me.id)
          and not exists(select 1 from booking_skips k where k.booking_id=b.id and k.rider_id=me.id)) x), '[]'::json),
    'active', coalesce((select json_agg(x order by x.started_at nulls last, x.scheduled_at nulls first) from (
        select id, code, status, customer_name, phone, pickup, pickup_lat, pickup_lng, drop_loc, drop_lat, drop_lng, km, minutes, fare, pay_pref, arrived_at, scheduled_at, started_at, note
        from bookings where me.approved and not me.blocked and rider_id=me.id and status in ('accepted','started')) x), '[]'::json),
    'history', coalesce((select json_agg(x order by x.completed_at desc) from (
        select code, pickup, drop_loc, km, fare, commission, pay_mode, rating, completed_at
        from bookings where rider_id=me.id and status='completed' and completed_at > now() - interval '31 days'
        order by completed_at desc limit 500) x), '[]'::json));
end $$;

create or replace function public.admin_version() returns text language plpgsql stable security definer
set search_path = public as $$
begin perform need_admin();
  return (select count(*)||':'||coalesce(sum(rev),0) from bookings) || '|' || (select count(*)||':'||coalesce(sum(rev),0) from riders)
    || '|' || (select count(*)||':'||coalesce(sum(rev),0) from customers) || '|' || (select count(*)||':'||coalesce(sum(rev),0) from campaigns)
    || '|' || (select count(*)||':'||coalesce(sum(rev),0) from rider_targets)
    || '|' || (select count(*)||':'||coalesce(sum(rev),0) from support_tickets);
end $$;

create or replace function public.admin_data() returns json language plpgsql stable security definer
set search_path = public as $$
begin perform need_admin();
  return json_build_object(
    'settings', get_settings(),
    'customers', coalesce((select json_agg(json_build_object(
      'phone',c.phone,'name',c.name,'email',c.email,'dob',c.dob,'address',c.address,
      'emergency_contact',c.emergency_contact,'photo_url',c.photo_url,
      'created_at',c.created_at,'locked_until',c.locked_until,'failed_attempts',c.failed_attempts
    ) order by c.created_at desc) from customers c), '[]'::json),
    'campaigns', coalesce((select json_agg(c order by c.created_at desc) from campaigns c), '[]'::json),
    'targets', coalesce((select json_agg(t order by t.created_at desc) from rider_targets t), '[]'::json),
    'tickets', coalesce((select json_agg(t order by t.created_at desc) from (select * from support_tickets order by created_at desc limit 200) t), '[]'::json),
    'commission_payments', coalesce((select json_agg(p order by p.created_at desc) from (select * from commission_payments order by created_at desc limit 500) p), '[]'::json),
    'riders', coalesce((select json_agg(x order by x.created_at) from (
      select r.*, coalesce(r.email, u.email) as login_email
      from riders r left join auth.users u on u.id = r.id
    ) x), '[]'::json),
    'bookings', coalesce((select json_agg(x order by x.created_at desc) from (
        select b.*, s.otp, (select count(*) from booking_skips k where k.booking_id = b.id) as skips
        from bookings b join booking_secrets s on s.booking_id = b.id
        where b.status in ('new','forwarded','accepted','started') or b.created_at > now() - interval '31 days'
        order by b.created_at desc limit 1000) x), '[]'::json));
end $$;

grant execute on function public.customer_register(text,text,text,text,text,text,text) to anon, authenticated;
grant execute on function public.customer_profile(text,uuid) to anon, authenticated;
grant execute on function public.customer_update_profile(text,uuid,text,text,text,text,text,text) to anon, authenticated;
grant execute on function public.rider_register(text,text,text,text,text,text,text) to anon, authenticated;
grant execute on function public.rider_request_profile_update(text,text,text,text,text,text,text,text,text,text) to anon, authenticated;
grant execute on function public.admin_review_rider_profile(uuid,boolean,text) to anon, authenticated;

-- ===== v34: Admin Reset Rider Password (Supabase Auth) =====
create or replace function public.admin_reset_rider_pass(p_rider uuid, p_new text) returns boolean
language plpgsql security definer set search_path = public, auth, extensions as $$
declare pw text := coalesce(p_new, '');
begin
  perform need_admin();
  if length(pw) < 6 or length(pw) > 72 then raise exception 'weak_pass'; end if;
  if not exists(select 1 from public.riders where id = p_rider) then return false; end if;
  update auth.users
  set encrypted_password = crypt(pw, gen_salt('bf')),
      updated_at = now()
  where id = p_rider;
  return found;
end $$;
grant execute on function public.admin_reset_rider_pass(uuid, text) to anon, authenticated;
