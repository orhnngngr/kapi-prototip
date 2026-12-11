# KAPI: evde yapılacaklar

Prototip yayında ve linkler herkese açılıyor. Aşağıdakiler senin hesaplarınla yapılması gereken adımlar.

## Hemen (10 dakika)

1. **Cloudflare yayını:** Cloudflare → Workers & Pages → Create application → bu depo (`orhnngngr/kapi-prototip`). Ayarlar: project name `kapi-kurye`, build command boş, deploy command `npx wrangler deploy`, path `/`. Depodaki `wrangler.jsonc` dosyası siteyi statik olarak yayınlar; her GitHub güncellemesinde Cloudflare kendiliğinden yeniden yayınlar.
2. **Kendi alan adın (isteğe bağlı):** Cloudflare → Workers & Pages → kapi-kurye → Settings → Domains & Routes → alan adını ekle (ör. kapi.app). Alan adı alınmadan önce marka tescilini kontrol et.

## Adresler

| Kim | Adres |
| --- | --- |
| Giriş (rol seçimi) | `/` |
| Müşteri | `/musteri.html` |
| Kurye | `/kurye.html` |
| Yönetim (ayrı giriş) | `/panel/` (eski `/yonetim.html` linki buraya yönlenir) |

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

## Yazılımcı notu

Prototipteki her kural gerçek sistemde **sunucuda** da kontrol edilir. Tarayıcıdaki kontrol sadece kullanıcıya erken haber verir.

### Ana akış (müşteriden kuryenin hesabına)

1. Müşteri alış ve teslim adreslerini girer (çoklu durakta en fazla 20). Paket türü, ağırlık ve beyan değerini yazar, yasaklı ürün onayını verir.
2. Sunucu kural motorundan geçirir. Uymayan araç gri gelir, nedeni yazar. Fiyatı hesaplar: mesafe, tür, ağırlık, hava, trafik, yoğunluk (toplam artış en fazla %50) ve geçiş ücreti.
3. Müşteri hızı (Ekonomik, Standart, Express), ek hizmetleri ve sabit fiyatla teklif arasında seçim yapar.
4. Ödeme yöntemi seçilir: kart, KAPI cüzdanı ya da nakit (gönderen alışta ya da alıcı teslimde öder). Kart ve cüzdanda toplamın %20 fazlası **ön provizyon** olarak ayrılır; bloke olmazsa sipariş açılmaz. Nakit en fazla 1.000 TL; kurye nakdi alır, komisyon kuryenin cüzdanına borç yazılır ve kartlı hakedişinden düşülür. Borç 500 TL'yi aşan kuryeye nakit iş düşmez (Lalamove modeli).
5. Eşleşme yapılır: önce favori kurye (30 sn), sonra en uygun 3 kurye (15 sn).
6. Kurye alışa gider. Canlı takip açılır. Alıcıya WhatsApp'tan takip linki gider.
7. Alışta GPS kontrolü (alış noktasına yakınlık) ve alış fotoğrafı alınır. Kurye paketi reddedebilir.
8. Teslimde GPS kontrolü yapılır: işaretli noktaya 300 m'den uzaksa sapma akışı başlar. Teslim PIN ve fotoğrafla, emanet noktasında ise nokta kodu ve fotoğrafla kapanır.
9. Ödeme kesinleşir: gerçek tutar çekilir, kalan bloke serbest bırakılır. Kara kutu kaydı kilitlenir.
10. Ertesi iş günü kurye hakedişleri FAST ile toplu ödenir. Fatura belgesi (e-Arşiv ya da muafiyet) olmayan kuryenin ödemesi bekletilir.

### Veritabanı (temel tablolar)

| Tablo | Zorunlu alanlar |
|---|---|
| orders | order_id, customer_id, courier_id, vehicle_type, speed (pool/std/express), status, initial_price, final_price, blocked_amount, waiting_fee, extra_km_fee, toll_total, extras (json), otp_code, created_at |
| order_stops | stop_id, order_id, seq, kind (pickup/drop), planned_lat_lng, actual_lat_lng, gps_distance_m, photo_url, otp_ok, arrived_at, done_at |
| couriers | courier_id, vehicle_type, vehicle_plate, p1_license_url, tax_status (e-arsiv/muaf/eksik), tax_doc_url, iban, is_online, current_lat_lng, daily_work_minutes, continuous_minutes, rating |
| customers | customer_id, type (bireysel/isletme), rating_by_couriers, verified_phone, invoice_pref (ay_sonu/tek), card_token |
| favorites | customer_id, courier_id, created_at |
| drop_points | point_id, name, contract_no, lat_lng, open_hours, is_active |
| blackbox_events | event_id, order_id, ts, kind, payload (json), hash. Sadece ekleme yapılır, güncelleme ve silme yok |
| transactions | tx_id, order_id, pos_auth_code, blocked_amount, captured_amount, released_amount, platform_commission, courier_net, payout_status |
| rules | key, value (json), changed_by, changed_at. Kural motoru tablosu, her değişiklik kayıtlı |

