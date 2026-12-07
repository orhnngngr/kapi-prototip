/* KAPI kural motoru (sunucu). Uygulamadaki kurallar.js ile aynı varsayılanları taşır;
   test/kural-esit.mjs ikisinin ayrışmadığını kontrol eder. Panelde değişen kurallar `kural` tablosunda durur. */

export type AracKod = 'yaya'|'bisiklet'|'motor'|'oto'|'minivan'|'panel'|'panelxl'|'frigo'|'kamyonet'|'kamyon6'|'kamyon8'|'kamyon10'|'kirkayak'|'tir';
export interface AracKural { ad: string; maxKg: number; maxKm: number; bogaz: boolean; kar: boolean; karMaxKm?: number; valilik: boolean; agir?: boolean; avrasya: boolean; soguk?: boolean }
export interface Kurallar {
  surum: number;
  arac: Record<AracKod, AracKural>;
  adres: { degisimUcreti: number; birKez: boolean };
  makine: { komisyon: number; itirazSaat: number; turler: Record<string, string> };
  agirYasak: [number, number][];
  ucret: { fsm: Record<string, number>; avrasya: Record<string, number>; yss: Record<string, number>; vapur: Record<string, number> };
  yorgunluk: { molaSaat: number; molaDk: number; gunlukSaat: number; dinlenmeSaat: number };
  yasakli: string[];
  musteri: { onOdemeAlti: number; yuksekDeger: number; provizyon: number };
  nakit: { max: number; kuryeBorc: number; minIs: number };
  komisyon: number;           // yüzde, kurye işlerinde
  emanet: { kod: string; ad: string; m: number }[];
}

export const VARSAYILAN: Kurallar = {
  surum: 3,
  arac: {
    yaya:    { ad: 'Yaya kurye', maxKg: 2, maxKm: 2, bogaz: false, kar: false, valilik: true, avrasya: false },
    bisiklet:{ ad: 'Bisiklet', maxKg: 5, maxKm: 10, bogaz: false, kar: false, valilik: true, avrasya: false },
    motor:   { ad: 'Motor', maxKg: 20, maxKm: 0, bogaz: true, kar: true, karMaxKm: 8, valilik: true, avrasya: true },
    oto:     { ad: 'Otomobil', maxKg: 150, maxKm: 0, bogaz: true, kar: true, valilik: false, avrasya: true },
    minivan: { ad: 'Minivan', maxKg: 300, maxKm: 0, bogaz: true, kar: true, valilik: false, avrasya: true },
    panel:   { ad: 'Panelvan', maxKg: 800, maxKm: 0, bogaz: true, kar: true, valilik: false, avrasya: false },
    panelxl: { ad: 'Panelvan XL (uzun, yüksek tavan)', maxKg: 1400, maxKm: 0, bogaz: true, kar: true, valilik: false, avrasya: false },
    frigo:   { ad: 'Frigorifik kamyonet', maxKg: 2500, maxKm: 0, bogaz: true, kar: true, valilik: false, avrasya: false, soguk: true },
    kamyonet:{ ad: 'Kamyonet (3,5 t)', maxKg: 3000, maxKm: 0, bogaz: true, kar: true, valilik: false, avrasya: false },
    kamyon6: { ad: '6 teker kamyon', maxKg: 10000, maxKm: 0, bogaz: true, kar: true, valilik: true, agir: true, avrasya: false },
    kamyon8: { ad: '8 teker kamyon', maxKg: 15000, maxKm: 0, bogaz: true, kar: true, valilik: true, agir: true, avrasya: false },
    kamyon10:{ ad: '10 teker kamyon', maxKg: 18000, maxKm: 0, bogaz: true, kar: true, valilik: true, agir: true, avrasya: false },
    kirkayak:{ ad: 'Kırkayak', maxKg: 22000, maxKm: 0, bogaz: true, kar: true, valilik: true, agir: true, avrasya: false },
    tir:     { ad: 'Tır', maxKg: 25000, maxKm: 0, bogaz: true, kar: true, valilik: true, agir: true, avrasya: false },
  },
  adres: { degisimUcreti: 25, birKez: true },
  makine: { komisyon: 10, itirazSaat: 2, turler: { forklift: 'Forklift', kepce: 'Kepçe' } },
  agirYasak: [[6, 10], [16, 22]],
  ucret: { fsm: { motor: 25, oto: 59, hafif: 75 }, avrasya: { motor: 257, oto: 330, minibus: 495 }, yss: { motor: 65, oto: 95, hafif: 125, agir: 235, agir4: 595 }, vapur: { motor: 95, oto: 200, hafif: 300, agir: 650 } },
  yorgunluk: { molaSaat: 4, molaDk: 15, gunlukSaat: 10, dinlenmeSaat: 8 },
  yasakli: ['Silah, mermi, bıçak', 'İlaç ve reçeteli ürün', 'Nakit para, altın, döviz', 'Yanıcı, patlayıcı, gaz tüpü', 'Uyuşturucu ve yasa dışı her şey', 'Canlı hayvan', 'Alkol ve tütün (yaş doğrulaması olmadan)'],
  musteri: { onOdemeAlti: 3.5, yuksekDeger: 5000, provizyon: 20 },
  nakit: { max: 1000, kuryeBorc: 500, minIs: 50 },
  komisyon: 15,
  emanet: [{ kod: 'E-014', ad: 'Yıldız Bakkal', m: 120 }, { kod: 'E-022', ad: 'Moda Kırtasiye', m: 260 }],
};

