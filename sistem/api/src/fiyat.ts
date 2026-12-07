/* Fiyat ve süre: müşteri uygulamasındaki hesabın sunucu kopyası. Sipariş açılırken fiyatı her zaman sunucu hesaplar;
   uygulamanın gösterdiği rakam sadece önizlemedir. */
import { Kurallar, engel, AracKod } from './kural';

export interface Arac { k: AracKod; n: string; w: number; base: number; km: number; max?: number; heavy?: boolean }
export const ARACLAR: Arac[] = [
  { k: 'yaya', n: 'Yaya kurye', w: 2, base: 70, km: 0, max: 2 }, { k: 'bisiklet', n: 'Bisiklet', w: 5, base: 80, km: 9, max: 10 }, { k: 'motor', n: 'Motor', w: 20, base: 95, km: 12 },
  { k: 'oto', n: 'Otomobil', w: 150, base: 150, km: 18 }, { k: 'minivan', n: 'Minivan', w: 300, base: 320, km: 25 }, { k: 'panel', n: 'Panelvan', w: 800, base: 700, km: 35 }, { k: 'panelxl', n: 'Panelvan XL', w: 1400, base: 900, km: 38 },
  { k: 'kamyonet', n: 'Kamyonet', w: 3000, base: 1300, km: 40 }, { k: 'frigo', n: 'Frigorifik', w: 2500, base: 1550, km: 44 }, { k: 'kamyon6', n: '6 teker', w: 10000, base: 2600, km: 60, heavy: true },
  { k: 'kamyon8', n: '8 teker', w: 15000, base: 3200, km: 70, heavy: true }, { k: 'kamyon10', n: '10 teker', w: 18000, base: 3800, km: 80, heavy: true },
  { k: 'kirkayak', n: 'Kırkayak', w: 22000, base: 4600, km: 95, heavy: true }, { k: 'tir', n: 'Tır', w: 25000, base: 5800, km: 115, heavy: true },
];
export const ARAC = Object.fromEntries(ARACLAR.map(a => [a.k, a])) as Record<AracKod, Arac>;

export const TURLER = [
  { n: 'Evrak', lo: 0, hi: 2, x: 0, mv: 0 }, { n: 'Çiçek', lo: 0, hi: 15, x: 15, mv: 0 }, { n: 'Pasta', lo: 0, hi: 20, x: 25, mv: 0 },
  { n: 'Elektronik', lo: 0, hi: 30, x: 20, mv: 0 }, { n: 'Koli', lo: 0, hi: 60, x: 0, mv: 0 }, { n: 'Toptan ürün', lo: 10, hi: 3000, x: 30, mv: 150 },
  { n: 'Beyaz eşya', lo: 30, hi: 300, x: 120, mv: 300 }, { n: 'Mobilya', lo: 15, hi: 1500, x: 150, mv: 300 },
  { n: 'Parça eşya taşıma', lo: 100, hi: 3000, x: 250, mv: 800 }, { n: 'Palet / yük', lo: 300, hi: 25000, x: 0, mv: 3000 },
];
export const SPD: Record<AracKod, number> = { yaya: 5, bisiklet: 14, motor: 28, oto: 24, minivan: 22, panel: 20, panelxl: 19, kamyonet: 20, frigo: 19, kamyon6: 17, kamyon8: 16, kamyon10: 16, kirkayak: 15, tir: 14 };
export const EKLER: Record<string, [string, number]> = { muhur: ['Mühürlü çanta', 30], kat: ['Kata çıkarma', 40], yard: ['Taşıma yardımı', 350], irs: ['İrsaliye geri dönüşü', 0], term: ['Termal çanta', 25] };
export type Gecis = 't15' | 'fsm' | 'yss' | 'avr' | 'vap';
export const GECIS: Record<Gecis, { ad: string; dk: number }> = {
  t15: { ad: '15 Temmuz Köprüsü', dk: 0 }, fsm: { ad: 'FSM Köprüsü', dk: 0 }, yss: { ad: 'Yavuz Sultan Selim Köprüsü', dk: 5 },
  avr: { ad: 'Avrasya Tüneli', dk: 0 }, vap: { ad: 'Arabalı vapur · Harem–Sirkeci', dk: 30 },
};
export const DURAK_UCRET = 30;

export interface Kosul { hava: 'acik' | 'yagmur' | 'kar'; trafik: 0 | 1 | 2 | 3; kaza: boolean; talep: 0 | 1 | 2; valilik: boolean; saat: number }

const isM = (a: Arac) => a.k === 'motor', soft = (a: Arac) => a.k === 'yaya' || a.k === 'bisiklet', car = (a: Arac) => !isM(a) && !soft(a);
export const sinif = (a: Arac) => a.k === 'motor' ? 'motor' : a.k === 'oto' ? 'oto' : a.k === 'minivan' ? 'mini' : a.heavy ? 'agir' : 'hafif';

/** Bu araç bu geçişi kullanabilir mi? Boş = kullanabilir. */
export function gecisEngel(K: Kurallar, a: Arac, g: Gecis): string {
  if (soft(a)) return 'yaya ve bisiklet Boğaz\'ı geçemez';
  const c = sinif(a);
  if ((g === 't15' || g === 'fsm') && c === 'agir') return 'ağır vasıta giremez · 3. köprü ya da vapur';
  if (g === 't15' && c === 'hafif') return 'sadece 1. sınıf araç · 2. köprüyü seç';
  if (g === 'avr' && !K.arac[a.k]?.avrasya) return 'bu araç tünele giremez';
  return '';
}

