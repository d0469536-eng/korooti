-- ============================================================
-- كارت الولاء — نسخة متعددة الأنشطة + تسجيل دخول
-- شغّل الملف كله مرة واحدة في Supabase > SQL Editor
-- ============================================================
begin;

-- ---------- 1. الأنشطة ----------
create table public.shops (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'نشاط جديد',
  reward text not null default 'هدية',
  total int not null default 5 check (total between 1 and 20),
  cooldown_hours int not null default 6 check (cooldown_hours between 0 and 72),
  photo text,
  join_code text not null unique,
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ---------- 2. الموظفين (صاحب النشاط / كاشير) ----------
create table public.staff (
  user_id uuid not null references auth.users(id) on delete cascade,
  shop_id uuid not null references public.shops(id) on delete cascade,
  role text not null check (role in ('owner','cashier')),
  created_at timestamptz not null default now(),
  primary key (user_id, shop_id)
);
create index staff_shop_idx on public.staff(shop_id);

-- ---------- 3. الكروت ----------
create table public.cards (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  secret uuid not null unique default gen_random_uuid(),
  code text not null,
  name text not null,
  phone text,
  stamps int not null default 0 check (stamps >= 0),
  visits int not null default 0,
  rewards int not null default 0,
  last_stamp_at timestamptz,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  unique (shop_id, code)
);
create index cards_shop_idx on public.cards(shop_id) where deleted = false;
create unique index cards_phone_shop on public.cards(shop_id, phone)
  where phone is not null and deleted = false;

-- ---------- 4. الأحداث والرسايل ----------
create table public.events (
  id bigint generated always as identity primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  card_id uuid not null references public.cards(id) on delete cascade,
  type text not null check (type in ('stamp','reward','undo')),
  at timestamptz not null default now(),
  by_user uuid,
  prev_last timestamptz
);
create index events_shop_idx on public.events(shop_id, at desc);

create table public.messages (
  id bigint generated always as identity primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  body text not null,
  send_at timestamptz not null default now(),
  by_user uuid,
  created_at timestamptz not null default now()
);

-- ---------- 5. دوال مساعدة ----------
create function public.my_shop() returns uuid
language sql stable security definer set search_path = '' as $$
  select shop_id from public.staff where user_id = auth.uid()
  order by (role = 'owner') desc, created_at limit 1
$$;

create function public.my_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.staff where user_id = auth.uid()
  order by (role = 'owner') desc, created_at limit 1
$$;

create function public.is_staff(p_shop uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff where user_id = auth.uid() and shop_id = p_shop)
$$;

create function public.is_owner(p_shop uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff where user_id = auth.uid() and shop_id = p_shop and role = 'owner')
$$;

-- ---------- 6. RLS: كل صف مربوط بنشاطه ----------
alter table public.shops    enable row level security;
alter table public.staff    enable row level security;
alter table public.cards    enable row level security;
alter table public.events   enable row level security;
alter table public.messages enable row level security;

-- shops: تشوفها بس لو انت من طاقمها، وتعدّلها لو انت صاحبها
create policy shops_read on public.shops for select
  using (public.is_staff(id));
create policy shops_update on public.shops for update
  using (public.is_owner(id)) with check (public.is_owner(id));

-- staff: كل واحد بيشوف صفه، والصاحب بيشوف طاقم نشاطه
create policy staff_self on public.staff for select
  using (user_id = auth.uid() or public.is_owner(shop_id));

-- cards: الطاقم بس، وجوه نشاطه بس. الإضافة والتعديل والحذف للصاحب.
create policy cards_read on public.cards for select
  using (public.is_staff(shop_id));
create policy cards_write on public.cards for insert
  with check (public.is_owner(shop_id));
create policy cards_update on public.cards for update
  using (public.is_staff(shop_id)) with check (public.is_staff(shop_id));
create policy cards_delete on public.cards for delete
  using (public.is_owner(shop_id));

-- events: الطاقم يقرا، والكتابة من الدوال بس
create policy events_read on public.events for select
  using (public.is_staff(shop_id));

-- messages: صاحب النشاط بس
create policy messages_owner on public.messages for all
  using (public.is_owner(shop_id)) with check (public.is_owner(shop_id));

-- ---------- 7. الدوال ----------
-- إنشاء نشاط جديد (أول ما حد يسجّل)
create function public.create_shop(p_name text) returns public.shops
language plpgsql security definer set search_path = '' as $$
declare s public.shops; v_code text;
begin
  if auth.uid() is null then raise exception 'لازم تسجل دخول الأول'; end if;
  if length(trim(coalesce(p_name,''))) not between 2 and 60 then raise exception 'اكتب اسم النشاط'; end if;
  if exists (select 1 from public.staff where user_id = auth.uid() and role = 'owner') then
    raise exception 'عندك نشاط مسجل بالفعل';
  end if;
  loop
    v_code := upper(substr(md5(random()::text), 1, 6));
    exit when not exists (select 1 from public.shops where join_code = v_code);
  end loop;
  insert into public.shops (name, owner_id, join_code)
    values (trim(p_name), auth.uid(), v_code) returning * into s;
  insert into public.staff (user_id, shop_id, role) values (auth.uid(), s.id, 'owner');
  return s;
end $$;

-- كاشير ينضم بكود النشاط
create function public.join_shop(p_code text) returns public.shops
language plpgsql security definer set search_path = '' as $$
declare s public.shops;
begin
  if auth.uid() is null then raise exception 'لازم تسجل دخول الأول'; end if;
  select * into s from public.shops where join_code = upper(trim(p_code));
  if not found then raise exception 'كود النشاط مش صح'; end if;
  insert into public.staff (user_id, shop_id, role) values (auth.uid(), s.id, 'cashier')
    on conflict (user_id, shop_id) do nothing;
  return s;
end $$;

-- نشاط الزبون (للصفحة العامة: الاسم والهدية بس)
create function public.public_shop(p_shop uuid) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('id', s.id, 'name', s.name, 'reward', s.reward,
                            'total', s.total, 'photo', s.photo)
  from public.shops s where s.id = p_shop
$$;

-- الزبون يعمل كارت بنفسه (من غير تسجيل دخول)
create function public.create_card(p_shop uuid, p_name text, p_phone text) returns json
language plpgsql security definer set search_path = '' as $$
declare c public.cards; v_code text; s public.shops;
begin
  select * into s from public.shops where id = p_shop;
  if not found then raise exception 'النشاط مش موجود'; end if;
  if length(trim(coalesce(p_name,''))) not between 2 and 60 then raise exception 'اكتب اسمك الأول'; end if;
  if coalesce(p_phone,'') !~ '^01[0-9]{9}$' then raise exception 'رقم الموبايل مش صح'; end if;
  if exists (select 1 from public.cards where shop_id = p_shop and phone = p_phone and not deleted) then
    raise exception 'الرقم ده عنده كارت — اسأل الكاشير';
  end if;
  loop
    v_code := (100000 + floor(random() * 900000))::int::text;
    exit when not exists (select 1 from public.cards where shop_id = p_shop and code = v_code);
  end loop;
  insert into public.cards (shop_id, name, phone, code)
    values (p_shop, trim(p_name), p_phone, v_code) returning * into c;
  return json_build_object('id', c.id, 'secret', c.secret, 'code', c.code, 'name', c.name,
                           'stamps', c.stamps, 'total', s.total, 'reward', s.reward);
end $$;

-- كارت الزبون بلينكه (من غير تسجيل دخول) — من غير رقم موبايل
create function public.card_by_secret(p_secret uuid) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'id', c.id, 'name', c.name, 'code', c.code, 'stamps', c.stamps,
    'visits', c.visits, 'rewards', c.rewards, 'last_stamp_at', c.last_stamp_at,
    'shop', json_build_object('id', s.id, 'name', s.name, 'reward', s.reward,
                              'total', s.total, 'photo', s.photo))
  from public.cards c join public.shops s on s.id = c.shop_id
  where c.secret = p_secret and not c.deleted