export function birlestir<T>(a: T, b: any): T {
  const o: any = JSON.parse(JSON.stringify(a));
  for (const k in b) {
    if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && o[k]) o[k] = birlestir(o[k], b[k]);
    else o[k] = b[k];
  }
  return o;
}

export const agirSaatMi = (K: Kurallar, h: number) => K.agirYasak.some(([a, b]) => h >= a && h < b);

export interface IsBilgi { kg?: number; bogaz?: boolean; km: number; kar?: boolean; saat?: number; valilik?: boolean }

/** Tek kapı: bir araç bu işe çıkabilir mi? Boş metin = çıkabilir. */
export function engel(K: Kurallar, arac: string, is: IsBilgi): string {
  const r = (K.arac as any)[arac] as AracKural | undefined;
  if (!r) return 'bilinmeyen araç';
  if (is.kg != null && is.kg > r.maxKg) return 'max ' + r.maxKg.toLocaleString('tr-TR') + ' kg';
  if (is.bogaz && !r.bogaz) return 'Boğaz geçişi: köprü ve tünele ' + (arac === 'yaya' ? 'yaya' : arac === 'bisiklet' ? 'bisiklet' : r.ad.toLowerCase()) + ' giremez';
  if (r.maxKm && is.km > r.maxKm) return 'en fazla ' + r.maxKm + ' km';
  if (is.kar && !r.kar) return 'karda kapalı';
  if (is.kar && r.karMaxKm && is.km > r.karMaxKm) return 'karda ' + r.ad.toLowerCase() + ' en fazla ' + r.karMaxKm + ' km';
  if (r.agir && is.saat != null && agirSaatMi(K, is.saat)) return 'ağır vasıta yasak saati (' + K.agirYasak.map(([a, b]) => String(a).padStart(2, '0') + '-' + b).join(', ') + ') · planlı gönder';
  if (is.valilik && r.valilik) return r.agir ? 'Valilik ağır taşıt yasağı' : 'Valilik kurye yasağı';
  return '';
}

/** Teslim adresi farkı (TL). Ayrıntı: kurallar.js'deki açıklama. */
export function adresFark(K: Kurallar, eski: number, yeni: number, alindi: boolean) {
  const r5 = (x: number) => Math.round(x / 5) * 5, d = r5(yeni - eski), u = alindi ? K.adres.degisimUcreti : 0;
  if (!alindi) return { mesafe: Math.max(0, d), ucret: 0, iade: Math.max(0, -d), toplam: d };
  return { mesafe: Math.max(0, d), ucret: u, iade: 0, toplam: Math.max(0, d) + u };
}
