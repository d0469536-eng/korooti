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
  function phoneLooksOk(p) { var d = String(p || '').replace(/\D/g, ''); return /^\+?[\d\s().-]+$/.test(p || '') && d.length >= 6 && d.length <= 17; }
  function phoneHint(dial) { return dial ? '+' + esc(dial) + ' ...' : '+218 9xxxxxxxx'; }
  function cleanDial(v) { return String(v || '').replace(/\D/g, '').replace(/^0+/, '').slice(0, 4); }
  function waNumber(p) { return String(p || '').replace(/\D/g, ''); }
  function safePhoto(p) { return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(p || '') ? p : ''; }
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
    if (n === 1) return 'ختم واحد';
    if (n === 2) return 'ختمان';
    if (n >= 3 && n <= 10) return n + ' أختام';
    return n + ' ختمًا';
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
    sb = window.WC_SB = window.supabase.createClient(c.url, c.key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
    });
    return sb;
  }

  function money(x) { return x; }

  function mapCard(r) {
    return {
      id: r.id, shopId: r.shop_id, secret: r.secret, name: r.name, phone: r.phone, code: r.code,
      stamps: r.stamps, visits: r.visits, rewards: r.rewards,
      lastStampAt: r.last_stamp_at, createdAt: r.created_at, total: r.total || state.shop.total
    };
  }

  async function loadAll() {
    var sid = state.shopId;
    var got = await Promise.all([
      sb.from('shops').select('*').eq('id', sid).maybeSingle(),
      sb.from('cards').select('*').eq('shop_id', sid).eq('deleted', false),
      sb.from('events').select('*').eq('shop_id', sid).order('at', { ascending: false }).limit(500),
      sb.from('messages').select('*').eq('shop_id', sid).order('created_at', { ascending: false }).limit(50),
      state.role === 'owner' ? sb.rpc('list_staff') : Promise.resolve({ data: [] })
    ]);
    if (sid !== state.shopId) return;
    var shop = got[0];
    if (shop.data) {
      state.shop = {
        name: shop.data.name, reward: shop.data.reward, total: shop.data.total,
        cooldownHours: shop.data.cooldown_hours, photo: shop.data.photo || '',
        joinCode: shop.data.join_code, dialCode: shop.data.dial_code || '', shared: true
      };
    }
    var cs = got[1];
    if (cs.data) {
      state.cards = {};
      cs.data.forEach(function (r) {
        var c = mapCard(r);
        if (c.shopId === state.shopId) state.cards[c.id] = c;
      });
      state.loaded = cs.data.length > 0;
    }
    var ev = got[2];
    state.events = (ev && ev.data) ? ev.data.map(function (r) {
      return { t: r.at, k: r.type === 'reward' ? 'reward' : (r.type === 'stamp' ? 'stamp' : 'undo'), cardId: r.card_id };
    }) : [];
    var ms = got[3];
    if (ms.data) state.messages.sent = ms.data.map(function (m) { return { text: m.body, t: m.created_at, to: m.recipient || 'كل العملاء' }; }).reverse();
    if (state.role === 'owner') {
      var team = got[4];
      state.team = team.data || [];
    }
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
      if (r.error) { toast(r.error.message || 'حدث خطأ'); return null; }
      return r.data;
    });
  }

  // the app writes whole objects to pseudo-topics; map each write to a DB operation
  function publish(topic, obj) {
    if (!sb || !state.user) { toast('يلزم تسجيل الدخول'); return false; }
    var path = topic.replace(BASE, '');
    if (path === 'shop') {
      sb.from('shops').update({
        name: obj.name, reward: obj.reward, total: obj.total,
        cooldown_hours: obj.cooldownHours, photo: obj.photo || null, dial_code: obj.dialCode || ''
      }).eq('id', state.shopId).then(function (r) { if (r.error) toast(r.error.message); });
      return true;
    }
    if (path === 'messages') {
      var list = (obj && obj.list) || [];
      var last = list[list.length - 1];
      if (last) {
        sb.from('messages').insert({ shop_id: state.shopId, body: last.text, recipient: last.to, by_user: state.user.id })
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
      if (!prev) return false;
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
    return '<div class="auth-wrap"><img class="auth-logo" src="assets/logo.png" alt="كروتي Korooti">' + inner + '</div>';
  }

  function renderAuth(mode, msg) {
    document.body.classList.add('is-auth');
    var box = '';
    if (mode === 'login') {
      box = '<h1 class="auth-h">تسجيل الدخول</h1>' +
        '<p class="auth-s">بالبريد الإلكتروني وكلمة المرور المسجلين.</p>' +
        '<label class="field"><span>البريد الإلكتروني</span><input id="auEmail" type="email" inputmode="email" autocomplete="email" placeholder="name@example.com"></label>' +
        '<label class="field"><span>كلمة المرور</span><input id="auPass" type="password" autocomplete="current-password" placeholder="••••••••"></label>' +
        '<div class="auth-msg">' + esc(msg || '') + '</div>' +
        '<button class="btn primary" data-auth="login">دخول</button>' +
        '<div class="auth-alt">ليس لديك حساب؟ <button class="link" data-auth="to-signup">أنشئ حسابًا لنشاطك</button></div>' +
        '<div class="auth-alt">كاشير جديد؟ <button class="link" data-auth="to-join">الانضمام برمز النشاط</button></div>';
    } else if (mode === 'signup') {
      box = '<h1 class="auth-h">أنشئ حسابًا لنشاطك</h1>' +
        '<p class="auth-s">بريدك الإلكتروني وكلمة المرور واسم النشاط.</p>' +
        '<label class="field"><span>اسم النشاط</span><input id="auShop" placeholder="اسم متجرك أو نشاطك"></label>' +
        '<label class="field"><span>رمز الدولة (اختياري)</span><input id="auDial" inputmode="numeric" dir="ltr" placeholder="218"></label>' +
        '<label class="field"><span>البريد الإلكتروني</span><input id="auEmail" type="email" inputmode="email" autocomplete="email" placeholder="name@example.com"></label>' +
        '<label class="field"><span>كلمة المرور</span><input id="auPass" type="password" autocomplete="new-password" placeholder="٦ أحرف على الأقل"></label>' +
        '<div class="auth-msg">' + esc(msg || '') + '</div>' +
        '<button class="btn primary" data-auth="signup">إنشاء الحساب</button>' +
        '<div class="auth-alt">لديك حساب؟ <button class="link" data-auth="to-login">دخول</button></div>';
    } else if (mode === 'newshop') {
      box = '<h1 class="auth-h">أكمل إعداد نشاطك</h1>' +
        '<p class="auth-s">تم تسجيل الدخول. أدخل اسم النشاط لإنشاء بطاقة العملاء.</p>' +
        '<label class="field"><span>اسم النشاط</span><input id="auShop" placeholder="اسم متجرك أو نشاطك"></label>' +
        '<label class="field"><span>رمز الدولة (اختياري)</span><input id="auDial" inputmode="numeric" dir="ltr" placeholder="218"></label>' +
        '<div class="auth-msg">' + esc(msg || '') + '</div>' +
        '<button class="btn primary" data-auth="newshop">إنشاء النشاط</button>' +
        '<div class="auth-alt">كاشير لدى نشاط قائم؟ <button class="link" data-auth="to-join">الانضمام برمز النشاط</button></div>' +
        '<div class="auth-alt"><button class="link" data-action="logout">تسجيل الخروج</button></div>';
    } else {
      box = '<h1 class="auth-h">انضم لفريق العمل</h1>' +
        '<p class="auth-s">احصل على رمز النشاط من صاحبه، ثم سجّل بياناتك.</p>' +
        '<label class="field"><span>رمز النشاط</span><input id="auCode" placeholder="ABC123" style="letter-spacing:.2em;text-transform:uppercase"></label>' +
        '<label class="field"><span>البريد الإلكتروني</span><input id="auEmail" type="email" inputmode="email" placeholder="name@example.com"></label>' +
        '<label class="field"><span>كلمة المرور</span><input id="auPass" type="password" placeholder="٦ أحرف على الأقل"></label>' +
        '<div class="auth-msg">' + esc(msg || '') + '</div>' +
        '<button class="btn primary" data-auth="join">الانضمام ككاشير</button>' +
        '<div class="auth-alt">لديك حساب كاشير؟ <button class="link" data-auth="to-login">دخول</button></div>';
    }
    $('screenRoot').innerHTML = authShell(box);
    state.authMode = mode;
  }

  function authVal(id) { var el = $(id); return el ? el.value.trim() : ''; }

  async function createShop(name, dial) {
    var mk = await sb.rpc('create_shop', { p_name: name });
    if (mk.error) return mk.error.message;
    if (dial && mk.data) await sb.from('shops').update({ dial_code: dial }).eq('id', mk.data.id);
    return '';
  }
  function signUpWith(email, pass, data) {
    return sb.auth.signUp({ email: email, password: pass, options: { data: data, emailRedirectTo: location.origin + location.pathname } });
  }

  async function doAuth(kind) {
    initCloud();
    if (!sb) { renderAuth(state.authMode || 'login', 'الإعداد غير مكتمل: رابط Supabase والمفتاح غير موجودين'); return; }
    var email = authVal('auEmail'), pass = authVal('auPass');
    if (kind === 'login') {
      var r = await sb.auth.signInWithPassword({ email: email, password: pass });
      if (r.error) { renderAuth('login', 'البريد الإلكتروني أو كلمة المرور غير صحيحة'); return; }
      await afterLogin(true);
      return;
    }
    if (kind === 'newshop') {
      var name = authVal('auShop');
      if (name.length < 2) { renderAuth('newshop', 'أدخل اسم النشاط'); return; }
      var err = await createShop(name, cleanDial(authVal('auDial')));
      if (err) { renderAuth('newshop', err); return; }
      await afterLogin(true);
      return;
    }
    if (kind === 'signup') {
      var shopName = authVal('auShop');
      if (shopName.length < 2) { renderAuth('signup', 'أدخل اسم النشاط'); return; }
      var dial = cleanDial(authVal('auDial'));
      var su = await signUpWith(email, pass, { shop_name: shopName, dial_code: dial });
      if (su.error) { renderAuth('signup', su.error.message); return; }
      if (!su.data.session) { renderAuth('login', 'تم إنشاء الحساب. فعّل بريدك ثم سجّل الدخول'); return; }
      var made = await createShop(shopName, dial);
      if (made) { renderAuth('newshop', made); return; }
      await afterLogin(true);
      return;
    }
    if (kind === 'join') {
      var code = authVal('auCode');
      var su2 = await signUpWith(email, pass, { join_code: code });
      if (su2.error && String(su2.error.message).indexOf('already') < 0) { renderAuth('join', su2.error.message); return; }
      if (!su2.data.session) {
        var li = await sb.auth.signInWithPassword({ email: email, password: pass });
        if (li.error) { renderAuth('login', 'فعّل بريدك الإلكتروني من الرسالة المرسلة ثم سجّل الدخول'); return; }
      }
      var jn = await sb.rpc('join_shop', { p_code: code });
      if (jn.error) { renderAuth('join', jn.error.message); return; }
      await afterLogin(true);
    }
  }

  async function logout() {
    try { if (sb) await sb.auth.signOut(); } catch (e) {}
    state.user = null; state.role = null; state.shopId = null; state.cards = {};
    state.messages.sent = []; state.team = []; state.events = []; state.isAdmin = false; state.platform = null;
    try { localStorage.removeItem(KEY_CACHE); } catch (e) {}
    if (chan) { try { sb.removeChannel(chan); } catch (e) {} }
    document.body.classList.remove('role-cashier');
    renderAuth('login', 'تم تسجيل الخروج');
  }

  async function afterLogin(fresh) {
    initCloud();
    var u = await sb.auth.getUser();
    if (!u.data || !u.data.user) { renderAuth('login'); return; }
    state.user = u.data.user;
    var me = await sb.rpc('ping', { p_login: fresh === true });
    state.isAdmin = !!(me.data && me.data.admin);
    if (me.data && me.data.suspended) {
      document.body.classList.add('is-auth');
      $('screenRoot').innerHTML = authShell('<h1 class="auth-h">الحساب موقوف</h1><p class="auth-s">تواصل مع مالك المنصة لتفعيله.</p>' +
        '<button class="btn primary" data-action="logout">تسجيل الخروج</button>');
      return;
    }
    var st = await sb.from('staff').select('shop_id, role').eq('user_id', state.user.id).limit(1).maybeSingle();
    if (st.error) { renderAuth('login', st.error.message); return; }
    var meta = state.user.user_metadata || {};
    if (!st.data) {
      // أول دخول بعد تفعيل البريد: نكمّل ما اختاره وقت التسجيل
      document.body.classList.add('is-auth');
      if (meta.join_code) {
        var jr = await sb.rpc('join_shop', { p_code: meta.join_code });
        await sb.auth.updateUser({ data: { join_code: null } });
        if (jr.error) { renderAuth('join', jr.error.message); return; }
      } else if (meta.shop_name) {
        var bad = await createShop(meta.shop_name, meta.dial_code);
        if (bad) { renderAuth('newshop', bad); return; }
      } else { renderAuth('newshop'); return; }
      await afterLogin(false);
      return;
    }
    // لا يبقى رمز الانضمام محفوظًا، حتى لا يعود كاشير محذوف تلقائيًا
    if (meta.join_code) await sb.auth.updateUser({ data: { join_code: null } });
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

  function publicMessage(title, text) {
    $('screenRoot').innerHTML = '<div class="card"><h2>' + esc(title) + '</h2><p class="lede">' + esc(text) + '</p></div>';
  }
  function mineKey(shopId) { return 'korooti.mine.' + shopId; }

  async function publicJoin(shopId) {
    state.publicView = true;
    document.body.classList.add('public-view');
    var saved = null;
    try { saved = localStorage.getItem(mineKey(shopId)); } catch (e) {}
    if (saved) { location.replace('#c=' + saved); return; }
    initCloud();
    if (!sb) { publicMessage('كروتي', 'الإعداد غير مكتمل'); return; }
    var r = await sb.rpc('public_shop', { p_shop: shopId });
    if (r.error || !r.data) { publicMessage('الرابط لا يعمل', 'تحقق من الرابط أو الاتصال ثم أعد المحاولة.'); return; }
    state.joinShopId = shopId;
    $('screenRoot').innerHTML = '<div class="card"><h2 class="h">' + esc(r.data.name) + '</h2>' +
      '<p class="lede" style="margin-top:6px">' + r.data.total + ' زيارات وتحصل على <b>' + esc(r.data.reward) + '</b>. سجّل واحصل على بطاقتك.</p>' +
      '<div style="margin-top:16px">' +
      '<label class="field"><span>الاسم</span><input id="inName" placeholder="اسمك" autocomplete="name"></label>' +
      '<label class="field"><span>رقم الهاتف</span><input id="inPhone" type="tel" dir="ltr" placeholder="' + phoneHint(r.data.dial_code) + '" autocomplete="tel"></label>' +
      '</div><button class="btn primary" data-action="public-create">إنشاء البطاقة</button></div>';
  }

  var creating = false;
  async function publicCreate() {
    var name = (($('inName') || {}).value || '').trim();
    var phone = (($('inPhone') || {}).value || '');
    if (name.length < 2) { toast('أدخل اسمك أولًا'); return; }
    if (!phoneLooksOk(phone)) { toast('رقم الهاتف غير صحيح'); return; }
    if (creating) return;
    creating = true;
    var d = await rpc('create_card', { p_shop: state.joinShopId, p_name: name, p_phone: phone });
    creating = false;
    if (!d) return;
    try { localStorage.setItem(mineKey(state.joinShopId), d.secret); } catch (e) {}
    location.hash = 'c=' + d.secret;
  }

  async function publicCard(secret) {
    state.publicView = true;
    document.body.classList.add('public-view');
    initCloud();
    if (!sb) { publicMessage('كروتي', 'الإعداد غير مكتمل'); return; }
    async function refresh(first) {
      var r = await sb.rpc('card_by_secret', { p_secret: secret });
      if (r.error || !r.data) {
        if (first) publicMessage('البطاقة غير موجودة', 'تحقق من الرابط ومن الاتصال بالإنترنت.');
        return;
      }
      var d = r.data;
      state.shop = { name: d.shop.name, reward: d.shop.reward, total: d.shop.total, photo: d.shop.photo || '', cooldownHours: 6, shared: true };
      state.cards = {};
      state.cards[d.id] = { id: d.id, name: d.name, code: d.code, stamps: d.stamps, visits: d.visits, rewards: d.rewards, lastStampAt: d.last_stamp_at, total: d.shop.total };
      state.myCardId = d.id;
      state.screen = 'card';
      state.ready = true;
      render();
    }
    await refresh(true);
    // visitors have no realtime access, so the card asks again while it is on screen
    setInterval(function () { if (!document.hidden) refresh(); }, 10000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); });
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
  async function createCard(name, phone) {
    var d = await rpc('staff_add_card', { p_name: name, p_phone: phone });
    if (!d) return null;
    await loadAll();
    state.newCardId = d.id;
    return d;
  }
  // 30 seconds to take back a stamp given to the wrong customer
  var undoTimer = null;
  function hideUndo() {
    var bar = $('undoBar');
    if (bar) bar.remove();
    clearTimeout(undoTimer);
  }
  function offerUndo(card) {
    hideUndo();
    var bar = document.createElement('div');
    bar.id = 'undoBar';
    bar.innerHTML = '<span>ختم لـ ' + esc(card.name) + '</span><button type="button">تراجع</button>';
    bar.querySelector('button').onclick = async function () {
      hideUndo();
      var d = await rpc('undo_stamp', { p_card: card.id });
      if (!d) return;
      await loadAll();
      state.popId = null;
      state.cashier.msg = '';
      render();
      toast('أُلغي الختم');
    };
    document.body.appendChild(bar);
    undoTimer = setTimeout(hideUndo, 30000);
  }
  var stamping = false;
  async function addStamp(card) {
    if (!card) return { ok: false, msg: 'البطاقة غير موجودة' };
    var left = cooldownLeft(card);
    if (left > 0) return { ok: false, msg: 'آخر ختم كان الساعة ' + timeOf(card.lastStampAt) + ' — المتبقي ' + hoursLeft(left) };
    if (stamping) return { ok: false, msg: 'انتظر لحظة' };
    stamping = true;
    try {
      var r = await sb.rpc('add_stamp', { p_card: card.id });
      if (r.error) return { ok: false, msg: r.error.message || 'لم يُسجَّل الختم' };
      await loadAll();
      var next = state.cards[card.id] || card;
      state.popId = next.id;
      setTimeout(function () { state.popId = null; render(); }, 900);
      offerUndo(next);
      return { ok: true, card: next };
    } catch (e) {
      return { ok: false, msg: 'لا يوجد اتصال. لم يُسجَّل الختم' };
    } finally { stamping = false; }
  }
  async function redeem(card) {
    if (!card) return;
    hideUndo();
    var d = await rpc('redeem', { p_card: card.id });
    if (!d) return;
    await loadAll();
    state.cashier.msg = 'تم تسليم الهدية وعادت البطاقة إلى الصفر.';
    state.cashier.kind = 'ok';
    toast('تم تسليم الهدية');
    render();
  }
  function saveShop(patch) {
    if (!canWrite()) { toast('لا يوجد اتصال. أعد المحاولة بعد لحظة'); return; }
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
    var photo = safePhoto(state.shop.photo);
    return '<div class="wallet">' +
      '<div class="w-photo' + (photo ? '' : ' empty') + '"' + (photo ? ' style="background-image:url(' + photo + ')"' : '') + '>' +
      (photo ? '' : '<div class="w-photo-ico">' + dropSvg(64) + '</div>') +
      '</div>' +
      '<div class="w-head">' +
      '<div class="w-id"><div class="w-logo">' + markSvg(18) + '</div>' +
      '<div class="w-shop">' + esc(state.shop.name) + '</div></div>' +
      '<div class="w-tag"><span>بطاقة المكافآت</span></div>' +
      '</div>' +
      '<div class="w-say">' + (c.stamps >= total ? 'هديتك في انتظارك' : 'متبقي لك ' + (total - c.stamps === 1 ? 'ختم واحد' : total - c.stamps === 2 ? 'ختمان' : total - c.stamps) + (total - c.stamps <= 2 ? '' : total - c.stamps <= 10 ? ' أختام' : ' ختم') + ' على الهدية') + '</div>' +
      stampGrid(c.stamps, total, popIndex, 'dark') +
      '<div class="w-foot">' +
      '<div class="w-cell"><div class="w-k">الهدية</div><div class="w-v">' + esc(state.shop.reward) + '</div></div>' +
      '<div class="w-cell end"><div class="w-k">الأختام</div><div class="w-v"><bdi dir="ltr">' + c.stamps + ' / ' + total + '</bdi></div></div>' +
      '</div>' +
      '<div class="w-qrwrap"><div class="w-qr">' + qrSvg(c.code) + '</div></div>' +
      '<div class="w-code">' + esc(c.code) + '</div>' +
      '<div class="w-scan">اعرض الرمز على الكاشير</div>' +
      '</div>';
  }

  function renderCard() {
    if (state.publicView) {
      var mine = myCard();
      if (!mine) return '';
      return walletFace(mine) +
        (mine.lastStampAt ? '<div class="todo"><span>آخر ختم</span><span>' + timeOf(mine.lastStampAt) + '</span></div>' : '') +
        '<div class="card" style="margin-top:12px"><p class="lede">لحفظ الصفحة: من زر المشاركة اختر «إضافة إلى الشاشة الرئيسية».</p></div>';
    }
    var c = state.newCardId ? state.cards[state.newCardId] : null;
    if (c) {
      return walletFace(c) +
        '<button class="btn primary" data-action="send-card" data-id="' + c.id + '" style="margin-top:12px">إرسال رابط البطاقة عبر واتساب</button>' +
        '<button class="btn soft" data-action="new-customer" style="margin-top:8px">عميل جديد</button>';
    }
    return '<div class="card"><h2 class="h">عميل جديد</h2>' +
      '<p class="lede" style="margin-top:6px">سجّل اسمه ورقم هاتفه، أو أرسل له رابط التسجيل.</p>' +
      '<div style="margin-top:16px">' +
      '<label class="field"><span>الاسم</span><input id="inName" placeholder="اسم العميل"></label>' +
      '<label class="field"><span>رقم الهاتف</span><input id="inPhone" type="tel" dir="ltr" placeholder="' + phoneHint(state.shop.dialCode) + '"></label>' +
      '</div><button class="btn primary" data-action="create">إنشاء البطاقة</button>' +
      '<button class="btn soft" data-action="copy-shop" style="margin-top:8px">مشاركة رابط التسجيل</button></div>';
  }

  function renderCashier() {
    var found = state.cashier.cardId ? state.cards[state.cashier.cardId] : null;
    var head = '<button class="cta" data-action="scan">' +
      '<span class="ico">' + scanSvg(26) + '</span>' +
      '<span class="txt"><span class="t1">ختم بطاقة عميل</span>' +
      '<span class="t2">مسح رمز البطاقة</span></span>' +
      '</button>';

    var search = '<div class="card" style="margin-top:12px">' +
      '<label class="field"><span>أو أدخل رمز العميل</span><input id="inCode" class="ltr" inputmode="numeric" maxlength="6" placeholder="000000" value="' + esc(state.cashier.code) + '"></label>' +
      '<button class="btn soft" data-action="find">بحث عن البطاقة</button>' +
      (state.cashier.msg ? '<div class="' + (state.cashier.kind === 'ok' ? 'okline' : 'warnline') + '">' + esc(state.cashier.msg) + '</div>' : '') +
      '</div>';

    if (!found) {
      return head + search +
        '<div class="card" style="margin-top:12px"><div class="empty">' +
        '<h3>لم تُحدَّد بطاقة</h3><p>بعد العثور على البطاقة يظهر هنا الاسم وعدد الأختام وزر الختم.</p>' +
        '</div></div>';
    }
    var total = found.total || state.shop.total;
    var left = cooldownLeft(found);
    var ready = found.stamps >= total;
    var popIndex = (state.popId === found.id) ? (found.stamps - 1) : -1;

    var action;
    if (ready) {
      action = '<button class="btn primary" data-action="redeem" style="margin-top:12px">تسليم الهدية</button>' +
        '<div class="okline">أكمل العميل ' + total + ' أختام — ' + esc(state.shop.reward) + ' مستحقة.</div>';
    } else if (left > 0) {
      action = '<button class="btn primary" data-action="stamp" disabled style="margin-top:12px">إضافة ختم</button>' +
        '<div class="warnline">آخر ختم كان الساعة ' + timeOf(found.lastStampAt) + ' — المتبقي ' + hoursLeft(left) + ' قبل ختم جديد.</div>';
    } else {
      action = '<button class="btn primary" data-action="stamp" style="margin-top:12px">إضافة ختم</button>' +
        (found.lastStampAt ? '<div class="hintline">آخر ختم: ' + timeOf(found.lastStampAt) + '</div>' : '');
    }

    var note = state.cashier.msg ? '<div class="' + (state.cashier.kind === 'ok' ? 'okline' : 'warnline') + '" style="margin:0 0 12px">' + esc(state.cashier.msg) + '</div>' : '';
    return note +
      '<div class="card">' +
      '<div class="found-head">' +
      '<div class="avatar">' + esc((found.name || '؟').slice(0, 1)) + '</div>' +
      '<div style="flex:1;min-width:0"><div class="found-name">' + esc(found.name) + '</div>' +
      '<div class="found-phone">' + esc(found.phone) + '</div></div>' +
      '<button class="btn sm plain" data-action="clear">عميل آخر</button>' +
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
    if (!c.lastStampAt) return 'لم يزر بعد';
    return 'قبل ' + hoursLeft(Date.now() - new Date(c.lastStampAt).getTime()).replace(' متبقي', '');
  }
  function visitsOf(c) { return c.visits || 0; }

  /* ---------- home / dashboard ---------- */
  function icoSvg(d) { return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; }
  var PEOPLE = '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><path d="M17 11.5a3 3 0 0 0 0-6"/><path d="M18 20c0-2.6-.9-4.4-2.5-5.3"/>';
  var PHONE = '<path d="M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2z"/>';
  var CAL = '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>';
  function statCard(tone, icon, label, value) {
    return '<div class="stat-c ' + tone + '"><span class="s-ico">' + icon + '</span><span class="s-l">' + label + '</span><b>' + value + '</b></div>';
  }
  function quick(attr, tone, icon, label) {
    return '<button class="qa" ' + attr + '><span class="q-ico ' + tone + '">' + icon + '</span><span>' + label + '</span></button>';
  }
  function activityRow(e, link) {
    var c = link === true && state.cards[e.cardId];
    var open = c && !c.deleted;
    return (open ? '<button class="row" data-action="open-cust" data-id="' + e.cardId + '">' : '<div class="row">') + '<div class="act-ico ' + e.k + '">' + (e.k === 'stamp' ? stampIcoSvg(17) : e.k === 'reward' ? giftSvg(17) : userSvg(17)) + '</div>' +
      '<div class="who"><b>' + esc(e.name) + '</b><small>' + actWord(e) + '</small></div>' +
      '<div class="row-right"><span class="row-sub">' + timeOf(e.t) + '</span>' + (open ? chevSvg() : '') + '</div>' + (open ? '</button>' : '</div>');
  }

  function renderHome() {
    var list = cardList();
    var recent = activityList().slice(0, 3);
    var owner = state.role === 'owner';
    return '<div class="greet"><div class="g-txt"><small>الهدية</small><h2>' + esc(state.shop.reward || '—') + '</h2>' +
      '<p>عند <bdi>' + state.shop.total + '</bdi> أختام</p></div><img class="g-logo" src="assets/logo-banner.png" alt="كروتي"></div>' +
      '<div class="stats-g">' +
      statCard('blue', icoSvg(PEOPLE), 'إجمالي العملاء', list.length) +
      statCard('green', stampIcoSvg(22), 'أختام اليوم', stampsToday()) +
      statCard('violet', giftSvg(22), 'هدايا مستحقة', readyCount()) +
      statCard('amber', clockSvg(22), 'متبقٍ لهم ختم', nearCount()) +
      '</div>' +
      '<div class="sec-h"><h3>إجراءات سريعة</h3></div>' +
      '<div class="quick' + (owner ? '' : ' two') + '">' +
      quick('data-action="new-customer"', 'blue', userSvg(22), 'عميل جديد') +
      quick('data-screen="cashier"', 'green', scanSvg(), 'ختم بطاقة') +
      (owner ? quick('data-screen="analytics"', 'violet', chartSvg(22), 'التقارير') +
        quick('data-screen="messages"', 'amber', offerSvg(22), 'إرسال عرض') : '') +
      '</div>' +
      (state.isAdmin ? '<button class="linkrow" data-nav="platform"><span class="q-ico blue">' + chartSvg(20) + '</span><b>لوحة المنصة</b>' + chevSvg() + '</button>' : '') +
      '<div class="sec-h"><h3>أحدث العمليات</h3><button class="see" data-screen="activity">عرض الكل ←</button></div>' +
      (recent.length ? '<div class="list">' + recent.map(function (e) { return activityRow(e, true); }).join('') + '</div>'
        : '<div class="card"><div class="empty"><h3>لا توجد عمليات بعد</h3><p>ستظهر هنا عند تسجيل أول ختم.</p></div></div>') +
      (owner ? '' : '<button class="btn plain" data-action="logout" style="margin-top:14px">تسجيل الخروج</button>');
  }
  function actWord(e) {
    if (e.k === 'stamp') return 'حصل على ختم';
    if (e.k === 'reward') return 'استلم الهدية';
    return 'انضم إلى البرنامج';
  }

  /* ---------- customers ---------- */
  function customersView() {
    var q = (state.customers.q || '').trim();
    var filter = state.customers.filter || 'all';
    var sort = state.customers.sort || 'new';
    var list = cardList().filter(function (c) {
      if (q && (c.name || '').indexOf(q) < 0 && (c.phone || '').indexOf(q.replace(/^0+(?=\d)/, '')) < 0) return false;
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
    var often = cardList().filter(function (c) { return (c.visits || 0) >= 2; }).length;
    var cur = state.customers.filter || 'all';
    return '<div class="page-h"><h2>العملاء</h2></div>' +
      '<label class="search"><span>' + searchSvg() + '</span><input id="cusQ" placeholder="ابحث بالاسم أو رقم الهاتف" value="' + esc(state.customers.q || '') + '"></label>' +
      '<div class="fstats">' +
      [['all', 'blue', 'الكل', all], ['frequent', 'violet', 'المتكررون', often], ['ready', 'green', 'مستحقو الهدية', readyCount()]].map(function (p) {
        return '<button class="fs ' + p[1] + (cur === p[0] ? ' on' : '') + '" data-filter="' + p[0] + '"><span>' + p[2] + '</span><b>' + p[3] + '</b></button>';
      }).join('') + '</div>' +
      '<div class="sortrow"><span>الترتيب:</span><select id="cusSort">' +
      '<option value="new"' + (state.customers.sort === 'new' ? ' selected' : '') + '>الأحدث انضماماً</option>' +
      '<option value="near"' + (state.customers.sort === 'near' ? ' selected' : '') + '>الأقرب للهدية</option>' +
      '<option value="visits"' + (state.customers.sort === 'visits' ? ' selected' : '') + '>الأكثر زيارة</option>' +
      '</select></div>' +
      (list.length ? '<div class="clist">' + list.map(customerCard).join('') + '</div>'
        : '<div class="card"><div class="empty"><h3>لا يوجد عملاء ضمن هذا التصنيف</h3><p>اعرض الكل أو ابحث باسم آخر.</p></div></div>');
  }
  function customerCard(c) {
    var total = c.total || state.shop.total;
    var ready = (c.stamps || 0) >= total;
    return '<button class="crow" data-action="open-cust" data-id="' + c.id + '">' +
      '<span class="avatar">' + esc((c.name || '؟').slice(0, 1)) + '</span>' +
      '<span class="c-who"><b>' + esc(c.name) + '</b><small dir="ltr">' + esc(c.phone || '—') + '</small></span>' +
      '<span class="pill-s ' + (ready ? 'green' : c.stamps >= total - 1 ? 'amber' : 'blue') + '">' +
      (ready ? 'له هدية' : '<bdi dir="ltr">' + c.stamps + ' / ' + total + '</bdi>') + '</span></button>';
  }

  /* ---------- one customer ---------- */
  function renderDetail() {
    var c = state.cards[state.detailId];
    if (!c || c.deleted) { state.screen = 'customers'; return renderCustomers(); }
    var total = c.total || state.shop.total;
    var ready = (c.stamps || 0) >= total;
    var pct = Math.min(100, Math.round((c.stamps || 0) / total * 100));
    var tab = state.detailTab || 'info';
    function info(icon, label, value, ltr) {
      return '<div class="d-row"><span class="d-ico">' + icon + '</span><span><small>' + label + '</small><b' + (ltr ? ' dir="ltr"' : '') + '>' + value + '</b></span></div>';
    }
    var history = activityList().filter(function (e) { return e.cardId === c.id; });
    var body = tab === 'history'
      ? (history.length ? '<div class="list">' + history.map(activityRow).join('') + '</div>'
        : '<div class="card"><div class="empty"><h3>لا توجد عمليات بعد</h3></div></div>')
      : '<div class="d-box">' +
        info(icoSvg(PHONE), 'رقم الهاتف', esc(c.phone || '—'), true) +
        info(icoSvg(CAL), 'تاريخ التسجيل', c.createdAt ? dayText(c.createdAt) : '—') +
        info(clockSvg(22), 'آخر ختم', c.lastStampAt ? dayText(c.lastStampAt) + ' · ' + timeOf(c.lastStampAt) : '—') +
        info(giftSvg(22), 'هدايا استلمها', c.rewards || 0) + '</div>' +
        '<div class="sec-h"><h3>التقدم للهدية</h3></div>' +
        '<div class="d-box perf"><div class="ring" style="--p:' + pct + '"><b>' + pct + '%</b></div>' +
        '<div><small>الأختام</small><b class="big-n"><bdi dir="ltr">' + c.stamps + ' / ' + total + '</bdi></b>' +
        '<span class="pill-s ' + (ready ? 'green' : 'blue') + '">' + (ready ? 'الهدية جاهزة' : 'متبقي ' + (total - c.stamps)) + '</span></div></div>';
    return '<div class="d-top"><button class="d-back" data-nav="customers" aria-label="رجوع">→</button><h2>تفاصيل العميل</h2>' +
      '<button class="d-back" data-action="toggle-cust" data-id="' + c.id + '" aria-label="خيارات">⋯</button></div>' +
      '<div class="d-head"><span class="d-av">' + esc((c.name || '؟').slice(0, 1)) + '</span><div><h3>' + esc(c.name) + '</h3>' +
      '<small>رمز <bdi dir="ltr">' + esc(c.code) + '</bdi> · ' + visitsOf(c) + ' زيارة</small>' +
      '<span class="pill-s ' + (ready ? 'green' : 'blue') + '">' + (ready ? 'له هدية' : 'نشط') + '</span></div></div>' +
      '<div class="d-tabs"><button class="' + (tab === 'info' ? 'on' : '') + '" data-action="dtab-info">نظرة عامة</button>' +
      '<button class="' + (tab === 'history' ? 'on' : '') + '" data-action="dtab-history">السجل</button>' +
      '<button data-action="msg-one" data-id="' + c.id + '">رسالة</button></div>' +
      body +
      '<button class="btn primary d-cta" data-action="' + (ready ? 'redeem-one' : 'stamp-one') + '" data-id="' + c.id + '">' + (ready ? 'تسليم الهدية' : 'ختم البطاقة') + '</button>';
  }

  /* ---------- messages ---------- */
  function renderMessages() {
    var m = state.messages;
    var tabs = [['new', 'رسالة جديدة'], ['sched', 'المجدولة'], ['sent', 'المرسلة']];
    var body = '';
    if (m.tab === 'sent') {
      body = (m.sent && m.sent.length)
        ? '<div class="list">' + m.sent.slice().reverse().map(function (s) {
          return '<div class="card" style="margin-bottom:10px"><div class="msg-top"><b>' + esc(s.to || 'كل العملاء') + '</b><span class="row-sub">' + timeOf(s.t) + '</span></div>' +
            '<p class="lede" style="margin-top:6px">' + esc(s.text) + '</p></div>';
        }).join('') + '</div>'
        : '<div class="card"><div class="empty"><h3>لا توجد رسائل مرسلة</h3><p>اكتب من «رسالة جديدة» وأرسل أول عرض.</p></div></div>';
    } else if (m.tab === 'sched') {
      body = '<div class="card"><div class="empty"><h3>لا توجد رسائل مجدولة</h3><p>الجدولة غير متاحة في هذا الإصدار.</p></div></div>';
    } else {
      body = '<div class="sec-t">نص الرسالة</div>' +
        '<textarea id="msgText" class="ta" placeholder="اكتب رسالتك هنا">' + esc(m.text || '') + '</textarea>' +
        '<button class="linkbtn" data-action="add-name">+ إضافة اسم العميل</button>' +
        '<div class="sec-t">أو اختر رسالة جاهزة</div>' +
        '<div class="tpls">' +
        '<button class="tpl" data-tpl="0">عزيزنا {اسم}، ننتظر زيارتك لإكمال بطاقتك والحصول على هديتك.</button>' +
        '<button class="tpl" data-tpl="1">اليوم فقط: ختمان على بطاقة الولاء بدل ختم واحد.</button>' +
        '</div>' +
        '<div class="sec-t">المستلمون</div>' +
        '<label class="field"><select id="msgTo" class="sel">' +
        '<option value="">كل العملاء' + (m.toName ? '' : ' (' + cardList().length + ')') + '</option>' +
        cardList().map(function (c) { return '<option value="' + c.id + '"' + (m.toId === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') +
        '</select></label>' +
        '<button class="btn primary" data-action="send-msg" style="margin-top:6px">إرسال الرسالة</button>' +
        '<button class="btn soft" data-action="send-push" style="margin-top:8px">إرسال كإشعار على الهاتف</button>' +
        '<p class="hint">يصل الإشعار لمن فعّل الإشعارات فقط. زر الرسالة يفتح واتساب أو قائمة المشاركة والرسالة جاهزة. لا تُرسل أي رسالة دون موافقتك.</p>';
    }
    return '<div class="page-h"><h2>الرسائل</h2></div>' +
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
      '<div class="chips">' +
      [['all', 'الكل ' + activityList().length], ['stamp', 'أختام ' + activityList().filter(function (e) { return e.k === 'stamp'; }).length],
        ['reward', 'هدايا ' + activityList().filter(function (e) { return e.k === 'reward'; }).length]].map(function (c) {
        return '<button class="chip' + (f === c[0] ? ' on' : '') + '" data-afilter="' + c[0] + '">' + c[1] + '</button>';
      }).join('') + '</div>' +
      (rows.length ? '<div class="list">' + rows.map(function (e) {
        return '<div class="row"><div class="act-ico ' + e.k + '">' + (e.k === 'stamp' ? stampIcoSvg(17) : e.k === 'reward' ? giftSvg(17) : userSvg(17)) + '</div>' +
          '<div class="who"><b>' + esc(e.name) + '</b><small style="direction:rtl;text-align:right">' + actWord(e) + '</small></div>' +
          '<div class="row-right"><span class="row-sub">' + timeOf(e.t) + '</span></div></div>';
      }).join('') + '</div>' : '<div class="card"><div class="empty"><h3>لا توجد عمليات</h3><p>اختر تصنيفًا آخر.</p></div></div>');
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
      '<div class="chips">' + [7, 30, 90].map(function (d) {
        return '<button class="chip' + (days === d ? ' on' : '') + '" data-range="' + d + '">' + d + ' يوم</button>';
      }).join('') + '</div>' +
      '<div class="pairs" style="margin-top:12px">' +
      '<div class="pair"><div class="k">' + stampIcoSvg(15) + 'أختام</div><div class="v">' + stamps + '</div></div>' +
      '<div class="pair"><div class="k">' + giftSvg(15) + 'هدايا</div><div class="v">' + rewards + '</div></div>' +
      '<div class="pair"><div class="k">' + userSvg(15) + 'عملاء</div><div class="v">' + list.length + '</div></div>' +
      '<div class="pair"><div class="k">' + clockSvg(15) + 'زيارات للعميل</div><div class="v">' + perDay + '</div></div>' +
      '</div>' +
      '<div class="card" style="margin-top:12px"><div class="kv"><span>إجمالي الأختام المسجلة</span><b>' + list.reduce(function (s, c) { return s + (c.visits || 0); }, 0) + '</b></div>' +
      '<div class="kv"><span>عملاء يفصلهم ختم واحد</span><b>' + nearCount() + '</b></div>' +
      '<div class="kv"><span>هدايا مستحقة</span><b>' + readyCount() + '</b></div></div>';
  }

  /* ---------- backup ---------- */
  function downloadBackup() {
    var list = cardList();
    if (!list.length) { toast('لا يوجد عملاء لحفظهم بعد'); return; }
    function cell(v) {
      v = String(v == null ? '' : v);
      if (/^[=+\-@]/.test(v)) v = "'" + v; // a typed name must not run as a formula
      return '"' + v.replace(/"/g, '""') + '"';
    }
    var rows = [['الاسم', 'رقم الهاتف', 'الرمز', 'الأختام', 'الزيارات', 'آخر ختم', 'رقم البطاقة', 'الهدايا', 'تاريخ التسجيل']].concat(list.map(function (c) {
      // ="..." keeps the leading zero of a phone number in Excel
      return [c.name, c.phone, c.code, c.stamps, c.visits, c.lastStampAt || '', c.id, c.rewards || 0, c.createdAt || ''];
    }));
    var csv = rows.map(function (r, i) {
      return r.map(function (v, k) { return i && k === 1 && /^\+?\d+$/.test(v) ? '="' + v + '"' : cell(v); }).join(',');
    }).join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'عملاء-كروتي-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast('تم تنزيل الملف');
  }

  function parseCsv(text) {
    var rows = [], row = [], v = '', q = false;
    text = text.replace(/^\ufeff/, '').replace(/="(\+?\d+)"/g, '$1');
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
  async function restoreBackup(text) {
    if (!canWrite()) { toast('لا يوجد اتصال. أعد المحاولة بعد لحظة'); return; }
    var rows = parseCsv(text);
    if (!rows.length || rows[0][2] !== 'الرمز') { toast('هذا الملف ليس نسخة احتياطية'); return; }
    var codes = {};
    cardList().forEach(function (c) { codes[c.code] = 1; });
    var missing = rows.slice(1).filter(function (r) {
      return r[0] && /^\d{6}$/.test(r[2]) && !codes[r[2]] && !(r[6] && state.cards[r[6]]) && (codes[r[2]] = 1);
    });
    if (!missing.length) { toast('لا يوجد عملاء ناقصون'); return; }
    if (!window.confirm('ستتم استعادة ' + missing.length + ' من العملاء، بمن فيهم المحذوفون. متابعة؟')) return;
    var done = 0;
    for (var i = 0; i < missing.length; i++) {
      var r = missing[i];
      var row = {
        code: r[2], name: r[0].replace(/^'/, ''), phone: r[1] || null,
        stamps: Math.max(0, parseInt(r[3], 10) || 0), visits: parseInt(r[4], 10) || 0,
        last_stamp_at: r[5] || null, rewards: parseInt(r[7], 10) || 0, deleted: false
      };
      // a deleted card still holds its code, so bring that row back first (keeps the customer's link)
      var up = await sb.from('cards').update(row).eq('shop_id', state.shopId).eq('code', row.code).eq('deleted', true).select('id');
      if (up.error) continue;
      if (up.data && up.data.length) { done++; continue; }
      var ins = await sb.from('cards').insert(Object.assign({ shop_id: state.shopId, created_at: r[8] || new Date().toISOString() }, row));
      if (!ins.error) done++;
    }
    await loadAll();
    render();
    toast('تمت استعادة ' + done + ' من ' + missing.length);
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
      ['edit', 'تعديل البطاقة', 'الاسم والهدية والصورة', penSvg(18)],
      ['activity', 'العمليات', 'سجل الأختام والهدايا', clockSvg(18)],
      ['analytics', 'التحليلات', 'الإحصاءات والزيارات', chartSvg(18)],
      ['card', 'عميل جديد', 'إنشاء بطاقة وإرسال رابطها', cardSvg(18)],
      ['share', 'مشاركة رابط النشاط', 'أرسل الرابط للعملاء', shareSvg(18)],
      ['backup', 'نسخة احتياطية', 'تنزيل بيانات العملاء بصيغة Excel', shareSvg(18)],
      ['notify', 'الإشعارات', 'تفعيل تنبيهات الهاتف على هذا الجهاز', clockSvg(18)],
      ['install', 'تثبيت التطبيق', 'أضف كروتي إلى الشاشة الرئيسية', cardSvg(18)],
      ['logout', 'تسجيل الخروج', 'الخروج من الحساب على هذا الجهاز', logoutSvg(18)],
      ['restore', 'استرجاع النسخة', 'يضيف العملاء الناقصين فقط', clockSvg(18)],
      ['support', 'مساعدة', 'تواصل معنا عبر واتساب', waSvg(18)]
    ];
    if (state.isAdmin) rows.unshift(['platform', 'لوحة المنصة', 'المسجلين والأنشطة', chartSvg(18)]);
    return '<div class="page-h"><h2>المزيد</h2></div>' +
      teamBox() +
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
    return '<div class="page-h"><h2>تعديل البطاقة</h2></div>' +
      '<div class="wallet-prev">' + walletFace(sample) + '</div>' +
      '<div class="card settings" style="margin-top:14px">' +
      '<label class="field"><span>اسم النشاط</span><input id="setName" value="' + esc(d.name != null ? d.name : state.shop.name) + '"></label>' +
      '<label class="field"><span>الهدية</span><input id="setReward" value="' + esc(d.reward != null ? d.reward : state.shop.reward) + '"></label>' +
      '<label class="field"><span>رمز الدولة للأرقام المحلية</span><input id="setDial" inputmode="numeric" dir="ltr" placeholder="218" value="' + esc(d.dial != null ? d.dial : state.shop.dialCode) + '"></label>' +
      '<div class="grid">' +
      '<label class="field"><span>عدد الأختام</span><input id="setTotal" inputmode="numeric" value="' + draftTotal + '"></label>' +
      '<label class="field"><span>الساعات بين كل ختمين</span><input id="setCooldown" inputmode="numeric" value="' + esc(d.cooldown != null ? d.cooldown : state.shop.cooldownHours) + '"></label>' +
      '</div>' +
      '<div class="field"><span>صورة النشاط (تظهر على البطاقة)</span>' +
      '<div class="photo-row">' +
      '<div class="photo-prev' + (state.shop.photo ? '' : ' empty') + '"' + (safePhoto(state.shop.photo) ? ' style="background-image:url(' + safePhoto(state.shop.photo) + ')"' : '') + '>' +
      (state.shop.photo ? '' : '<span>لا توجد صورة</span>') + '</div>' +
      '<div class="photo-btns">' +
      '<button class="btn soft sm" data-action="pick-photo">اختيار صورة</button>' +
      (state.shop.photo ? '<button class="btn plain sm" data-action="clear-photo">إزالة الصورة</button>' : '') +
      '</div>' +
      '<input type="file" id="inPhoto" accept="image/*" style="display:none">' +
      '</div></div>' +
      '<div class="preview"><div class="lbl">معاينة حية</div>' + stampGrid(2, draftTotal, -1, 'light') + '</div>' +
      '<button class="btn primary" data-action="save-shop" style="margin-top:14px">حفظ الإعدادات</button>' +
      '</div>';
  }

  function teamBox() {
    var cashiers = (state.team || []).filter(function (t) { return t.role !== 'owner'; });
    return '<div class="card" style="margin-bottom:12px"><p class="lede">رمز انضمام الكاشير</p>' +
      '<div class="w-v" style="font-size:24px;letter-spacing:.2em" dir="ltr" id="joinCode">' + esc(state.shop.joinCode || '') + '</div>' +
      '<button class="btn soft sm" data-action="new-code">رمز جديد</button>' +
      cashiers.map(function (t) {
        return '<div class="row"><div class="who"><b dir="ltr">' + esc(t.email) + '</b><small>كاشير</small></div>' +
          '<button class="btn plain sm" data-action="remove-staff" data-id="' + t.user_id + '">إزالة</button></div>';
      }).join('') + '</div>';
  }

  /* ---------- platform owner ---------- */
  async function loadPlatform() {
    var r = await sb.rpc('admin_overview');
    if (r.error) { toast(r.error.message); return; }
    state.platform = r.data || [];
    if (state.screen === 'platform') render();
  }
  function dayText(iso) {
    if (!iso) return '—';
    try { return new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso)); } catch (e) { return ''; }
  }
  function platformRows() {
    var q = (state.platformQ || '').trim().toLowerCase();
    var list = (state.platform || []).filter(function (u) { return !q || (u.email + ' ' + (u.shop_name || '')).toLowerCase().indexOf(q) >= 0; });
    if (!list.length) return '<div class="card"><div class="empty"><h3>لا توجد حسابات</h3></div></div>';
    return list.map(function (u) {
      var role = u.is_admin ? 'مالك المنصة' : u.role === 'owner' ? 'صاحب نشاط' : u.role === 'cashier' ? 'كاشير' : 'بدون نشاط';
      return '<div class="ccard"><div class="cc-top"><div class="cc-who"><b dir="ltr">' + esc(u.email) + '</b>' +
        '<small>' + role + (u.shop_name ? ' · ' + esc(u.shop_name) : '') + (u.suspended ? ' · موقوف' : '') + '</small>' +
        '<small>سجّل ' + dayText(u.created_at) + ' · آخر دخول ' + (u.last_seen_at ? dayText(u.last_seen_at) + ' ' + timeOf(u.last_seen_at) : '—') + '</small></div></div>' +
        '<div class="cc-stats">' +
        '<div class="cc-s"><span>مرات الدخول</span><b>' + u.login_count + '</b></div>' +
        '<div class="cc-s"><span>أيام الاستخدام</span><b>' + u.days_used + '</b></div>' +
        '<div class="cc-s"><span>عملاء / أختام</span><b><bdi dir="ltr">' + u.cards_count + ' / ' + u.stamps_count + '</bdi></b></div></div>' +
        (u.role === 'owner' && !u.is_admin ? '<div class="cc-btns"><button class="cc-b' + (u.suspended ? ' main' : '') + '" data-action="suspend" data-id="' + u.shop_id + '" data-on="' + (u.suspended ? '0' : '1') + '">' + (u.suspended ? 'تفعيل' : 'إيقاف') + '</button></div>' : '') +
        '</div>';
    }).join('');
  }
  function renderPlatform() {
    if (!state.isAdmin) return renderHome();
    if (!state.platform) return loadingView();
    var p = state.platform, now = Date.now();
    var shops = p.filter(function (u) { return u.role === 'owner'; });
    var today = p.filter(function (u) { return u.last_seen_at && now - Date.parse(u.last_seen_at) < 86400000; }).length;
    return '<div class="page-h"><h2>لوحة المنصة</h2></div>' +
      '<div class="trio"><div><b>' + p.length + '</b><span>مسجلين</span></div><div><b>' + shops.length + '</b><span>أنشطة</span></div><div><b>' + today + '</b><span>نشطون خلال ٢٤ ساعة</span></div></div>' +
      '<label class="search" style="margin-top:12px"><span>' + searchSvg() + '</span><input id="adQ" placeholder="ابحث بالبريد أو النشاط" value="' + esc(state.platformQ || '') + '"></label>' +
      '<button class="btn soft sm" data-action="platform-refresh">تحديث</button>' +
      '<div class="clist" id="adList">' + platformRows() + '</div>';
  }

  function loadingView() {
    return '<div class="card" style="padding:26px 16px"><div class="empty"><h3>جارٍ التحميل</h3>' +
      '<p>جارٍ تحميل بيانات النشاط…</p></div></div>';
  }

  var TITLES = { home: 'الرئيسية', customers: 'العملاء', card: 'بطاقة الولاء', cashier: 'ختم بطاقة', messages: 'الرسائل', more: 'المزيد', activity: 'العمليات', analytics: 'التحليلات', edit: 'تعديل البطاقة', platform: 'لوحة المنصة', detail: 'تفاصيل العميل' };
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
      case 'platform': return renderPlatform();
      case 'detail': return renderDetail();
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
        '<label class="field"><span>رقم الهاتف</span><input id="edPhone" value="' + esc(c.phone || '') + '"></label>' +
        '<button class="btn primary" data-action="save-cust" data-id="' + c.id + '">حفظ</button>'
        : '<button class="mrow" data-action="sheet-activity" data-id="' + c.id + '">' + clockSvg(16) + 'سجل البطاقة</button>' +
          '<button class="mrow" data-action="send-card" data-id="' + c.id + '">' + shareSvg(16) + 'إرسال رابط البطاقة</button>' +
          (state.role === 'owner' ? '<button class="mrow" data-action="sheet-edit" data-id="' + c.id + '">' + penSvg(16) + 'تعديل الاسم والبيانات</button>' : '') +
          (state.role === 'owner' ? '<button class="mrow danger" data-action="del-cust" data-id="' + c.id + '">' + trashSvg(16) + 'حذف العميل</button>' : '')) +
      '<button class="cl" data-action="sheet-close">إغلاق</button>' +
      '</div></div>';
  }
  function render() {
    $('topTitle').textContent = state.shop.name;
    $('topSub').textContent = state.role === 'owner' ? 'صاحب النشاط' : 'كاشير';
    document.body.setAttribute('data-screen', state.screen);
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
  // the QR reader is large: fetch it only when the camera is opened
  function loadScanner() {
    if (typeof window.jsQR === 'function' || $('jsqrTag')) return;
    var el = document.createElement('script');
    el.id = 'jsqrTag';
    el.src = 'vendor/jsqr.js';
    el.onerror = function () { el.remove(); toast('تعذّر تحميل قارئ الرمز. أدخل الرمز يدويًا'); };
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
      toast('المتصفح لا يدعم الكاميرا. أدخل الرمز يدويًا');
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
        toast('تعذّر فتح الكاميرا. أدخل الرمز يدويًا');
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
        ? 'لا توجد بطاقة بهذا الرمز. راجع الرقم أو امسح رمز QR.'
        : 'لا يوجد اتصال، والبطاقة غير محفوظة على الجهاز. أعد المحاولة بعد قليل.';
      state.cashier.kind = 'warn';
    }
    render();
  }

  var WRITES = ['send-push', 'redeem-one', 'new-code', 'remove-staff', 'create', 'stamp', 'redeem', 'stamp-one', 'save-cust', 'del-cust', 'save-shop', 'clear-photo', 'send-msg'];
  var OWNER_ONLY = ['send-push', 'save-shop', 'clear-photo', 'save-cust', 'del-cust', 'send-msg', 'new-code', 'remove-staff'];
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
      if (WRITES.indexOf(action) >= 0 && !canWrite()) { toast('لا يوجد اتصال. أعد المحاولة بعد لحظة'); return; }
      if (action === 'create') {
        var name = (($('inName') || {}).value || '').trim();
        var phone = ((($('inPhone') || {}).value) || '');
        if (name.length < 2) { toast('أدخل اسم العميل'); return; }
        if (!phoneLooksOk(phone)) { toast('رقم الهاتف غير صحيح'); return; }
        createCard(name, phone).then(function (d) {
          if (!d) return;
          toast('تم إنشاء البطاقة');
          render();
        });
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
        addStamp(state.cards[state.cashier.cardId]).then(function (res) {
          if (!res.ok) { state.cashier.msg = res.msg; state.cashier.kind = 'warn'; }
          else {
            var c2 = res.card, tot = c2.total || state.shop.total;
            state.cashier.msg = 'تم الختم. الرصيد ' + c2.stamps + ' من ' + tot + (c2.stamps >= tot ? ' والهدية مستحقة' : '');
            state.cashier.kind = 'ok';
            toast('تم الختم');
          }
          render();
        });
        return;
      }
      if (action === 'redeem') { redeem(state.cards[state.cashier.cardId]); return; }
      if (action === 'new-customer') {
        state.newCardId = null;
        state.screen = 'card';
        render();
        return;
      }
      if (action === 'stamp-one') {
        addStamp(state.cards[target.getAttribute('data-id')]).then(function (r1) {
          toast(r1.ok ? 'تم الختم' : r1.msg);
          render();
        });
        return;
      }
      if (action === 'send-card') { sendCardLink(state.cards[target.getAttribute('data-id')]); return; }
      if (action === 'public-create') { publicCreate(); return; }
      if (action === 'platform-refresh') { loadPlatform(); return; }
      if (action === 'suspend') {
        var on = target.getAttribute('data-on') === '1';
        if (!window.confirm(on ? 'إيقاف هذا النشاط؟ لن يتمكن فريقه وعملاؤه من فتحه.' : 'إعادة تفعيل هذا النشاط؟')) return;
        sb.rpc('admin_set_suspended', { p_shop: target.getAttribute('data-id'), p_suspended: on }).then(function (r) {
          if (r.error) toast(r.error.message); else loadPlatform();
        });
        return;
      }
      if (action === 'open-cust') { state.detailId = target.getAttribute('data-id'); state.detailTab = 'info'; state.screen = 'detail'; render(); window.scrollTo(0, 0); return; }
      if (action === 'dtab-info' || action === 'dtab-history') { state.detailTab = action.slice(5); render(); return; }
      if (action === 'redeem-one') { if (window.confirm('تأكيد تسليم الهدية؟ ستعود البطاقة إلى الصفر.')) redeem(state.cards[target.getAttribute('data-id')]); return; }
      if (action === 'copy-shop') { shareShop(); return; }
      if (action === 'logout') { logout(); return; }
      if (action === 'msg-one') {
        var mc = state.cards[target.getAttribute('data-id')];
        state.messages.tab = 'new';
        state.messages.toId = mc.id;
        state.messages.toName = mc.name;
        state.messages.text = state.messages.text || ('عزيزنا ' + mc.name + '، ننتظر زيارتك لإكمال بطاقتك والحصول على هديتك.');
        state.screen = 'messages';
        render();
        return;
      }
      if (state.role && state.role !== 'owner' && OWNER_ONLY.indexOf(action) >= 0) {
        toast('هذا الإجراء لصاحب النشاط فقط');
        return;
      }
      if (action === 'new-code') {
        if (!window.confirm('سيُلغى الرمز الحالي. إنشاء رمز جديد؟')) return;
        rpc('new_join_code').then(function (d) { if (d) loadAll().then(function () { render(); toast('تم إنشاء رمز جديد'); }); });
        return;
      }
      if (action === 'remove-staff') {
        if (!window.confirm('إزالة هذا الكاشير؟')) return;
        sb.rpc('remove_cashier', { p_user: target.getAttribute('data-id') }).then(function (r) {
          if (r.error) { toast(r.error.message); return; }
          loadAll().then(function () { render(); toast('تمت إزالة الكاشير'); });
        });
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
        if (nm.length < 2) { toast('أدخل الاسم'); return; }
        var nx = JSON.parse(JSON.stringify(cc2));
        nx.name = nm; nx.phone = ph;
        publish(BASE + 'card/' + nx.id, nx);
        state.cards[nx.id] = nx;
        state.customers.edit = null;
        state.sheet = null;
        saveCache();
        toast('تم الحفظ');
        render();
        return;
      }
      if (action === 'del-cust') {
        var id4 = target.getAttribute('data-id');
        var cc3 = state.cards[id4];
        if (!cc3) return;
        if (!window.confirm('حذف ' + cc3.name + '؟ ستُحذف بطاقته.')) return;
        var tomb = JSON.parse(JSON.stringify(cc3));
        tomb.deleted = true;
        publish(BASE + 'card/' + tomb.id, tomb);
        state.cards[tomb.id] = tomb;
        state.customers.open = null;
        state.sheet = null;
        saveCache();
        toast('تم الحذف');
        render();
        return;
      }
      if (action === 'add-name') {
        state.messages.text = (state.messages.text || '') + ' {اسم}';
        render();
        return;
      }
      if (action === 'send-push') {
        var body = (($('msgText') || {}).value || '').trim();
        var cid = (($('msgTo') || {}).value || '') || null;
        if (body.length < 3) { toast('اكتب الرسالة أولًا'); return; }
        var name = cid ? (state.cards[cid] || {}).name : 'كل العملاء';
        body = body.replace(/\{اسم\}/g, cid ? name : '').slice(0, 300);
        sb.from('messages').insert({ shop_id: state.shopId, body: body, recipient: name, by_user: state.user.id, push: true, card_id: cid }).then(function (r) {
          if (r.error) { toast(r.error.message); return; }
          state.messages.sent = (state.messages.sent || []).concat([{ t: new Date().toISOString(), text: body, to: name }]).slice(-50);
          state.messages.tab = 'sent'; state.messages.text = ''; saveCache(); render();
          toast('تم إرسال الإشعار');
        });
        return;
      }
      if (action === 'send-msg') {
        var txt = (($('msgText') || {}).value || state.messages.text || '').trim();
        if (txt.length < 3) { toast('اكتب الرسالة أولًا'); return; }
        var toId = (($('msgTo') || {}).value || '');
        var who = toId ? (state.cards[toId] || {}).name : 'كل العملاء';
        var phone = toId ? ((state.cards[toId] || {}).phone || '') : '';
        var finalTxt = txt.replace(/\{اسم\}/g, toId ? who : '');
        var url = 'https://wa.me/' + waNumber(phone) + '?text=' + encodeURIComponent(finalTxt);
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
        toast('تمت إزالة الصورة');
        render();
        return;
      }
      if (action === 'save-shop') {
        var patch = {
          name: (($('setName') || {}).value || '').trim() || state.shop.name,
          reward: (($('setReward') || {}).value || '').trim() || state.shop.reward,
          dialCode: cleanDial(($('setDial') || {}).value),
          total: Math.min(Math.max(parseInt((($('setTotal') || {}).value || '5'), 10) || 5, 2), 12),
          cooldownHours: Math.min(Math.max(parseInt((($('setCooldown') || {}).value || '6'), 10) >= 0 ? parseInt((($('setCooldown') || {}).value || '6'), 10) : 6, 0), 72)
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
      var tpls = ['عزيزنا {اسم}، ننتظر زيارتك لإكمال بطاقتك والحصول على هديتك.', 'اليوم فقط: ختمان على بطاقة الولاء بدل ختم واحد.'];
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
      if (to === 'platform') loadPlatform();
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    var tab = ev.target.closest('.tab, [data-screen]:not(body)');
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
    if (id === 'adQ') {
      state.platformQ = ev.target.value;
      var al = $('adList');
      if (al) al.innerHTML = platformRows();
      return;
    }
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
    if (id === 'setName' || id === 'setDial' || id === 'setReward' || id === 'setTotal' || id === 'setCooldown') {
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
      if (!dataUrl) { toast('تعذّرت قراءة الصورة'); return; }
      saveShop({ photo: dataUrl });
      toast('تم حفظ صورة النشاط');
      render();
    });
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter' && ev.target && ev.target.id === 'inCode') {
      state.cashier.code = ev.target.value;
      doFind();
    }
  });

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && sb && state.user) sb.rpc('ping', { p_login: false }).then(function () {});
  });

  $('scanClose').addEventListener('click', stopScan);


  function sendCardLink(c) {
    if (!c || !c.secret) { toast('رابط البطاقة غير جاهز بعد'); return; }
    var url = location.origin + location.pathname + '#c=' + c.secret;
    var txt = 'بطاقتك في ' + state.shop.name + ': ' + url;
    window.open('https://wa.me/' + waNumber(c.phone) + '?text=' + encodeURIComponent(txt), '_blank');
  }
  function shareShop() {
    var url = location.origin + location.pathname + '#s=' + state.shopId;
    var txt = 'بطاقة ولاء ' + state.shop.name + ': ' + state.shop.total + ' زيارات وتحصل على ' + state.shop.reward + '\n' + url;
    if (navigator.share) { navigator.share({ title: state.shop.name, text: txt, url: url }).catch(function () {}); }
    else { try { navigator.clipboard.writeText(txt); toast('تم نسخ الرابط'); } catch (e) { toast(url); } }
    if (!state.shop.shared) saveShop({ shared: true });
  }

  var h = (location.hash || '').replace('#', '');
  var hashCard = h.indexOf('c=') === 0 ? h.slice(2) : null;
  var hashShop = h.indexOf('s=') === 0 ? h.slice(2) : null;
  window.addEventListener('hashchange', function () { location.reload(); });
  if (hashShop) {
    publicJoin(hashShop);
  } else if (hashCard) {
    state.myCardId = hashCard;
    state.screen = 'card';
    publicCard(hashCard);
  } else {
    state.screen = 'home';
    (async function () {
      initCloud();
      if (!sb) { renderAuth('login', 'رابط Supabase والمفتاح غير موجودين في config.js'); return; }
      var sess = await sb.auth.getSession();
      if (!sess.data || !sess.data.session) { renderAuth('login'); return; }
      await afterLogin();
    })();
  }
})();
