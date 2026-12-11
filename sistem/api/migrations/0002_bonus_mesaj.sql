-- Bonus görevleri ve iş içi mesajlaşma

CREATE TABLE bonus_gorev (
  id         TEXT PRIMARY KEY,
  ad         TEXT NOT NULL,                     -- "Hafta sonu 8 sefer"
  aciklama   TEXT,
  tur        TEXT NOT NULL CHECK (tur IN ('sefer','yagmur','ekspres')),
  hedef      INTEGER NOT NULL CHECK (hedef > 0), -- kaç teslim
  odul       INTEGER NOT NULL CHECK (odul > 0),  -- kuruş, kuryeye kesintisiz
  arac       TEXT,                               -- boşsa tüm araçlar
  baslangic  INTEGER NOT NULL,
  bitis      INTEGER NOT NULL,
  aktif      INTEGER NOT NULL DEFAULT 1,
  olusturan  TEXT, zaman INTEGER NOT NULL
);
CREATE INDEX bonus_aktif ON bonus_gorev(aktif, bitis);

CREATE TABLE bonus_kazanim (
  gorev_id  TEXT NOT NULL REFERENCES bonus_gorev(id),
  kurye_id  TEXT NOT NULL,
  odul      INTEGER NOT NULL,
  zaman     INTEGER NOT NULL,
  PRIMARY KEY (gorev_id, kurye_id)
);

-- İş içi yazışma: numaralar paylaşılmaz, her mesaj siparişe bağlı ve kalıcıdır
CREATE TABLE mesaj (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  siparis_id  TEXT NOT NULL REFERENCES siparis(id),
  gonderen_id TEXT NOT NULL,
  rol         TEXT NOT NULL CHECK (rol IN ('musteri','kurye','destek')),
  metin       TEXT NOT NULL,
  zaman       INTEGER NOT NULL
);
CREATE INDEX mesaj_siparis ON mesaj(siparis_id, id);
