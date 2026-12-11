/* Sipariş yaşam döngüsü: aç -> ödeme (bloke) -> havuz -> eşleş -> alış -> teslim. Her adım kara kutuya yazılır.
   Durumlar:
     odeme      kart blokesi bekleniyor
     havuz      kuryeler görüyor (sabit: ilk kabul eden alır; teklif: kuryeler karşı teklif verir, müşteri seçer)
     eslesti    kurye atandı, fiyat kilitlendi, kurye alışa gidiyor
     alista     kurye alış adresinde
     alindi     paket alındı (alış fotoğrafı zorunlu)
     teslimde   kurye teslim adresinde
     teslim     PIN ve teslim fotoğrafıyla bitti, tahsil edildi
     emanet     emanet noktasına bırakıldı (alıcı kodla alır), tahsil edildi
     iptal      iptal; neden ve kesinti kara kutuda
*/
import { Hono } from 'hono';
import { Env, Kul, Ctx, simdi, kimlik, hata, TL, json, siparisKodu, rastgeleSayi, kusUcusu } from './ortak';
import { olayYaz, defterIfadeleri, kurallar, bakiye, odaYayini, bildir } from './servis';
import { teklifHesapla, tekFiyat, TeklifGirdi } from './hesap';
import { kuryeNet, enAzTeklif, EKLER } from './fiyat';
import { adresFark } from './kural';
import * as iyz from './iyzico';
import { yetki, rolGerek } from './giris';
import { bonusKontrol } from './bonus';

type H = Hono<{ Bindings: Env; Variables: { kul: Kul } }>;
export const siparis: H = new Hono();
siparis.use('*', yetki as any);

const ACIK = ['havuz', 'eslesti', 'alista', 'alindi', 'teslimde'];

export async function siparisGetir(env: Env, id: string) {
  const s = await env.DB.prepare('SELECT * FROM siparis WHERE id=? OR kod=?').bind(id, id).first<any>();
  if (!s) throw hata(404, 'Sipariş bulunamadı.');
  return s;
}
function gorebilir(k: Kul, s: any) {
  if (k.rol === 'operator' || k.rol === 'admin') return true;
  if (s.musteri_id === k.id) return true;
  if (s.kurye_id === k.id) return true;
  if (k.rol === 'kurye' && s.durum === 'havuz') return true;
  return false;
}
/** Kime ne gösterilir: kurye alıcı telefonunu ve PIN'i görmez; müşteri kuryenin telefonunu görmez. */
export function disaVer(s: any, k: Kul) {
  const o: any = { ...s, ekler: JSON.parse(s.ekler_json || '{}'), kosul: JSON.parse(s.kosul_json || '{}') };
  delete o.ekler_json; delete o.kosul_json; delete o.kart_jetonu; delete o.odeme_ref;
  if (s.musteri_id !== k.id && k.rol !== 'admin' && k.rol !== 'operator') { delete o.pin; delete o.alici_tel }
  return o;
}
const sahibiMi = (k: Kul, s: any) => s.musteri_id === k.id;
const kuryesiMi = (k: Kul, s: any) => s.kurye_id === k.id;
async function guncelle(env: Env, id: string, alanlar: Record<string, unknown>, beklenenDurum?: string | string[]) {
  const k = Object.keys(alanlar);
  let sql = 'UPDATE siparis SET ' + k.map(x => x + '=?').join(',') + ',guncelleme=? WHERE id=?';
  const deg: unknown[] = [...Object.values(alanlar), simdi(), id];
  if (beklenenDurum) { const d = Array.isArray(beklenenDurum) ? beklenenDurum : [beklenenDurum]; sql += ' AND durum IN (' + d.map(() => '?').join(',') + ')'; deg.push(...d) }
  const r = await env.DB.prepare(sql).bind(...deg).run();
  if (beklenenDurum && !r.meta.changes) throw hata(409, 'Sipariş bu arada değişti, ekranı yenile.');
}

/* ---------------- Fiyat teklifi (önizleme) ---------------- */
siparis.post('/fiyat', async c => c.json(await teklifHesapla(c.env, await json<TeklifGirdi>(c as Ctx))));

