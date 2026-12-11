/* Kurye: başvuru, belgeler, çevrimiçi, havuz, cüzdan, geçiş fişi, nakit borcu. */
import { Hono } from 'hono';
import { Env, Kul, Ctx, simdi, kimlik, hata, json, kusUcusu, TL } from './ortak';
import { kurallar, bakiye, defterIfadeleri } from './servis';
import { yetki, rolGerek } from './giris';
import { ARAC } from './fiyat';
import { kuryeNet } from './fiyat';
import { bonusIlerleme } from './bonus';

export const kurye = new Hono<{ Bindings: Env; Variables: { kul: Kul } }>();
kurye.use('*', yetki as any, rolGerek('kurye') as any);

const BELGE: Record<string, string[]> = {
  hepsi: ['kimlik', 'ehliyet', 'src', 'sabika', 'iban'],
  arac: ['ruhsat'],
  makine: ['opr', 'mak'],
  frigo: ['atp'],
};
const gerekenBelgeler = (arac: string) => [...BELGE.hepsi, ...(['yaya', 'bisiklet'].includes(arac) ? [] : BELGE.arac), ...(arac === 'frigo' ? BELGE.frigo : [])];

kurye.get('/ben', async c => {
  const k = c.get('kul');
  const r = await c.env.DB.prepare('SELECT * FROM kurye WHERE kullanici_id=?').bind(k.id).first<any>();
  const belgeler = (await c.env.DB.prepare('SELECT id,tur,durum,zaman FROM belge WHERE kullanici_id=?').bind(k.id).all()).results;
  return c.json({ kullanici: k, kurye: r, belgeler, gereken: r ? gerekenBelgeler(r.arac) : BELGE.hepsi });
});

kurye.post('/basvuru', async c => {
  const k = c.get('kul'), b = await json<any>(c as Ctx);
  if (!ARAC[b.arac as keyof typeof ARAC]) throw hata(400, 'Araç seç.');
  if (b.iban && !/^TR\d{24}$/.test(String(b.iban).replace(/\s/g, ''))) throw hata(400, 'IBAN TR ile başlamalı, 26 hane.');
  await c.env.DB.prepare(`INSERT INTO kurye (kullanici_id,arac,plaka,bolge,iban) VALUES (?,?,?,?,?)
    ON CONFLICT(kullanici_id) DO UPDATE SET arac=excluded.arac,plaka=excluded.plaka,bolge=excluded.bolge,iban=excluded.iban WHERE basvuru<>'onayli'`)
    .bind(k.id, b.arac, b.plaka || null, b.bolge || null, b.iban ? String(b.iban).replace(/\s/g, '') : null).run();
  if (b.ad) await c.env.DB.prepare('UPDATE kullanici SET ad=? WHERE id=?').bind(String(b.ad).slice(0, 80), k.id).run();
  return c.json({ tamam: true, gereken: gerekenBelgeler(b.arac) });
});

kurye.post('/belge', async c => {
  const k = c.get('kul'), f = await c.req.formData(), d = f.get('dosya') as unknown as File | null, tur = String(f.get('tur') || '');
  if (!d || !tur) throw hata(400, 'Belge ve tür gerekli.');
  if (d.size > 10 * 1024 * 1024) throw hata(413, 'Belge 10 MB\'ı geçmesin.');
  const id = kimlik('b_'), anahtar = 'belge/' + k.id + '/' + tur + '-' + id;
  await c.env.FOTO.put(anahtar, d.stream(), { httpMetadata: { contentType: d.type } });
  await c.env.DB.prepare('INSERT INTO belge (id,kullanici_id,tur,r2,zaman) VALUES (?,?,?,?,?)').bind(id, k.id, tur, anahtar, simdi()).run();
  return c.json({ id });
});

kurye.post('/cevrimici', async c => {
  const k = c.get('kul'), b = await json<any>(c as Ctx);
  const r = await c.env.DB.prepare('SELECT basvuru FROM kurye WHERE kullanici_id=?').bind(k.id).first<any>();
  if (r?.basvuru !== 'onayli') throw hata(403, 'Başvurun onaylanınca çevrimiçi olabilirsin.');
  await c.env.DB.prepare('UPDATE kurye SET cevrimici=?,lat=COALESCE(?,lat),lng=COALESCE(?,lng),konum_zaman=? WHERE kullanici_id=?').bind(b.acik ? 1 : 0, b.lat ?? null, b.lng ?? null, simdi(), k.id).run();
  return c.json({ tamam: true });
});

