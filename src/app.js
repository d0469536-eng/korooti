(function () {
  'use strict';

  /* ---------- config ---------- */
  var SHOP_ID = 'cloud';
  var SUPABASE_URL = 'https://YOUR-PROJECT.supabase.co';
  var SUPABASE_ANON = 'YOUR-ANON-PUBLIC-KEY';
  var BASE = 'cloud/';
  var KEY_CARD = 'wc.card.' + SHOP_ID;
  var KEY_CACHE = 'wc.cache.' + SHOP_ID;

  /* ---------- state ---------- */
  var state = {
    shop: { name: 'كروتي', reward: 'هدية', total: 5, cooldownHours: 6, photo: '', trialLimit: 5, shared: false },
    cards: {},
    connected: false,
    screen: 'card',
    myCardId: null,
    popId: null,
    cashier: { code: '', cardId: null, msg: '', kind: '' },
    owner: { draft: null },
    customers: { q: '', filter: 'all', sort: 'new', open: null, edit: null },
    messages: { tab: 'new', text: '', toId: '', toName: '', sent: [] },
    activity: { filter: 'all', cardId: null },
    analytics: { days: 30 },
    cardMode: null,
    sheet: null,
    ready: false,
    loaded: false
  };

  try { state.myCardId = localStorage.getItem(KEY_CARD) || null; } catch (e) {}
  try {
    var cached = JSON.parse(localStorage.getItem(KEY_CACHE) || 'null');
    if (cached) {
      if (cached.shop) state.shop = Object.assign(state.shop, cached.shop);
      if (cached.cards) { state.cards = cached.cards; state.loaded = Object.keys(cached.cards).length > 0; }
      if (cached.sent) state.messages.sent = cached.sent;
    }
  } catch (e) {}

  /* ---------- helpers ---------- */
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function cards() {
    return Object.keys(state.cards).map(function (k) { return state.cards[k]; });
  }
  function cardList() {
    return cards().filter(function (c) { return c && c.id && !c.deleted; }).sort(function (a, b) {
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }
  function myCard() { return state.myCardId ? state.cards[state.myCardId] : null; }
  function timeOf(iso) {
    if (!iso) return '';
    try {
      return new Intl.DateTimeFormat('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
    } catch (e) { return ''; }
  }
  function dayKey(d) {
    var x = new Date(d);
    return x.getFullYear() + '-' + (x.getMonth() + 1) + '-' + x.getDate();
  }
  function cooldownLeft(card) {
    if (!card || !card.lastStampAt) return 0;
    var ms = state.shop.cooldownHours * 3600 * 1000;
    var left = Date.parse(card.lastStampAt) + ms - Date.now();
    return left > 0 ? left : 0;
  }
  function hoursLeft(ms) {
    var total = Math.round(ms / 60000);
    var h = Math.floor(total / 60);
    var m = total % 60;
    if (h <= 0) return m + ' دقيقة';
    return h + ' ساعة' + (m ? ' و' + m + ' دقيقة' : '');
  }
  function leftWord(n) {
    if (n === 1) return 'ختمة واحدة';
    if (n === 2) return 'ختمتين';
    if (n >= 3 && n <= 10) return n + ' ختمات';
    return n + ' ختمة';
  }
  function dropSvg(size, sw) {
    return '<svg viewBox="0 0 24 24" width="' + (size || 20) + '" height="' + (size || 20) + '" fill="none" stroke="currentColor" stroke-width="' + (sw || 1.7) + '" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>';
  }
  function giftSvg(s) {
    return '<svg viewBox="0 0 24 24" width="' + (s || 18) + '" height="' + (s || 18) + '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-7"/><path d="M2.5 8.5h19V12h-19z"/><path d="M12 8.5V20"/><path d="M12 8.5S10.5 3.5 8 3.5a2.5 2.5 0 0 0 0 5z"/><path d="M12 8.5s1.5-5 4-5a2.5 2.5 0 0 1 0 5z"/></svg>';
  }
  function scanSvg(s) {
    return '<svg viewBox="0 0 24 24" width="' + (s || 24) + '" height="' + (s || 24) + '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8"/><path d="M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8"/><path d="M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16"/><path d="M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16"/><path d="M7 12h10"/></svg>';
  }
  function userSvg(s) {
    return '<svg viewBox="0 0 24 24" width="' + (s || 18) + '" height="' + (s || 18) + '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.4"/><path d="M4.5 20c1.4-3.6 4.2-5.4 7.5-5.4s6.1 1.8 7.5 5.4"/></svg>';
  }
  function stampIcoSvg(s) {
    return '<svg viewBox="0 0 24 24" width="' + (s || 18) + '" height="' + (s || 18) + '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>';
  }
  function clockSvg(s) {
    return '<svg viewBox="0 0 24 24" width="' + (s || 18) + '" height="' + (s || 18) + '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 1.8"/></svg>';
  }
  function chevSvg() {
    return '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 6l-6 6 6 6"/></svg>';
  }

  function markSvg(s) {
    return '<svg viewBox="0 0 24 24" width="' + (s || 18) + '" height="' + (s || 18) + '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>';
  }
  function offerSvg(s) { s = s || 20; return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10v4a1 1 0 0 0 1 1h2l4 4V5L7 9H5a1 1 0 0 0-1 1z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/><path d="M19 6a9 9 0 0 1 0 12"/></svg>'; }
  function infoSvg(s) { s = s || 18; return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/></svg>'; }
  function tickSvg() { return '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5 5L20 6.5"/></svg>'; }
  function penSvg(s) { s = s || 18; return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15.5 4.5l4 4L8 20H4v-4z"/></svg>'; }
  function trashSvg(s) { s = s || 18; return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16"/><path d="M9 7V5h6v2"/><path d="M6 7l1 13h10l1-13"/></svg>'; }
  function searchSvg() { return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/></svg>'; }
  function chartSvg(s) { s = s || 18; return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M4 19V5"/><path d="M4 19h16"/><path d="M8 15v-4"/><path d="M12 15V7"/><path d="M16 15v-6"/></svg>'; }
  function cardSvg(s) { s = s || 18; return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19"/><path d="M6 15h4"/></svg>'; }
  function logoutSvg(s) { s = s || 18; return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4"/><path d="M10 8l-4 4 4 4"/><path d="M6 12h9"/></svg>'; }
  function shareSvg(s) { s = s || 18; return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3"/><path d="M8 7l4-4 4 4"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>'; }
  function waSvg(s) { s = s || 18; return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.5 8.5 0 0 1-12.6 7.5L3 21l2-5.2A8.5 8.5 0 1 1 21 11.5z"/><path d="M8.5 9.5c0 3 2 5 5 5"/></svg>'; }

  function stampGrid(n, total, popIndex, tone) {
    var dark = tone === 'dark';
    var out = '<div class="' + (dark ? 'w-stamps' : 'stamps') + '">';
    for (var i = 0; i < total; i++) {
      var on = i < n;
      var pop = (popIndex === i) ? ' pop' : '';
      var cls = dark ? 'w-stamp' : 'stamp';
      out += '<div class="' + cls + (on ? ' on' : '') + pop + '">' + stampIcoSvg(dark ? 19 : 18) + '</div>';
    }
    return out + '</div>';
  }
  var toastTimer = null;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('on'); }, 2200);
  }
  function saveCache() {
    try {
      localStorage.setItem(KEY_CACHE, JSON.stringify({ shop: state.shop, cards: state.cards, sent: state.messages.sent }));
    } catch (e) {}
  }
  function qrSvg(text) {
    try {
      var qr = qrcode(0, 'M');
      qr.addData(text);
      qr.make();
      return qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    } catch (e) { return ''; }
  }

  /* ---------- cloud: Supabase (auth + data + realtime) ---------- */
  var sb = null;
  var chan = null;

  function cloudConfig() {
    var u = SUPABASE_URL, k = SUPABASE_ANON;
    try {
      if (window.WC_CONFIG) {
        if (window.WC_CONFIG.SUPABASE_URL) u = String(window.WC_CONFIG.SUPABASE_URL).trim();
        if (window.WC_CONFIG.SUPABASE_ANON) k = String(window.WC_CONFIG.SUPABASE_ANON).trim();
      }
      var o = JSON.parse(localStorage.getItem('wc.cloud') || 'null');
      if (o && o.url && o.key) { u = o.url; k = o.key; }
    } catch (e) {}
    return { url: u, key: k };
  }

  function initCloud() {
    if (sb) return sb;
    var c = cloudConfig();
    if (!window.supabase || c.url.indexOf('YOUR-PROJECT') === 0) return null;
    sb = window.supabase.createClient(c.url, c.key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
    });
    return sb;
  }

  function money(x) { return x; }

  function mapCard(r) {
    return {
      id: r.id, shopId: r.shop_id, name: r.name, phone: r.phone, code: r.code,
      stamps: r.stamps, visits: r.visits, rewards: r.rewards,
      lastStampAt: r.last_stamp_at, createdAt: r.created_at, total: r.total || state.shop.total
    };
  }

  async function loadAll() {
    var shop = await sb.from('shops').select('*').eq('id', state.shopId).maybeSingle();
    if (shop.data) {
      state.shop = {
        name: shop.data.name, reward: shop.data.reward, total: shop.data.total,
        cooldownHours: shop.data.cooldown_hours, photo: shop.data.photo || '',
        joinCode: shop.data.join_code, trialLimit: 1000000, shared: true
      };
    }
    var cs = await sb.from('cards').select('*').eq('shop_id', state.shopId).eq('deleted', false);
    if (cs.data) {
      state.cards = {};
      cs.data.forEach(function (r) {
        var c = mapCard(r);
        if (c.shopId === state.shopId) state.cards[c.id] = c;
      });
      state.loaded = cs.data.length > 0;
    }
    var ev = await sb.from('events').select('*').eq('shop_id', state.shopId).order('at', { ascending: false }).limit(500);
    state.events = (ev && ev.data) ? ev.data.map(function (r) {
      return { t: r.at, k: r.type === 'reward' ? 'reward' : (r.type === 'stamp' ? 'stamp' : 'undo'), cardId: r.card_id };
    }) : [];
    var ms = await sb.from('messages').select('*').eq('shop_id', state.shopId).order('created_at', { ascending: false }).limit(50);
    if (ms.data) state.messages.sent = ms.data.map(function (m) { return { text: m.body, at: m.created_at, to: 'الكل' }; });
    saveCache();
  }

  function subscribe() {
    if (!sb || !state.shopId) return;
    if (chan) { try { sb.removeChannel(chan); } catch (e) {} }
    chan = sb.channel('shop-' + state.shopId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cards', filter: 'shop_id=eq.' + state.shopId }, function (p) {
        if (p.eventType === 'DELETE') { delete state.cards[p.old.id]; }
        else {
          var c = mapCard(p.new);
          if (p.new.deleted) delete state.cards[c.id]; else state.cards[c.id] = c;
        }
        render();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'shops', filter: 'id=eq.' + state.shopId }, function (p) {
        if (p.new) {
          state.shop.name = p.new.name; state.shop.reward = p.new.reward;
          state.shop.total = p.new.total; state.shop.cooldownHours = p.new.cooldown_hours;
          state.shop.photo = p.new.photo || '';
          render();
        }
      })
      .subscribe();
  }

  function rpc(fn, args) {
    return sb.rpc(fn, args || {}).then(function (r) {
      if (r.error) { toast(r.error.message || 'حصلت مشكلة'); return null; }
      return r.data;
    });
  }

  // the app writes whole objects to pseudo-topics; map each write to a DB operation
  function publish(topic, obj) {
    if (!sb || !state.user) { toast('لازم تسجل دخول'); return false; }
    var path = topic.replace(BASE, '');
    if (path === 'shop') {
      sb.from('shops').update({
        name: obj.name, reward: obj.reward, total: obj.total,
        cooldown_hours: obj.cooldownHours, photo: obj.photo || null
      }).eq('id', state.shopId).then(function (r) { if (r.error) toast(r.error.message); });
      return true;
    }
    if (path === 'messages') {
      var list = (obj && obj.list) || [];
      var last = list[0];
      if (last) {
        sb.from('messages').insert({ shop_id: state.shopId, body: last.text, by_user: state.user.id })
          .then(function (r) { if (r.error) toast(r.error.message); });
      }
      return true;
    }
    if (path.indexOf('card/') === 0) {
      var id = path.slice(5);
      var prev = state.cards[id];
      if (obj && obj.deleted) {
        sb.from('cards').update({ deleted: true }).eq('id', id).eq('shop_id', state.shopId)
          .then(function (r) { if (r.error) toast(r.error.message); });
        return true;
      }
      if (!prev) {
        rpc('staff_add_card', { p_name: obj.name, p_phone: obj.phone }).then(function (d) {
          if (d) { loadAll().then(render); }
        });
        return true;
      }
      if (typeof obj.stamps === 'number' && obj.stamps > prev.stamps) {
        rpc('add_stamp', { p_card: id }).then(function (d) { if (d) loadAll().then(render); });
        return true;
      }
      if (typeof obj.stamps === 'number' && obj.stamps < prev.stamps) {
        if (prev.stamps - obj.stamps === 1 && obj.undo === true) {
          rpc('undo_stamp', { p_card: id }).then(function (d) { if (d) loadAll().then(render); });
        } else {
          sb.from('cards').update({ stamps: obj.stamps }).eq('id', id)
            .then(function (r) { if (r.error) toast(r.error.message); });
        }
        return true;
      }
      if (obj.name !== prev.name || obj.phone !== prev.phone) {
        sb.from('cards').update({ name: obj.name, phone: obj.phone }).eq('id', id)
          .then(function (r) { if (r.error) toast(r.error.message); });
      }
      return true;
    }
    return false;
  }

  /* ---------- auth screens ---------- */
  function authShell(inner) {
    return '<div class="auth-wrap"><div class="auth-mark">' + markSvg(30) + '</div><h2 style="text-align:center">كروتي</h2>' + inner + '</div>';
  }

  function renderAuth(mode, msg) {
    document.body.classList.add('is-auth');
    var box = '';
    if (mode === 'login') {
      box = '<h1 class="auth-h">ادخل على حسابك</h1>' +
        '<p class="auth-s">بالإيميل والباسورد اللي سجلت بيهم.</p>' +
        '<label class="field"><span>الإيميل</span><input id="auEmail" type="email" inputmode="email" autocomplete="email" placeholder="name@example.com"></label>' +
        '<label class="field"><span>الباسورد</span><input id="auPass" type="password" autocomplete="current-password" placeholder="••••••••"></label>' +
        '<div class="auth-msg">' + esc(msg || '') + '</div>' +
        '<button class="btn primary" data-auth="login">دخول</button>' +
        '<div class="auth-alt">معندكش حساب؟ <button class="link" data-auth="to-signup">اعمل حساب لنشاطك</button></div>' +
        '<div class="auth-alt">كاشير جديد؟ <button class="link" data-auth="to-join">انضم بكود النشاط</button></div>';
    } else if (mode === 'signup') {
      box = '<h1 class="auth-h">اعمل حساب لنشاطك</h1>' +
        '<p class="auth-s">الإيميل والباسورد بتوعك، واسم النشاط.</p>' +
        '<label class="field"><span>اسم النشاط</span><input id="auShop" placeholder="اسم محلك أو نشاطك"></label>' +
        '<label class="field"><span>الإيميل</span><input id="auEmail" type="email" inputmode="email" autocomplete="email" placeholder="name@example.com"></label>' +
        '<label class="field"><span>الباسورد</span><input id="auPass" type="password" autocomplete="new-password" placeholder="٦ حروف على الأقل"></label>' +
        '<div class="auth-msg">' + esc(msg || '') + '</div>' +
        '<button class="btn primary" data-auth="signup">اعمل الحساب</button>' +
        '<div class="auth-alt">عندك حساب؟ <button class="link" data-auth="to-login">دخول</button></div>';
    } else {
      box = '<h1 class="auth-h">انضم لفريق العمل</h1>' +
        '<p class="auth-s">خد كود النشاط من صاحبه، وسجّل بياناتك.</p>' +
        '<label class="field"><span>كود النشاط</span><input id="auCode" placeholder="ABC123" style="letter-spacing:.2em;text-transform:uppercase"></label>' +
        '<label class="field"><span>الإيميل</span><input id="auEmail" type="email" inputmode="email" placeholder="name@example.com"></label>' +
        '<label class="field"><span>الباسورد</span><input id="auPass" type="password" placeholder="٦ حروف على الأقل"></label>' +
        '<div class="auth-msg">' + esc(msg || '') + '</div>' +
        '<button class="btn primary" data-auth="join">انضم كاشير</button>' +
        '<div class="auth-alt">عندك حساب كاشير؟ <button class="link" data-auth="to-login">دخول</button></div>';
    }
    $('screenRoot').innerHTML = authShell(box);
    state.authMode = mode;
  }

  function authVal(id) { var el = $(id); return el ? el.value.trim() : ''; }

  async function doAuth(kind) {
    initCloud();
    if (!sb) { renderAuth(state.authMode || 'login', 'المشروع مش متظبط — ناقص رابط Supabase والمفتاح'); return; }
    var email = authVal('auEmail'), pass = authVal('auPass');
    if (kind === 'login') {
      var r = await sb.auth.signInWithPassword({ email: email, password: pass });
      if (r.error) { renderAuth('login', 'الإيميل أو الباسورد مش صح'); return; }
      await afterLogin();
      return;
    }
    if (kind === 'signup') {
      var shopName = authVal('auShop');
      if (shopName.length < 2) { renderAuth('signup', 'اكتب اسم النشاط'); return; }
      var su = await sb.auth.signUp({ email: email, password: pass });
      if (su.error) { renderAuth('signup', su.error.message); return; }
      if (!su.data.session) { renderAuth('login', 'الحساب اتعمل — فعّل الإيميل بعدين ادخل'); return; }
      var mk = await sb.rpc('create_shop', { p_name: shopName });
      if (mk.error) { renderAuth('signup', mk.error.message); return; }
      await afterLogin();
      return;
    }
    if (kind === 'join') {
      var code = authVal('auCode');
      var su2 = await sb.auth.signUp({ email: email, password: pass });
      if (su2.error && String(su2.error.message).indexOf('already') < 0) { renderAuth('join', su2.error.message); return; }
      if (!su2.data.session) {
        var li = await sb.auth.signInWithPassword({ email: email, password: pass });
        if (li.error) { renderAuth('join', 'الحساب موجود — ادخل من صفحة الدخول'); return; }
      }
      var jn = await sb.rpc('join_shop', { p_code: code });
      if (jn.error) { renderAuth('join', jn.error.message); return; }
      await afterLogin();
    }
  }

  async function logout() {
    try { if (sb) await sb.auth.signOut(); } catch (e) {}
    state.user = null; state.role = null; state.shopId = null; state.cards = {};
    if (chan) { try { sb.removeChannel(chan); } catch (e) {} }
    document.body.classList.remove('role-cashier');
    renderAuth('login', 'خدت خروجك');
  }

  async function afterLogin() {
    initCloud();
    var u = await sb.auth.getUser();
    if (!u.data || !u.data.user) { renderAuth('login'); return; }
    state.user = u.data.user;
    var st = await sb.from('staff').select('shop_id, role').eq('user_id', state.user.id).limit(1).maybeSingle();
    if (st.error) { renderAuth('login', st.error.message); return; }
    if (!st.data) { document.body.classList.add('is-auth'); renderAuth('join', 'ادخل كود النشاط عشان تنضم'); return; }
    state.shopId = st.data.shop_id;
    state.role = st.data.role;
    document.body.classList.remove('is-auth');
    document.body.classList.toggle('role-cashier', state.role !== 'owner');
    await loadAll();
    subscribe();
    setConn(true);
    state.ready = true;
    if (state.screen === 'card' && !state.myCardId) state.screen = 'home';
    render();
  }

  async function publicCard(secret) {
    initCloud();
    if (!sb) { toast('المشروع مش متظبط'); return; }
    var r = await sb.rpc('card_by_secret', { p_secret: secret });
    if (r.error || !r.data) {
      $('screenRoot').innerHTML = '<div class="card"><h2>الكارت مش موجود</h2><p class="lede">اتأكد من اللينك اللي معاك.</p></div>';
      return;
    }
    var d = r.data;
    state.shop = { name: d.shop.name, reward: d.shop.reward, total: d.shop.total, photo: d.shop.photo || '', cooldownHours: 6, trialLimit: 0, shared: true };
    state.cards[d.id] = { id: d.id, name: d.name, code: d.code, stamps: d.stamps, visits: d.visits, rewards: d.rewards, lastStampAt: d.last_stamp_at, total: d.shop.total };
    state.myCardId = d.id;
    state.cardMode = null;
    state.screen = 'card';
    state.publicView = true;
    state.ready = true;
    document.body.classList.add('public-view');
    setConn(true);
    render();
  }

  function setConn(on) {
    state.connected = on;
    var el = $('conn');
    el.className = 'conn ' + (on ? 'on' : 'off');
    el.querySelector('span').textContent = on ? 'متصل' : 'غير متصل';
  }

  /* ---------- data actions ---------- */
  function newId() { return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function newCode() {
    var used = {};
    cards().forEach(function (c) { used[c.code] = 1; });
    for (var i = 0; i < 200; i++) {
      var n = String(Math.floor(100000 + Math.random() * 900000));
      if (!used[n]) return n;
    }
    return String(Date.now()).slice(-6);
  }
  function createCard(name, phone) {
    var card = {
      id: newId(), code: newCode(), name: name, phone: phone,
      stamps: 0, total: state.shop.total, visits: 0, rewards: 0,
      createdAt: new Date().toISOString(), lastStampAt: null, history: []
    };
    if (!publish(BASE + 'card/' + card.id, card)) return null;
    state.cards[card.id] = card;
    state.myCardId = card.id;
    try { localStorage.setItem(KEY_CARD, card.id); } catch (e) {}
    saveCache();
    render();
    return card;
  }
  // 30 seconds to take back a stamp given to the wrong customer
  var undoTimer = null;
  function hideUndo() {
    var bar = $('undoBar');
    if (bar) bar.remove();
    clearTimeout(undoTimer);
  }
  function offerUndo(before, after) {
    hideUndo();
    var bar = document.createElement('div');
    bar.id = 'undoBar';
    bar.innerHTML = '<span>ختم لـ ' + esc(after.name) + '</span><button type="button">تراجع</button>';
    bar.querySelector('button').onclick = function () {
      var now = state.cards[after.id];
      if (!now || now.deleted || now.lastStampAt !== after.lastStampAt || now.stamps !== after.stamps) { hideUndo(); toast('الكارت اتغيّر — مينفعش تتراجع'); return; }
      if (!canWrite() || !publish(BASE + 'card/' + before.id, before)) { toast('مش متصل — جرّب تاني بعد لحظة'); return; }
      state.cards[before.id] = before;
      state.popId = null;
      state.cashier.msg = '';
      saveCache();
      hideUndo();
      render();
      toast('اتشال الختم');
    };
    document.body.appendChild(bar);
    undoTimer = setTimeout(hideUndo, 30000);
  }
  function addStamp(card) {
    if (!card) return { ok: false, msg: 'الكارت مش موجود' };
    var left = cooldownLeft(card);
    if (left > 0) return { ok: false, msg: 'آخر ختم كان الساعة ' + timeOf(card.lastStampAt) + ' — فاضل ' + hoursLeft(left) };
    var now = new Date().toISOString();
    var next = JSON.parse(JSON.stringify(card));
    next.stamps = Math.min((next.stamps || 0) + 1, next.total || state.shop.total);
    next.visits = (next.visits || 0) + 1;
    next.lastStampAt = now;
    next.history = (next.history || []).concat([{ t: now }]).slice(-30);
    publish(BASE + 'card/' + next.id, next);
    state.cards[next.id] = next;
    state.popId = next.id;
    setTimeout(function () { state.popId = null; render(); }, 900);
    saveCache();
    offerUndo(card, next);
    return { ok: true, card: next };
  }
  function redeem(card) {
    if (!card) return;
    if (sb && state.user && state.shopId) {
      rpc('redeem', { p_card: card.id }).then(function (d) {
        if (!d) return;
        loadAll().then(function () {
          state.cashier.msg = 'تم استبدال الهدية — الكارت رجع صفر.';
          state.cashier.kind = 'ok';
          toast('تم استبدال الهدية');
          render();
        });
      });
      return;
    }
    var next = JSON.parse(JSON.stringify(card));
    next.stamps = 0;
    next.rewards = (next.rewards || 0) + 1;
    next.lastRedeemAt = new Date().toISOString();
    publish(BASE + 'card/' + next.id, next);
    state.cards[next.id] = next;
    saveCache();
    render();
    toast('تم استبدال الهدية');
  }
  function saveShop(patch) {
    if (!canWrite()) { toast('مش متصل — جرّب تاني بعد لحظة'); return; }
    state.shop = Object.assign({}, state.shop, patch);
    publish(BASE + 'shop', state.shop);
    saveCache();
    render();
  }
  function findCard(code) {
    var clean = String(code || '').replace(/\D/g, '');
    if (!clean) return null;
    var list = cardList();
    for (var i = 0; i < list.length; i++) {
      if (list[i].code === clean) return list[i];
    }
    return null;
  }

  /* ---------- screens ---------- */
  function shrinkPhoto(file, cb) {
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      var W = 720, H = 270;
      var cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      var ctx = cv.getContext('2d');
      var s = Math.max(W / img.width, H / img.height);
      var dw = img.width * s, dh = img.height * s;
      ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
      URL.revokeObjectURL(url);
      try { cb(cv.toDataURL('image/jpeg', 0.82)); } catch (e) { cb(''); }
    };
    img.onerror = function () { URL.revokeObjectURL(url); cb(''); };
    img.src = url;
  }

  function walletFace(c) {
    var total = c.total || state.shop.total;
    var popIndex = (state.popId === c.id) ? (c.stamps - 1) : -1;
    var photo = state.shop.photo || '';
    return '<div class="wallet">' +
      '<div class="w-photo' + (photo ? '' : ' empty') + '"' + (photo ? ' style="background-image:url(' + photo + ')"' : '') + '>' +
      (photo ? '' : '<div class="w-photo-ico">' + dropSvg(64) + '</div>') +
      '</div>' +
      '<div class="w-head">' +
      '<div class="w-id"><div class="w-logo">' + markSvg(18) + '</div>' +
      '<div class="w-shop">' + esc(state.shop.name) + '</div></div>' +
      '<div class="w-tag"><span>كارت المكافآت</span></div>' +
      '</div>' +
      '<div class="w-say">' + (c.stamps >= total ? 'هديتك مستنياك' : 'فاضلك ' + (total - c.stamps === 1 ? 'ختم واحد' : total - c.stamps === 2 ? 'ختمين' : total - c.stamps) + (total - c.stamps <= 2 ? '' : total - c.stamps <= 10 ? ' أختام' : ' ختم') + ' على الهدية') + '</div>' +
      stampGrid(c.stamps, total, popIndex, 'dark') +
      '<div class="w-foot">' +
      '<div class="w-cell"><div class="w-k">الهدية</div><div class="w-v">' + esc(state.shop.reward) + '</div></div>' +
      '<div class="w-cell end"><div class="w-k">الأختام</div><div class="w-v"><bdi dir="ltr">' + c.stamps + ' / ' + total + '</bdi></div></div>' +
      '</div>' +
      '<div class="w-qrwrap"><div class="w-qr">' + qrSvg(c.code) + '</div></div>' +
      '<div class="w-code">' + esc(c.code) + '</div>' +
      '<div class="w-scan">ورّي الكود للكاشير</div>' +
      '</div>';
  }

  function renderCard() {
    var c = state.cardMode === 'new' ? null : myCard();
    if (!c) {
      return '<div class="card">' +
        '<h2 class="h">كارت الولاء</h2>' +
        '<p class="lede" style="margin-top:6px">' + state.shop.total + ' زيارات وتاخد <b>' + esc(state.shop.reward) + '</b>. سجّل اسمك وموبايلك ويبقى عندك كارت.</p>' +
        '<div style="margin-top:16px">' +
        '<label class="field"><span>الاسم</span><input id="inName" placeholder="اسمك" autocomplete="name"></label>' +
        '<label class="field"><span>الموبايل</span><input id="inPhone" inputmode="tel" placeholder="01xxxxxxxxx" autocomplete="tel"></label>' +
        '</div>' +
        '<button class="btn primary" data-action="create">اعمل كارتك</button>' +
        '</div>' +
        '<div class="card" style="margin-top:12px">' +
        '<div class="k" style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:var(--muted)">' + scanSvg(15) + 'الكاشير بيمسح الكود</div>' +
        '<p class="lede" style="margin-top:4px;color:var(--ink);font-weight:600">كل ختمة بتبان على كارتك في نفس اللحظة.</p>' +
        '</div>';
    }
    var total = c.total || state.shop.total;
    var left = Math.max(total - c.stamps, 0);
    var ready = c.stamps >= total;
    var popIndex = (state.popId === c.id) ? (c.stamps - 1) : -1;

    return walletFace(c) +
      (c.lastStampAt ? '<div class="todo"><span>آخر ختم</span><span>' + timeOf(c.lastStampAt) + '</span></div>' : '') +
      '<div class="card" style="margin-top:12px"><p class="lede">عشان الكارت يفضل على شاشة موبايلك: زرار المشاركة ← «إضافة إلى الشاشة الرئيسية».</p></div>';
  }

  function renderCashier() {
    var found = state.cashier.cardId ? state.cards[state.cashier.cardId] : null;
    var head = '<button class="cta" data-action="scan">' +
      '<span class="ico">' + scanSvg(26) + '</span>' +
      '<span class="txt"><span class="t1">اختم كارت زبون</span>' +
      '<span class="t2">صوّر الكود اللي على كارته</span></span>' +
      '</button>';

    var search = '<div class="card" style="margin-top:12px">' +
      '<label class="field"><span>أو اكتب كود الزبون</span><input id="inCode" class="ltr" inputmode="numeric" maxlength="6" placeholder="000000" value="' + esc(state.cashier.code) + '"></label>' +
      '<button class="btn soft" data-action="find">دوّر على الكارت</button>' +
      (state.cashier.msg ? '<div class="' + (state.cashier.kind === 'ok' ? 'okline' : 'warnline') + '">' + esc(state.cashier.msg) + '</div>' : '') +
      '</div>';

    if (!found) {
      return head + search +
        '<div class="card" style="margin-top:12px"><div class="empty">' +
        '<h3>مفيش كارت مختار</h3><p>أول ما تلاقي الكارت هتلاقي هنا الاسم وعدد الأختام وزرار الختم.</p>' +
        '</div></div>';
    }
    var total = found.total || state.shop.total;
    var left = cooldownLeft(found);
    var ready = found.stamps >= total;
    var popIndex = (state.popId === found.id) ? (found.stamps - 1) : -1;

    var action;
    if (ready) {
      action = '<button class="btn primary" data-action="redeem" style="margin-top:12px">استبدل الهدية</button>' +
        '<div class="okline">الزبون وصل لـ ' + total + ' أختام — ' + esc(state.shop.reward) + ' مستحقة.</div>';
    } else if (left > 0) {
      action = '<button class="btn primary" data-action="stamp" disabled style="margin-top:12px">أضف ختم</button>' +
        '<div class="warnline">آخر ختم كان الساعة ' + timeOf(found.lastStampAt) + ' — فاضل ' + hoursLeft(left) + ' قبل ختمة جديدة.</div>';
    } else {
      action = '<button class="btn primary" data-action="stamp" style="margin-top:12px">أضف ختم</button>' +
        (found.lastStampAt ? '<div class="hintline">آخر ختم: ' + timeOf(found.lastStampAt) + '</div>' : '');
    }

    var note = state.cashier.msg ? '<div class="' + (state.cashier.kind === 'ok' ? 'okline' : 'warnline') + '" style="margin:0 0 12px">' + esc(state.cashier.msg) + '</div>' : '';
    return note +
      '<div class="card">' +
      '<div class="found-head">' +
      '<div class="avatar">' + esc((found.name || '؟').slice(0, 1)) + '</div>' +
      '<div style="flex:1;min-width:0"><div class="found-name">' + esc(found.name) + '</div>' +
      '<div class="found-phone">' + esc(found.phone) + '</div></div>' +
      '<button class="btn sm plain" data-action="clear">زبون تاني</button>' +
      '</div>' +
      stampGrid(found.stamps, total, popIndex, 'light') +
      '<div class="pairs" style="margin-top:14px;background:var(--peach-soft)">' +
      '<div class="pair" style="border:0"><div class="k">الأختام</div><div class="v"><bdi dir="ltr">' + found.stamps + ' / ' + total + '</bdi></div></div>' +
      '<div class="pair" style="border:0"><div class="k">الزيارات</div><div class="v">' + (found.visits || 0) + '</div></div>' +
      '</div>' +
      action +
      '</div>';
  }

  /* ---------- derived data ---------- */
  function activityList() {
    var out = [];
    var evs = state.events || [];
    var byId = {};
    cardList().forEach(function (c) { byId[c.id] = c; });
    evs.forEach(function (e) {
      if (e.k === 'undo') return;
      var c = byId[e.cardId] || { name: '—', code: '' };
      out.push({ t: e.t, k: e.k, cardId: e.cardId, name: c.name, code: c.code });
    });
    cardList().forEach(function (c) {
      if (c.createdAt) out.push({ t: c.createdAt, k: 'join', cardId: c.id, name: c.name, code: c.code });
      if (!evs.length) {
        (c.history || []).forEach(function (h) {
          out.push({ t: h.t, k: h.k || 'stamp', cardId: c.id, name: c.name, code: c.code });
        });
        (c.redeemHistory || []).forEach(function (h) {
          out.push({ t: h.t, k: 'reward', cardId: c.id, name: c.name, code: c.code });
        });
      }
    });
    return out.sort(function (a, b) { return (b.t || '').localeCompare(a.t || ''); });
  }
  function sameDay(iso) {
    var a = new Date(iso), b = new Date();
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }
  function stampsToday() {
    return activityList().filter(function (e) { return e.k === 'stamp' && sameDay(e.t); }).length;
  }
  function readyCount() {
    return cardList().filter(function (c) { return (c.stamps || 0) >= (c.total || state.shop.total); }).length;
  }
  function nearCount() {
    return cardList().filter(function (c) { return (c.stamps || 0) === (c.total || state.shop.total) - 1; }).length;
  }
  function lastSeen(c) {
    if (!c.lastStampAt) return 'لسه مجاش';
    return 'قبل ' + hoursLeft(Date.now() - new Date(c.lastStampAt).getTime()).replace(' فاضل', '');
  }
  function visitsOf(c) { return c.visits || 0; }

  /* ---------- home / dashboard ---------- */
  function renderHome() {
    var list = cardList();
    var limit = state.shop.trialLimit || 5;
    var steps = [
      { t: 'الكارت', ok: !!(state.shop.photo || state.shop.name) },
      { t: 'الزبون', ok: list.length > 0 },
      { t: 'الختم', ok: activityList().some(function (e) { return e.k === 'stamp'; }) },
      { t: 'المشاركة', ok: !!state.shop.shared }
    ];
    var done = steps.filter(function (s) { return s.ok; }).length;
    var recent = activityList().slice(0, 3);


    var next = steps.filter(function (s) { return !s.ok; })[0];
    return '<div class="hero-band"><div class="hero"><div><div class="lbl">أختام النهاردة</div><div class="big">' + stampsToday() + '</div></div></div>' +
      '<button class="cta" data-screen="cashier"><span class="txt"><span class="t1">اختم كارت زبون</span><span class="t2">صوّر الكود اللي على كارته</span></span>' +
      '<span class="cta-ico">' + scanSvg() + '</span></button></div>' +
      '<div class="trio"><div><b>' + list.length + '</b><span>زباين</span></div><div><b>' + readyCount() + '</b><span>هدايا مستنية</span></div><div><b>' + nearCount() + '</b><span>فاضلهم ختم</span></div></div>' +
      '<div class="tiles">' +
      '<button class="tile" data-action="new-customer"><span class="ico">' + userSvg(24) + '</span><b>زبون جديد</b><span>وريه الكود يشترك</span></button>' +
      '<button class="tile" data-screen="messages"><span class="ico">' + offerSvg(24) + '</span><b>ابعت عرض</b><span>رسالة على موبايلاتهم</span></button>' +
      '</div>' +
      '<div class="eyebrow" data-screen="activity">' + 'أحدث العمليات' + chevSvg() + '</div>' +
      (recent.length ? '<div class="list">' + recent.map(function (e) {
        return '<div class="row"><div class="act-ico ' + e.k + '">' + (e.k === 'stamp' ? stampIcoSvg(17) : e.k === 'reward' ? giftSvg(17) : userSvg(17)) + '</div>' +
          '<div class="who"><b>' + esc(e.name) + '</b><small style="direction:rtl;text-align:right">' + actWord(e) + '</small></div>' +
          '<div class="row-right"><span class="row-sub">' + timeOf(e.t) + '</span></div></div>';
      }).join('') + '</div>'
        : '<div class="card"><div class="empty"><h3>لسه مفيش حركة</h3><p>أول ما تحط ختم هيظهر هنا.</p></div></div>') +
      (next ? '<div class="todo"><span>باقي في تشغيل الكارت: ' + next.t + '</span><span>' + done + ' من ' + steps.length + '</span></div>' : '') +
      '<div class="plan">' +
      '<div class="plan-h"><span class="plan-t">النسخة التجريبية: ' + list.length + ' من ' + limit + ' زباين</span>' +
      '<span class="plan-i">' + infoSvg(18) + '</span></div>' +
      '<p class="plan-p">لما تحب تكبّر، فعّل حسابك وزباينك يبقوا بلا حدود.</p>' +
      '<button class="plan-b" data-action="activate">تفعيل الحساب</button>' +
      '</div>';
  }
  function actWord(e) {
    if (e.k === 'stamp') return 'خد ختم جديد';
    if (e.k === 'reward') return 'استلم الهدية';
    return 'انضم للبرنامج';
  }

  /* ---------- customers ---------- */
  function customersView() {
    var q = (state.customers.q || '').trim();
    var filter = state.customers.filter || 'all';
    var sort = state.customers.sort || 'new';
    var list = cardList().filter(function (c) {
      if (q && (c.name || '').indexOf(q) < 0 && (c.phone || '').indexOf(q) < 0) return false;
      if (filter === 'ready') return (c.stamps || 0) >= (c.total || state.shop.total);
      if (filter === 'frequent') return (c.visits || 0) >= 2;
      return true;
    });
    list.sort(function (a, b) {
      if (sort === 'near') return ((a.total || 5) - (a.stamps || 0)) - ((b.total || 5) - (b.stamps || 0));
      if (sort === 'visits') return (b.visits || 0) - (a.visits || 0);
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
    return list;
  }
  function renderCustomers() {
    var list = customersView();
    var all = cardList().length;
    return '<div class="page-h"><h2>العملاء</h2></div><div class="hero"><div class="big">' + all + '</div><div class="lbl">معاهم كارت النشاط</div></div>' +
      '<p class="page-s">كل اللي معاه كارتك. دوس على أي عميل تبعته رسالة أو تعدل أختامه.</p>' +
      '<label class="search"><span>' + searchSvg() + '</span><input id="cusQ" placeholder="دوّر بالاسم أو رقم الموبايل" value="' + esc(state.customers.q || '') + '"></label>' +
      '<div class="chips">' +
      ['all|الكل ' + all, 'frequent|أكتر ناس بتيجي ' + cardList().filter(function (c) { return (c.visits || 0) >= 2; }).length,
        'ready|ليهم هدية ' + readyCount()].map(function (c) {
        var p = c.split('|');
        return '<button class="chip' + (state.customers.filter === p[0] ? ' on' : '') + '" data-filter="' + p[0] + '">' + p[1] + '</button>';
      }).join('') + '</div>' +
      '<div class="sortrow"><span>الترتيب:</span><select id="cusSort">' +
      '<option value="new"' + (state.customers.sort === 'new' ? ' selected' : '') + '>الأحدث انضماماً</option>' +
      '<option value="near"' + (state.customers.sort === 'near' ? ' selected' : '') + '>الأقرب للهدية</option>' +
      '<option value="visits"' + (state.customers.sort === 'visits' ? ' selected' : '') + '>الأكثر زيارات</option>' +
      '</select></div>' +
      (list.length ? '<div class="clist">' + list.map(customerCard).join('') + '</div>'
        : '<div class="card"><div class="empty"><h3>مفيش زباين بالفلتر ده</h3><p>جرّب الكل أو دوّر باسم تاني.</p></div></div>');
  }
  function customerCard(c) {
    var total = c.total || state.shop.total;
    var ready = (c.stamps || 0) >= total;
    var open = state.customers.open === c.id;
    var dots = '';
    for (var i = 0; i < total; i++) dots += '<span class="dot' + (i < c.stamps ? ' on' : '') + '"></span>';
    return '<div class="ccard' + (ready ? ' ready' : '') + '">' +
      '<div class="cc-top"><div class="cc-who"><b>' + esc(c.name) + '</b>' +
      (ready ? '<span class="badge ready">له هدية</span>' : '') +
      '<small>' + esc(c.phone || '—') + '</small>' +
      '<div class="dots">' + dots + '</div></div>' +
      '<div class="avatar">' + esc((c.name || '؟').slice(0, 1)) + '</div></div>' +
      '<div class="cc-stats">' +
      '<div class="cc-s"><span>الزيارات</span><b>' + visitsOf(c) + '</b></div>' +
      '<div class="cc-s"><span>الأختام</span><b><bdi dir="ltr">' + c.stamps + ' / ' + total + '</bdi></b></div>' +
      '<div class="cc-s"><span>آخر زيارة</span><b>' + (c.lastStampAt ? timeOf(c.lastStampAt) : '—') + '</b></div>' +
      '</div>' +
      '<div class="cc-btns">' +
      '<button class="cc-b main" data-action="stamp-one" data-id="' + c.id + '">الأختام</button>' +
      '<button class="cc-b" data-action="msg-one" data-id="' + c.id + '">رسالة</button>' +
      '<button class="cc-b" data-action="toggle-cust" data-id="' + c.id + '">' + (open ? 'إخفاء' : 'المزيد') + '</button>' +
      '</div>' +
      (open ? '<div class="cc-more">' +
        '<button class="mrow" data-screen="activity" data-id="' + c.id + '">' + clockSvg(16) + 'كل اللي حصل على الكارت</button>' +
        '<button class="mrow" data-action="toggle-edit" data-id="' + c.id + '">' + penSvg(16) + 'تعديل الاسم والبيانات</button>' +
        (state.customers.edit === c.id ? '<div class="cedit">' +
          '<label class="field"><span>الاسم</span><input id="edName" value="' + esc(c.name) + '"></label>' +
          '<label class="field"><span>الموبايل</span><input id="edPhone" value="' + esc(c.phone || '') + '"></label>' +
          '<button class="btn primary" data-action="save-cust" data-id="' + c.id + '">حفظ</button></div>' : '') +
        '<button class="mrow danger" data-action="del-cust" data-id="' + c.id + '">' + trashSvg(16) + 'حذف العميل</button>' +
        '<div class="cc-info"><div><span>أول زيارة</span><b>' + (c.createdAt ? timeOf(c.createdAt) : '—') + '</b></div>' +
        '<div><span>آخر زيارة</span><b>' + (c.lastStampAt ? timeOf(c.lastStampAt) : '—') + '</b></div>' +
        '<div><span>المكافآت المستلمة</span><b>' + (c.rewards || 0) + '</b></div></div>' +
        '</div>' : '') +
      '</div>';
  }

  /* ---------- messages ---------- */
  function renderMessages() {
    var m = state.messages;
    var tabs = [['new', 'رسالة جديدة'], ['sched', 'بميعاد'], ['sent', 'اتبعتت']];
    var body = '';
    if (m.tab === 'sent') {
      body = (m.sent && m.sent.length)
        ? '<div class="list">' + m.sent.slice().reverse().map(function (s) {
          return '<div class="card" style="margin-bottom:10px"><div class="msg-top"><b>' + esc(s.to || 'كل العملاء') + '</b><span class="row-sub">' + timeOf(s.t) + '</span></div>' +
            '<p class="lede" style="margin-top:6px">' + esc(s.text) + '</p></div>';
        }).join('') + '</div>'
        : '<div class="card"><div class="empty"><h3>مفيش رسايل اتبعتت</h3><p>اكتب رسالة من «رسالة جديدة» وابعت أول عرض.</p></div></div>';
    } else if (m.tab === 'sched') {
      body = '<div class="card"><div class="empty"><h3>مفيش رسايل بميعاد</h3><p>الجدولة لسه مش مفعّلة في النسخة دي.</p></div></div>';
    } else {
      body = '<div class="sec-t">هتقول إيه؟</div>' +
        '<textarea id="msgText" class="ta" placeholder="اكتب رسالتك هنا">' + esc(m.text || '') + '</textarea>' +
        '<button class="linkbtn" data-action="add-name">+ ضيف اسم العميل</button>' +
        '<div class="sec-t">أو ابدأ برسالة جاهزة</div>' +
        '<div class="tpls">' +
        '<button class="tpl" data-tpl="0">وحشنا يا {اسم}! مستنيينك تكفل كارتك وتاخد هديتك.</button>' +
        '<button class="tpl" data-tpl="1">النهارده بس: ختمين على كارت الولاء بدل ختم.</button>' +
        '</div>' +
        '<div class="sec-t">هتبعتها لمين؟</div>' +
        '<label class="field"><select id="msgTo" class="sel">' +
        '<option value="">كل العملاء' + (m.toName ? '' : ' (' + cardList().length + ')') + '</option>' +
        cardList().map(function (c) { return '<option value="' + c.id + '"' + (m.toId === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') +
        '</select></label>' +
        '<button class="btn primary" data-action="send-msg" style="margin-top:6px">ابعت الرسالة</button>' +
        '<p class="hint">هتفتح واتساب أو قائمة المشاركة على موبايلك بالرسالة جاهزة — مفيش رسايل بتتبعت لوحدها من غير موافقتك.</p>';
    }
    return '<div class="page-h"><h2>الرسايل</h2></div>' +
      '<p class="page-s">بتظهر على شاشة موبايل عملائك.</p>' +
      '<div class="mtabs">' + tabs.map(function (t) {
        return '<button class="mtab' + (m.tab === t[0] ? ' on' : '') + '" data-mtab="' + t[0] + '">' + t[1] + '</button>';
      }).join('') + '</div>' + body;
  }

  /* ---------- activity ---------- */
  function renderActivity() {
    var f = state.activity.filter || 'all';
    var rows = activityList().filter(function (e) {
      if (state.activity.cardId && e.cardId !== state.activity.cardId) return false;
      if (f === 'stamp') return e.k === 'stamp';
      if (f === 'reward') return e.k === 'reward';
      return true;
    });
    return '<div class="page-h"><h2>العمليات</h2><span class="pill">' + rows.length + ' عملية</span></div>' +
      '<p class="page-s">كل ختم وهدية، بالاسم والوقت.</p>' +
      '<div class="chips">' +
      [['all', 'الكل ' + activityList().length], ['stamp', 'أختام ' + activityList().filter(function (e) { return e.k === 'stamp'; }).length],
        ['reward', 'هدايا ' + activityList().filter(function (e) { return e.k === 'reward'; }).length]].map(function (c) {
        return '<button class="chip' + (f === c[0] ? ' on' : '') + '" data-afilter="' + c[0] + '">' + c[1] + '</button>';
      }).join('') + '</div>' +
      (rows.length ? '<div class="list">' + rows.map(function (e) {
        return '<div class="row"><div class="act-ico ' + e.k + '">' + (e.k === 'stamp' ? stampIcoSvg(17) : e.k === 'reward' ? giftSvg(17) : userSvg(17)) + '</div>' +
          '<div class="who"><b>' + esc(e.name) + '</b><small style="direction:rtl;text-align:right">' + actWord(e) + '</small></div>' +
          '<div class="row-right"><span class="row-sub">' + timeOf(e.t) + '</span></div></div>';
      }).join('') + '</div>' : '<div class="card"><div class="empty"><h3>مفيش عمليات</h3><p>جرّب فلتر تاني.</p></div></div>');
  }

  /* ---------- analytics ---------- */
  function renderAnalytics() {
    var days = state.analytics.days || 30;
    var since = Date.now() - days * 86400000;
    var ev = activityList().filter(function (e) { return new Date(e.t).getTime() >= since; });
    var stamps = ev.filter(function (e) { return e.k === 'stamp'; }).length;
    var rewards = ev.filter(function (e) { return e.k === 'reward'; }).length;
    var list = cardList();
    var visits = list.reduce(function (s, c) { return s + (c.visits || 0); }, 0);
    var perDay = list.length ? (visits / list.length).toFixed(1) : '0';
    return '<div class="page-h"><h2>التحليلات</h2></div>' +
      '<p class="page-s">مين بيرجع لك، كام ختم، وإمتى.</p>' +
      '<div class="chips">' + [7, 30, 90].map(function (d) {
        return '<button class="chip' + (days === d ? ' on' : '') + '" data-range="' + d + '">' + d + ' يوم</button>';
      }).join('') + '</div>' +
      '<div class="pairs" style="margin-top:12px">' +
      '<div class="pair"><div class="k">' + stampIcoSvg(15) + 'أختام</div><div class="v">' + stamps + '</div></div>' +
      '<div class="pair"><div class="k">' + giftSvg(15) + 'هدايا</div><div class="v">' + rewards + '</div></div>' +
      '<div class="pair"><div class="k">' + userSvg(15) + 'زباين</div><div class="v">' + list.length + '</div></div>' +
      '<div class="pair"><div class="k">' + clockSvg(15) + 'زيارات للعميل</div><div class="v">' + perDay + '</div></div>' +
      '</div>' +
      '<div class="card" style="margin-top:12px"><div class="kv"><span>كل الأختام اللي اتعملت</span><b>' + list.reduce(function (s, c) { return s + (c.visits || 0); }, 0) + '</b></div>' +
      '<div class="kv"><span>زباين على بعد ختم</span><b>' + nearCount() + '</b></div>' +
      '<div class="kv"><span>هدايا جاهزة مستنية</span><b>' + readyCount() + '</b></div></div>';
  }

  /* ---------- backup ---------- */
  function downloadBackup() {
    var list = cardList();
    if (!list.length) { toast('لسه مفيش زباين تتحفظ'); return; }
    function cell(v) {
      v = String(v == null ? '' : v);
      if (/^[=+\-@]/.test(v)) v = "'" + v; // a typed name must not run as a formula
      return '"' + v.replace(/"/g, '""') + '"';
    }
    var rows = [['الاسم', 'الموبايل', 'الكود', 'الأختام', 'الزيارات', 'آخر ختم', 'رقم الكارت', 'الهدايا', 'تاريخ التسجيل']].concat(list.map(function (c) {
      // ="..." keeps the leading zero of a phone number in Excel
      return [c.name, c.phone, c.code, c.stamps, c.visits, c.lastStampAt || '', c.id, c.rewards || 0, c.createdAt || ''];
    }));
    var csv = rows.map(function (r, i) {
      return r.map(function (v, k) { return i && k === 1 && /^\d+$/.test(v) ? '="' + v + '"' : cell(v); }).join(',');
    }).join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'زباين-كروتي-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast('الملف اتنزّل');
  }

  function parseCsv(text) {
    var rows = [], row = [], v = '', q = false;
    text = text.replace(/^\ufeff/, '').replace(/="(\d+)"/g, '$1');
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) { if (ch !== '"') v += ch; else if (text[i + 1] === '"') { v += ch; i++; } else q = false; }
      else if (ch === '"') q = true;
      else if (ch === ',') { row.push(v); v = ''; }
      else if (ch === '\n') { row.push(v); rows.push(row); row = []; v = ''; }
      else if (ch !== '\r') v += ch;
    }
    if (v || row.length) { row.push(v); rows.push(row); }
    return rows;
  }
  // only adds what is missing; an existing card is never overwritten
  function restoreBackup(text) {
    if (!canWrite()) { toast('مش متصل — جرّب تاني بعد لحظة'); return; }
    var rows = parseCsv(text);
    if (!rows.length || rows[0][2] !== 'الكود') { toast('الملف ده مش نسخة احتياطية'); return; }
    var codes = {};
    cardList().forEach(function (c) { codes[c.code] = 1; });
    var missing = rows.slice(1).filter(function (r) {
      var live = r[6] && state.cards[r[6]] && !state.cards[r[6]].deleted;
      return r[0] && /^\d{6}$/.test(r[2]) && !codes[r[2]] && !live && (codes[r[2]] = 1);
    });
    if (!missing.length) { toast('مفيش زباين ناقصين'); return; }
    if (!window.confirm('هيرجع ' + missing.length + ' من الزباين، ومنهم أي حد كنت مسحته. نكمّل؟')) return;
    var done = 0;
    missing.forEach(function (r) {
      var card = {
        id: /^[\w-]+$/.test(r[6] || '') ? r[6] : newId(), code: r[2], name: r[0].replace(/^'/, ''), phone: r[1],
        stamps: Math.max(0, parseInt(r[3], 10) || 0), total: state.shop.total, visits: parseInt(r[4], 10) || 0,
        rewards: parseInt(r[7], 10) || 0, createdAt: r[8] || new Date().toISOString(),
        lastStampAt: r[5] || null, history: []
      };
      if (publish(BASE + 'card/' + card.id, card)) { state.cards[card.id] = card; done++; }
    });
    saveCache();
    render();
    toast('رجع ' + done + ' من الزباين');
  }
  function pickBackup() {
    var input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv,text/csv';
    input.onchange = function () {
      if (input.files[0]) input.files[0].text().then(restoreBackup);
    };
    input.click();
  }

  /* ---------- more ---------- */
  function renderMore() {
    var rows = [
      ['edit', 'تعديل الكارت', 'الاسم والهدية والصورة', penSvg(18)],
      ['activity', 'العمليات', 'كل ختم وهدية بالوقت', clockSvg(18)],
      ['analytics', 'التحليلات', 'الأرقام والزيارات', chartSvg(18)],
      ['card', 'كارت الزبون', 'الشكل اللي بيشوفه الزبون', cardSvg(18)],
      ['share', 'شارك لينك النشاط', 'ابعت اللينك للزباين', shareSvg(18)],
      ['backup', 'نسخة احتياطية', 'نزّل الزباين في ملف إكسيل', shareSvg(18)],
      ['logout', 'تسجيل الخروج', 'تطلع من الحساب على الجهاز ده', logoutSvg(18)],
      ['restore', 'استرجاع النسخة', 'يضيف الزباين الناقصين بس', clockSvg(18)],
      ['support', 'مساعدة', 'كلّمنا على واتساب', waSvg(18)]
    ];
    return '<div class="page-h"><h2>المزيد</h2></div>' +
      '<p class="page-s">إعدادات النشاط والكارت.</p>' +
      '<div class="plan" style="margin-bottom:12px"><div class="plan-h"><span class="plan-t">النسخة التجريبية: ' + cardList().length + ' من ' + (state.shop.trialLimit || 5) + ' زباين</span>' +
      '<span class="plan-i">' + infoSvg(18) + '</span></div>' +
      '<p class="plan-p">فعّل الحساب عشان الزباين يبقوا بلا حدود.</p>' +
      '<button class="plan-b" data-action="activate">تفعيل الحساب</button></div>' +
      '<div class="card" style="padding:6px 8px">' + rows.map(function (r) {
        return '<button class="mrow" data-nav="' + r[0] + '"><span class="mi">' + r[3] + '</span>' +
          '<span class="mt"><b>' + r[1] + '</b><small>' + r[2] + '</small></span>' + chevSvg() + '</button>';
      }).join('') + '</div>';
  }

  /* ---------- edit card ---------- */
  function renderEdit() {
    var d = state.owner.draft || {};
    var draftTotal = Math.min(Math.max(parseInt(d.total != null ? d.total : state.shop.total, 10) || 5, 2), 12);
    var sample = myCard() || { code: '123456', stamps: 2, total: draftTotal };
    return '<div class="page-h"><h2>تعديل الكارت</h2></div>' +
      '<p class="page-s">الشكل اللي بيشوفه الزبون على موبايله.</p>' +
      '<div class="wallet-prev">' + walletFace(sample) + '</div>' +
      '<div class="card settings" style="margin-top:14px">' +
      '<label class="field"><span>اسم النشاط</span><input id="setName" value="' + esc(d.name != null ? d.name : state.shop.name) + '"></label>' +
      '<label class="field"><span>الهدية</span><input id="setReward" value="' + esc(d.reward != null ? d.reward : state.shop.reward) + '"></label>' +
      '<div class="grid">' +
      '<label class="field"><span>عدد الأختام</span><input id="setTotal" inputmode="numeric" value="' + draftTotal + '"></label>' +
      '<label class="field"><span>ساعات بين الختم والتاني</span><input id="setCooldown" inputmode="numeric" value="' + esc(d.cooldown != null ? d.cooldown : state.shop.cooldownHours) + '"></label>' +
      '</div>' +
      '<div class="field"><span>صورة النشاط (بتظهر على الكارت)</span>' +
      '<div class="photo-row">' +
      '<div class="photo-prev' + (state.shop.photo ? '' : ' empty') + '"' + (state.shop.photo ? ' style="background-image:url(' + state.shop.photo + ')"' : '') + '>' +
      (state.shop.photo ? '' : '<span>مفيش صورة</span>') + '</div>' +
      '<div class="photo-btns">' +
      '<button class="btn soft sm" data-action="pick-photo">اختار صورة</button>' +
      (state.shop.photo ? '<button class="btn plain sm" data-action="clear-photo">شيل الصورة</button>' : '') +
      '</div>' +
      '<input type="file" id="inPhoto" accept="image/*" style="display:none">' +
      '</div></div>' +
      '<div class="preview"><div class="lbl">معاينة حية</div>' + stampGrid(2, draftTotal, -1, 'light') + '</div>' +
      '<button class="btn primary" data-action="save-shop" style="margin-top:14px">حفظ الإعدادات</button>' +
      '</div>';
  }

  function loadingView() {
    return '<div class="card" style="padding:26px 16px"><div class="empty"><h3>جارٍ التحميل</h3>' +
      '<p>بنجيب كارت النشاط من السيرفر…</p></div></div>';
  }

  var TITLES = { home: 'الرئيسية', customers: 'العملاء', card: 'كارت الولاء', cashier: 'اختم كارت', messages: 'الرسايل', more: 'المزيد', activity: 'العمليات', analytics: 'التحليلات', edit: 'تعديل الكارت' };
  function viewFor() {
    if (!state.ready && !state.loaded) return loadingView();
    switch (state.screen) {
      case 'home': return renderHome();
      case 'customers': return renderCustomers();
      case 'messages': return renderMessages();
      case 'more': return renderMore();
      case 'activity': return renderActivity();
      case 'analytics': return renderAnalytics();
      case 'edit': return renderEdit();
      case 'cashier': return renderCashier();
      default: return renderCard();
    }
  }

  function renderSheet() {
    var host = $('sheet');
    if (!host) return;
    var sh = state.sheet;
    if (!sh || !sh.id) { host.className = 'sheet'; host.innerHTML = ''; return; }
    var c = state.cards[sh.id];
    if (!c) { state.sheet = null; host.className = 'sheet'; host.innerHTML = ''; return; }
    var total = c.total || state.shop.total;
    var editing = state.sheet.edit === true;
    host.className = 'sheet on';
    host.innerHTML = '<div class="bd" data-action="sheet-close"></div><div class="pn">' +
      '<div class="hnd"></div>' +
      '<h3>' + esc(c.name) + '</h3>' +
      '<p class="sub">' + esc(c.phone || '—') + ' · <bdi dir="ltr">' + c.stamps + ' / ' + total + '</bdi></p>' +
      '<div class="acts">' +
      (editing ? '<label class="field"><span>الاسم</span><input id="edName" value="' + esc(c.name) + '"></label>' +
        '<label class="field"><span>الموبايل</span><input id="edPhone" value="' + esc(c.phone || '') + '"></label>' +
        '<button class="btn primary" data-action="save-cust" data-id="' + c.id + '">حفظ</button>'
        : '<button class="mrow" data-action="sheet-activity" data-id="' + c.id + '">' + clockSvg(16) + 'كل اللي حصل على الكارت</button>' +
          '<button class="mrow" data-action="sheet-edit" data-id="' + c.id + '">' + penSvg(16) + 'تعديل الاسم والبيانات</button>' +
          '<button class="mrow danger" data-action="del-cust" data-id="' + c.id + '">' + trashSvg(16) + 'حذف العميل</button>') +
      '<button class="cl" data-action="sheet-close">إغلاق</button>' +
      '</div></div>';
  }
  function render() {
    $('topTitle').textContent = state.shop.name;
    $('topSub').textContent = TITLES[state.screen] || 'كارت الولاء';
    var root = $('screenRoot');
    if (!root) return;
    var act = document.activeElement;
    var keep = (act && root.contains(act) && act.id) ? { id: act.id, s: act.selectionStart, e: act.selectionEnd } : null;
    root.innerHTML = '<section class="screen active">' + viewFor() + '</section>';
    if (keep) {
      var el = $(keep.id);
      if (el) { try { el.focus(); if (keep.s != null && el.setSelectionRange) el.setSelectionRange(keep.s, keep.e); } catch (err) {} }
    }
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (t) {
      t.classList.toggle('active', t.getAttribute('data-screen') === state.screen);
    });
    renderSheet();
  }

  /* ---------- scanner ---------- */
  var scanStream = null, scanRAF = null;
  function stopScan() {
    $('scan').classList.remove('on');
    if (scanRAF) { cancelAnimationFrame(scanRAF); scanRAF = null; }
    if (scanStream) {
      scanStream.getTracks().forEach(function (t) { t.stop(); });
      scanStream = null;
    }
  }
  var scanCanvas = null, scanLast = 0;
  function loadScanner() {
    var src = $('jsqrSrc');
    if (typeof window.jsQR === 'function' || !src) return;
    var el = document.createElement('script');
    el.textContent = src.textContent;
    document.body.appendChild(el);
  }
  function scanTick(now) {
    var video = $('scanVideo');
    if ((now || 0) - scanLast > 120 && video && video.readyState === video.HAVE_ENOUGH_DATA && typeof window.jsQR === 'function') {
      scanLast = now || 0;
      var k = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
      scanCanvas = scanCanvas || document.createElement('canvas');
      scanCanvas.width = Math.round(video.videoWidth * k);
      scanCanvas.height = Math.round(video.videoHeight * k);
      var ctx = scanCanvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(video, 0, 0, scanCanvas.width, scanCanvas.height);
      var img = ctx.getImageData(0, 0, scanCanvas.width, scanCanvas.height);
      var hit = window.jsQR(img.data, img.width, img.height);
      if (hit && hit.data) {
        var digits = String(hit.data).replace(/\D/g, '');
        stopScan();
        if (digits) { state.cashier.code = digits.slice(0, 6); doFind(); }
        return;
      }
    }
    scanRAF = requestAnimationFrame(scanTick);
  }
  function startScan() {
    var video = $('scanVideo');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast('المتصفح مش بيدعم الكاميرا — اكتب الكود');
      return;
    }
    $('scan').classList.add('on');
    loadScanner();
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      .then(function (stream) {
        scanStream = stream;
        video.srcObject = stream;
        video.setAttribute('playsinline', 'true');
        return video.play();
      })
      .then(function () { scanTick(); })
      .catch(function () {
        stopScan();
        toast('مش قادر أفتح الكاميرا — اكتب الكود');
      });
  }

  /* ---------- actions ---------- */
  function doFind() {
    var c = findCard(state.cashier.code);
    if (c) {
      state.cashier.cardId = c.id;
      state.cashier.msg = '';
      state.cashier.kind = '';
    } else {
      state.cashier.cardId = null;
      state.cashier.msg = state.connected
        ? 'مفيش كارت بالكود ده. راجع الرقم أو امسح الـ QR.'
        : 'مش متصل بالسيرفر — الكارت ده مش محفوظ على الجهاز. استنى ثانية وجرّب تاني.';
      state.cashier.kind = 'warn';
    }
    render();
  }

  var WRITES = ['create', 'stamp', 'redeem', 'stamp-one', 'save-cust', 'del-cust', 'save-shop', 'clear-photo', 'send-msg'];
  var OWNER_ONLY = ['save-shop', 'clear-photo', 'del-cust', 'send-msg', 'activate', 'import-csv'];
  function canWrite() { return !!state.user; }

  document.addEventListener('click', function (ev) {
    var au = ev.target.closest('[data-auth]');
    if (au) {
      var k = au.getAttribute('data-auth');
      if (k === 'to-signup') { renderAuth('signup'); return; }
      if (k === 'to-login') { renderAuth('login'); return; }
      if (k === 'to-join') { renderAuth('join'); return; }
      doAuth(k);
      return;
    }
    var target = ev.target.closest('[data-action]');
    if (target) {
      var action = target.getAttribute('data-action');
      if (WRITES.indexOf(action) >= 0 && !canWrite()) { toast('مش متصل — جرّب تاني بعد لحظة'); return; }
      if (action === 'create') {
        var name = (($('inName') || {}).value || '').trim();
        var phone = ((($('inPhone') || {}).value) || '').replace(/\s/g, '');
        if (name.length < 2) { toast('اكتب اسمك الأول'); return; }
        if (!/^0?1\d{9}$/.test(phone)) { toast('رقم الموبايل مش صح'); return; }
        phone = phone.replace(/^1/, '01');
        if (cardList().some(function (c) { return String(c.phone || '').replace(/^1/, '01') === phone; })) { toast('الرقم ده عنده كارت — اسأل الكاشير'); return; }
        if (!createCard(name, phone)) return;
        state.cardMode = null;
        state.screen = 'card';
        toast('تم إنشاء الكارت');
        return;
      }
      if (action === 'find') {
        state.cashier.code = ($('inCode') || {}).value || state.cashier.code;
        doFind();
        return;
      }
      if (action === 'scan') { startScan(); return; }
      if (action === 'clear') {
        state.cashier.cardId = null;
        state.cashier.code = '';
        state.cashier.msg = '';
        render();
        return;
      }
      if (action === 'goto-card') {
        state.screen = 'card';
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (action === 'stamp') {
        var res = addStamp(state.cards[state.cashier.cardId]);
        if (!res.ok) { state.cashier.msg = res.msg; state.cashier.kind = 'warn'; }
        else {
          var c2 = res.card;
          var ready = c2.stamps >= (c2.total || state.shop.total);
          state.cashier.msg = ready
            ? 'تم الختم — بقى ' + c2.stamps + ' من ' + (c2.total || state.shop.total) + ' والهدية جاهزة'
            : 'تم الختم — بقى ' + c2.stamps + ' من ' + (c2.total || state.shop.total);
          state.cashier.kind = 'ok';
          toast('تم الختم');
        }
        render();
        return;
      }
      if (action === 'redeem') {
        redeem(state.cards[state.cashier.cardId]);
        state.cashier.msg = 'تم استبدال الهدية — الكارت رجع صفر.';
        state.cashier.kind = 'ok';
        render();
        return;
      }
      if (action === 'new-customer') {
        state.cardMode = 'new';
        state.screen = 'card';
        render();
        return;
      }
      if (action === 'activate') {
        toast('الخطة المدفوعة لسه مش مفعّلة — كلّمنا على واتساب');
        return;
      }
      if (action === 'stamp-one') {
        var cc = state.cards[target.getAttribute('data-id')];
        var r1 = addStamp(cc);
        toast(r1.ok ? 'تم الختم' : r1.msg);
        render();
        return;
      }
      if (action === 'msg-one') {
        var mc = state.cards[target.getAttribute('data-id')];
        state.messages.tab = 'new';
        state.messages.toId = mc.id;
        state.messages.toName = mc.name;
        state.messages.text = state.messages.text || ('وحشنا يا ' + mc.name + '! مستنيينك تكفل كارتك وتاخد هديتك.');
        state.screen = 'messages';
        render();
        return;
      }
      if (state.role && state.role !== 'owner' && OWNER_ONLY.indexOf(action) >= 0) {
        toast('ده لصاحب النشاط بس');
        return;
      }
      if (action === 'toggle-cust') {
        var id1 = target.getAttribute('data-id');
        state.sheet = { id: id1 };
        render();
        return;
      }
      if (action === 'sheet-close') {
        state.sheet = null;
        render();
        return;
      }
      if (action === 'sheet-edit') {
        state.sheet = { id: target.getAttribute('data-id'), edit: true };
        render();
        return;
      }
      if (action === 'sheet-activity') {
        state.activity.cardId = target.getAttribute('data-id');
        state.sheet = null;
        state.screen = 'activity';
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (action === 'toggle-edit') {
        var id2 = target.getAttribute('data-id');
        state.customers.edit = state.customers.edit === id2 ? null : id2;
        render();
        return;
      }
      if (action === 'save-cust') {
        var id3 = target.getAttribute('data-id');
        var cc2 = state.cards[id3];
        if (!cc2) return;
        var nm = (($('edName') || {}).value || '').trim();
        var ph = (($('edPhone') || {}).value || '').replace(/\s/g, '');
        if (nm.length < 2) { toast('اكتب الاسم'); return; }
        var nx = JSON.parse(JSON.stringify(cc2));
        nx.name = nm; nx.phone = ph;
        publish(BASE + 'card/' + nx.id, nx);
        state.cards[nx.id] = nx;
        state.customers.edit = null;
        state.sheet = null;
        saveCache();
        toast('اتحفظ');
        render();
        return;
      }
      if (action === 'del-cust') {
        var id4 = target.getAttribute('data-id');
        var cc3 = state.cards[id4];
        if (!cc3) return;
        if (!window.confirm('تحذف ' + cc3.name + '؟ الكارت بتاعه هيتمسح.')) return;
        var tomb = JSON.parse(JSON.stringify(cc3));
        tomb.deleted = true;
        publish(BASE + 'card/' + tomb.id, tomb);
        state.cards[tomb.id] = tomb;
        state.customers.open = null;
        state.sheet = null;
        saveCache();
        toast('اتحذف');
        render();
        return;
      }
      if (action === 'add-name') {
        state.messages.text = (state.messages.text || '') + ' {اسم}';
        render();
        return;
      }
      if (action === 'send-msg') {
        var txt = (($('msgText') || {}).value || state.messages.text || '').trim();
        if (txt.length < 3) { toast('اكتب الرسالة الأول'); return; }
        var toId = (($('msgTo') || {}).value || '');
        var who = toId ? (state.cards[toId] || {}).name : 'كل العملاء';
        var phone = toId ? ((state.cards[toId] || {}).phone || '') : '';
        var finalTxt = txt.replace(/\{اسم\}/g, toId ? who : '');
        var url = 'https://wa.me/' + (phone ? '20' + phone.replace(/^0/, '') : '') + '?text=' + encodeURIComponent(finalTxt);
        window.open(url, '_blank');
        var rec = { t: new Date().toISOString(), text: finalTxt, to: who };
        state.messages.sent = (state.messages.sent || []).concat([rec]).slice(-50);
        publish(BASE + 'messages', { list: state.messages.sent });
        saveCache();
        state.messages.tab = 'sent';
        render();
        return;
      }
      if (action === 'pick-photo') {
        var inp = $('inPhoto');
        if (inp) inp.click();
        return;
      }
      if (action === 'clear-photo') {
        saveShop({ photo: '' });
        toast('اتشالت الصورة');
        render();
        return;
      }
      if (action === 'save-shop') {
        var patch = {
          name: (($('setName') || {}).value || '').trim() || state.shop.name,
          reward: (($('setReward') || {}).value || '').trim() || state.shop.reward,
          total: Math.min(Math.max(parseInt((($('setTotal') || {}).value || '5'), 10) || 5, 2), 12),
          cooldownHours: Math.min(Math.max(parseInt((($('setCooldown') || {}).value || '6'), 10) || 6, 1), 72)
        };
        state.owner.draft = null;
        saveShop(patch);
        toast('تم الحفظ');
        return;
      }
    }
    var filt = ev.target.closest('[data-filter]');
    if (filt) { state.customers.filter = filt.getAttribute('data-filter'); render(); return; }
    var af = ev.target.closest('[data-afilter]');
    if (af) { state.activity.filter = af.getAttribute('data-afilter'); render(); return; }
    var mt = ev.target.closest('[data-mtab]');
    if (mt) { state.messages.tab = mt.getAttribute('data-mtab'); render(); return; }
    var rg = ev.target.closest('[data-range]');
    if (rg) { state.analytics.days = parseInt(rg.getAttribute('data-range'), 10) || 30; render(); return; }
    var tp = ev.target.closest('[data-tpl]');
    if (tp) {
      var tpls = ['وحشنا يا {اسم}! مستنيينك تكفل كارتك وتاخد هديتك.', 'النهارده بس: ختمين على كارت الولاء بدل ختم.'];
      state.messages.text = tpls[parseInt(tp.getAttribute('data-tpl'), 10)] || tpls[0];
      render();
      return;
    }
    var nav = ev.target.closest('[data-nav]');
    if (nav) {
      var to = nav.getAttribute('data-nav');
      if (to === 'share') { shareShop(); return; }
      if (to === 'backup') { downloadBackup(); return; }
      if (to === 'logout') { logout(); return; }
      if (to === 'restore') { pickBackup(); return; }
      if (to === 'support') { window.open('https://wa.me/?text=' + encodeURIComponent('مساعدة في كروتي'), '_blank'); return; }
      state.screen = to;
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    var tab = ev.target.closest('.tab, [data-screen]');
    if (tab && tab.getAttribute('data-screen')) {
      state.screen = tab.getAttribute('data-screen');
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });

  // Arabic keyboards type ٠١٢ / ۰۱۲: turn them into 012 before anything reads the field
  document.addEventListener('input', function (ev) {
    var el = ev.target, v = el && el.value;
    if (el && el.type !== 'file' && /[٠-٩۰-۹]/.test(v)) {
      el.value = v.replace(/[٠-٩۰-۹]/g, function (d) { return d.charCodeAt(0) & 15; });
    }
  }, true);

  document.addEventListener('input', function (ev) {
    var id = ev.target.id;
    if (id === 'inCode') state.cashier.code = ev.target.value;
    if (id === 'cusQ') {
      state.customers.q = ev.target.value;
      var cl = document.querySelector('.clist');
      var wrapEl = document.querySelector('.clist-wrap');
      if (cl) cl.innerHTML = customersView().map(customerCard).join('') || '';
      return;
    }
    if (id === 'msgText') { state.messages.text = ev.target.value; return; }
    if (id === 'msgTo') { state.messages.toId = ev.target.value; return; }
    if (id === 'setName' || id === 'setReward' || id === 'setTotal' || id === 'setCooldown') {
      state.owner.draft = state.owner.draft || {};
      state.owner.draft[id.replace('set', '').toLowerCase()] = ev.target.value;
      if (id === 'setTotal') {
        var pv = document.querySelector('.preview');
        if (pv) {
          var t = parseInt(ev.target.value, 10) || 5;
          pv.innerHTML = '<div class="lbl">معاينة حية</div>' + stampGrid(2, Math.min(Math.max(t, 2), 12), -1, 'light');
        }
      }
    }
  });

  document.addEventListener('change', function (ev) {
    if (ev.target && ev.target.id === 'cusSort') {
      state.customers.sort = ev.target.value;
      render();
      return;
    }
    if (!ev.target || ev.target.id !== 'inPhoto') return;
    var file = ev.target.files && ev.target.files[0];
    if (!file) return;
    shrinkPhoto(file, function (dataUrl) {
      if (!dataUrl) { toast('مش قادر أقرا الصورة'); return; }
      saveShop({ photo: dataUrl });
      toast('اتحفظت صورة النشاط');
      render();
    });
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter' && ev.target && ev.target.id === 'inCode') {
      state.cashier.code = ev.target.value;
      doFind();
    }
  });

  $('scanClose').addEventListener('click', stopScan);

  /* keep the free host's claim bar out of the app */
  setInterval(function () {
    var b = document.querySelector('beacon-claim-bar');
    if (b) b.style.setProperty('display', 'none', 'important');
  }, 400);

  function shareShop() {
    var url = location.origin + location.pathname;
    var txt = 'كارت ولاء ' + state.shop.name + ': ' + state.shop.total + ' زيارات وتاخد ' + state.shop.reward + '\n' + url;
    if (navigator.share) { navigator.share({ title: state.shop.name, text: txt, url: url }).catch(function () {}); }
    else { try { navigator.clipboard.writeText(txt); toast('اتنسخ اللينك'); } catch (e) { toast(url); } }
    if (!state.shop.shared) saveShop({ shared: true });
  }

  var h = (location.hash || '').replace('#', '');
  var hashCard = h.indexOf('c=') === 0 ? h.slice(2) : null;
  if (hashCard) {
    state.myCardId = hashCard;
    state.screen = 'card';
    publicCard(hashCard);
  } else {
    state.screen = 'home';
    (async function () {
      initCloud();
      if (!sb) { renderAuth('login', 'ناقص رابط Supabase والمفتاح — بيتحطوا في أول app.js'); return; }
      var sess = await sb.auth.getSession();
      if (!sess.data || !sess.data.session) { renderAuth('login'); return; }
      await afterLogin();
    })();
  }
})();
