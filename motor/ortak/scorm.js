/* SCORM 1.2 / 2004 köprüsü: kitap açılınca LMS'e bağlanır, "tamamlandı" bildirir, kapanınca oturumu kapatır.
   LMS dışında (doğrudan index.html) açılırsa hiçbir şey yapmaz. */
(function () {
  function bul(w, ad) { var n = 0; while (w && n < 12) { try { if (w[ad]) return w[ad]; } catch (e) { } if (w.parent && w.parent !== w) w = w.parent; else break; n++; } return null; }
  function api(ad) { var a = bul(window, ad); if (!a && window.opener) a = bul(window.opener, ad); return a; }
  var A12 = api('API'), A04 = A12 ? null : api('API_1484_11'), bitti = false;
  try {
    if (A12) { A12.LMSInitialize(''); A12.LMSSetValue('cmi.core.lesson_status', 'completed'); A12.LMSCommit(''); }
    else if (A04) { A04.Initialize(''); A04.SetValue('cmi.completion_status', 'completed'); A04.SetValue('cmi.success_status', 'passed'); A04.Commit(''); }
  } catch (e) { }
  function kapat() {
    if (bitti) return; bitti = true;
    try { if (A12) { A12.LMSCommit(''); A12.LMSFinish(''); } else if (A04) { A04.Commit(''); A04.Terminate(''); } } catch (e) { }
  }
  window.addEventListener('pagehide', kapat); window.addEventListener('beforeunload', kapat);
})();
