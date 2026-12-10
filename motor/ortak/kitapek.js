/* ============================================================
   KİTAP EKLERİ — v12 (9.12.2026)
   Rauf: "her açılışta tekrar tekrar aynı kullanım ekranının gelmesine gerek yok; sol alt köşede
   bir buton olsa, nasıl kullanılır gibi veya turu başlat gibi … parlayan, düşmeli turlar isteyene ·
   pdf okuyucu ve ses çalıcı biraz sıkıntılı, onları da iyi göm · pdf önce açılsın, isterse indirir".
   Görünüş ve sayfa çevirme aynı; buradakiler kitabın üstüne eklenir:
     1) «Nasıl kullanılır?» düğmesi (sol alt, Daralt'ın üstü): kısa tur · bütün anlatım · kısayollar.
        İlk açılışta yalnız bu düğme kısa bir süre parlar, ekranı kaplamaz.
     2) TUR: düğmeleri sırayla ışıkla gösterir, her adımda bir iki cümle (Geri / İleri / Turu kapat).
     3) BELGE OKUYUCU (#pBelge): öğretmenin PDF'i kurulurken sayfa sayfa resme çevrilir
        (veri.js kaynak.sy); burada kaydırarak okunur, büyütülür. «İndir» ve «Yeni sekmede aç» ayrıca.
        Resim tek sayfa; Word / PowerPoint gibi dosyalar önce tanıtılır, istenirse iner.
     4) SES ÇALAR: tarayıcının küçük ses çubuğu yerine büyük oynat, ilerleme, 5 sn geri/ileri, hız, tekrar.
     5) KİTAPTA ARA (#pAra): arama.js (kurulurken PDF'in yazısından) — harekesiz / harekeli, Türkçe
        harfsiz de bulur; bulunan satır sayfada parlar. Öğretmen dosyalarının adlarında da arar.
   Kalıcı küçük bilgiler (ipucu görüldü) tarayıcıda ve DÖGEM'in kaydında (KitapScorm).
   ============================================================ */
