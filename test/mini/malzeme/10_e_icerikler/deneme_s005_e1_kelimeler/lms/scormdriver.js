var ScormDriver = (function(){ function tara(w){ var n = 0; while ((w.API == null) && w.parent != null && w.parent != w && n < 500) { n++; w = w.parent; } return w.API; }
  var api = null; if (window.parent != null && window.parent != window) api = tara(window.parent);
  if (!api) api = window.API; if (api) api.LMSInitialize(""); return { bagli: !!api, ic: api === window.API }; })();