# KAPI'yi yayına alma

Sistem üç parçadan oluşuyor:

| Parça | Nerede | Ne yapar |
|---|---|---|
| **API** | `sistem/api` → Cloudflare Worker `kapi-api` | Giriş, sipariş, fiyat, ödeme, kara kutu, canlı takip, panel |
| **Uygulamalar** | `app/` → mevcut `kapi-kurye` sitesinde `/app/musteri.html`, `/app/kurye.html`, `/app/panel.html` | Müşteri, kurye, yönetim |
| **Mağaza uygulamaları** | `sistem/mobil/musteri`, `sistem/mobil/kurye` (Capacitor) | Aynı uygulamalar, App Store ve Google Play paketi |

Tanıtım sitesi ve prototip olduğu gibi yayında kalır.

Anahtarlar gelene kadar her şey **deneme kipinde** çalışır:
- iyzico'ya istek gitmez, ödeme başarılı sayılır.
- SMS gitmez, giriş kodu ekranda görünür.
- Harita için OpenStreetMap kullanılır.

Canlıya geçerken (`ORTAM=canli`) anahtarsız ödeme ve SMS reddedilir.

---

## Adım 1 · Cloudflare (API'nin yayına çıkması)

1. Cloudflare panelinde: **My Profile → API Tokens → Create Token**.
   - "Edit Cloudflare Workers" şablonunu seç.
   - İzinlere **D1: Edit** ve **Workers R2 Storage: Edit** ekle.
2. GitHub'da: **kapi-prototip → Settings → Secrets and variables → Actions**. İki gizli değer ekle:
   - `CLOUDFLARE_API_TOKEN`: oluşturduğun jeton
   - `CLOUDFLARE_ACCOUNT_ID`: Cloudflare ana sayfasının sağında yazar
3. **Actions → API yayın → Run workflow**.

Bu işlem veritabanını ve fotoğraf deposunu kendisi kurar, tabloları oluşturur ve API'yi yayınlar. Sonrasında `sistem/api` içindeki her değişiklik kendiliğinden yayına çıkar.

4. İlk yönetici hesabı:
   - `/app/panel.html` sayfasından kendi numaranla bir kez giriş yap.
   - Cloudflare → D1 → `kapi` → Console'da şunu çalıştır:
     ```sql
     UPDATE kullanici SET rol='admin' WHERE telefon='+905XXXXXXXXX';
     ```
   - Diğer operatörleri panelden atarsın.

## Adım 2 · Google Maps

1. Google Cloud'da proje aç ve faturalandırmayı etkinleştir.
2. **Maps JavaScript API**, **Places API (New)** ve **Routes API**'yi aç.
3. İki anahtar oluştur:
   - **Tarayıcı anahtarı:** HTTP referrer kısıtlı olsun (kendi alan adın). `app/config.js` dosyasındaki `haritaAnahtari` satırına yaz.
   - **Sunucu anahtarı:** Yalnız Routes API'ye izinli olsun. API'ye gizli değer olarak ekle:
     ```
     cd sistem/api && npx wrangler secret put GOOGLE_MAPS_ANAHTAR
     ```

Anahtar yokken sunucu mesafeyi kuş uçuşu × 1,3 ile tahmin eder.

## Adım 3 · iyzico

1. Üye işyeri başvurusunu yap ve **pazaryeri (alt üye işyeri)** özelliğini iste.
2. Önce sandbox anahtarlarıyla dene. iyzico'ya test kartlarıyla gerçek istek gider.
   ```
   npx wrangler secret put IYZICO_ANAHTAR
   npx wrangler secret put IYZICO_GIZLI
   ```
3. Canlıya geçerken `wrangler.jsonc` içindeki `IYZICO_ADRES` değerini `https://api.iyzipay.com` yap.

Akış şöyle:
- Siparişte kartta **bloke** konur.
- Teslimde gerçek tutar **tahsil** edilir.
- İptalde bloke bırakılır, yolda iptal edilirse yol ücreti alınır.
- Adres farkı **kayıtlı kartla** ayrıca tahsil edilir.