(function () {
  'use strict';
  var U = window.KitapUyg;
  if (!U) return;
  var K = U.K, H = document.documentElement;
  var $ = function (s, k) { return (k || document).querySelector(s); };
  var $$ = function (s, k) { return Array.prototype.slice.call((k || document).querySelectorAll(s)); };
  function svg(ic) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ic + '</svg>';
  }
  function kac(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function gorunur(el) {
    if (!el) return false;
    var r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) return false;
    var c = getComputedStyle(el);
    return c.visibility !== 'hidden' && c.display !== 'none' && +c.opacity > 0.05;
  }
  var SAKLA = {
    al: function (a) { var v = null; try { v = localStorage.getItem('kitapEk_' + a); } catch (e) { } if (v == null && window.KitapScorm) { try { v = window.KitapScorm.al(a); } catch (e) { } } return v; },
    koy: function (a, v) { try { localStorage.setItem('kitapEk_' + a, String(v)); } catch (e) { } try { if (window.KitapScorm) window.KitapScorm.koy(a, v); } catch (e) { } }
  };
  function panelAcikMi() { return !!$('.panel.acik'); }

  /* ==========================================================
     1) NASIL KULLANILIR DÜĞMESİ + MENÜ
     ========================================================== */
  var IK_SORU = '<circle cx="12" cy="12" r="9.2"/><path d="M9.3 9.2a2.8 2.8 0 1 1 3.5 2.7c-.6.2-1 .8-1 1.5v.4"/><path d="M12 17.4h.01"/>';
  var yTus = null, menu = null;
  /* yan çubuk varsa Daralt'ın üstüne, yoksa (telefon) sol alta yuvarlak «?»; yan çubuk sonradan kurulabilir */
  function yardimYerlestir() {
    if (!yTus) return;
    var ust = $('header.ust'), dar = ust && $('.yan-kapat', ust);
    var yanda = !!(dar && H.classList.contains('yanli') && getComputedStyle(dar).display !== 'none');
    if (yanda) { if (yTus.nextSibling !== dar) ust.insertBefore(yTus, dar); yTus.classList.remove('kx-yardim-serbest'); }
    else { if (yTus.parentNode !== document.body) document.body.appendChild(yTus); yTus.classList.add('kx-yardim-serbest'); }
  }
  function yardimKur(son) {
    if (yTus) return true;
    var ust = $('header.ust'); if (!ust) return false;
    if (!$('.yan-kapat', ust) && !son && innerWidth >= 760) return false;   /* yan çubuk daha kurulmadı */
    yTus = document.createElement('button');
    yTus.type = 'button'; yTus.className = 'kx-yardim'; yTus.id = 'tNasilKullan';
    yTus.title = 'Nasıl kullanılır? Kısa tur, anlatım, kısayollar'; yTus.setAttribute('aria-label', 'Nasıl kullanılır');
    yTus.setAttribute('aria-haspopup', 'menu'); yTus.setAttribute('aria-expanded', 'false');
    yTus.innerHTML = svg(IK_SORU) + '<span>Nasıl kullanılır?</span>';
    yardimYerlestir();
    window.addEventListener('resize', yardimYerlestir);
    if (window.MutationObserver) new MutationObserver(yardimYerlestir).observe(H, { attributes: true, attributeFilter: ['class'] });
    yTus.addEventListener('click', function (e) { e.stopPropagation(); menuAc(!menu || menu.hidden); });

    menu = document.createElement('div');
    menu.className = 'kx-menu'; menu.hidden = true; menu.setAttribute('role', 'menu');
    menu.innerHTML =
      '<button type="button" role="menuitem" data-kx="tur">' + svg('<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>') +
        '<span><b>Kısa tur</b><small>Düğmeleri sırayla ışıkla gösterir · 1 dakika</small></span></button>' +
      '<button type="button" role="menuitem" data-kx="anlatim">' + svg('<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5"/>') +
        '<span><b>Bütün anlatım</b><small>Büyütme, kalem, ders modu, tahta</small></span></button>' +
      '<button type="button" role="menuitem" data-kx="kisayol">' + svg('<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M7.5 14h9"/>') +
        '<span><b>Klavye kısayolları</b><small>Akıllı tahta klavyesi ve bilgisayar için</small></span></button>' +
      '<button type="button" role="menuitem" data-kx="tani" class="kx-tani-m">' + svg('<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5h.01"/>') +
        '<span><b>Sorun mu var?</b><small>Tanı bilgisi · ekranın fotoğrafını gönderin</small></span></button>';
    document.body.appendChild(menu);
    menu.addEventListener('click', function (e) {
      var b = e.target.closest('[data-kx]'); if (!b) return;
      menuAc(false); ipucuKapat();
      var k = b.getAttribute('data-kx');
      if (k === 'tur') turBaslat();
      else if (k === 'anlatim') { try { U.Z.tanitim(); } catch (x) { } }
      else if (k === 'kisayol') kisayolAc();
      else if (k === 'tani') taniAc();
    });
    document.addEventListener('pointerdown', function (e) {
      if (menu && !menu.hidden && !menu.contains(e.target) && e.target !== yTus && !yTus.contains(e.target)) menuAc(false);
    }, true);
    setTimeout(ipucuGoster, 1500);
    return true;
  }
  function menuYer() {
    if (!menu || menu.hidden) return;
    var r = yTus.getBoundingClientRect(), mw = menu.offsetWidth, mh = menu.offsetHeight;
    var x = r.right + 10, y = r.bottom - mh;
    if (x + mw > innerWidth - 8) x = Math.max(8, r.left);
    if (x === r.left || yTus.classList.contains('kx-yardim-serbest')) y = r.top - mh - 10;
    menu.style.left = Math.round(Math.max(8, Math.min(innerWidth - mw - 8, x))) + 'px';
    menu.style.top = Math.round(Math.max(8, Math.min(innerHeight - mh - 8, y))) + 'px';
  }
  function menuAc(ac) {
    if (!menu) return;
    menu.hidden = !ac; yTus.setAttribute('aria-expanded', ac ? 'true' : 'false');
    if (ac) { menuYer(); var b = $('button', menu); if (b) try { b.focus({ preventScroll: true }); } catch (e) { } }
  }
  window.addEventListener('resize', menuYer);

  /* ilk açılış: yalnız düğme parlar, yanında küçük bir balon (bir kez) */
  var ipBalon = null;
  function ipucuGoster() {
    if (SAKLA.al('ipucu') || !yTus || !gorunur(yTus)) return;
    try { if (U.Z.tanitimAcikMi && U.Z.tanitimAcikMi()) return; } catch (e) { }
    yTus.classList.add('kx-parla');
    ipBalon = document.createElement('div');
    ipBalon.className = 'kx-ipucu'; ipBalon.setAttribute('role', 'status');
    ipBalon.innerHTML = '<b>Kitabı ilk kez mi açıyorsunuz?</b><span>Bir dakikalık kısa turla düğmeleri tanıyın.</span>' +
      '<div><button type="button" class="kx-birincil" data-kx="tur">Turu başlat</button><button type="button" data-kx="gec">Gerek yok</button></div>';
    document.body.appendChild(ipBalon);
    var r = yTus.getBoundingClientRect();
    if (yTus.classList.contains('kx-yardim-serbest')) { ipBalon.style.left = '12px'; ipBalon.style.bottom = (innerHeight - r.top + 12) + 'px'; ipBalon.classList.add('kx-asagi'); }
    else { ipBalon.style.left = Math.round(r.right + 14) + 'px'; ipBalon.style.top = Math.round(Math.max(8, r.top + r.height / 2 - 52)) + 'px'; }
    ipBalon.addEventListener('click', function (e) {
      var b = e.target.closest('[data-kx]'); if (!b) return;
      ipucuKapat(); if (b.getAttribute('data-kx') === 'tur') turBaslat();
    });
    setTimeout(ipucuKapat, 14000);
  }
  function ipucuKapat() {
    if (yTus) yTus.classList.remove('kx-parla');
    if (ipBalon) { ipBalon.remove(); ipBalon = null; SAKLA.koy('ipucu', 1); }
  }
  (function bekle(n) { if (!yardimKur(n >= 40)) setTimeout(function () { bekle(n + 1); }, 150); })(0);

  /* ==========================================================
     2) TUR — sırayla ışık
     ========================================================== */
  function ilkNokta() {
    var L = $$('.nokta').filter(gorunur);
    return L[0] || null;
  }
  var ADIMLAR = [
    { el: function () { return $('#sahne .kitap') || $('#ayna'); }, b: 'Sayfa çevirmek',
      m: 'Sayfanın kenarına dokunun ya da parmakla sürükleyin. Yandaki oklar ve klavyenin yön tuşları da çevirir.' },
    { el: ilkNokta, b: 'Karekod düğmeleri',
      m: 'Karekodların üstündeki düğmeye dokununca ses, video, belge ya da etkinlik kitabın içinde açılır; telefona gerek yok.' },
    { el: function () { return $('#tIcindekiler'); }, b: 'İçindekiler', m: 'Ünitelere ve konulara tek dokunuşla gidin.' },
    { el: function () { return $('#tAra'); }, b: 'Kitapta ara', m: 'Bir kelime yazın; geçtiği sayfalar listelenir, dokununca bulunan satır sayfada parlar.' },
    { el: function () { return $('#tKalem'); }, b: 'Kalem',
      m: 'Sayfaya yazın, ✓ ✗ koyun, doğru şıkkı daire içine alın. Kalem araçları sol kenarda durur; işiniz bitince «Kalemi kapat».' },
    { el: function () { return $('.yan-zoom') || $('#tYaklas'); }, b: 'Yakınlaştırma',
      m: 'Büyütüp küçültün. Akıllı tahtada sayfanın bir bölgesine dokunmak da o bölgeyi ekran boyu büyütür; yine dokununca döner.' },
    { el: function () { return $('#tIpucu'); }, b: 'Düğmeleri gizle', m: 'Sunum yaparken karekod düğmelerini gizleyin, sonra yine gösterin.' },
    { el: function () { return $('.kz-uniteler') || $('.git'); }, b: 'Üniteler ve sayfa', m: 'Ünite düğmeleri o ünitenin başına götürür. Sayfa numarasını yazıp bir sayfaya da gidebilirsiniz.' },
    { el: function () { return $('#tTamEkran'); }, b: 'Tam ekran', m: 'Akıllı tahtada kitabı bütün ekrana yayar.' },
    { el: function () { return yTus; }, b: 'Yardım hep burada', m: 'Bu turu, bütün anlatımı ve klavye kısayollarını buradan yeniden açabilirsiniz.' }
  ];
  var T = null;
  function turBaslat() {
    if (T) return;
    try { U.kapat(); } catch (e) { }
    menuAc(false);
    var L = ADIMLAR.filter(function (a) { return gorunur(a.el()); });
    if (!L.length) return;
    T = { L: L, i: 0 };
    T.perde = document.createElement('div'); T.perde.className = 'kx-tur';
    T.isik = document.createElement('div'); T.isik.className = 'kx-isik';
    T.balon = document.createElement('div'); T.balon.className = 'kx-balon'; T.balon.setAttribute('role', 'dialog'); T.balon.setAttribute('aria-live', 'polite');
    T.perde.appendChild(T.isik); T.perde.appendChild(T.balon);
    document.body.appendChild(T.perde);
    T.perde.addEventListener('click', function (e) {
      var b = e.target.closest('[data-kx]');
      if (b) { var k = b.getAttribute('data-kx'); if (k === 'ileri') turGit(T.i + 1); else if (k === 'geri') turGit(T.i - 1); else turBitir(); return; }
      if (e.target === T.perde || e.target === T.isik) turGit(T.i + 1);
    });
    T.tus = function (e) {
      if (!T) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); turBitir(); }
      else if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); turGit(T.i + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); turGit(T.i - 1); }
    };
    document.addEventListener('keydown', T.tus, true);
    T.yer = function () { if (T) turYerlestir(true); };
    window.addEventListener('resize', T.yer);
    requestAnimationFrame(function () { T.perde.classList.add('kx-acik'); turGit(0); });
  }
  function turGit(i) {
    if (!T) return;
    if (i >= T.L.length) { turBitir(); return; }
    T.i = Math.max(0, i);
    var a = T.L[T.i], son = T.i === T.L.length - 1;
    T.balon.innerHTML = '<div class="kx-b-ust"><span class="kx-b-say">' + (T.i + 1) + ' / ' + T.L.length + '</span>' +
      '<button type="button" class="kx-b-kapat" data-kx="kapat">Turu kapat</button></div>' +
      '<h3>' + kac(a.b) + '</h3><p>' + kac(a.m) + '</p>' +
      '<div class="kx-b-alt">' + (T.i ? '<button type="button" data-kx="geri">Geri</button>' : '<span></span>') +
      '<span class="kx-b-nokta">' + T.L.map(function (x, j) { return '<i' + (j === T.i ? ' class="on"' : '') + '></i>'; }).join('') + '</span>' +
      '<button type="button" class="kx-birincil" data-kx="ileri">' + (son ? 'Bitir' : 'İleri') + '</button></div>';
    turYerlestir(false);
    var b = $('[data-kx="ileri"]', T.balon); if (b) try { b.focus({ preventScroll: true }); } catch (e) { }
  }
  function turYerlestir(hemen) {
    var a = T.L[T.i], el = a.el();
    if (!gorunur(el)) { var x = T.L.slice(); x.splice(T.i, 1); T.L = x; if (!T.L.length) { turBitir(); return; } turGit(Math.min(T.i, T.L.length - 1)); return; }
    var r = el.getBoundingClientRect(), P = 8;
    var l = Math.max(4, r.left - P), t = Math.max(4, r.top - P), w = Math.min(innerWidth - 8, r.width + 2 * P), h = Math.min(innerHeight - 8, r.height + 2 * P);
    var s = T.isik.style;
    if (hemen) T.isik.classList.add('kx-anlik');
    s.left = l + 'px'; s.top = t + 'px'; s.width = w + 'px'; s.height = h + 'px';
    if (hemen) { void T.isik.offsetWidth; T.isik.classList.remove('kx-anlik'); }
    T.isik.classList.remove('kx-nabiz'); void T.isik.offsetWidth; T.isik.classList.add('kx-nabiz');
    /* balon: sağında yer varsa sağda, yoksa solunda, yoksa altında / üstünde */
    var B = T.balon, bw = B.offsetWidth || 320, bh = B.offsetHeight || 180, G = 18, bx, by;
    if (l + w + G + bw < innerWidth - 8) { bx = l + w + G; by = t + h / 2 - bh / 2; B.setAttribute('data-ok', 'sol'); }
    else if (l - G - bw > 8) { bx = l - G - bw; by = t + h / 2 - bh / 2; B.setAttribute('data-ok', 'sag'); }
    else if (t + h + G + bh < innerHeight - 8) { bx = l + w / 2 - bw / 2; by = t + h + G; B.setAttribute('data-ok', 'ust'); }
    else { bx = l + w / 2 - bw / 2; by = Math.max(8, t - G - bh); B.setAttribute('data-ok', 'alt'); }
    if (w > innerWidth * 0.6 && h > innerHeight * 0.6) { bx = innerWidth / 2 - bw / 2; by = innerHeight - bh - 24; B.setAttribute('data-ok', ''); }
    B.style.left = Math.round(Math.max(8, Math.min(innerWidth - bw - 8, bx))) + 'px';
    B.style.top = Math.round(Math.max(8, Math.min(innerHeight - bh - 8, by))) + 'px';
  }
  function turBitir() {
    if (!T) return;
    var t = T; T = null;
    document.removeEventListener('keydown', t.tus, true);
    window.removeEventListener('resize', t.yer);
    t.perde.classList.remove('kx-acik');
    setTimeout(function () { t.perde.remove(); }, 260);
    SAKLA.koy('ipucu', 1);
  }

  /* ==========================================================
     KISAYOLLAR
     ========================================================== */
  var KISAYOL = [
    ['← →', 'Sayfa çevir'], ['Home / End', 'Kapak / arka kapak'], ['+  −  0', 'Yakınlaştır · uzaklaştır · eski hâli'],
    ['I', 'İçindekiler'], ['/', 'Kitapta ara'], ['K', 'Kaynaklar listesi'], ['P', 'Kalemi aç / kapat'],
    ['1 – 5', 'Kalem rengi (kalem açıkken)'], ['E', 'Silgi'], ['Ctrl + Z', 'Geri al'], ['H', 'Karekod düğmelerini gizle / göster'],
    ['F', 'Tam ekran'], ['?', 'Bütün anlatım'], ['Esc', 'Açık pencereyi kapat']
  ];
  var kyKutu = null;
  function kisayolAc() {
    if (!kyKutu) {
      kyKutu = document.createElement('div'); kyKutu.className = 'kx-kisayol';
      kyKutu.innerHTML = '<div class="kx-ky-ic" role="dialog" aria-modal="true" aria-label="Klavye kısayolları"><div class="kx-ky-bas"><h3>Klavye kısayolları</h3>' +
        '<button type="button" class="kx-ky-kapat" data-kx="kapat">Kapat</button></div><dl>' +
        KISAYOL.map(function (k) { return '<dt><kbd>' + kac(k[0]) + '</kbd></dt><dd>' + kac(k[1]) + '</dd>'; }).join('') + '</dl></div>';
      document.body.appendChild(kyKutu);
      kyKutu.addEventListener('click', function (e) { if (e.target === kyKutu || e.target.closest('[data-kx="kapat"]')) kyKutu.hidden = true; });
      document.addEventListener('keydown', function (e) { if (!kyKutu.hidden && e.key === 'Escape') { e.stopPropagation(); kyKutu.hidden = true; } }, true);
    }
    kyKutu.hidden = false;
    var b = $('.kx-ky-kapat', kyKutu); try { b.focus({ preventScroll: true }); } catch (e) { }
  }

  /* ==========================================================
     TANI BİLGİSİ (v16, 10.12.2026) — akıllı tahtada konsol yok: öğretmen bu ekranın fotoğrafını gönderir.
     «Nasıl kullanılır?» menüsünün sonunda; kitap adına 5 kez hızlı dokunmak da açar.
     ========================================================== */
  var sonDokunus = '—';
  document.addEventListener('pointerdown', function (e) {
    sonDokunus = (e.pointerType || '?') + (e.width ? ' · ' + Math.round(e.width) + '×' + Math.round(e.height) + ' px' : '') + (e.pressure ? ' · baskı ' + e.pressure.toFixed(2) : '');
  }, true);
  function tarayici() {
    var u = navigator.userAgent || '', m;
    var ad = (m = /Edg\/(\d+)/.exec(u)) ? 'Edge ' + m[1] : (m = /OPR\/(\d+)/.exec(u)) ? 'Opera ' + m[1] : (m = /Firefox\/(\d+)/.exec(u)) ? 'Firefox ' + m[1] :
      (m = /Chrom(?:e|ium)\/(\d+)/.exec(u)) ? 'Chrome ' + m[1] : (m = /Version\/(\d+).*Safari/.exec(u)) ? 'Safari ' + m[1] : 'bilinmiyor';
    var is = /Android/.test(u) ? 'Android' : /Windows NT 10/.test(u) ? 'Windows 10/11' : /Windows NT 6\.1/.test(u) ? 'Windows 7' : /Windows/.test(u) ? 'Windows' :
      /Pardus|ETAP/i.test(u) ? 'Pardus' : /Linux/.test(u) ? 'Linux' : /Mac OS X/.test(u) ? 'macOS' : /CrOS/.test(u) ? 'ChromeOS' : '';
    return ad + (is ? ' · ' + is : '');
  }
  var taniKutu = null;
  function taniSatirlar() {
    var O = window.KITAP_ORTAM || {}, V = window.KITAP_VERI || {}, S = window.KitapScorm;
    var depo = O.depo === 'bellek' ? 'yalnız bu açılış (tarayıcı deposu kapalı)' : 'bu tarayıcıda kalıcı';
    return [
      ['Kitap', (V.ad || document.title) + (V.motor ? ' · motor ' + V.motor : '')],
      ['Tarayıcı', tarayici()],
      ['Açıldığı yer', O.kisitli ? 'kısıtlı çerçeve (DÖGEM gibi): yeni sekme açılmaz' : (window.top !== window ? 'çerçeve içinde' : 'doğrudan')],
      ['Kayıt', depo + (S && S['var'] ? ' · LMS bağlı' : ' · LMS yok')],
      ['Dosya okuma', window.KITAP_RANGE_YOK ? 'parça okunamıyor, dosya bütün iniyor' : 'parça parça'],
      ['Dokunma', (window.PointerEvent ? 'Pointer Events var' : 'Pointer Events YOK (kalem ve kaydırma çalışmaz)') + ' · en çok ' + (navigator.maxTouchPoints || 0) + ' parmak'],
      ['Son dokunuş', sonDokunus],
      ['Ekran', innerWidth + '×' + innerHeight + ' · piksel oranı ' + (window.devicePixelRatio || 1)],
      ['Saat', new Date().toLocaleString('tr-TR')]
    ];
  }
  function taniAc() {
    if (!taniKutu) {
      taniKutu = document.createElement('div'); taniKutu.className = 'kx-kisayol kx-tani';
      document.body.appendChild(taniKutu);
      taniKutu.addEventListener('click', function (e) { if (e.target === taniKutu || e.target.closest('[data-kx="kapat"]')) taniKutu.hidden = true; });
      document.addEventListener('keydown', function (e) { if (!taniKutu.hidden && e.key === 'Escape') { e.stopPropagation(); taniKutu.hidden = true; } }, true);
    }
    var O = window.KITAP_ORTAM || {}, H2 = (O.hatalar || []).slice(-8);
    taniKutu.innerHTML = '<div class="kx-ky-ic" role="dialog" aria-modal="true" aria-label="Tanı bilgisi"><div class="kx-ky-bas"><h3>Tanı bilgisi</h3>' +
      '<button type="button" class="kx-ky-kapat" data-kx="kapat">Kapat</button></div>' +
      '<p class="kx-tani-not">Kitapta bir sorun gördüyseniz bu ekranın fotoğrafını çekip gönderin.</p><dl>' +
      taniSatirlar().map(function (k) { return '<dt>' + kac(k[0]) + '</dt><dd>' + kac(k[1]) + '</dd>'; }).join('') +
      '<dt>Hatalar</dt><dd>' + (H2.length ? H2.map(kac).join('<br>') : 'yok') + '</dd></dl></div>';
    taniKutu.hidden = false;
    var b = $('.kx-ky-kapat', taniKutu); try { b.focus({ preventScroll: true }); } catch (e) { }
  }
  (function () {                                                   /* kitap adına 5 hızlı dokunuş */
    var say = 0, t0 = 0;
    document.addEventListener('click', function (e) {
      if (!e.target.closest || !e.target.closest('.marka')) return;
      var t = Date.now(); if (t - t0 > 2500) say = 0; t0 = t;
      if (++say >= 5) { say = 0; taniAc(); }
    }, true);
  })();
  window.KitapTani = { ac: taniAc, satirlar: taniSatirlar };

  /* ==========================================================
     PAK OKUYUCU — bir dosyanın içinden parça (Range; sunucu vermezse dosya bir kez bütün iner)
     ========================================================== */
  var pakSira = {}, pakTum = {};
  function pakParca(yol, a, n) {
    var is = (pakSira[yol] || Promise.resolve()).then(function () {
      if (pakTum[yol]) return pakTum[yol].slice(a, a + n);
      /* v16: DÖGEM Content-Range'i açmıyor; eski Chrome'da Range ön sorguya takılır → dosya bir kez bütün iner */
      function tum() {
        return fetch(yol).then(function (r) { if (!r.ok) throw new Error('pak ' + r.status); return r.arrayBuffer(); })
          .then(function (buf) { if (buf.byteLength < a + n) throw new Error('pak kısa'); pakTum[yol] = buf; return buf.slice(a, a + n); });
      }
      if (window.KITAP_RANGE_YOK) return tum();
      return fetch(yol, { headers: { Range: 'bytes=' + a + '-' + (a + n - 1) } }).then(function (r) {
        if (!r.ok) throw new Error('pak ' + r.status);
        var cr = r.headers.get('Content-Range') || '';
        return r.arrayBuffer().then(function (buf) {
          if (r.status === 206 && buf.byteLength >= n && (!cr || cr.indexOf('bytes ' + a + '-') === 0)) return buf.slice(0, n);
          if (r.status === 200 && buf.byteLength >= a + n) { pakTum[yol] = buf; window.KITAP_RANGE_YOK = 1; return buf.slice(a, a + n); }
          throw new Error('pak parçası eksik');
        });
      }, function (h) { window.KITAP_RANGE_YOK = 1; throw h; }).catch(function () { return tum(); });
    });
    pakSira[yol] = is.catch(function () { });
    return is;
  }

  /* ==========================================================
     3) BELGE OKUYUCU
     ========================================================== */
  var B = { k: null, gozcu: null, urller: [], en: 0, sayfa: [], z: 1 };
  var govde = $('#belgeGovde'), pBelge = $('#pBelge');
  function uzanti(y) { var m = /\.([a-z0-9]+)(?:$|\?)/i.exec(y || ''); return m ? m[1].toLowerCase() : ''; }
  function dosyaAdi(k) {
    var a = String(k.yol || '').split('/').pop() || 'belge';
    try { a = decodeURIComponent(a); } catch (e) { }
    return a;
  }
  var TUR_ADI = { pdf: 'PDF belgesi', doc: 'Word belgesi', docx: 'Word belgesi', odt: 'Metin belgesi', rtf: 'Metin belgesi', txt: 'Metin',
    ppt: 'PowerPoint sunusu', pptx: 'PowerPoint sunusu', pps: 'PowerPoint sunusu', ppsx: 'PowerPoint sunusu', odp: 'Sunu',
    xls: 'Excel tablosu', xlsx: 'Excel tablosu', ods: 'Tablo', csv: 'Tablo', zip: 'Sıkıştırılmış klasör (zip)', rar: 'Sıkıştırılmış klasör',
    png: 'Resim', jpg: 'Resim', jpeg: 'Resim', webp: 'Resim', gif: 'Resim', svg: 'Resim', mp3: 'Ses', mp4: 'Video' };
  function belgeIndir(k) {
    var ad = dosyaAdi(k);
    U.tost('İndiriliyor: ' + ad, 2200);
    fetch(k.yol).then(function (r) { if (!r.ok) throw new Error(r.status); return r.blob(); }).then(function (b) {
      var u = URL.createObjectURL(b), a = document.createElement('a');
      a.href = u; a.download = ad; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
    }).catch(function () { window.open(k.yol, '_blank', 'noopener'); });
  }
  function belgeTemizle() {
    if (B.gozcu) { B.gozcu.disconnect(); B.gozcu = null; }
    B.urller.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) { } });
    B.urller = []; B.sayfa = []; B.k = null;
    if (govde) govde.innerHTML = '';
    pakTum = {}; pakSira = {};
  }
  if (pBelge && window.MutationObserver) new MutationObserver(function () {
    if (!pBelge.classList.contains('acik') && B.k) belgeTemizle();
  }).observe(pBelge, { attributes: true, attributeFilter: ['class'] });

  function zoomGoster(v) { var z = $('#belgeZoom'); if (z) z.hidden = !v; }
  function enUygula() {
    var w = Math.round(B.en * B.z);
    govde.style.setProperty('--kx-en', w + 'px');
    sayacYaz();
  }
  function sigdir(tam) {
    var gw = govde.clientWidth - 32, gh = govde.clientHeight - 24, o = B.oran || 1.414;
    B.en = tam ? Math.max(200, Math.min(gw, gh / o)) : Math.max(200, Math.min(gw, 980));
    B.z = 1; enUygula();
  }
  function sayacYaz() {
    var s = $('#belgeSayac'); if (!s) return;
    if (B.sayfa.length < 2) { s.textContent = ''; return; }
    var gr = govde.getBoundingClientRect(), orta = gr.top + gr.height * 0.35, n = 1;
    for (var i = 0; i < B.sayfa.length; i++) { var r = B.sayfa[i].getBoundingClientRect(); if (r.top <= orta) n = i + 1; else break; }
    s.textContent = n + ' / ' + B.sayfa.length;
  }
  function sayfaYukle(d) {
    if (d.dataset.y) return; d.dataset.y = '1';
    var i = +d.dataset.i, sy = B.k.sy, g = sy.s[i], k = B.k;
    pakParca(sy.d, g[0], g[1]).then(function (buf) {
      if (B.k !== k) return;
      var u = URL.createObjectURL(new Blob([buf], { type: 'image/webp' })); B.urller.push(u);
      var im = new Image(); im.alt = (i + 1) + '. sayfa'; im.decoding = 'async';
      im.onload = function () { d.classList.add('kx-geldi'); };
      im.src = u; d.appendChild(im);
    }).catch(function () { d.dataset.y = ''; d.classList.add('kx-hata'); });
  }
  window.KitapBelge = {
    ac: function (k) {
      belgeTemizle(); B.k = k;
      var uz = uzanti(k.yol), tur = k.tur === 'etkinlik' ? (uz === 'pdf' ? 'belge' : 'resim') : k.tur;
      $('#belgeRozet').textContent = tur === 'resim' ? 'Resim' : tur === 'dosya' ? 'Dosya' : 'Belge';
      $('#belgeBaslik').textContent = k.ad + (k.s && !/\bs\.\s*\d/.test(k.ad) ? ' · s. ' + k.s : '');
      $('#belgeSayac').textContent = '';
      $('#belgeYeni').onclick = function () { var O = window.KITAP_ORTAM; if (O && O.ac ? !O.ac(k.yol) : !window.open(k.yol, '_blank')) U.tost('Bu sayfa yeni sekme açmaya izin vermiyor', 2600); };
      $('#belgeIndir').onclick = function () { belgeIndir(k); };
      govde.className = 'pgovde kx-bgovde kx-' + tur;
      govde.scrollTop = 0;
      if (tur === 'belge' && k.sy && k.sy.s && k.sy.s.length) {
        zoomGoster(true);
        var h = '';
        B.oran = k.sy.s[0][3] / k.sy.s[0][2];
        k.sy.s.forEach(function (g, i) { h += '<div class="kx-bs" data-i="' + i + '" style="aspect-ratio:' + g[2] + ' / ' + g[3] + '"><span class="kx-bs-no">' + (i + 1) + '</span></div>'; });
        govde.innerHTML = '<div class="kx-bsayfalar">' + h + '</div>';
        B.sayfa = $$('.kx-bs', govde);
        sigdir(false);
        if ('IntersectionObserver' in window) {
          B.gozcu = new IntersectionObserver(function (L) { L.forEach(function (x) { if (x.isIntersecting) sayfaYukle(x.target); }); }, { root: govde, rootMargin: '900px 0px' });
          B.sayfa.forEach(function (d) { B.gozcu.observe(d); });
        } else B.sayfa.forEach(sayfaYukle);
      } else if (tur === 'belge') {                                    /* eski paket: sayfa resmi yok → tarayıcının göstericisi */
        zoomGoster(false);
        govde.innerHTML = '<div class="kx-bnot">Belge görünmüyorsa üstteki <b>İndir</b> ya da <b>Yeni sekmede aç</b> düğmesini kullanın.</div>' +
          '<iframe class="kx-bcerceve" title="' + kac(k.ad) + '" src="' + kac(k.yol) + '"></iframe>';
      } else if (tur === 'resim') {
        zoomGoster(true);
        govde.innerHTML = '<div class="kx-bsayfalar"><div class="kx-bs kx-tek"><img alt="' + kac(k.ad) + '" src="' + kac(k.yol) + '"></div></div>';
        var im = $('img', govde); B.sayfa = [];
        im.onload = function () { B.oran = im.naturalHeight / Math.max(1, im.naturalWidth); im.parentNode.style.aspectRatio = im.naturalWidth + ' / ' + im.naturalHeight; im.parentNode.classList.add('kx-geldi'); sigdir(true); };
        sigdir(true);
      } else {                                                         /* Word, PowerPoint, zip …: önce tanıtılır */
        zoomGoster(false);
        govde.innerHTML = '<div class="kx-dkart">' + svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>') +
          '<b>' + kac(dosyaAdi(k)) + '</b><span>' + kac(TUR_ADI[uz] || 'Dosya') + '</span>' +
          '<p>Bu dosya kitabın içinde gösterilemiyor. İndirip bilgisayarınızdaki programla açabilirsiniz.</p>' +
          '<div><button type="button" class="kx-birincil" data-kx="indir">İndir</button><button type="button" data-kx="yeni">Yeni sekmede aç</button></div></div>';
        $('[data-kx="indir"]', govde).onclick = function () { belgeIndir(k); };
        $('[data-kx="yeni"]', govde).onclick = function () { var O = window.KITAP_ORTAM; if (O && O.ac ? !O.ac(k.yol) : !window.open(k.yol, '_blank')) U.tost('Bu sayfa yeni sekme açmaya izin vermiyor', 2600); };
      }
    }
  };
  if (govde) {
    govde.addEventListener('scroll', function () { requestAnimationFrame(sayacYaz); }, { passive: true });
    function zoomla(c, cx, cy) {
      if (!B.en) return;
      var eski = B.z, yeni = Math.max(0.4, Math.min(5, eski * c));
      if (Math.abs(yeni - eski) < 0.001) return;
      var gr = govde.getBoundingClientRect(), px = (cx == null ? gr.width / 2 : cx - gr.left), py = (cy == null ? gr.height / 2 : cy - gr.top);
      var sx = govde.scrollLeft + px, sy = govde.scrollTop + py;
      B.z = yeni; enUygula();
      govde.scrollLeft = sx * yeni / eski - px; govde.scrollTop = sy * yeni / eski - py;
    }
    $('#belgeYakin').addEventListener('click', function () { zoomla(1.25); });
    $('#belgeUzak').addEventListener('click', function () { zoomla(0.8); });
    $('#belgeSigdir').addEventListener('click', function () { sigdir(true); });
    govde.addEventListener('wheel', function (e) { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoomla(e.deltaY < 0 ? 1.12 : 0.89, e.clientX, e.clientY); }, { passive: false });
    /* iki parmak: büyüt / küçült */
    var dok = {}, ilkMesafe = 0, ilkZ = 1;
    function mesafe() { var p = Object.keys(dok).map(function (k) { return dok[k]; }); return p.length < 2 ? 0 : Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); }
    govde.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'touch') return; dok[e.pointerId] = { x: e.clientX, y: e.clientY }; if (Object.keys(dok).length === 2) { ilkMesafe = mesafe(); ilkZ = B.z; } });
    govde.addEventListener('pointermove', function (e) {
      if (!dok[e.pointerId]) return; dok[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (Object.keys(dok).length === 2 && ilkMesafe > 20) {
        var p = Object.keys(dok).map(function (k) { return dok[k]; });
        zoomla((ilkZ * mesafe() / ilkMesafe) / B.z, (p[0].x + p[1].x) / 2, (p[0].y + p[1].y) / 2);
      }
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) { govde.addEventListener(t, function (e) { delete dok[e.pointerId]; }); });
    window.addEventListener('resize', function () { if (B.k && B.en && pBelge.classList.contains('acik')) { var z = B.z; sigdir(!!$('.kx-tek', govde)); B.z = z; enUygula(); } });
  }

  /* ==========================================================
     4) SES ÇALAR
     ========================================================== */
  (function () {
    var c = $('#calar'), a = $('#calarSes');
    if (!c || !a || !$('#calarOynat')) return;
    var cubuk = $('#calarCubuk'), surukle = false, HIZ = [1, 0.75, 0.5, 1.25], hi = 0;
    function sure(s) { if (!isFinite(s) || s < 0) s = 0; s = Math.floor(s); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
    function guncelle() {
      var d = a.duration;
      $('#calarSure').textContent = isFinite(d) ? sure(d) : '0:00';
      if (!surukle) {
        $('#calarSimdi').textContent = sure(a.currentTime);
        cubuk.value = isFinite(d) && d > 0 ? Math.round(a.currentTime / d * 1000) : 0;
      }
      cubuk.style.setProperty('--kx-dolu', (cubuk.value / 10) + '%');
    }
    function durum() {
      var cal = !a.paused && !a.ended;
      c.classList.toggle('kx-caliyor', cal);
      $('#calarOynat').setAttribute('aria-label', cal ? 'Duraklat' : 'Oynat');
    }
    $('#calarOynat').addEventListener('click', function () {
      if (!a.currentSrc && !a.src) return;
      if (a.paused || a.ended) { var p = a.play(); if (p && p.catch) p.catch(function () { }); } else a.pause();
    });
    $('#calarGeri').addEventListener('click', function () { a.currentTime = Math.max(0, a.currentTime - 5); guncelle(); });
    $('#calarIleri').addEventListener('click', function () { if (isFinite(a.duration)) a.currentTime = Math.min(a.duration - 0.05, a.currentTime + 5); guncelle(); });
    $('#calarHiz').addEventListener('click', function () {
      hi = (hi + 1) % HIZ.length; a.playbackRate = HIZ[hi];
      this.textContent = String(HIZ[hi]).replace('.', ',') + '×'; this.setAttribute('aria-label', 'Hız: ' + String(HIZ[hi]).replace('.', ',') + ' kat');
      this.classList.toggle('kx-secili', HIZ[hi] !== 1);
    });
    $('#calarTekrar').addEventListener('click', function () {
      a.loop = !a.loop; this.setAttribute('aria-pressed', a.loop ? 'true' : 'false'); this.classList.toggle('kx-secili', a.loop);
      U.tost(a.loop ? 'Ses bitince yeniden çalacak' : 'Tekrar kapalı', 1600);
    });
    cubuk.addEventListener('input', function () {
      surukle = true;
      var d = a.duration; if (isFinite(d)) $('#calarSimdi').textContent = sure(cubuk.value / 1000 * d);
      cubuk.style.setProperty('--kx-dolu', (cubuk.value / 10) + '%');
    });
    cubuk.addEventListener('change', function () {
      var d = a.duration; if (isFinite(d)) a.currentTime = cubuk.value / 1000 * d;
      surukle = false; guncelle();
    });
    ['timeupdate', 'durationchange', 'loadedmetadata', 'seeked'].forEach(function (t) { a.addEventListener(t, guncelle); });
    ['play', 'pause', 'ended', 'emptied'].forEach(function (t) { a.addEventListener(t, durum); });
    a.addEventListener('waiting', function () { c.classList.add('kx-bekliyor'); });
    ['playing', 'canplay', 'pause', 'emptied', 'error'].forEach(function (t) { a.addEventListener(t, function () { c.classList.remove('kx-bekliyor'); }); });
    a.addEventListener('loadstart', function () { a.playbackRate = HIZ[hi]; guncelle(); });
    guncelle(); durum();
  })();

  /* ==========================================================
     5) KİTAPTA ARA
     ========================================================== */
  var HAREKE = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g;
  function norm(t) {
    t = String(t || ''); if (t.normalize) t = t.normalize('NFKC'); t = t.replace(HAREKE, '');
    t = t.replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
    t = t.toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c')
      .replace(/[âà]/g, 'a').replace(/[îì]/g, 'i').replace(/[ûù]/g, 'u').replace(/[êé]/g, 'e');
    /* v14.1: eski tahta tarayıcıları \p{L} (ES2018) okuyamaz, bütün dosya düşer; harf aralıkları elle */
    return t.replace(/[^0-9A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]+/g, ' ').trim();
  }
  var A = { yuk: null, dizin: null };
  function aramaYukle() {
    if (A.yuk) return A.yuk;
    A.yuk = new Promise(function (ok) {
      if (window.KITAP_ARAMA) { ok(window.KITAP_ARAMA); return; }
      var s = document.createElement('script');
      s.src = 'arama.js' + (K.metin && K.metin.v ? '?v=' + K.metin.v : '');
      s.onload = function () { ok(window.KITAP_ARAMA || null); };
      s.onerror = function () { ok(null); };
      document.head.appendChild(s);
    }).then(function (D) {
      var L = [];
      if (D && D.s) Object.keys(D.s).forEach(function (y) {
        D.s[y].forEach(function (l, j) { var n = norm(l[0]); L.push({ y: +y, j: j, t: l[0], n: n, n0: n.replace(/ /g, ''), r: l }); });
      });
      A.dizin = L; return L;
    });
    return A.yuk;
  }
  function vurgula(t, q) {
    /* özgün yazıda eşleşen yeri işaretle: harf harf normalize ederek */
    var n = '', yer = [];
    for (var i = 0; i < t.length; i++) { var p = norm(t[i]); if (!p) { if (n && n[n.length - 1] !== ' ') { n += ' '; yer.push(i); } continue; } for (var k = 0; k < p.length; k++) { n += p[k]; yer.push(i); } }
    var b = n.indexOf(q);
    if (b < 0) return kac(t);
    var s = yer[b], e = yer[Math.min(yer.length - 1, b + q.length - 1)] + 1;
    return kac(t.slice(0, s)) + '<mark>' + kac(t.slice(s, e)) + '</mark>' + kac(t.slice(e));
  }
  /* PDF'in yazı katmanında harekeler çoğu zaman bozuk sırada gelir: listede Arapça satır harekesiz gösterilir */
  function gosterim(t) { return /[\u0600-\u06FF]/.test(t) ? t.replace(HAREKE, '') : t; }
  function basiliAd(y) { var e = U.etiket(y); return /^\d+$/.test(e) ? 's. ' + e : (e || 's. ' + y); }
  var araZ = 0;
  function ara(sorgu) {
    var q = norm(sorgu), sonuc = $('#araSonuc'), ip = $('#araIpucu');
    if (q.length < 2) { sonuc.innerHTML = ''; ip.hidden = false; return; }
    ip.hidden = true;
    aramaYukle().then(function (L) {
      if (norm($('#araGirdi').value) !== q) return;
      var q0 = q.replace(/ /g, ''), sayfa = [], gor = {};
      for (var i = 0; i < L.length && sayfa.length < 300; i++) {
        var l = L[i], tam = l.n.indexOf(q) >= 0;
        if (!tam && !(q0.length >= 3 && l.n0.indexOf(q0) >= 0)) continue;
        var a = l.y + '|' + l.j; if (gor[a]) continue; gor[a] = 1;
        sayfa.push({ l: l, tam: tam });
      }
      var dosya = [];
      (K.kaynak || []).forEach(function (k, i) {
        if (k.tur === 'eba' && !/^kaynak\//.test(k.yol || '')) { if (norm(k.ad).indexOf(q) < 0) return; }
        else if ((norm(k.ad) + ' ' + norm(dosyaAdi(k))).indexOf(q) < 0) return;
        dosya.push(i);
      });
      var h = '';
      if (dosya.length) {
        h += '<h3>Dosyalar <small>' + dosya.length + '</small></h3>' + dosya.map(function (i) {
          var k = K.kaynak[i];
          return '<button type="button" class="kx-snc kx-snc-d" data-kaynak="' + i + '"><span class="kx-snc-s">' + kac(TUR_ADI[uzanti(k.yol)] && k.tur !== 'ses' && k.tur !== 'video' && k.tur !== 'etkinlik' ? TUR_ADI[uzanti(k.yol)] : (k.et || k.tur)) + '</span>' +
            '<span class="kx-snc-t">' + vurgula(k.ad, q) + '</span></button>';
        }).join('');
      }
      if (sayfa.length) {
        var syf = {}; sayfa.forEach(function (x) { syf[x.l.y] = 1; });
        h += '<h3>Sayfalar <small>' + Object.keys(syf).length + ' sayfada ' + sayfa.length + ' yer' + (sayfa.length >= 300 ? '+' : '') + '</small></h3>' + sayfa.map(function (x, j) {
          return '<button type="button" class="kx-snc" data-s="' + j + '"><span class="kx-snc-s">' + kac(basiliAd(x.l.y)) + '</span>' +
            '<span class="kx-snc-t" dir="auto">' + (x.tam ? vurgula(gosterim(x.l.t), q) : '<mark>' + kac(gosterim(x.l.t)) + '</mark>') + '</span></button>';
        }).join('');
      }
      if (!h) h = '<div class="kx-snc-yok">«' + kac(sorgu) + '» bulunamadı.' + (L.length ? '' : '<br><small>Bu kitapta sayfa yazıları için arama dizini yok; yalnız dosya adlarında arandı.</small>') + '</div>';
      sonuc.innerHTML = h;
      A.son = sayfa;
    });
  }
  function satirParlat(x) {
    U.git(x.l.y);
    var dene = 0;
    (function bak() {
      var yz = $('.yuz[data-sayfa="' + x.l.y + '"]');
      if (!yz || !gorunur(yz)) { if (++dene < 25) setTimeout(bak, 120); return; }
      $$('.kx-parlak').forEach(function (e) { e.remove(); });
      var r = x.l.r, d = document.createElement('div');
      d.className = 'kx-parlak';
      d.style.left = (r[1] - 0.6) + '%'; d.style.top = (r[2] - 0.5) + '%'; d.style.width = (r[3] + 1.2) + '%'; d.style.height = (r[4] + 1) + '%';
      yz.appendChild(d);
      setTimeout(function () { d.classList.add('kx-sonuk'); }, 6000);
      setTimeout(function () { d.remove(); }, 7400);
    })();
  }
  var tAra = $('#tAra');
  function araAc() {
    U.panelAc('#pAra'); if (tAra) tAra.classList.add('aktif');
    aramaYukle();
    var g = $('#araGirdi'); setTimeout(function () { try { g.focus(); g.select(); } catch (e) { } }, 60);
  }
  if (tAra) tAra.addEventListener('click', araAc);
  if ($('#araForm')) {
    $('#araForm').addEventListener('submit', function (e) { e.preventDefault(); clearTimeout(araZ); ara($('#araGirdi').value); try { $('#araGirdi').blur(); } catch (x) { } });
    $('#araGirdi').addEventListener('input', function () { clearTimeout(araZ); var v = this.value; araZ = setTimeout(function () { ara(v); }, 260); });
    $('#araSonuc').addEventListener('click', function (e) {
      var b = e.target.closest('.kx-snc'); if (!b) return;
      if (b.hasAttribute('data-kaynak')) { U.kapat(); U.ac(+b.getAttribute('data-kaynak')); return; }
      var x = A.son && A.son[+b.getAttribute('data-s')]; if (x) satirParlat(x);
    });
  }
  document.addEventListener('keydown', function (e) {
    var h = e.target || {};
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(h.tagName || '') || h.isContentEditable || T) return;
    if (e.key === '/' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && !panelAcikMi()) { e.preventDefault(); araAc(); }
  });
})();