/** Havuz: aracına uygun, yakınındaki açık işler. Nakit borcu dolan kurye nakit işleri göremez. */
kurye.get('/havuz', async c => {
  const k = c.get('kul'), K = await kurallar(c.env);
  const r = await c.env.DB.prepare('SELECT * FROM kurye WHERE kullanici_id=?').bind(k.id).first<any>();
  if (!r || r.basvuru !== 'onayli') throw hata(403, 'Başvurun henüz onaylanmadı.');
  const yaricap = Number(new URL(c.req.url).searchParams.get('km')) || 8;
  const isler = (await c.env.DB.prepare("SELECT * FROM siparis WHERE durum='havuz' AND arac=? ORDER BY ekspres DESC, olusturma LIMIT 200").bind(r.arac).all<any>()).results;
  const borclu = r.nakit_borc >= TL(K.nakit.kuryeBorc);
  const liste = isler
    .map(s => ({ s, uzak: r.lat != null ? kusUcusu([r.lat, r.lng], [s.alis_lat, s.alis_lng]) : null }))
    .filter(x => x.uzak == null || x.uzak <= yaricap)
    .map(({ s, uzak }) => {
      const brut = s.mod === 'teklif' ? s.teklif : s.liste_fiyat;
      return {
        id: s.id, kod: s.kod, ekspres: !!s.ekspres, mod: s.mod, tur: s.paket_tur, kg: s.kg, km: s.km, dk: s.dk,
        alis: s.alis_metin.split(',').slice(0, 2).join(','), teslim: s.teslim_metin.split(',').slice(0, 2).join(','),  // tam adres eşleşince
        alisKm: uzak && Math.round(uzak * 10) / 10, fiyat: brut / 100, ust: Math.max(s.liste_fiyat, s.teklif || 0) / 100,
        net: kuryeNet(K, brut, s.yagis_fark, s.gecis_ucret) / 100, gecis: s.gecis, gecisUcret: s.gecis_ucret / 100,
        odeme: s.odeme_yontemi, odendi: s.odeme_durum === 'bloke' || s.odeme_yontemi === 'cuzdan', planli: s.planli && s.planli > Date.now() + 15 * 60_000 ? s.planli : null,
        yuk: s.kg >= 300 ? 'Ağır yük' : s.paket_tur === 'Parça eşya taşıma' ? 'Parça yük' : s.paket_tur === 'Evrak' ? 'Evrak' : null, araDurak: (JSON.parse(s.ekler_json || '{}').araDurak || []).length, kilitli: borclu && s.odeme_yontemi.startsWith('nakit') ? 'Nakit borç limitin dolu' : null,
      };
    });
  const bonus = (await bonusIlerleme(c.env, k.id)).filter(b => !b.kazanildi);
  return c.json({ isler: liste, nakitBorc: r.nakit_borc / 100, bonus: bonus[0] || null });
});

/** Siparişlerim: son 180 gün. f = hepsi | yolda | bitti | iptal */
kurye.get('/siparislerim', async c => {
  const k = c.get('kul'), f = new URL(c.req.url).searchParams.get('f') || 'hepsi';
  const kosul: Record<string, string> = { hepsi: '', yolda: " AND s.durum IN ('eslesti','alista','alindi','teslimde')", bitti: " AND s.durum IN ('teslim','emanet')", iptal: " AND s.durum='iptal'" };
  if (!(f in kosul)) throw hata(400, 'Filtre: hepsi, yolda, bitti, iptal');
  const r = await c.env.DB.prepare(`SELECT s.id,s.kod,s.durum,s.ekspres,s.arac,s.paket_tur,s.kg,s.alis_metin,s.teslim_metin,s.ekler_json,s.gecis,s.gecis_ucret,s.olusturma,s.guncelleme,s.iptal_neden,
      u.ad musteri_ad, (SELECT -COALESCE(SUM(d.tutar),0) FROM defter d WHERE d.siparis_id=s.id AND d.hesap='kurye:'||s.kurye_id) kazanc,
      (SELECT COUNT(*) FROM puan p WHERE p.siparis_id=s.id AND p.veren_id=s.kurye_id) puanladim
    FROM siparis s JOIN kullanici u ON u.id=s.musteri_id WHERE s.kurye_id=? AND s.olusturma>?` + kosul[f] + ' ORDER BY s.olusturma DESC LIMIT 300').bind(k.id, Date.now() - 180 * 86400_000).all<any>();
  return c.json(r.results.map(s => {
    const ad = String(s.musteri_ad || 'Müşteri').trim().split(/\s+/);
    return { id: s.id, kod: s.kod, durum: s.durum, ekspres: !!s.ekspres, arac: s.arac, tur: s.paket_tur, kg: s.kg, alis: s.alis_metin, teslim: s.teslim_metin,
      duraklar: (JSON.parse(s.ekler_json || '{}').araDurak || []).map((d: any) => d.metin || ''), gecis: s.gecis, gecisIade: s.gecis_ucret / 100,
      zaman: s.olusturma, bitis: s.guncelleme, kazanc: s.kazanc / 100, musteri: ad[0] + (ad[1] ? ' ' + ad[1][0] + '.' : ''), puanlanabilir: ['teslim', 'emanet'].includes(s.durum) && !s.puanladim, iptalNeden: s.iptal_neden };
  }));
});