$$;

-- بحث الكاشير بالكود (جوه نشاطه بس)
create function public.find_card(p_code text) returns json
language plpgsql stable security definer set search_path = '' as $$
declare sh uuid := public.my_shop(); c public.cards;
begin
  if sh is null then raise exception 'مش مسموح'; end if;
  select * into c from public.cards
    where shop_id = sh and code = trim(p_code) and not deleted;
  if not found then return null; end if;
  return json_build_object('id', c.id, 'name', c.name, 'phone', c.phone, 'code', c.code,
    'stamps', c.stamps, 'visits', c.visits, 'rewards', c.rewards,
    'last_stamp_at', c.last_stamp_at, 'created_at', c.created_at);
end $$;

-- إضافة ختم (القفل بيتنفذ هنا)
create function public.add_stamp(p_card uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare c public.cards; s public.shops; sh uuid;
begin
  select * into c from public.cards where id = p_card and not deleted for update;
  if not found then raise exception 'الكارت مش موجود'; end if;
  if not public.is_staff(c.shop_id) then raise exception 'مش مسموح'; end if;
  select * into s from public.shops where id = c.shop_id;
  if c.stamps >= s.total then raise exception 'الكارت مليان — سلّم الهدية الأول'; end if;
  if c.last_stamp_at is not null and c.last_stamp_at > now() - make_interval(hours => s.cooldown_hours) then
    raise exception 'لسه بدري على ختمة جديدة';
  end if;
  insert into public.events (shop_id, card_id, type, by_user, prev_last)
    values (c.shop_id, c.id, 'stamp', auth.uid(), c.last_stamp_at);
  update public.cards set stamps = stamps + 1, visits = visits + 1, last_stamp_at = now()
    where id = c.id returning * into c;
  return json_build_object('id', c.id, 'name', c.name, 'stamps', c.stamps, 'visits', c.visits,
                           'last_stamp_at', c.last_stamp_at);
end $$;

-- تراجع عن آخر ختم (٣٠ ثانية، ومن نفس اللي ختم)
create function public.undo_stamp(p_card uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare c public.cards; e public.events;
begin
  select * into c from public.cards where id = p_card for update;
  if not found then raise exception 'الكارت مش موجود'; end if;
  if not public.is_staff(c.shop_id) then raise exception 'مش مسموح'; end if;
  select * into e from public.events where card_id = p_card and type = 'stamp'
    order by id desc limit 1;
  if e.id is null or e.by_user is distinct from auth.uid()
     or e.at < now() - interval '30 seconds' then
    raise exception 'مينفعش تتراجع';
  end if;
  delete from public.events where id = e.id;
  update public.cards set stamps = greatest(stamps - 1, 0),
         visits = greatest(visits - 1, 0), last_stamp_at = e.prev_last
    where id = p_card returning * into c;
  return json_build_object('id', c.id, 'name', c.name, 'stamps', c.stamps, 'visits', c.visits,
                           'last_stamp_at', c.last_stamp_at);
end $$;

-- تسليم الهدية
create function public.redeem(p_card uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare c public.cards; s public.shops;
begin
  select * into c from public.cards where id = p_card and not deleted for update;
  if not found then raise exception 'الكارت مش موجود'; end if;
  if not public.is_staff(c.shop_id) then raise exception 'مش مسموح'; end if;
  select * into s from public.shops where id = c.shop_id;
  if c.stamps < s.total then raise exception 'الكارت لسه ما اكتملش'; end if;
  update public.cards set stamps = 0, rewards = rewards + 1
    where id = c.id returning * into c;
  insert into public.events (shop_id, card_id, type, by_user) values (c.shop_id, c.id, 'reward', auth.uid());
  return json_build_object('id', c.id, 'name', c.name, 'stamps', c.stamps, 'rewards', c.rewards);
end $$;

-- الطاقم يضيف زبون من الكاشير
create function public.staff_add_card(p_name text, p_phone text) returns json
language plpgsql security definer set search_path = '' as $$
declare sh uuid := public.my_shop(); c public.cards; v_code text;
begin
  if sh is null then raise exception 'مش مسموح'; end if;
  if length(trim(coalesce(p_name,''))) not between 2 and 60 then raise exception 'اكتب اسم الزبون'; end if;
  if coalesce(p_phone,'') !~ '^01[0-9]{9}$' then raise exception 'رقم الموبايل مش صح'; end if;
  if exists (select 1 from public.cards where shop_id = sh and phone = p_phone and not deleted) then
    raise exception 'الرقم ده عنده كارت';
  end if;
  loop
    v_code := (100000 + floor(random() * 900000))::int::text;
    exit when not exists (select 1 from public.cards where shop_id = sh and code = v_code);
  end loop;
  insert into public.cards (shop_id, name, phone, code)
    values (sh, trim(p_name), p_phone, v_code) returning * into c;
  return json_build_object('id', c.id, 'secret', c.secret, 'name', c.name, 'phone', c.phone, 'code', c.code);
end $$;

-- ---------- 8. الصلاحيات ----------
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.my_shop(), public.my_role(), public.is_staff(uuid), public.is_owner(uuid) to authenticated;
grant execute on function public.create_shop(text), public.join_shop(text), public.find_card(text),
  public.add_stamp(uuid), public.undo_stamp(uuid), public.redeem(uuid), public.staff_add_card(text, text) to authenticated;
grant execute on function public.public_shop(uuid), public.create_card(uuid, text, text), public.card_by_secret(uuid) to anon, authenticated;

commit;
