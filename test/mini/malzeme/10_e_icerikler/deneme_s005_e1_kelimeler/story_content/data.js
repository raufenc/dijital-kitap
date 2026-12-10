(function(){
  var x = new XMLHttpRequest(); x.open("GET", "story_content/veri.json"); x.onload = function(){
    var v = JSON.parse(x.responseText); document.getElementById("baslik").textContent = v.baslik;
    document.getElementById("resim").src = "story_content/" + v.resim;
    var kayit = "yok"; try { localStorage.setItem("story_resume", "1"); kayit = localStorage.getItem("story_resume") === "1" ? "var" : "yok"; } catch (e) { kayit = "hata:" + e.name; }
    document.getElementById("durum").textContent = "hazır · kayıt " + kayit + " · LMS " + (window.ScormDriver && ScormDriver.bagli ? (ScormDriver.ic ? "var" : "kitabınki") : "yok");
    document.body.setAttribute("data-hazir", "1");
  }; x.onerror = function(){ document.getElementById("durum").textContent = "veri okunamadı"; }; x.send();
})();