/* ---------------- Sipariş aç ---------------- */
siparis.post('/', rolGerek('musteri', 'admin') as any, async c => {
  const b = await json<any>(c as Ctx), kul = c.get('kul'), K = await kurallar(c.env);
  if (!b.alis?.metin || !b.teslim?.metin) throw hata(400, 'Alış ve teslim adresi gerekli.');
  if (!b.yasakliYok) throw hata(400, 'Pakette yasaklı ürün olmadığını onayla.');
  const f = await tekFiyat(c.env, { ...b, arac: b.arac });
  if (f.engel) throw hata(400, f.engel);
  const mod = b.mod === 'teklif' ? 'teklif' : 'sabit';
  let teklif: number | null = null;
  if (mod === 'teklif') {
    teklif = Math.round(Number(b.teklif));
    if (!(teklif >= enAzTeklif(f.fiyat, !!b.ekspres))) throw hata(400, 'Teklif en az ' + enAzTeklif(f.fiyat, !!b.ekspres) + ' TL olabilir.');
  }
  const odeme = ['kart', 'cuzdan', 'nakit-ben', 'nakit-alici'].includes(b.odeme) ? b.odeme : 'kart';
  const ekler = Array.isArray(b.ekler) ? b.ekler.filter((x: string) => EKLER[x]) : [];
  const ust = Math.max(f.fiyat, teklif || 0);                 // bloke tutarı: karşı teklifler bunu aşamaz
  const toplamTL = ust + f.ekler;
  if (odeme.startsWith('nakit')) {
    if (toplamTL > K.nakit.max) throw hata(400, 'Nakit en fazla ' + K.nakit.max + ' TL. Kartla öde.');
    const m = await c.env.DB.prepare('SELECT tamamlanan FROM kullanici WHERE id=?').bind(kul.id).first<any>();
    if (odeme === 'nakit-alici' && (m?.tamamlanan || 0) < 3) throw hata(400, 'Alıcı öder seçeneği 3 başarılı gönderiden sonra açılır.');
  }
  if (odeme === 'cuzdan') {
    const bak = -(await bakiye(c.env, 'musteri:' + kul.id));
    if (bak < TL(toplamTL)) throw hata(400, 'Cüzdan bakiyen yetmiyor.');
  }
  const id = kimlik('s_'), kod = siparisKodu(), z = simdi(), pin = rastgeleSayi(4);
  const durum = odeme === 'kart' ? 'odeme' : (b.planli && b.planli > z + 30 * 60_000 ? 'planli' : 'havuz');
  await c.env.DB.prepare(`INSERT INTO siparis (id,kod,tip,musteri_id,durum,arac,paket_tur,kg,ekspres,alis_metin,alis_lat,alis_lng,alis_tarif,teslim_metin,teslim_lat,teslim_lng,teslim_tarif,alici_ad,alici_tel,gecis,km,dk,mod,liste_fiyat,teklif,ekler_json,ekler_tutar,gecis_ucret,yagis_fark,odeme_yontemi,pin,kosul_json,planli,emanet_kod,olusturma,guncelleme)
    VALUES (?,?,'kurye',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(
    id, kod, kul.id, durum, f.arac, String(b.tur || 'Koli'), Number(b.kg), b.ekspres ? 1 : 0,
    b.alis.metin, b.alis.lat, b.alis.lng, b.alis.tarif || null, b.teslim.metin, b.teslim.lat, b.teslim.lng, b.teslim.tarif || null,
    b.alici?.ad || null, b.alici?.tel || null, f.gecis, f.km, f.dk, mod, TL(f.fiyat), teklif != null ? TL(teklif) : null,
    JSON.stringify({ liste: ekler, araDurak: b.araDuraklar || [], kapidaBekleme: !!b.kapidaBekleme, havuz: !!b.havuz }), TL(f.ekler),
    TL(f.gecisUcret), TL(f.yagisFark), odeme, pin, JSON.stringify(f.kosul), b.planli || null, b.emanet || null, z, z).run();
  await olayYaz(c.env, id, 'acildi', { arac: f.arac, km: f.km, liste: f.fiyat, teklif, mod, gecis: f.gecis, kosul: f.kosul, odeme }, kul.id);

  if (odeme === 'kart') {
    const r = await iyz.blokeBaslat(c.env, {
      siparisId: id, tutar: TL(toplamTL), donus: new URL('/odeme/donus', c.req.url).toString(),
      alici: { id: kul.id, ad: kul.ad, telefon: kul.telefon, adres: b.alis.metin, ip: c.req.header('cf-connecting-ip') || '85.0.0.1' },
      kalemler: [{ id, ad: 'Kurye hizmeti ' + kod, tutar: TL(toplamTL) }],
    });
    await c.env.DB.prepare("INSERT INTO odeme (id,siparis_id,kullanici_id,saglayici_id,tur,tutar,durum,ham,zaman) VALUES (?,?,?,?,'bloke',?,'baslatildi',?,?)").bind(kimlik('o_'), id, kul.id, r.token, TL(toplamTL), JSON.stringify({ token: r.token }), z).run();
    if (r.deneme) { await blokeTamam(c.env, id, r.paymentId, null); return c.json({ id, kod, pin, durum: 'havuz', deneme: true }) }
    return c.json({ id, kod, pin, durum: 'odeme', odemeFormu: r.checkoutFormContent, odemeSayfasi: r.paymentPageUrl, token: r.token });
  }
  if (odeme === 'cuzdan') await c.env.DB.batch(defterIfadeleri(c.env, [['musteri:' + kul.id, TL(toplamTL)], ['bloke:' + id, -TL(toplamTL)]], 'Cüzdandan bloke ' + kod, id));
  if (durum === 'havuz') await odaYayini(c.env, 'havuz', { tur: 'yeni', id });
  return c.json({ id, kod, pin, durum });
});

/** iyzico onayı gelince: bloke kaydı, havuza aç. */
export async function blokeTamam(env: Env, siparisId: string, odemeId: string, kartJetonu: string | null) {
  const s = await siparisGetir(env, siparisId);
  if (s.durum !== 'odeme') return s;
  await env.DB.prepare("UPDATE odeme SET durum='basarili', saglayici_id=? WHERE siparis_id=? AND tur='bloke'").bind(odemeId, siparisId).run();
  const yeni = s.planli && s.planli > simdi() + 30 * 60_000 ? 'planli' : 'havuz';
  await guncelle(env, siparisId, { durum: yeni, odeme_durum: 'bloke', odeme_ref: odemeId, kart_jetonu: kartJetonu }, 'odeme');
  await olayYaz(env, siparisId, 'odeme-bloke', { odemeId }, 'iyzico');
  if (yeni === 'havuz') await odaYayini(env, 'havuz', { tur: 'yeni', id: siparisId });
  return s;
}

/* ---------------- Okuma ---------------- */
siparis.get('/', async c => {
  const k = c.get('kul');
  const r = k.rol === 'kurye'
    ? await c.env.DB.prepare('SELECT * FROM siparis WHERE kurye_id=? ORDER BY olusturma DESC LIMIT 100').bind(k.id).all<any>()
    : await c.env.DB.prepare('SELECT * FROM siparis WHERE musteri_id=? ORDER BY olusturma DESC LIMIT 100').bind(k.id).all<any>();
  return c.json(r.results.map(s => disaVer(s, k)));
});
siparis.get('/:id', async c => {
  const s = await siparisGetir(c.env, c.req.param('id')), k = c.get('kul');
  if (!gorebilir(k, s)) throw hata(404, 'Sipariş bulunamadı.');
  const teklifler = sahibiMi(k, s) || k.rol === 'admin' || k.rol === 'operator'
    ? (await c.env.DB.prepare("SELECT t.id,t.tutar,t.dk,t.durum,u.ad,u.puan FROM teklif t JOIN kullanici u ON u.id=t.kurye_id WHERE siparis_id=? AND t.durum='acik' ORDER BY t.tutar").bind(s.id).all()).results : [];
  const kurye = s.kurye_id ? await c.env.DB.prepare('SELECT u.ad,u.puan,k.arac,k.plaka FROM kullanici u JOIN kurye k ON k.kullanici_id=u.id WHERE u.id=?').bind(s.kurye_id).first() : null;
  const adres = await c.env.DB.prepare('SELECT * FROM adres_degisim WHERE siparis_id=? ORDER BY zaman DESC LIMIT 1').bind(s.id).first();
  return c.json({ ...disaVer(s, k), teklifler, kurye, adresDegisim: adres });
});
siparis.get('/:id/kara-kutu', async c => {
  const s = await siparisGetir(c.env, c.req.param('id')), k = c.get('kul');
  if (!gorebilir(k, s) || s.durum === 'havuz' && !sahibiMi(k, s) && k.rol === 'kurye') throw hata(404, 'Sipariş bulunamadı.');
  const r = await c.env.DB.prepare('SELECT sira,zaman,tur,kim,veri,ozet FROM olay WHERE siparis_id=? ORDER BY sira').bind(s.id).all<any>();
  return c.json(r.results.map(x => ({ ...x, veri: JSON.parse(x.veri) })));
});

/* ---------------- Eşleşme ---------------- */
async function kuryeUygun(env: Env, kuryeId: string, s: any) {
  const k = await env.DB.prepare('SELECT k.*,u.durum FROM kurye k JOIN kullanici u ON u.id=k.kullanici_id WHERE k.kullanici_id=?').bind(kuryeId).first<any>();
  const K = await kurallar(env);
  if (!k || k.basvuru !== 'onayli') throw hata(403, 'Kurye başvurun henüz onaylanmadı.');
  if (k.arac !== s.arac) throw hata(403, 'Bu iş ' + s.arac + ' için.');
  if (s.odeme_yontemi.startsWith('nakit') && k.nakit_borc >= TL(K.nakit.kuryeBorc)) throw hata(403, 'Nakit borç limitin dolu. Önce borcu öde.');
  if (k.calisma_dk_bugun >= K.yorgunluk.gunlukSaat * 60) throw hata(403, 'Günlük çalışma sınırına ulaştın. Dinlen.');
  if (k.surekli_dk >= K.yorgunluk.molaSaat * 60) throw hata(403, K.yorgunluk.molaDk + ' dakika mola ver.');
  const acik = await env.DB.prepare("SELECT id,ekspres FROM siparis WHERE kurye_id=? AND durum IN ('eslesti','alista','alindi','teslimde')").bind(kuryeId).all<any>();
  if (acik.results.some(x => x.ekspres) || (s.ekspres && acik.results.length)) throw hata(409, 'Ekspres işte başka paket alınmaz.');
  if (acik.results.length >= 3) throw hata(409, 'Aynı anda en fazla 3 paket.');
  return k;
}
async function ata(env: Env, s: any, kuryeId: string, fiyatKurus: number, teklifId: string | null) {
  await guncelle(env, s.id, { kurye_id: kuryeId, fiyat: fiyatKurus, durum: 'eslesti' }, 'havuz');
  if (teklifId) await env.DB.batch([
    env.DB.prepare("UPDATE teklif SET durum='kabul' WHERE id=?").bind(teklifId),
    env.DB.prepare("UPDATE teklif SET durum='dustu' WHERE siparis_id=? AND id<>? AND durum='acik'").bind(s.id, teklifId)]);
  await olayYaz(env, s.id, 'eslesti', { kurye: kuryeId, fiyat: fiyatKurus / 100, teklif: teklifId }, kuryeId);
  await odaYayini(env, s.id, { tur: 'durum', durum: 'eslesti' });
  await odaYayini(env, 'havuz', { tur: 'gitti', id: s.id });
  await bildir(env, s.musteri_id, 'Kurye yola çıktı', s.kod + ' için kurye alışa geliyor.');
}

/** Kurye işi alır: sabit fiyatta liste fiyatıyla, teklif modunda müşterinin teklifiyle. */
siparis.post('/:id/kabul', rolGerek('kurye') as any, async c => {
  const s = await siparisGetir(c.env, c.req.param('id')), k = c.get('kul');
  if (s.durum !== 'havuz') throw hata(409, 'Bu iş artık açık değil.');
  await kuryeUygun(c.env, k.id, s);
  await ata(c.env, s, k.id, s.mod === 'teklif' ? s.teklif : s.liste_fiyat, null);
  return c.json({ tamam: true });
});

/** Teklif modunda kurye karşı teklif verir. Blokeyi aşamaz. */
siparis.post('/:id/karsi-teklif', rolGerek('kurye') as any, async c => {
  const s = await siparisGetir(c.env, c.req.param('id')), k = c.get('kul'), b = await json<any>(c as Ctx);
  if (s.durum !== 'havuz' || s.mod !== 'teklif') throw hata(409, 'Bu işe teklif verilemez.');
  await kuryeUygun(c.env, k.id, s);
  const t = TL(Math.round(Number(b.tutar))), ust = Math.max(s.liste_fiyat, s.teklif || 0);
  if (!(t >= s.teklif)) throw hata(400, 'Müşterinin teklifinden düşük olamaz; o tutarla doğrudan kabul et.');
  if (t > ust) throw hata(400, 'En fazla ' + ust / 100 + ' TL teklif verebilirsin.');
  await c.env.DB.prepare("INSERT INTO teklif (id,siparis_id,kurye_id,tutar,dk,zaman) VALUES (?,?,?,?,?,?) ON CONFLICT(siparis_id,kurye_id) DO UPDATE SET tutar=excluded.tutar,dk=excluded.dk,zaman=excluded.zaman,durum='acik'")
    .bind(kimlik('t_'), s.id, k.id, t, Number(b.dk) || null, simdi()).run();
  await olayYaz(c.env, s.id, 'karsi-teklif', { kurye: k.id, tutar: t / 100 }, k.id);
  await odaYayini(c.env, s.id, { tur: 'teklif' });
  return c.json({ tamam: true });
});

siparis.post('/:id/teklif/:tid/kabul', async c => {
  const s = await siparisGetir(c.env, c.req.param('id')), k = c.get('kul');
  if (!sahibiMi(k, s)) throw hata(404, 'Sipariş bulunamadı.');
  const t = await c.env.DB.prepare("SELECT * FROM teklif WHERE id=? AND siparis_id=? AND durum='acik'").bind(c.req.param('tid'), s.id).first<any>();
  if (!t) throw hata(409, 'Bu teklif artık geçerli değil.');
  await kuryeUygun(c.env, t.kurye_id, s);
  await ata(c.env, s, t.kurye_id, t.tutar, t.id);
  return c.json({ tamam: true });
});

/* ---------------- Yolculuk ---------------- */
const MESAFE_UYARI_KM = 0.3;
siparis.post('/:id/asama', rolGerek('kurye') as any, async c => {
  const s = await siparisGetir(c.env, c.req.param('id')), k = c.get('kul'), b = await json<any>(c as Ctx);
  if (!kuryesiMi(k, s)) throw hata(404, 'Sipariş bulunamadı.');
  const gecis: Record<string, [string, string]> = { alista: ['eslesti', 'alista'], alindi: ['alista', 'alindi'], teslimde: ['alindi', 'teslimde'] };
  const g = gecis[b.asama]; if (!g) throw hata(400, 'Bilinmeyen aşama.');
  if (b.asama === 'alindi') {
    const f = await c.env.DB.prepare("SELECT id FROM foto WHERE siparis_id=? AND tur='alis'").bind(s.id).first();
    if (!f) throw hata(400, 'Önce paketin fotoğrafını çek.');
  }
  const hedef = b.asama === 'teslimde' ? [s.teslim_lat, s.teslim_lng] : [s.alis_lat, s.alis_lng];
  const uzak = b.lat != null ? kusUcusu([b.lat, b.lng], hedef as [number, number]) : null;
  await guncelle(c.env, s.id, { durum: g[1] }, g[0]);
  await olayYaz(c.env, s.id, b.asama, { konum: b.lat != null ? [b.lat, b.lng] : null, adreseKm: uzak && Math.round(uzak * 1000) / 1000, uyari: uzak != null && uzak > MESAFE_UYARI_KM }, k.id);
  await odaYayini(c.env, s.id, { tur: 'durum', durum: g[1] });
  if (b.asama === 'alindi') await bildir(c.env, s.musteri_id, 'Paket alındı', s.kod + ' yolda.');
  return c.json({ tamam: true, uyari: uzak != null && uzak > MESAFE_UYARI_KM ? 'Adrese ' + Math.round(uzak * 1000) + ' m uzaktasın.' : null });
});

/** Teslim: PIN + teslim fotoğrafı (ya da emanet noktası kodu). Burada para tahsil edilir ve defter yazılır. */
siparis.post('/:id/teslim', rolGerek('kurye') as any, async c => {
  const s = await siparisGetir(c.env, c.req.param('id')), k = c.get('kul'), b = await json<any>(c as Ctx), K = await kurallar(c.env);
  if (!kuryesiMi(k, s)) throw hata(404, 'Sipariş bulunamadı.');
  if (!['teslimde', 'alindi'].includes(s.durum)) throw hata(409, 'Önce paketi al.');
  const emanet = b.emanet ? K.emanet.find(e => e.kod === b.emanet) : null;
  if (b.emanet && !emanet) throw hata(400, 'Emanet noktası bulunamadı.');
  if (!emanet && String(b.pin || '') !== s.pin) {
    await olayYaz(c.env, s.id, 'pin-hatali', {}, k.id);
    throw hata(400, 'PIN hatalı. Alıcıdan 4 haneli kodu iste.');
  }
  const f = await c.env.DB.prepare("SELECT id FROM foto WHERE siparis_id=? AND tur='teslim'").bind(s.id).first();
  if (!f) throw hata(400, 'Teslim fotoğrafını çek.');
  await paraKapat(c.env, s.id, emanet ? 'emanet' : 'teslim');   // tahsil, defter ve durum tek seferde; hata olursa hiçbiri olmaz
  await odaYayini(c.env, s.id, { tur: 'durum', durum: emanet ? 'emanet' : 'teslim' });
  await olayYaz(c.env, s.id, emanet ? 'emanete-birakildi' : 'teslim', { emanet: emanet?.kod, pinDogru: !emanet }, k.id);
  return c.json({ tamam: true });
});

/** Tahsil ve defter. Kurye payı: (fiyat + ekler + ek mesafe − yağış − geçiş) × (1 − komisyon) + yağış + geçiş + değişiklik ücreti. */
export async function paraKapat(env: Env, siparisId: string, yeniDurum: string) {
  const s = await siparisGetir(env, siparisId), K = await kurallar(env);
  const ad = await env.DB.prepare("SELECT COALESCE(SUM(mesafe),0) m, COALESCE(SUM(ucret),0) u, COALESCE(SUM(iade),0) i FROM adres_degisim WHERE siparis_id=? AND durum='onay'").bind(s.id).first<any>();
  const mesafe = TL(ad.m), degisim = TL(ad.u), iadeK = TL(ad.i);
  const anlasma = s.fiyat + s.ekler_tutar - iadeK;                       // blokeden tahsil edilecek (alım öncesi ucuzlama iade edildi)
  const brut = anlasma + mesafe;                                         // komisyonlu kısım (ek mesafe ayrı tahsil edildi)
  const kuryePay = kuryeNet(K, brut, s.yagis_fark, s.gecis_ucret) + degisim;
  const kapiPay = brut + degisim - kuryePay;
  const ifadeler: D1PreparedStatement[] = [];
  if (s.odeme_yontemi === 'kart') {
    const onceki = await env.DB.prepare("SELECT id FROM odeme WHERE siparis_id=? AND tur='tahsil' AND durum='basarili'").bind(s.id).first();
    if (s.odeme_durum === 'bloke' && !onceki) {
      const r = await iyz.tahsil(env, s.odeme_ref, anlasma);
      ifadeler.push(env.DB.prepare("INSERT INTO odeme (id,siparis_id,kullanici_id,saglayici_id,tur,tutar,durum,ham,zaman) VALUES (?,?,?,?,'tahsil',?,'basarili',?,?)").bind(kimlik('o_'), s.id, s.musteri_id, s.odeme_ref, anlasma, JSON.stringify({ deneme: !!r.deneme }), simdi()));
    }
    ifadeler.push(...defterIfadeleri(env, [['iyzico:alacak', anlasma], ['ek:' + s.id, mesafe + degisim], ['kurye:' + s.kurye_id, -kuryePay], ['kapi:komisyon', -kapiPay]], 'Teslim ' + s.kod, s.id));
  } else if (s.odeme_yontemi === 'cuzdan') {
    const bloke = -(await bakiye(env, 'bloke:' + s.id));
    ifadeler.push(...defterIfadeleri(env, [['bloke:' + s.id, bloke], ['musteri:' + s.musteri_id, -(bloke - anlasma)], ['ek:' + s.id, mesafe + degisim], ['kurye:' + s.kurye_id, -kuryePay], ['kapi:komisyon', -kapiPay]], 'Teslim ' + s.kod + ' (cüzdan)', s.id));
  } else {
    // Nakit: kurye anlaşmayı müşteriden aldı; KAPI payı kuryenin borcuna yazılır
    ifadeler.push(...defterIfadeleri(env, [['kurye-nakit:' + s.kurye_id, anlasma], ['ek:' + s.id, mesafe + degisim], ['kurye:' + s.kurye_id, -kuryePay], ['kapi:komisyon', -kapiPay]], 'Teslim ' + s.kod + ' (nakit)', s.id));
    ifadeler.push(env.DB.prepare('UPDATE kurye SET nakit_borc=nakit_borc+? WHERE kullanici_id=?').bind(Math.max(0, anlasma - (kuryePay - degisim - mesafe)), s.kurye_id));
  }
  ifadeler.unshift(env.DB.prepare("UPDATE siparis SET odeme_durum='tahsil', durum=?, guncelleme=? WHERE id=? AND durum IN ('teslimde','alindi')").bind(yeniDurum, simdi(), s.id));
  ifadeler.push(env.DB.prepare('UPDATE kullanici SET tamamlanan=tamamlanan+1 WHERE id IN (?,?)').bind(s.musteri_id, s.kurye_id));
  if (s.gecis_ucret && s.gecis) ifadeler.push(env.DB.prepare("INSERT INTO gecis_kaydi (id,kurye_id,siparis_id,gecis,tutar,kaynak,durum,zaman) VALUES (?,?,?,?,?,'gps','onay',?)").bind(kimlik('g_'), s.kurye_id, s.id, s.gecis, s.gecis_ucret, simdi()));
  await env.DB.batch(ifadeler);
  await bonusKontrol(env, s.kurye_id).catch(e => console.error('bonus', e));
  await olayYaz(env, s.id, 'para', { tahsil: anlasma / 100, ekMesafe: mesafe / 100, degisimUcreti: degisim / 100, kuryePay: kuryePay / 100, kapiPay: kapiPay / 100, yontem: s.odeme_yontemi }, 'sistem');
}

/* ---------------- İptal ve red ---------------- */
siparis.post('/:id/iptal', async c => {
  const s = await siparisGetir(c.env, c.req.param('id')), k = c.get('kul'), b = await json<any>(c as Ctx).catch(() => ({}));
  if (!sahibiMi(k, s) && k.rol !== 'admin' && k.rol !== 'operator') throw hata(404, 'Sipariş bulunamadı.');
  if (!['odeme', 'planli', 'havuz', 'eslesti'].includes(s.durum)) throw hata(409, 'Paket alındıktan sonra iptal edilemez. Adres değiştir ya da destekle görüş.');
  // Kurye yola çıktıysa yol ücreti: liste fiyatının %20'si, en az 40 TL, kuryeye kesintisiz
  const yolUcreti = s.durum === 'eslesti' ? Math.max(TL(40), Math.round(s.fiyat * 0.2 / 500) * 500) : 0;
  await guncelle(c.env, s.id, { durum: 'iptal', iptal_neden: String(b.neden || 'müşteri iptal etti').slice(0, 200) }, s.durum);
  await iadeVeYolUcreti(c.env, s, yolUcreti);
  await olayYaz(c.env, s.id, 'iptal', { neden: b.neden, yolUcreti: yolUcreti / 100 }, k.id);
  await odaYayini(c.env, s.id, { tur: 'durum', durum: 'iptal' });
  return c.json({ tamam: true, yolUcreti: yolUcreti / 100 });
});

/** Kurye paketi taşımayı reddeder (yasaklı şüphesi, beyandan ağır...). Puanı düşmez, yol ücreti alır. */
siparis.post('/:id/reddet', rolGerek('kurye') as any, async c => {
  const s = await siparisGetir(c.env, c.req.param('id')), k = c.get('kul'), b = await json<any>(c as Ctx);
  if (!kuryesiMi(k, s) || !['alista', 'eslesti'].includes(s.durum)) throw hata(409, 'Bu aşamada reddedilemez.');
  const yolUcreti = Math.max(TL(40), Math.round(s.fiyat * 0.2 / 500) * 500);
  await guncelle(c.env, s.id, { durum: 'iptal', iptal_neden: 'kurye reddetti: ' + String(b.neden || '').slice(0, 120) }, ['alista', 'eslesti']);
  await iadeVeYolUcreti(c.env, s, yolUcreti);
  await olayYaz(c.env, s.id, 'kurye-reddetti', { neden: b.neden, yolUcreti: yolUcreti / 100 }, k.id);
  await odaYayini(c.env, s.id, { tur: 'durum', durum: 'iptal' });
  return c.json({ tamam: true });
});

async function iadeVeYolUcreti(env: Env, s: any, yol: number) {
  const ifadeler: D1PreparedStatement[] = [];
  if (s.odeme_yontemi === 'kart' && s.odeme_durum === 'bloke') {
    if (yol) { await iyz.tahsil(env, s.odeme_ref, yol); ifadeler.push(...defterIfadeleri(env, [['iyzico:alacak', yol], ['kurye:' + s.kurye_id, -yol]], 'Yol ücreti ' + s.kod, s.id)) }
    else await iyz.blokeBirak(env, s.odeme_ref);
    ifadeler.push(env.DB.prepare("UPDATE siparis SET odeme_durum=? WHERE id=?").bind(yol ? 'kismi-iade' : 'iade', s.id));
  } else if (s.odeme_yontemi === 'cuzdan') {
    const bloke = -(await bakiye(env, 'bloke:' + s.id));
    ifadeler.push(...defterIfadeleri(env, [['bloke:' + s.id, bloke], ['musteri:' + s.musteri_id, -(bloke - yol)], ...(yol ? [['kurye:' + s.kurye_id, -yol] as [string, number]] : [])], 'İptal ' + s.kod, s.id));
  } else if (yol) {
    // Nakit siparişte yol ücreti müşteriden alınamadı: KAPI karşılar, müşteri hesabına borç yazılır
    ifadeler.push(...defterIfadeleri(env, [['musteri-borc:' + s.musteri_id, yol], ['kurye:' + s.kurye_id, -yol]], 'Yol ücreti (nakit) ' + s.kod, s.id));
  }
  if (ifadeler.length) await env.DB.batch(ifadeler);
}

/* ---------------- Teslim adresi değişikliği ---------------- */
async function adresHesap(env: Env, s: any, yeni: any) {
  const ekler = JSON.parse(s.ekler_json || '{}');
  const ortak = { kg: s.kg, tur: s.paket_tur, ekspres: !!s.ekspres, havuz: !!ekler.havuz, araDuraklar: ekler.araDurak || [], arac: s.arac };
  const alindi = ['alindi', 'teslimde'].includes(s.durum);
  const eski = await tekFiyat(env, { ...ortak, alis: { lat: s.alis_lat, lng: s.alis_lng }, teslim: { lat: s.teslim_lat, lng: s.teslim_lng }, gecis: s.gecis });
  const yen = await tekFiyat(env, { ...ortak, alis: { lat: s.alis_lat, lng: s.alis_lng }, teslim: { lat: yeni.lat, lng: yeni.lng }, gecis: yeni.gecis || s.gecis });
  if (yen.engel) throw hata(400, 'Yeni adres bu araçla olmaz: ' + yen.engel);
  const K = await kurallar(env);
  return { alindi, eski: eski.fiyat, yeni: yen.fiyat, gecis: yen.gecis, gecisUcret: yen.gecisUcret, yagisFark: yen.yagisFark, km: yen.km, gecisler: yen.gecisler, gecisGerek: yen.gecisGerek, ...adresFark(K, eski.fiyat, yen.fiyat, alindi) };
}
siparis.post('/:id/adres/hesapla', async c => {
  const s = await siparisGetir(c.env, c.req.param('id')), k = c.get('kul');
  if (!sahibiMi(k, s)) throw hata(404, 'Sipariş bulunamadı.');
  return c.json(await adresHesap(c.env, s, (await json<any>(c as Ctx)).yeni));
});
siparis.post('/:id/adres', async c => {
  const s = await siparisGetir(c.env, c.req.param('id')), k = c.get('kul'), b = await json<any>(c as Ctx), K = await kurallar(c.env);
  if (!sahibiMi(k, s)) throw hata(404, 'Sipariş bulunamadı.');
  if (!['eslesti', 'alista', 'alindi', 'teslimde'].includes(s.durum)) throw hata(409, 'Bu aşamada adres değişmez.');
  const onceki = await c.env.DB.prepare("SELECT COUNT(*) n FROM adres_degisim WHERE siparis_id=? AND durum IN ('onay','bekliyor')").bind(s.id).first<any>();
  if (K.adres.birKez && onceki.n) throw hata(409, 'Adres bir kez değiştirilebilir.');
  const h = await adresHesap(c.env, s, b.yeni), id = kimlik('a_');
  await c.env.DB.prepare('INSERT INTO adres_degisim (id,siparis_id,eski_metin,yeni_metin,yeni_lat,yeni_lng,yeni_gecis,yeni_gecis_ucret,yeni_yagis,yeni_km,alindi,eski_fiyat,yeni_fiyat,mesafe,ucret,iade,toplam,zaman) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind(id, s.id, s.teslim_metin, String(b.yeni.metin), b.yeni.lat, b.yeni.lng, h.gecis, TL(h.gecisUcret), TL(h.yagisFark), h.km, h.alindi ? 1 : 0, h.eski, h.yeni, h.mesafe, h.ucret, h.iade, h.toplam, simdi()).run();
  await olayYaz(c.env, s.id, 'adres-istendi', { eskiAdres: s.teslim_metin, yeniAdres: b.yeni.metin, ...h, gecisler: undefined }, k.id);
  await odaYayini(c.env, s.id, { tur: 'adres', id });
  if (s.kurye_id) await bildir(c.env, s.kurye_id, 'Adres değişikliği isteği', s.kod + ': yeni adres ' + b.yeni.metin);
  return c.json({ id, ...h });
});
/** Kurye onaylarsa fark tahsil edilir (ya da iade). Reddederse hiçbir şey çekilmez. */
siparis.post('/:id/adres/:aid/karar', rolGerek('kurye') as any, async c => {
  const s = await siparisGetir(c.env, c.req.param('id')), k = c.get('kul'), b = await json<any>(c as Ctx);
  if (!kuryesiMi(k, s)) throw hata(404, 'Sipariş bulunamadı.');
  const a = await c.env.DB.prepare("SELECT * FROM adres_degisim WHERE id=? AND siparis_id=? AND durum='bekliyor'").bind(c.req.param('aid'), s.id).first<any>();
  if (!a) throw hata(409, 'Bekleyen istek yok.');
  if (!b.onay) {
    await c.env.DB.prepare("UPDATE adres_degisim SET durum='red',karar_zaman=? WHERE id=?").bind(simdi(), a.id).run();
    await olayYaz(c.env, s.id, 'adres-reddedildi', {}, k.id);
    await odaYayini(c.env, s.id, { tur: 'adres', id: a.id, karar: 'red' });
    return c.json({ tamam: true });
  }
  const ek = TL(Math.max(0, a.toplam));
  if (ek > 0) await ekOdeme(c.env, s, ek, 'Adres değişikliği ' + s.kod);
  // Alım öncesi ucuzlama: teslimde blokeden daha az tahsil edilir (paraKapat'ta iade düşülür)
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE adres_degisim SET durum='onay',karar_zaman=? WHERE id=?").bind(simdi(), a.id),
    c.env.DB.prepare('UPDATE siparis SET teslim_metin=?,teslim_lat=?,teslim_lng=?,gecis=?,gecis_ucret=?,yagis_fark=?,km=?,ekstra=ekstra+?,guncelleme=? WHERE id=?').bind(a.yeni_metin, a.yeni_lat, a.yeni_lng, a.yeni_gecis, a.yeni_gecis_ucret, a.yeni_yagis, a.yeni_km, TL(a.toplam), simdi(), s.id)]);
  await olayYaz(c.env, s.id, 'adres-onaylandi', { eski: a.eski_metin, yeni: a.yeni_metin, eskiFiyat: a.eski_fiyat, yeniFiyat: a.yeni_fiyat, mesafe: a.mesafe, ucret: a.ucret, iade: a.iade, toplam: a.toplam }, k.id);
  await odaYayini(c.env, s.id, { tur: 'adres', id: a.id, karar: 'onay' });
  return c.json({ tamam: true });
});

/** Ek tahsilat: kartta kayıtlı kartla, cüzdanda bakiyeden, nakitte kuryenin alacağına eklenir. */
export async function ekOdeme(env: Env, s: any, tutar: number, aciklama: string) {
  if (s.odeme_yontemi === 'kart') {
    const m = await env.DB.prepare('SELECT * FROM kullanici WHERE id=?').bind(s.musteri_id).first<any>();
    if (!iyz.denemeKipi(env) && (!m.iyzico_kart_anahtari || !s.kart_jetonu)) throw hata(402, 'Kayıtlı kart yok. Müşteri farkı uygulamadan ödemeli.');
    const r = await iyz.ekTahsilat(env, { siparisId: s.id, tutar, aciklama, kartAnahtari: m.iyzico_kart_anahtari, kartJetonu: s.kart_jetonu, alici: { id: m.id, ad: m.ad || 'KAPI Müşteri', telefon: m.telefon, adres: s.alis_metin, ip: '85.0.0.1' } });
    await env.DB.batch([
      env.DB.prepare("INSERT INTO odeme (id,siparis_id,kullanici_id,saglayici_id,tur,tutar,durum,ham,zaman) VALUES (?,?,?,?,'ek',?,'basarili',?,?)").bind(kimlik('o_'), s.id, s.musteri_id, r.paymentId, tutar, JSON.stringify({ aciklama }), simdi()),
      ...defterIfadeleri(env, [['iyzico:alacak', tutar], ['ek:' + s.id, -tutar]], aciklama, s.id)]);
  } else if (s.odeme_yontemi === 'cuzdan') {
    if (-(await bakiye(env, 'musteri:' + s.musteri_id)) < tutar) throw hata(402, 'Müşterinin cüzdan bakiyesi yetmiyor.');
    await env.DB.batch(defterIfadeleri(env, [['musteri:' + s.musteri_id, tutar], ['ek:' + s.id, -tutar]], aciklama, s.id));
  } else {
    await env.DB.batch(defterIfadeleri(env, [['kurye-nakit:' + s.kurye_id, tutar], ['ek:' + s.id, -tutar]], aciklama + ' (nakit, kurye teslimde alır)', s.id));
  }
}

/* ---------------- Hasar ve puan ---------------- */
siparis.post('/:id/hasar', async c => {
  const s = await siparisGetir(c.env, c.req.param('id')), k = c.get('kul'), b = await json<any>(c as Ctx);
  if (!sahibiMi(k, s)) throw hata(404, 'Sipariş bulunamadı.');
  if (!['teslim', 'emanet'].includes(s.durum)) throw hata(409, 'Hasar teslimden sonra bildirilir.');
  if (simdi() - s.guncelleme > 24 * 3600_000) throw hata(409, 'Hasar teslimden sonraki 24 saat içinde bildirilir.');
  const var_ = await c.env.DB.prepare('SELECT id FROM hasar WHERE siparis_id=?').bind(s.id).first();
  if (var_) throw hata(409, 'Bu sipariş için dosya zaten açık.');
  const id = 'HD-' + rastgeleSayi(5);
  await c.env.DB.prepare('INSERT INTO hasar (id,siparis_id,musteri_id,tur,aciklama,zaman) VALUES (?,?,?,?,?,?)').bind(id, s.id, k.id, String(b.tur || 'hasar'), String(b.aciklama || '').slice(0, 1000), simdi()).run();
  await olayYaz(c.env, s.id, 'hasar-bildirildi', { dosya: id, tur: b.tur }, k.id);
  return c.json({ id, kararSure: '72 saat' });
});
siparis.post('/:id/puan', async c => {
  const s = await siparisGetir(c.env, c.req.param('id')), k = c.get('kul'), b = await json<any>(c as Ctx);
  if (!['teslim', 'emanet'].includes(s.durum)) throw hata(409, 'Teslimden sonra puanlanır.');
  const alan = sahibiMi(k, s) ? s.kurye_id : kuryesiMi(k, s) ? s.musteri_id : null;
  if (!alan) throw hata(404, 'Sipariş bulunamadı.');
  const y = Math.max(1, Math.min(5, Math.round(Number(b.yildiz))));
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO puan (id,siparis_id,veren_id,alan_id,yildiz,etiketler,zaman) VALUES (?,?,?,?,?,?,?)').bind(kimlik('p_'), s.id, k.id, alan, y, JSON.stringify((b.etiketler || []).slice(0, 8)), simdi()),
    c.env.DB.prepare('UPDATE kullanici SET puan=(puan*puan_sayi+?)/(puan_sayi+1), puan_sayi=puan_sayi+1 WHERE id=?').bind(y, alan)]);
  return c.json({ tamam: true });
});

/* ---------------- İş içi yazışma: numara paylaşılmaz, mesajlar kalıcıdır ---------------- */
const numaraGizle = (t: string) => t.replace(/(\+?\d[\d\s().-]{8,}\d)/g, '[numara gizlendi]').replace(/\S+@\S+\.\S+/g, '[e-posta gizlendi]');
siparis.get('/:id/mesaj', async c => {
  const s = await siparisGetir(c.env, c.req.param('id')), k = c.get('kul');
  if (!(sahibiMi(k, s) || kuryesiMi(k, s) || k.rol === 'admin' || k.rol === 'operator')) throw hata(404, 'Sipariş bulunamadı.');
  return c.json((await c.env.DB.prepare('SELECT id,rol,metin,zaman,gonderen_id=? ben FROM mesaj WHERE siparis_id=? ORDER BY id').bind(k.id, s.id).all()).results);
});
siparis.post('/:id/mesaj', async c => {
  const s = await siparisGetir(c.env, c.req.param('id')), k = c.get('kul'), b = await json<any>(c as Ctx);
  const rol = sahibiMi(k, s) ? 'musteri' : kuryesiMi(k, s) ? 'kurye' : (k.rol === 'admin' || k.rol === 'operator') ? 'destek' : null;
  if (!rol) throw hata(404, 'Sipariş bulunamadı.');
  if (!s.kurye_id || ['iptal'].includes(s.durum)) throw hata(409, 'Yazışma kurye eşleşince açılır.');
  if (['teslim', 'emanet'].includes(s.durum) && simdi() - s.guncelleme > 24 * 3600_000) throw hata(409, 'Yazışma teslimden 24 saat sonra kapanır.');
  const metin = numaraGizle(String(b.metin || '').trim().slice(0, 500));
  if (!metin) throw hata(400, 'Mesaj boş.');
  await c.env.DB.prepare('INSERT INTO mesaj (siparis_id,gonderen_id,rol,metin,zaman) VALUES (?,?,?,?,?)').bind(s.id, k.id, rol, metin, simdi()).run();
  await odaYayini(c.env, s.id, { tur: 'mesaj' });
  const alan = rol === 'musteri' ? s.kurye_id : s.musteri_id;
  if (alan) await bildir(c.env, alan, s.kod + ' · yeni mesaj', metin.slice(0, 80));
  return c.json({ tamam: true, metin });
});

/* ---------------- Fotoğraf ---------------- */
siparis.post('/:id/foto', async c => {
  const s = await siparisGetir(c.env, c.req.param('id')), k = c.get('kul');
  if (!gorebilir(k, s) || (k.rol === 'kurye' && !kuryesiMi(k, s))) throw hata(404, 'Sipariş bulunamadı.');
  const form = await c.req.formData(), dosya = form.get('dosya') as unknown as File | null, tur = String(form.get('tur') || '');
  if (!dosya || !['alis', 'teslim', 'hasar', 'gecis-fis'].includes(tur)) throw hata(400, 'Fotoğraf ve tür gerekli.');
  if (dosya.size > 8 * 1024 * 1024) throw hata(413, 'Fotoğraf 8 MB\'ı geçmesin.');
  if (!/^image\/(jpeg|png|webp|heic)$/.test(dosya.type)) throw hata(415, 'Fotoğraf JPEG, PNG ya da WEBP olmalı.');
  const id = kimlik('f_'), anahtar = 'siparis/' + s.id + '/' + tur + '-' + id;
  await c.env.FOTO.put(anahtar, dosya.stream(), { httpMetadata: { contentType: dosya.type } });
  const lat = Number(form.get('lat')) || null, lng = Number(form.get('lng')) || null;
  await c.env.DB.prepare('INSERT INTO foto (id,siparis_id,kullanici_id,tur,r2,lat,lng,zaman) VALUES (?,?,?,?,?,?,?,?)').bind(id, s.id, k.id, tur, anahtar, lat, lng, simdi()).run();
  await olayYaz(c.env, s.id, 'foto-' + tur, { foto: id, konum: lat ? [lat, lng] : null, boyut: dosya.size }, k.id);
  return c.json({ id });
});
siparis.get('/:id/foto/:fid', async c => {
  const s = await siparisGetir(c.env, c.req.param('id')), k = c.get('kul');
  if (!gorebilir(k, s)) throw hata(404, 'Bulunamadı.');
  const f = await c.env.DB.prepare('SELECT r2 FROM foto WHERE id=? AND siparis_id=?').bind(c.req.param('fid'), s.id).first<any>();
  const o = f && await c.env.FOTO.get(f.r2);
  if (!o) throw hata(404, 'Bulunamadı.');
  return new Response(o.body, { headers: { 'content-type': o.httpMetadata?.contentType || 'image/jpeg', 'cache-control': 'private, max-age=3600' } });
});
