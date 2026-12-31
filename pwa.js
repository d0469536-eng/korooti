/* كروتي — تثبيت التطبيق + إشعارات الهاتف (لصاحب النشاط وللعميل على صفحة بطاقته) */
(function () {
  'use strict';
  var ua = navigator.userAgent;
  var ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var mobile = ios || /android/i.test(ua);
  var app = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  var supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  var secret = location.hash.indexOf('#c=') === 0 ? location.hash.slice(3) : null;
  var deferred = null, synced = false;
  // المتصفح الداخلي (تليجرام، فيسبوك، انستجرام...) لا يسمح بالتثبيت ولا بالإشعارات
  var inApp = !!window.TelegramWebviewProxy || /; wv\)|Telegram|FBAN|FBAV|Instagram|Line\//i.test(ua);
  // بدون manifest على صفحة البطاقة، فيحفظ الآيفون رابط البطاقة نفسه على الشاشة الرئيسية
  if (secret) { var m = document.querySelector('link[rel=manifest]'); if (m) m.remove(); }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});

  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function snoozed(k) { return Date.now() - (+get('wc_later_' + k) || 0) < 7 * 864e5; }
  function flag() { return 'wc_push_' + (secret || 'owner'); }
  function say(t) {
    var el = document.getElementById('toast'); if (!el) return;
    el.textContent = t; el.classList.add('show', 'on');
    setTimeout(function () { el.classList.remove('show', 'on'); }, 3500);
  }
  function rpc(fn, args) {
    return window.WC_SB.rpc(fn, args || {}).then(function (r) { if (r.error) throw r.error; return r.data; });
  }
  function canPush() {
    var c = document.body.classList;
    return !!window.WC_SB && (!!secret || (!!document.querySelector('.tabbar') && !c.contains('is-auth') && !c.contains('role-cashier') && !c.contains('public-view')));
  }
  function subscribe() {
    return Promise.all([navigator.serviceWorker.ready, rpc('push_public_key')]).then(function (a) {
      var raw = atob((a[1] + '===='.slice(a[1].length % 4 || 4)).replace(/-/g, '+').replace(/_/g, '/'));
      var key = Uint8Array.from(raw, function (ch) { return ch.charCodeAt(0); });
      return a[0].pushManager.getSubscription().then(function (s) {
        return s || a[0].pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      });
    }).then(function (s) {
      var j = s.toJSON(), p = { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth };
      if (secret) p.p_secret = secret;
      return rpc(secret ? 'push_save_card' : 'push_save_staff', p);
    }).then(function () { set(flag(), '1'); });
  }
  function enable() {
    if (ios && !app) return tip('على الآيفون ثبّت التطبيق أولًا، ثم افتحه من الشاشة الرئيسية وفعّل الإشعارات.');
    if (!supported) return say('هذا المتصفح لا يدعم الإشعارات');
    Notification.requestPermission().then(function (p) {
      if (p !== 'granted') return say('الإشعارات مغلقة. فعّلها من إعدادات المتصفح');
      return subscribe().then(function () { close(); say('تم تفعيل الإشعارات'); });
    }).catch(function () { say('تعذّر تفعيل الإشعارات، حاول مرة أخرى'); });
  }

  function close() { var b = document.getElementById('pwaBox'); if (b) b.remove(); }
  function box(kind, title, text, yes, act) {
    close();
    var d = document.createElement('div');
    d.id = 'pwaBox'; d.setAttribute('role', 'dialog');
    d.style.cssText = 'position:fixed;inset-inline:14px;bottom:calc(env(safe-area-inset-bottom,0px) + 92px);z-index:10000;max-width:440px;margin-inline:auto;display:flex;gap:12px;align-items:center;padding:14px;border-radius:20px;background:#fff;color:#14213d;border:1px solid #d6e5fa;box-shadow:0 14px 40px rgba(20,33,61,.28);font-family:Cairo,Tahoma,sans-serif;direction:rtl';
    d.innerHTML = '<img src="assets/icon-192.png" width="44" height="44" alt=""><div style="flex:1;min-width:0"><b>' + title + '</b><div style="font-size:13px">' + text + '</div></div><div style="display:grid;gap:4px"></div>';
    [[yes, act, 'background:#1d4ed8;color:#fff'], ['لاحقًا', function () { set('wc_later_' + kind, Date.now()); close(); }, 'background:none;color:#475569']].forEach(function (x) {
      if (!x[0]) return;
      var b = document.createElement('button');
      b.textContent = x[0]; b.onclick = x[1];
      b.style.cssText = 'font:inherit;font-weight:700;border:0;border-radius:11px;padding:7px 16px;cursor:pointer;' + x[2];
      d.lastChild.appendChild(b);
    });
    document.body.appendChild(d);
  }
  function tip(t) { box('tip', 'تثبيت كروتي', t, 'حسنًا', close); }
  function copyLink() {
    var manual = function () { tip('من قائمة ⋮ أو زر المشاركة اختر «فتح في المتصفح».'); };
    if (!navigator.clipboard) return manual();
    navigator.clipboard.writeText(location.href).then(function () {
      close(); say('تم نسخ الرابط، الصقه في ' + (ios ? 'Safari' : 'Chrome'));
    }, manual);
  }
  function openOutside() {
    set('wc_later_install', Date.now());
    // رابط البطاقة فيه # فيضيع داخل intent، لذلك ننسخه
    if (ios || secret) return copyLink();
    location.href = 'intent://' + location.host + location.pathname + location.search + '#Intent;scheme=https;package=com.android.chrome;end';
    setTimeout(function () { if (!document.hidden) copyLink(); }, 1500);
  }
  function install() {
    if (app) return say('التطبيق مثبت بالفعل');
    if (inApp) return openOutside();
    if (deferred) { var p = deferred; deferred = null; close(); return p.prompt(); }
    set('wc_later_install', Date.now());
    tip(ios ? 'من Safari اضغط زر المشاركة ثم «إضافة إلى الشاشة الرئيسية».' : 'من قائمة المتصفح اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».');
  }
  window.addEventListener('beforeinstallprompt', function (e) { if (mobile) { e.preventDefault(); deferred = e; } });
  window.addEventListener('appinstalled', function () { deferred = null; close(); });

  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-nav="notify"],[data-nav="install"],[data-action="logout"]');
    if (!t) return;
    if (t.getAttribute('data-action') === 'logout') {
      // إيقاف إشعارات النشاط على هذا الجهاز قبل الخروج
      set(flag(), '');
      if (supported) navigator.serviceWorker.ready.then(function (r) { return r.pushManager.getSubscription(); })
        .then(function (s) { if (s) return rpc('push_remove_staff', { p_endpoint: s.endpoint }); }).catch(function () {});
      return;
    }
    ev.stopPropagation(); ev.preventDefault();
    if (t.getAttribute('data-nav') === 'install') install(); else enable();
  }, true);

  setInterval(function () {
    if (app && navigator.clearAppBadge && !document.hidden) navigator.clearAppBadge().catch(function () {});
    var ok = canPush();
    if (ok && !synced && supported && get(flag()) && Notification.permission === 'granted') { synced = true; subscribe().catch(function () { synced = false; }); }
    if (document.getElementById('pwaBox')) return;
    var guest = !secret && document.body.classList.contains('public-view');
    if (mobile && !app && !guest && !snoozed('install') && (deferred || ios || inApp || !ok)) {
      box('install', 'ثبّت تطبيق كروتي', inApp ? 'افتح الرابط في ' + (ios ? 'Safari' : 'Chrome') + ' أولًا ثم ثبّته' : 'افتحه من الشاشة الرئيسية كأي تطبيق', inApp ? (ios ? 'نسخ الرابط' : 'فتح') : 'تثبيت', install);
    } else if (ok && supported && !(ios && !app) && Notification.permission !== 'denied' && !get(flag()) && !snoozed('push')) {
      box('push', 'فعّل الإشعارات', secret ? 'يصلك تنبيه بأختامك وهديتك' : 'يصلك تنبيه بالعملاء الجدد والهدايا المستحقة', 'تفعيل', enable);
    }
  }, 2500);
})();