export function gecisUcreti(K: Kurallar, a: Arac, g: Gecis): number {
  const U = K.ucret, c = sinif(a);
  if (g === 't15' || g === 'fsm') return c === 'motor' ? U.fsm.motor : c === 'oto' || c === 'mini' ? U.fsm.oto : U.fsm.hafif;
  if (g === 'avr') return c === 'motor' ? U.avrasya.motor : c === 'oto' ? U.avrasya.oto : U.avrasya.minibus;
  if (g === 'yss') return c === 'motor' ? U.yss.motor : c === 'oto' || c === 'mini' ? U.yss.oto : c === 'hafif' ? U.yss.hafif : (['kirkayak', 'tir'].includes(a.k) ? U.yss.agir4 : U.yss.agir);
  return c === 'motor' ? U.vapur.motor : c === 'oto' || c === 'mini' ? U.vapur.oto : c === 'hafif' ? U.vapur.hafif : U.vapur.agir;
}

function katsayi(a: Arac, k: Kosul, gecer: boolean, havasiz = false) {
  let pm = car(a) ? [1, 1.08, 1.18, 1.3][k.trafik] : isM(a) ? [1, 1.02, 1.05, 1.08][k.trafik] : 1;
  let tm = car(a) ? [1, 1.3, 1.7, 2.2][k.trafik] : isM(a) ? [1, 1.05, 1.12, 1.2][k.trafik] : [1, 1.03, 1.06, 1.1][k.trafik];
  let xk = 0;
  if (!havasiz && k.hava === 'yagmur') { pm *= car(a) ? 1.05 : 1.12; tm *= car(a) ? 1.1 : 1.15 }
  if (!havasiz && k.hava === 'kar') { if (isM(a)) { pm *= 1.2; tm *= 1.35 } else if (!soft(a)) { pm *= 1.1; tm *= 1.3 } }
  if (k.kaza) { xk = car(a) ? 2 : isM(a) ? .5 : .3; tm *= car(a) ? 1.15 : 1.03 }
  if (gecer && a.heavy) tm *= 1.15;
  pm *= [1, 1.1, 1.2][k.talep];
  return { pm: Math.min(pm, 1.5), tm, xk };
}

export interface FiyatGirdi {
  arac: AracKod; km: number; gecisSayisi: number; gecis?: Gecis | null; tur: string; kg: number;
  ekspres?: boolean; havuz?: boolean; kapidaBekleme?: boolean; araDurak?: number; ekler?: string[]; kosul: Kosul;
}
export interface FiyatSonuc { arac: AracKod; fiyat: number; dk: number; engel: string; gecisUcret: number; yagisFark: number; ekler: number }

const r5 = (x: number) => Math.round(x / 5) * 5;
const agirlik = (kg: number) => kg <= 5 ? 0 : kg <= 20 ? 15 : kg <= 100 ? 40 : kg <= 1000 ? 90 : 200;

export function fiyatla(K: Kurallar, g: FiyatGirdi): FiyatSonuc {
  const a = ARAC[g.arac]; if (!a) throw new Error('arac');
  const tur = TURLER.find(t => t.n === g.tur) || TURLER[4];
  const gecer = g.gecisSayisi > 0;
  const hesap = (havasiz: boolean) => {
    const c = katsayi(a, g.kosul, gecer, havasiz);
    const yol = a.base + Math.max(0, g.km + c.xk - 3) * a.km;
    const gu = gecer && !soft(a) && g.gecis ? g.gecisSayisi * gecisUcreti(K, a, g.gecis) : 0;
    let p = r5((yol + tur.x + agirlik(g.kg)) * c.pm) + gu;
    if (g.ekspres) p *= 1.4; if (g.havuz) p *= 0.8; if (g.ekspres && g.kapidaBekleme) p += 60;
    p += (g.araDurak || 0) * DURAK_UCRET;
    return { p: r5(p), c, gu };
  };
  const h = hesap(false), hv = hesap(true);
  const ekler = (g.ekler || []).filter(k => EKLER[k] && (k !== 'yard' || a.w >= 300)).reduce((s, k) => s + (k === 'irs' ? r5(h.p * .5) : EKLER[k][1]), 0);
  const dk = Math.round(5 + (g.km + h.c.xk) / SPD[a.k] * 60 * h.c.tm + (gecer && !soft(a) && g.gecis ? GECIS[g.gecis].dk : 0));
  let e = engel(K, a.k, { kg: g.kg, bogaz: gecer, km: g.km, kar: g.kosul.hava === 'kar', saat: g.kosul.saat, valilik: g.kosul.valilik });
  if (!e && a.max && g.km > a.max) e = 'en fazla ' + a.max + ' km';
  if (!e && a.w < tur.mv) e = 'bu yük için küçük';
  if (!e && gecer && g.gecis) e = gecisEngel(K, a, g.gecis);
  return { arac: a.k, fiyat: h.p, dk, engel: e, gecisUcret: h.gu, yagisFark: Math.max(0, h.p - hv.p), ekler };
}

/** Teklif modunda kabul edilebilecek en düşük tutar. */
export const enAzTeklif = (liste: number, ekspres: boolean) => Math.ceil(liste * (ekspres ? 0.9 : 0.8) / 5) * 5;
/** Kurye net kazancı: komisyon hava farkı ve geçişten alınmaz. */
export const kuryeNet = (K: Kurallar, brut: number, yagis: number, gecis: number) => Math.round((brut - yagis - gecis) * (1 - K.komisyon / 100)) + yagis + gecis;