### Servisler ve entegrasyonlar

- **Harita ve rota:** Google Routes API ya da Yandex. Trafik, rota, ETA ve geçiş tespiti (köprü ya da tünel geçilip geçilmediği) için.
- **Hava durumu:** Meteoroloji ya da ticari bir hava API'si.
- **Ödeme:** iyzico ya da PayTR pazaryeri. Ön provizyon, kısmi çekim, iade ve alt üye (kurye) hakediş özellikleri lazım.
- **Toplu ödeme:** banka FAST/EFT toplu talimat dosyası ya da ödeme kuruluşunun payout API'si.
- **e-Fatura / e-Arşiv:** GİB entegratörü (ay sonu toplu fatura, gönderi başı fatura, kurye adına e-Arşiv taslağı).
- **Maskeli arama:** sanal santral (numara gizleme).
- **WhatsApp:** WhatsApp Business API (gönderi kodu ile durum sorgulama, alıcıya takip linki).
- **SMS / OTP:** yüksek değerli ilk gönderide telefon doğrulaması.
- **Bildirim:** Firebase Cloud Messaging.
- **Uygulama:** Flutter (kurye ve müşteri). Çevrimdışı PIN doğrulama ve fotoğraf kuyruğu kurye uygulamasında yerel tutulur.

## Sürüm 1.2 · 5 Ara 2026
- Araç görselleri 3B render (three.js stüdyo kaynağı: render/studio.html, çıktılar img/arac/*.webp).
- Ağır vasıta sınıfları: kamyonet, 6 teker, 8 teker, 10 teker, kırkayak, tır (tek "kamyon" kaldırıldı; kural sürümü 2).
- İş makinesi (forklift, kepçe): liste fiyatı yok. Operatör teklif yazar, müşteri kabul eder ya da karşı teklif verir; anlaşılan tutar KAPI kaydına (MK-xxxx) kilitlenir, sahada değişmez. Ödeme vadesiz: kartta bloke, iş fotoğrafı onayı ya da 2 saat itirazsız geçince çekilir. KAPI payı %10 (Kurallar > makine.komisyon).
  Yazılımcı notu: teklif/karşı teklif/kabul olayları sunucuda tutulur; kabul anında tutar imzalanıp değiştirilemez hale gelir. Uygulama dışı anlaşma kayda geçmez.
- Kurye başvurusu: Kamyonet, Kamyon, Tır, Forklift, Kepçe; forklift/kepçe için operatör belgesi + makine ruhsatı ve sigortası.
- Belgeler: psikoteknik kartı kaldırıldı, SRC kaldı.

## Sürüm 2.0 · 6 Ara 2026 · Lalamove/Qmove tarzı yeniden yapım
- Müşteri (musteri-app.js) ve kurye (kurye-app.js) uygulamaları baştan yazıldı; ortak arayüz app.css, ortak harita harita.js.
- Müşteri: tam ekran harita ana sayfa, üstte hizmet seçimi (Kurye · Özel kurye · İş makinesi · Uçak kargo) ve adres kartı, alttan kayan araç şeridi (14 render), katman sayfalar (paket, hız, fiyat, yol durumu), sipariş detayları, haritada eşleşme ve canlı takip, alt menü (Ana sayfa · Siparişler · Cüzdan · Hesap).
- Kurye: harita + çevrimiçi anahtarı + SOS, sipariş havuzu (filtre, eve dönüş), iş detayı katmanı, haritalı aktif iş, cüzdan (haftalık grafik, nakit borcu, geçişler), siparişlerim, hesap (ayarlar, dil, karanlık mod).
- Tüm eski özellikler korundu: kural motoru, nakit kuralları, yasaklı ürün onayı, kara kutu, hasar dosyası, özel kurye, iş makinesi pazarlığı, WhatsApp, işletme modu, yüksek değer doğrulaması, yorgunluk sınırı, kaza algılama, şüpheli paket, adres sapması, emanet noktası.
- Yazılımcı notu: gerçek haritada Google/Mapbox/Yandex karo katmanı + sunucu rota servisi kullanılacak; prototipteki harita.js stilize çizimdir.

## 2.3
- Sigorta yok: teminat, ek sigorta, beyan değeri ve tazminat kalktı. Kara kutu kaydı kanıt olarak kalıyor.
- Hava durumu canlı: Open-Meteo, 5 dakikada bir. Rüzgâr 45 km/s üstünde motor uyarısı. Önizlemede (artifact) dış bağlantı kapalı, son bilinen değer gösterilir.

## 2.4
- Hasar bildirimi geri geldi: alış ve teslim fotoğrafıyla doğrulama, 72 saatte karar, para ödenmez. Panelde karar: yolda oluştu (kurye puanına, 24 sa itiraz) / gönderen kaynaklı / ortak.
- 2.3 sürüm etiketi güncelleme kontrolünü bozmuştu, düzeltildi.

## 2.5
- Qmove araç yelpazesi tamamlandı, KAPI yorumuyla: Panelvan XL (uzun, yüksek tavan) ve Frigorifik kamyonet (soğuk zincir, kuryeden ATP belgesi istenir). 3B renderlar stüdyoda üretildi.

## 2.6
- Araç görselleri yenilendi: 16 araç yapay zekâyla (Figma, gpt-image) stüdyo kalitesinde üretildi, KAPI logosu perspektifle kasaya yerleştirildi (render/ai_logo.py). Kaynak dosya: Figma "KAPI araç görselleri".

## 2.7
- Araç seçimi yatay şeritten dikey listeye geçti: grup başlıkları (Küçük paket, Otomobil ve van, Kamyonet, Ağır vasıta), büyük görsel, süre, kapasite ve fiyat tek satırda. Özel kurye de aynı listede.

## 2.8
- Telefon dışındaki "Prototip kontrolü · yol durumu" kutusu tamamen kaldırıldı. Hava canlı, diğer koşullar sabit örnek değer.

## 2.9
- Telefonda ve ana ekrana eklenmiş uygulamada sadece uygulama tam ekran görünür; tanıtım bölümleri yalnız geniş ekranda (web) gösterilir. Müşteri ve kurye sayfaları.

## 2.10
- Boğaz geçişini her durumda müşteri seçer: karda ya da kapanmada sistem kendisi Avrasya/başka geçişe çevirmez, müşteriye seçenek gider. Kurye geçişi değiştirmez.

## 2.11 · Adres değişikliği tek kural
- Fark = yeni rota fiyatı − eski rota fiyatı (aynı tarife, trafik, geçiş). KURAL.adresFark tek kaynak.
- Alımdan önce: fiyat baştan hesaplanır, ucuzlarsa iade. Alımdan sonra: pahalanırsa fark + 25 TL değişiklik ücreti; ucuzlarsa fiyat düşmez, sadece ücret.
- Yeni rota Boğaz geçiyorsa geçişi müşteri aynı ekranda seçer.
- Önce kurye onayı, sonra tahsil; reddederse para çekilmez. Siparişte bir kez.
- Kurye: komisyon sadece mesafe farkından, değişiklik ücreti kesintisiz; bitti ekranında ayrı satırlar, kara kutuda eski/yeni adres ve tutar.
- Düzeltilen hatalar: sabit 45/60 TL ücret (adresten bağımsızdı), müşteri ve kurye tarafında farklı tutarlar, sapma ücretinde çifte komisyon, uygulamada ödenen farkın nakit tahsilata eklenmesi.
- Panel Kurallar: değişiklik ücreti ayarlanabilir.

## 2.12
- "Sigorta" kelimesi tüm metinlerden çıkarıldı (müşteri, kurye, alıcı, panel, yatırım). Yerine yapılan iş yazıyor: fotoğrafla doğrulama, değerli eşya gönderilmez. Kurye belgesi "Makine ruhsatı" oldu.

## 3.0 · Gerçek sistem
- sistem/api: Cloudflare Workers API (D1, R2, Durable Objects), iyzico, Google Routes, Netgsm, FCM, WhatsApp. 83 kontrollü uçtan uca test.
- app/: gerçek müşteri, kurye ve panel uygulamaları (Google Maps / OpenStreetMap). Arayüz testi 21 kontrol.
- sistem/mobil: Capacitor ile App Store ve Google Play projeleri.
- GitHub Actions: API otomatik yayın, Android APK.
- Yayın adımları: sistem/YAYIN.md

## 3.1 · Kurye geri bildirimi (Aybars) — 4 madde
- Kurye alt menüsü: İşler, Siparişlerim, Bonus, Kazanç, Hesap.
- Siparişlerim: Hepsi / Yolda / Bitti / İptal edildi; net kazanç, gönderen (Ad S.), geçiş iadesi, Puanla. Son 180 gün.
- Bonus: "X sefer tamamla" görevleri, ilerleme çubuğu; ödül komisyonsuz, kapi:bonus hesabından otomatik. Panelden açılır/kapanır.
- Havuz kartı: Şimdi/Planlı + mesafe, ÖDENDİ, yük etiketi, ara durak, üstte bonus bandı.
- İş içi mesajlaşma: numara ve e-posta otomatik gizlenir, teslimden 24 saat sonra kapanır.
- Testler: uçtan uca 95, arayüz 28 kontrol, 0 hata.
