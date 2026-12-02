# KAPI: evde yapılacaklar

Prototip yayında ve linkler herkese açılıyor. Aşağıdakiler senin hesaplarınla yapılması gereken adımlar.

## Hemen (10 dakika)

1. **Cloudflare yayını (AEVORA gibi):** GitHub'da bu deponun `Settings → Secrets and variables → Actions` sayfasına gir, AEVORA'da kullandığın iki anahtarı aynı adlarla ekle:
   - `CLOUDFLARE_ACCOUNT_ID`
   - `CLOUDFLARE_API_TOKEN` (Pages düzenleme yetkili token)
   Sonra `Actions → KAPI Cloudflare Pages → Run workflow`. Site `kapi-kurye.pages.dev` (ya da Cloudflare'in verdiği benzer adres) üzerinde açılır.
2. **Kendi alan adın (isteğe bağlı):** Cloudflare Pages → kapi-kurye → Custom domains → alan adını ekle (ör. kapi.app). Alan adı alınmadan önce marka tescilini kontrol et.

## Adresler

| Kim | Adres |
| --- | --- |
| Giriş (rol seçimi) | `/` |
| Müşteri | `/musteri.html` |
| Kurye | `/kurye.html` |
| Yönetim (ayrı giriş) | `/yonetim/` |

Yönetim demo hesapları: `yonetici@`, `operasyon@`, `destek@`, `muhasebe@kapi.app`, şifre `kapi2026`. Bu giriş prototiptir ve gerçek güvenlik sağlamaz: sayfa kodu herkese açıktır. Gerçek panel, sunucu tarafında şifreli hesaplar ve iki adımlı doğrulamayla kurulmalı.

## Gerçek uygulamaya geçiş (sırayla)

1. Belgeli bir kurye firmasıyla pilot ortaklığı (BTK/P1 masrafı olmadan başlamak için)
2. Backend: hesaplar, siparişler, eşleştirme, fiyat motoru, canlı konum (FastAPI + PostgreSQL/PostGIS + Redis)
3. Ödeme: iyzico veya PayTR pazaryeri hesabı (kurye payı otomatik bölünür)
4. Harita ve trafik: Google Routes veya Yandex API anahtarı; hava için meteoroloji servisi
5. Kurye uygulaması: Flutter (arka planda konum, fotoğraf, bildirim)
6. WhatsApp Business hattı (çözüm ortağı üzerinden) ve maskeli arama için sanal santral
7. Sigorta poliçesi görüşmesi
8. Avukat ve mali müşavir: BTK yetkisi, kurye sözleşmesi, fatura modeli, KVKK metinleri (pilottan önce, gerçek veri toplanmadan)
9. UKOME/Valilik kural tablosunun güncel tutulması (operasyon ekibinin görevi)

Kurgunun tamamı Claude'daki "Kurye Uygulaması — Ürün Kurgusu" dokümanında.
