# Dijital Kitap Hazırlayıcı

Basılı ders kitabının PDF'inden DÖGEM'e yüklenecek SCORM 1.2 dijital kitap hazırlar. Türkçe (soldan sağa) ve Arapça (sağdan sola) kitaplar.

Kullanım: https://raufenc.github.io/dijital-kitap/ adresini bilgisayarda Chrome ya da Edge ile açın, kitabın PDF'ini bırakın, kontrol edin, hazır zip dosyasını indirin.

PDF internete yüklenmez; bütün iş tarayıcıda, kullanıcının bilgisayarında yapılır.

## Kullanılan açık kaynak bileşenler
- MuPDF.js (AGPL-3.0) — `lib/mupdf/`
- zxing-wasm (MIT) — karekod okuma
- fflate (MIT) — zip

MuPDF AGPL lisanslı olduğu için bu sitenin bütün kaynak kodu bu depoda açıktır.
