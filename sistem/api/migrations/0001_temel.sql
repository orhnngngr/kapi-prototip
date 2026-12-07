-- KAPI veritabanı (Cloudflare D1 / SQLite)
-- Para her yerde kuruş (tam sayı). Zaman her yerde Unix milisaniye.

PRAGMA foreign_keys = ON;

-- Kişiler -------------------------------------------------------------------
CREATE TABLE kullanici (
  id            TEXT PRIMARY KEY,
  telefon       TEXT NOT NULL UNIQUE,           -- +905xxxxxxxxx
  ad            TEXT NOT NULL DEFAULT '',
  rol           TEXT NOT NULL DEFAULT 'musteri' CHECK (rol IN ('musteri','kurye','operator','admin')),
  durum         TEXT NOT NULL DEFAULT 'aktif'   CHECK (durum IN ('aktif','askida','kapali')),
  puan          REAL NOT NULL DEFAULT 5,
  puan_sayi     INTEGER NOT NULL DEFAULT 0,
  is_musterisi  INTEGER NOT NULL DEFAULT 0,
  fatura_tipi   TEXT NOT NULL DEFAULT 'gonderi' CHECK (fatura_tipi IN ('gonderi','ay')),
  unvan         TEXT, vkn TEXT,
  iyzico_kart_anahtari TEXT,                      -- iyzico cardUserKey (kayıtlı kart)
  tamamlanan    INTEGER NOT NULL DEFAULT 0,
  olusturma     INTEGER NOT NULL
);

