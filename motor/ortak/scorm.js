/* SCORM 1.2 / 2004 köprüsü: kitap açılınca LMS'e bağlanır, "tamamlandı" bildirir, kapanınca oturumu kapatır.
   LMS dışında (doğrudan index.html) açılırsa hiçbir şey yapmaz.
   v12 (9.12.2026): window.KitapScorm — kaldığı sayfa LMS'in kendi kaydında (cmi.core.lesson_location),
   küçük tercihler suspend_data'da (JSON, 4096 harfe sığar). Öğrenci başka bilgisayardan girse de
   kitap kaldığı sayfadan açılır. Yazmalar biriktirilir, en çok 15 sn'de bir ve kapanırken gönderilir. */
(function () {
  function bul(w, ad) { var n = 0; while (w && n < 12) { try { if (w[ad]) return w[ad]; } catch (e) { } if (w.parent && w.parent !== w) w = w.parent; else break; n++; } return null; }
  function api(ad) { var a = bul(window, ad); if (!a && window.opener) a = bul(window.opener, ad); return a; }
  var A12 = api('API'), A04 = A12 ? null : api('API_1484_11'), bitti = false, bekleyen = false, zaman = 0;
  try {
    if (A12) { A12.LMSInitialize(''); A12.LMSSetValue('cmi.core.lesson_status', 'completed'); A12.LMSCommit(''); }
    else if (A04) { A04.Initialize(''); A04.SetValue('cmi.completion_status', 'completed'); A04.SetValue('cmi.success_status', 'passed'); A04.Commit(''); }
  } catch (e) { }
  function al(a12, a04) {
    try { if (A12) return String(A12.LMSGetValue(a12) || ''); if (A04) return String(A04.GetValue(a04) || ''); } catch (e) { }
    return '';
  }
  function yaz(a12, a04, v) {
    try { if (A12) A12.LMSSetValue(a12, v); else if (A04) A04.SetValue(a04, v); else return; } catch (e) { return; }
    bekleyen = true;
    if (!zaman) zaman = setTimeout(gonder, 15000);
  }
  function gonder() {
    zaman = 0; if (!bekleyen || bitti) return; bekleyen = false;
    try { if (A12) A12.LMSCommit(''); else if (A04) A04.Commit(''); } catch (e) { }
  }
  var veri = null;
  function veriOku() {
    if (veri) return veri;
    try { veri = JSON.parse(al('cmi.suspend_data', 'cmi.suspend_data') || '{}') || {}; } catch (e) { veri = {}; }
    return veri;
  }
  window.KitapScorm = {
    var: !!(A12 || A04),
    konum: function () { return al('cmi.core.lesson_location', 'cmi.location'); },
    konumYaz: function (v) { v = String(v); if (v !== this._son) { this._son = v; yaz('cmi.core.lesson_location', 'cmi.location', v); } },
    al: function (ad) { return veriOku()[ad]; },
    koy: function (ad, v) {
      var o = veriOku(); if (o[ad] === v) return; o[ad] = v;
      var s = JSON.stringify(o); if (s.length <= 4000) yaz('cmi.suspend_data', 'cmi.suspend_data', s);
    },
    gonder: gonder
  };
  function kapat() {
    if (bitti) return;
    if (bekleyen) { clearTimeout(zaman); zaman = 0; bekleyen = false; try { if (A12) A12.LMSCommit(''); else if (A04) A04.Commit(''); } catch (e) { } }
    bitti = true;
    try { if (A12) { A12.LMSCommit(''); A12.LMSFinish(''); } else if (A04) { A04.Commit(''); A04.Terminate(''); } } catch (e) { }
  }
  window.addEventListener('pagehide', kapat); window.addEventListener('beforeunload', kapat);
})();
