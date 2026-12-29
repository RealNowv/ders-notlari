# Ders Notlarım

Öğrenciler ve sınıflar için ortak ders notları, ders kitapları ve ders ses kayıtları paylaşım platformu (PWA).

## Özellikler
- **Ders Notları (PDF & Fotoğraf):** PDF veya çoklu fotoğraf notlarını ders bazlı paylaşma, etiketleme (`#vize`, `#final`, `#özet`), arama ve çevrimdışı okuma.
- **Ders Kitapları Rafı:** Supabase Storage (50 MB'a kadar) veya Google Drive bağlantısı (160 MB'a kadar) ile kitap ekleme, özel kapak fotoğrafı yükleme ve raf görünümü.
- **Ders Ses Kayıtları:** Cihazdan ses dosyası yükleme (`MP3`, `M4A`, `WAV`, `OGG`, `WebM`), tarayıcıdan mikrofonla canlı kayıt alma veya Google Drive linkiyle ekleme; PDF okurken altta çalan sabit mini oynatıcı (`0.75x–2x` hız, `±15 sn`, kaldığın yeri hatırlama).
- **Süper PDF Okuyucu:** Kalem/fosforlu çizim aracı (tablet avuç içi reddi + alan silgisi), sayfa yer imleri, sayfa bazlı soru-cevap çekmecesi ve kaldığın sayfadan devam etme.
- **Yapay Zeka Çalışma Asistanı (Gemini):** Özet çıkarma, 5'li test oluşturma, bilgi kartları, basit anlatım ve not içi soru-cevap.
- **Ortak Çalışma Odası & Pomodoro:** Sınıfla eşzamanlı Pomodoro seansları ve sınav geri sayım şeridi.
- **Üyelik Onay Sistemi:** Firebase Auth tabanlı giriş ve yönetici onaylı erişim kontrolü.

## Teknoloji Yığını
- **Backend:** Node.js 22 + Express (`server.js`)
- **Veritabanı & Dosya Depolama:** Supabase PostgreSQL & Supabase Storage (`supabase.js`)
- **Kimlik Doğrulama:** Firebase Auth
- **Frontend:** Vanilla JS (ES Modules), Nordik Cam CSS, PDF.js, Service Worker (PWA)

## Kurulum & Çalıştırma
```bash
npm install
export SUPABASE_URL="https://<proje-ref>.supabase.co"
export SUPABASE_SERVICE_ROLE_KEY="<service-role-veya-sb-secret-key>"
export SUPABASE_BUCKET="ders-notlari-files"
npm start
```
Uygulama varsayılan olarak `http://localhost:8080` adresinde çalışır.
