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

MuPDF AGPL lisanslı olduğu için bu sitenin bütün kaynak kodu bu depoda açıktır.