kurye.get('/bonus', async c => c.json(await bonusIlerleme(c.env, c.get('kul').id)));

/** Cüzdan: hakediş bakiyesi, son hareketler, geçiş iadeleri, nakit borcu. */
kurye.get('/cuzdan', async c => {
  const k = c.get('kul');
  const alacak = -(await bakiye(c.env, 'kurye:' + k.id));
  const nakitte = await bakiye(c.env, 'kurye-nakit:' + k.id);
  const r = await c.env.DB.prepare('SELECT nakit_borc,iban FROM kurye WHERE kullanici_id=?').bind(k.id).first<any>();
  const hareket = (await c.env.DB.prepare("SELECT sira,tutar,aciklama,siparis_id,zaman FROM defter WHERE hesap=? ORDER BY sira DESC LIMIT 50").bind('kurye:' + k.id).all<any>()).results.map(x => ({ ...x, tutar: -x.tutar / 100 }));
  const gecis = (await c.env.DB.prepare('SELECT * FROM gecis_kaydi WHERE kurye_id=? ORDER BY zaman DESC LIMIT 30').bind(k.id).all()).results;
  return c.json({ alacak: alacak / 100, nakitteTutulan: nakitte / 100, nakitBorc: (r?.nakit_borc || 0) / 100, iban: r?.iban ? '··' + r.iban.slice(-2) : null, hareket, gecis });
});

/** Nakit borcunu hakedişten mahsup et. */
kurye.post('/borc-mahsup', async c => {
  const k = c.get('kul');
  const r = await c.env.DB.prepare('SELECT nakit_borc FROM kurye WHERE kullanici_id=?').bind(k.id).first<any>();
  const alacak = -(await bakiye(c.env, 'kurye:' + k.id)), tutar = Math.min(r?.nakit_borc || 0, alacak);
  if (tutar <= 0) throw hata(400, 'Mahsup edilecek tutar yok.');
  await c.env.DB.batch([...defterIfadeleri(c.env, [['kurye:' + k.id, tutar], ['kurye-nakit:' + k.id, -tutar]], 'Nakit borcu hakedişten düşüldü'), c.env.DB.prepare('UPDATE kurye SET nakit_borc=nakit_borc-? WHERE kullanici_id=?').bind(tutar, k.id)]);
  return c.json({ tamam: true, mahsup: tutar / 100 });
});

/** Fişli geçiş (vapur gibi GPS'in doğrulayamadığı): fotoğrafla gelir, panel onaylar. */
kurye.post('/gecis-fisi', async c => {
  const k = c.get('kul'), f = await c.req.formData(), d = f.get('dosya') as unknown as File | null;
  if (!d) throw hata(400, 'Fiş fotoğrafı gerekli.');
  const id = kimlik('g_'), anahtar = 'fis/' + k.id + '/' + id;
  await c.env.FOTO.put(anahtar, d.stream(), { httpMetadata: { contentType: d.type } });
  await c.env.DB.prepare("INSERT INTO gecis_kaydi (id,kurye_id,siparis_id,gecis,tutar,kaynak,durum,fis_r2,zaman) VALUES (?,?,?,?,?,'fis','bekliyor',?,?)")
    .bind(id, k.id, f.get('siparis') || null, String(f.get('gecis') || 'vap'), TL(Number(f.get('tutar')) || 0), anahtar, simdi()).run();
  return c.json({ id });
});

/** Mola ve çalışma süresi (yorgunluk sınırı): uygulama her 5 dakikada bir bildirir. */
kurye.post('/calisma', async c => {
  const k = c.get('kul'), b = await json<any>(c as Ctx);
  const dk = Math.max(0, Math.min(15, Number(b.dk) || 0));
  await c.env.DB.prepare(b.mola ? 'UPDATE kurye SET surekli_dk=0 WHERE kullanici_id=?' : 'UPDATE kurye SET calisma_dk_bugun=calisma_dk_bugun+?, surekli_dk=surekli_dk+? WHERE kullanici_id=?')
    .bind(...(b.mola ? [k.id] : [dk, dk, k.id])).run();
  return c.json({ tamam: true });
});