Vadeli ödeme yoktur. Aylık faturalı iş müşterisi de her gönderiyi o gün öder.

## Adım 4 · SMS (Netgsm)

```
npx wrangler secret put NETGSM_KULLANICI
npx wrangler secret put NETGSM_SIFRE
npx wrangler secret put NETGSM_BASLIK      # onaylı başlık, örn. KAPI
```

## Adım 5 · Alan adı

1. Alan adını Cloudflare'e ekle.
2. Workers'ta iki özel alan adı tanımla:
   - `kapi-kurye` → `alanadin.com`
   - `kapi-api` → `api.alanadin.com`
3. `app/config.js` içindeki `api` adresini `https://api.alanadin.com` yap.
4. GitHub → Settings → Variables bölümüne `WEB_KOK = https://alanadin.com` ekle.
5. API'ye izinli kaynağı ekle: `npx wrangler secret put IZINLI_KAYNAK` → `https://alanadin.com`

## Adım 6 · Anlık bildirim (isteğe bağlı)

1. Firebase'de proje aç ve Android ile iOS uygulamalarını ekle.
2. `google-services.json` dosyasını `sistem/mobil/<uygulama>/android/app/` klasörüne koy.
3. Hizmet hesabı JSON'unu API'ye gizli değer olarak ekle:
   ```
   npx wrangler secret put FCM_HESAP
   ```

## Adım 7 · Mağazalar

**Android**
- Her push'ta **Actions → Android derle** iki APK üretir. Telefona kurup deneyebilirsin.
- Mağaza için Android Studio'da `sistem/mobil/<uygulama>/android` klasörünü aç ve **Build → Generate Signed Bundle** ile imzalı paketi (AAB) üret.
- Paketi Play Console'a yükle.

**iOS**
- Mac ve Xcode gerekir. `sistem/mobil/<uygulama>/ios/App` klasörünü Xcode'da aç, Apple Developer hesabını seç, **Product → Archive** ile App Store Connect'e gönder.
- Mac yoksa Codemagic gibi bulut derleme servisleri bu klasörü derleyebilir.

Uygulama kimlikleri:
- Müşteri: `com.kapi.musteri` (adı: KAPI)
- Kurye: `com.kapi.kurye` (adı: KAPI Kurye)

## Adım 8 · WhatsApp kod hattı (isteğe bağlı)

1. Meta Business'ta WhatsApp Cloud API numarası aç.
2. Webhook adresi olarak `https://api.alanadin.com/wa` yaz.
3. Gizli değerleri ekle:
   ```
   npx wrangler secret put WA_JETON
   npx wrangler secret put WA_DOGRULAMA
   npx wrangler secret put WA_NUMARA_ID
   ```

---

## Yerelde çalıştırma ve test

```
cd sistem/api && npm ci && npm run db:yerel && npx wrangler dev --local --port 8787
# başka terminalde, depo kökünde:
python3 -m http.server 8799            # uygulamalar: http://localhost:8799/app/musteri.html
node sistem/api/test/uctan-uca.mjs     # 83 kontrol: sipariş akışının tamamı
python3 sistem/api/test/arayuz.py      # müşteri, kurye ve panel ekranları
```

## Bilinen eksikler

- **Kurye ödemeleri:** Şimdilik panelden toplu havale ile yapılıyor (Muhasebe → Kurye ödeme listesi). iyzico pazaryeri onaylanınca kuryelerin payı ödeme anında alt üye işyerine bölünecek. `iyzico.ts` dosyasında `altUyeKaydet` ve `kalemOnayla` hazır.
- **Arka planda konum:** Kurye uygulaması kapalıyken konum gönderilmiyor. Mağaza sürümünde arka plan konum izni ve eklentisi eklenecek.
- **KVKK:** Aydınlatma metni ve açık rıza ekranları en sona bırakıldı.
