/* Fiyat teklifi: rota (Google), koşul (hava + operasyon), kural motoru ve fiyat tablosunu birleştirir.
   Müşteri ekranı, sipariş açma ve adres değişikliği hep buradan geçer. */
import { Env, hata } from './ortak';
import { kurallar, rota, havaDurumu, GECIS_SIRA, Nokta, Rota } from './servis';
import { fiyatla, ARACLAR, ARAC, GECIS, gecisEngel, gecisUcreti, Kosul, Gecis, enAzTeklif } from './fiyat';
import type { AracKod } from './kural';

export interface TeklifGirdi {
  alis: Nokta; teslim: Nokta; araDuraklar?: Nokta[];
  kg: number; tur: string; ekspres?: boolean; havuz?: boolean; kapidaBekleme?: boolean; ekler?: string[];
  gecis?: Gecis | null;          // müşterinin seçimi; yoksa sistem önerir
  arac?: AracKod;                // tek araç isteniyorsa
  saat?: number;                 // planlı gönderi saati
}

export async function kosulOku(env: Env, saat?: number): Promise<Kosul & { derece: number; ruzgar: number }> {
  const h = await havaDurumu();
  const r = await env.DB.prepare("SELECT anahtar,deger FROM ayar WHERE anahtar IN ('kaza','valilik','talep','trafik')").all<{ anahtar: string; deger: string }>();
  const a = Object.fromEntries(r.results.map(x => [x.anahtar, x.deger]));
  const s = saat ?? Number(new Intl.DateTimeFormat('tr-TR', { hour: 'numeric', hour12: false, timeZone: 'Europe/Istanbul' }).format(new Date()));
  return { hava: h.tur, derece: h.derece, ruzgar: h.ruzgar, trafik: Math.min(3, Number(a.trafik ?? 1)) as Kosul['trafik'], kaza: a.kaza === '1', talep: Math.min(2, Number(a.talep ?? 0)) as Kosul['talep'], valilik: a.valilik === '1', saat: s };
}

export async function teklifHesapla(env: Env, g: TeklifGirdi) {
  if (!(g.kg > 0)) throw hata(400, 'Ağırlık gir.');
  const K = await kurallar(env), kosul = await kosulOku(env, g.saat);
  const noktalar = [g.alis, ...(g.araDuraklar || []), g.teslim];
  const duz = await rota(env, noktalar, null, false);
  const gecisGerek = duz.sinirGecisi > 0;
  const rotalar: Partial<Record<Gecis, Rota>> = {};
  if (gecisGerek) await Promise.all(GECIS_SIRA.map(async x => { rotalar[x] = await rota(env, noktalar, x, false) }));

  const araclar = (g.arac ? ARACLAR.filter(a => a.k === g.arac) : ARACLAR).map(a => {
    // Bu araç için geçiş: müşterinin seçimi uygunsa o, değilse en ucuz uygun olan (para + süre)
    let secim: Gecis | null = null, onerilen: Gecis | null = null;
    if (gecisGerek) {
      let enIyi = 1e12;
      for (const x of GECIS_SIRA) {
        if (gecisEngel(K, a, x)) continue;
        const r = rotalar[x]!, maliyet = Math.max(0, r.km - 3) * a.km + gecisUcreti(K, a, x) + GECIS[x].dk * 4;
        if (maliyet < enIyi) { enIyi = maliyet; onerilen = x }
      }
      secim = g.gecis && !gecisEngel(K, a, g.gecis) ? g.gecis : onerilen;
    }
    const r = secim ? rotalar[secim]! : duz;
    const f = fiyatla(K, { arac: a.k, km: r.km, gecisSayisi: duz.sinirGecisi, gecis: secim, tur: g.tur, kg: g.kg, ekspres: g.ekspres, havuz: g.havuz, kapidaBekleme: g.kapidaBekleme, araDurak: (g.araDuraklar || []).length, ekler: g.ekler, kosul });
    if (gecisGerek && !secim && !f.engel) f.engel = 'uygun Boğaz geçişi yok';
    return { ...f, ad: a.n, kapasite: a.w, km: r.km, gecis: secim, onerilenGecis: onerilen, enAzTeklif: enAzTeklif(f.fiyat, !!g.ekspres) };
  });

  const gecisler = gecisGerek ? GECIS_SIRA.map(x => ({ kod: x, ad: GECIS[x].ad, km: rotalar[x]!.km, ekDk: GECIS[x].dk })) : [];
  return { kosul, gecisGerek, gecisSayisi: duz.sinirGecisi, rotaKaynak: duz.kaynak, km: duz.km, gecisler, araclar, cizgi: duz.cizgi };
}

/** Tek araç ve seçili geçişle sunucu fiyatı (sipariş açma, adres değişikliği). */
export async function tekFiyat(env: Env, g: TeklifGirdi & { arac: AracKod }) {
  const t = await teklifHesapla(env, g);
  const a = t.araclar[0];
  if (!a) throw hata(400, 'Araç bulunamadı.');
  return { ...a, kosul: t.kosul, gecisSayisi: t.gecisSayisi, gecisGerek: t.gecisGerek, gecisler: t.gecisler };
}
export { ARAC };