CREATE TABLE otp (
  telefon   TEXT PRIMARY KEY,
  kod_ozet  TEXT NOT NULL,
  son       INTEGER NOT NULL,
  deneme    INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE oturum (
  ozet          TEXT PRIMARY KEY,               -- jetonun SHA-256 özeti; jetonun kendisi saklanmaz
  kullanici_id  TEXT NOT NULL REFERENCES kullanici(id),
  son           INTEGER NOT NULL,
  cihaz         TEXT
);

CREATE TABLE kurye (
  kullanici_id   TEXT PRIMARY KEY REFERENCES kullanici(id),
  arac           TEXT NOT NULL,
  plaka          TEXT,
  bolge          TEXT,
  basvuru        TEXT NOT NULL DEFAULT 'bekliyor' CHECK (basvuru IN ('bekliyor','onayli','red','askida')),
  iban           TEXT,
  iyzico_alt_uye TEXT,                          -- iyzico subMerchantKey
  cevrimici      INTEGER NOT NULL DEFAULT 0,
  lat REAL, lng REAL, konum_zaman INTEGER,
  nakit_borc     INTEGER NOT NULL DEFAULT 0,      -- kuruş, kuryenin KAPI'ye komisyon borcu (nakit işlerden)
  calisma_dk_bugun INTEGER NOT NULL DEFAULT 0,
  surekli_dk     INTEGER NOT NULL DEFAULT 0,
  onaylayan      TEXT, onay_zaman INTEGER
);

CREATE TABLE belge (
  id            TEXT PRIMARY KEY,
  kullanici_id  TEXT NOT NULL REFERENCES kullanici(id),
  tur           TEXT NOT NULL,                  -- ehliyet, ruhsat, src, sabika, iban, opr, mak, atp
  r2            TEXT NOT NULL,
  durum         TEXT NOT NULL DEFAULT 'bekliyor' CHECK (durum IN ('bekliyor','onayli','red')),
  karar_veren   TEXT, zaman INTEGER NOT NULL
);

CREATE TABLE adres (
  id TEXT PRIMARY KEY, kullanici_id TEXT NOT NULL REFERENCES kullanici(id),
  etiket TEXT, metin TEXT NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL, tarif TEXT
);

-- Siparişler ----------------------------------------------------------------
CREATE TABLE siparis (
  id              TEXT PRIMARY KEY,
  kod             TEXT NOT NULL UNIQUE,         -- KP-4821-7745: WhatsApp ve alıcı sayfası bu kodla sorgular
  tip             TEXT NOT NULL DEFAULT 'kurye' CHECK (tip IN ('kurye','ozel','makine')),
  musteri_id      TEXT NOT NULL REFERENCES kullanici(id),
  kurye_id        TEXT REFERENCES kullanici(id),
  durum           TEXT NOT NULL,                -- bkz. src/siparis/durum.ts
  arac            TEXT NOT NULL,
  paket_tur       TEXT NOT NULL,
  kg              REAL NOT NULL,
  ekspres         INTEGER NOT NULL DEFAULT 0,
  alis_metin TEXT NOT NULL, alis_lat REAL NOT NULL, alis_lng REAL NOT NULL, alis_tarif TEXT,
  teslim_metin TEXT NOT NULL, teslim_lat REAL NOT NULL, teslim_lng REAL NOT NULL, teslim_tarif TEXT,
  alici_ad TEXT, alici_tel TEXT,
  gecis           TEXT,                         -- t15 fsm yss avr vap (müşterinin seçimi)
  km              REAL NOT NULL,
  dk              INTEGER NOT NULL,
  mod             TEXT NOT NULL CHECK (mod IN ('sabit','teklif')),
  liste_fiyat     INTEGER NOT NULL,             -- sunucunun hesapladığı
  teklif          INTEGER,                      -- müşterinin teklifi
  fiyat           INTEGER,                      -- anlaşılan (eşleşince kilitlenir)
  ekler_json      TEXT NOT NULL DEFAULT '{}',
  ekler_tutar     INTEGER NOT NULL DEFAULT 0,
  ekstra          INTEGER NOT NULL DEFAULT 0,   -- adres farkı, sapma vb. (onaylı)
  gecis_ucret     INTEGER NOT NULL DEFAULT 0,
  yagis_fark      INTEGER NOT NULL DEFAULT 0,   -- kuryeye kesintisiz
  odeme_yontemi   TEXT NOT NULL CHECK (odeme_yontemi IN ('kart','cuzdan','nakit-ben','nakit-alici')),
  odeme_durum     TEXT NOT NULL DEFAULT 'yok',  -- yok, bloke, tahsil, iade, kismi-iade
  pin             TEXT,                         -- alıcının teslimde söylediği 4 hane; sadece sipariş sahibine gösterilir
  odeme_ref       TEXT,                         -- iyzico paymentId (bloke)
  kart_jetonu     TEXT,                         -- iyzico cardToken (ek tahsilat için)
  yol_durum       TEXT,                         -- alıcı cevabı: evde, kapici, emanet
  kosul_json      TEXT NOT NULL DEFAULT '{}',   -- fiyat anındaki hava/trafik/saat
  planli          INTEGER,                      -- planlı gönderi zamanı
  emanet_kod      TEXT,
  iptal_neden     TEXT,
  olusturma       INTEGER NOT NULL,
  guncelleme      INTEGER NOT NULL
);
CREATE INDEX siparis_durum ON siparis(durum, olusturma);
CREATE INDEX siparis_musteri ON siparis(musteri_id, olusturma);
CREATE INDEX siparis_kurye ON siparis(kurye_id, olusturma);

CREATE TABLE teklif (
  id          TEXT PRIMARY KEY,
  siparis_id  TEXT NOT NULL REFERENCES siparis(id),
  kurye_id    TEXT NOT NULL REFERENCES kullanici(id),
  tutar       INTEGER NOT NULL,
  dk          INTEGER,                          -- kuryenin alışa varış tahmini
  durum       TEXT NOT NULL DEFAULT 'acik' CHECK (durum IN ('acik','kabul','red','dustu')),
  zaman       INTEGER NOT NULL,
  UNIQUE (siparis_id, kurye_id)
);

-- Kara kutu: siliniemez, değiştirilemez olay zinciri. Her kayıt bir öncekinin özetini taşır.
CREATE TABLE olay (
  sira        INTEGER PRIMARY KEY AUTOINCREMENT,
  siparis_id  TEXT NOT NULL REFERENCES siparis(id),
  zaman       INTEGER NOT NULL,
  tur         TEXT NOT NULL,
  kim         TEXT,
  veri        TEXT NOT NULL DEFAULT '{}',
  onceki      TEXT NOT NULL,
  ozet        TEXT NOT NULL
);
CREATE INDEX olay_siparis ON olay(siparis_id, sira);
CREATE TRIGGER olay_degismez BEFORE UPDATE ON olay BEGIN SELECT RAISE(ABORT, 'kara kutu değiştirilemez'); END;
CREATE TRIGGER olay_silinmez BEFORE DELETE ON olay BEGIN SELECT RAISE(ABORT, 'kara kutu silinemez'); END;

CREATE TABLE foto (
  id TEXT PRIMARY KEY, siparis_id TEXT REFERENCES siparis(id), kullanici_id TEXT NOT NULL,
  tur TEXT NOT NULL,                            -- alis, teslim, hasar, gecis-fis, belge
  r2 TEXT NOT NULL, lat REAL, lng REAL, zaman INTEGER NOT NULL
);

CREATE TABLE adres_degisim (
  id TEXT PRIMARY KEY, siparis_id TEXT NOT NULL REFERENCES siparis(id),
  eski_metin TEXT NOT NULL, yeni_metin TEXT NOT NULL, yeni_lat REAL NOT NULL, yeni_lng REAL NOT NULL,
  yeni_gecis TEXT, yeni_gecis_ucret INTEGER NOT NULL DEFAULT 0, yeni_yagis INTEGER NOT NULL DEFAULT 0, yeni_km REAL,
  alindi INTEGER NOT NULL,
  eski_fiyat INTEGER NOT NULL, yeni_fiyat INTEGER NOT NULL,
  mesafe INTEGER NOT NULL, ucret INTEGER NOT NULL, iade INTEGER NOT NULL, toplam INTEGER NOT NULL,
  durum TEXT NOT NULL DEFAULT 'bekliyor' CHECK (durum IN ('bekliyor','onay','red','iptal')),
  zaman INTEGER NOT NULL, karar_zaman INTEGER
);

CREATE TABLE hasar (
  id TEXT PRIMARY KEY, siparis_id TEXT NOT NULL REFERENCES siparis(id), musteri_id TEXT NOT NULL,
  tur TEXT NOT NULL, aciklama TEXT, durum TEXT NOT NULL DEFAULT 'acik' CHECK (durum IN ('acik','karar')),
  karar TEXT CHECK (karar IN ('yol','gonderen','ortak')), karar_veren TEXT, karar_not TEXT,
  itiraz_son INTEGER, zaman INTEGER NOT NULL, karar_zaman INTEGER
);

CREATE TABLE puan (
  id TEXT PRIMARY KEY, siparis_id TEXT NOT NULL REFERENCES siparis(id),
  veren_id TEXT NOT NULL, alan_id TEXT NOT NULL, yildiz INTEGER NOT NULL CHECK (yildiz BETWEEN 1 AND 5),
  etiketler TEXT NOT NULL DEFAULT '[]', zaman INTEGER NOT NULL, UNIQUE (siparis_id, veren_id)
);

-- Para ----------------------------------------------------------------------
CREATE TABLE odeme (
  id TEXT PRIMARY KEY, siparis_id TEXT REFERENCES siparis(id), kullanici_id TEXT NOT NULL,
  saglayici TEXT NOT NULL DEFAULT 'iyzico', saglayici_id TEXT, saglayici_kalem TEXT,
  tur TEXT NOT NULL CHECK (tur IN ('bloke','tahsil','iade','ek','iptal')),
  tutar INTEGER NOT NULL, durum TEXT NOT NULL CHECK (durum IN ('baslatildi','basarili','hata')),
  ham TEXT, zaman INTEGER NOT NULL
);

-- Çift kayıtlı defter: her işlem kalemlerinin toplamı sıfırdır.
-- Hesaplar: musteri:<id>, kurye:<id>, kapi:komisyon, kapi:gecis-iade, kapi:banka, kapi:nakit, iyzico:alacak
CREATE TABLE defter (
  sira INTEGER PRIMARY KEY AUTOINCREMENT,
  islem TEXT NOT NULL, hesap TEXT NOT NULL, tutar INTEGER NOT NULL,
  siparis_id TEXT, aciklama TEXT NOT NULL, zaman INTEGER NOT NULL
);
CREATE INDEX defter_hesap ON defter(hesap, sira);
CREATE INDEX defter_islem ON defter(islem);
CREATE TRIGGER defter_degismez BEFORE UPDATE ON defter BEGIN SELECT RAISE(ABORT, 'defter değiştirilemez'); END;

CREATE TABLE gecis_kaydi (
  id TEXT PRIMARY KEY, kurye_id TEXT NOT NULL, siparis_id TEXT,
  gecis TEXT NOT NULL, tutar INTEGER NOT NULL, kaynak TEXT NOT NULL,   -- gps, fis
  durum TEXT NOT NULL DEFAULT 'bekliyor' CHECK (durum IN ('bekliyor','onay','red')),
  fis_r2 TEXT, zaman INTEGER NOT NULL
);

CREATE TABLE odeme_talebi (                     -- kurye hakediş aktarımı
  id TEXT PRIMARY KEY, kurye_id TEXT NOT NULL, tutar INTEGER NOT NULL,
  durum TEXT NOT NULL DEFAULT 'bekliyor' CHECK (durum IN ('bekliyor','gonderildi','hata')),
  zaman INTEGER NOT NULL
);

CREATE TABLE fatura (
  id TEXT PRIMARY KEY, musteri_id TEXT NOT NULL, donem TEXT, siparis_id TEXT,
  tutar INTEGER NOT NULL, durum TEXT NOT NULL DEFAULT 'kesildi', zaman INTEGER NOT NULL
);

-- Ek modüller ---------------------------------------------------------------
CREATE TABLE ozel_kurye (
  id TEXT PRIMARY KEY, siparis_id TEXT NOT NULL REFERENCES siparis(id),
  baslangic INTEGER NOT NULL, saat INTEGER NOT NULL, saatlik INTEGER NOT NULL, asan_km INTEGER NOT NULL,
  km_hakki INTEGER NOT NULL
);

CREATE TABLE makine (
  id TEXT PRIMARY KEY, siparis_id TEXT NOT NULL REFERENCES siparis(id),
  tur TEXT NOT NULL CHECK (tur IN ('forklift','kepce')), is_tanimi TEXT, tarih INTEGER NOT NULL, saat INTEGER NOT NULL,
  musteri_teklif INTEGER, operator_teklif INTEGER, anlasilan INTEGER,
  durum TEXT NOT NULL DEFAULT 'pazarlik' CHECK (durum IN ('pazarlik','anlasildi','tamam','itiraz','iptal')),
  itiraz_son INTEGER
);

CREATE TABLE emanet_nokta (
  kod TEXT PRIMARY KEY, ad TEXT NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL, aktif INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE plan (                             -- tekrarlayan iş gönderisi
  id TEXT PRIMARY KEY, musteri_id TEXT NOT NULL, sablon TEXT NOT NULL, gunler TEXT NOT NULL, saat TEXT NOT NULL,
  aktif INTEGER NOT NULL DEFAULT 1, zaman INTEGER NOT NULL
);

CREATE TABLE ayar (                             -- operasyonun girdiği yol durumu vb.
  anahtar TEXT PRIMARY KEY, deger TEXT NOT NULL, kim TEXT, zaman INTEGER NOT NULL
);

CREATE TABLE kural (                            -- panelden değişen kural tablosu (tek satır, sürümlü)
  surum INTEGER PRIMARY KEY, veri TEXT NOT NULL, degistiren TEXT, zaman INTEGER NOT NULL, not_ TEXT
);

CREATE TABLE bildirim_cihaz (
  kullanici_id TEXT NOT NULL, jeton TEXT NOT NULL, platform TEXT NOT NULL, zaman INTEGER NOT NULL,
  PRIMARY KEY (kullanici_id, jeton)
);

CREATE TABLE wa_sorgu (
  id INTEGER PRIMARY KEY AUTOINCREMENT, telefon TEXT, kod TEXT, cevap TEXT, zaman INTEGER NOT NULL
);

CREATE TABLE denetim (                          -- panelde kim ne yaptı
  sira INTEGER PRIMARY KEY AUTOINCREMENT, kim TEXT NOT NULL, ne TEXT NOT NULL, veri TEXT, zaman INTEGER NOT NULL
);
