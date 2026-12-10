# Dijital Kitap Hazırlayıcı

Basılı ders kitabının PDF'inden DÖGEM'e yüklenecek SCORM 1.2 dijital kitap hazırlar. Türkçe (soldan sağa) ve Arapça (sağdan sola) kitaplar.

Kullanım: https://raufenc.github.io/dijital-kitap/ adresini bilgisayarda Chrome ya da Edge ile açın, kitabın PDF'ini bırakın, kontrol edin, hazır zip dosyasını indirin.

PDF internete yüklenmez; bütün iş tarayıcıda, kullanıcının bilgisayarında yapılır.

## Kendi dosyalarınızı bağlama (isteğe bağlı)
Öğretmen elindeki ses, video, belge ve etkinlik klasörünü verirse karekodlar dosya ve klasör adlarına bakılarak eşleştirilir; öğretmen bir listede bakıp onaylar. Eşleşen dosyalar kitabın içine konur, karekod internete değil o dosyaya gider. Etkinlikler (HTML klasörü ya da SCORM zip) kitabın içinde açılır.

Dosyalar da internete yüklenmez. Eşleşmeyen karekodlar için şifreyle açılan "Claude'a sor" yardımı vardır: yalnız karekod yazıları ile dosya ve klasör adları gönderilir, dosyaların içi gönderilmez.

## Kullanılan açık kaynak bileşenler
- MuPDF.js (AGPL-3.0) — `lib/mupdf/`
- zxing-wasm (MIT) — karekod okuma
- fflate (MIT) — zip
- qrcode-generator (MIT, Kazuhiko Arase) — yalnız deneme kitabını üretmek için (`test/araclar/qrcode.cjs`)

MuPDF AGPL lisanslı olduğu için bu sitenin bütün kaynak kodu bu depoda açıktır.

## Geliştirme: tek kaynak GitHub, teslimden önce denetim
- Bu depo tek kaynaktır; başka bilgisayardaki kopyaya bağlı değildir. `main` GitHub Pages'te yayında.
- Motoru ya da fabrikayı değiştirdikten sonra, göndermeden önce:
  ```
  node --expose-internals test/denetim.mjs
  ```
  Mini deneme kitabını (`test/mini/`) fabrikada kurar, zip'i açar; dosya sayısını (≤ 480), boyutu (≤ 300 MB),
  motor JS'sinin ES5 olduğunu (eski akıllı tahtalar) denetler; paketi DÖGEM'in çerçevesiyle aynı koşullarda
  (sandbox, CSP, Range) ve sıradan bir SCORM 1.2 LMS'te açıp gezinme, kalem, arama, ses, video, etkinlik,
  belge okuyucu, EBA ve tanı panelini dener. Biri düşerse çıkış kodu 1; rapor `test/cikti/rapor.json`.
- `test/araclar/sunucu.mjs`: elle bakmak için DÖGEM benzeri sunucu (`/dogem/KİMLİK/`, `/lms/KİMLİK/`).
- `test/araclar/mini-kitap.mjs`: mini kitabı yeniden üretir (ffmpeg gerekir); çıktısı depoda.
- `test/github-denetim.yml`: aynı denetimi GitHub'da her gönderimde çalıştıran iş akışı.
- Sürüm: JS değişince `js/fabrika.js` içindeki `SURUM` ve bütün `?v=` damgaları birlikte artar.

### DÖGEM'in çerçevesi (10.12.2026 ölçümü)
Paket `sandbox="allow-scripts allow-downloads"` çerçevede açılır: köken `null`, localStorage / IndexedDB /
service worker yok, yeni sekme açılmaz, dış adres yüklenmez, Range yanıtının Content-Range başlığı okunamaz.
Motor bunları tanır (`KITAP_ORTAM`): kayıt oturum belleğinde tutulur, EBA bağlantıları kitabın içinde adres
ve karekod yoluyla gösterilir, katman dosyaları başlık okumadan bölüm bölüm alınır. Paket başına en çok 300 MB;
fabrika büyük kitabı sayfa aralıklarına böler ("1. kısım / 3" …).
