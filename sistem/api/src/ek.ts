/* Ek modüller: özel kurye, iş makinesi, tekrarlayan gönderi, cüzdan, iş müşterisi, adres defteri,
   alıcı sayfası, ödeme dönüşü, WhatsApp kod hattı, herkese açık kural/hava. */
import { Hono } from 'hono';
import { Env, Kul, Ctx, simdi, kimlik, hata, json, TL, siparisKodu, rastgeleSayi, hmacHex } from './ortak';
import { kurallar, olayYaz, defterIfadeleri, bakiye, havaDurumu, odaYayini, rota } from './servis';
import { yetki, rolGerek } from './giris';
import { siparisGetir, blokeTamam } from './siparis';
import { kosulOku } from './hesap';
import { ARAC } from './fiyat';
import * as iyz from './iyzico';

type H = Hono<{ Bindings: Env; Variables: { kul: Kul } }>;

/* ================= Herkese açık ================= */
export const acik: H = new Hono();
acik.get('/kurallar', async c => c.json(await kurallar(c.env)));
acik.get('/kosul', async c => c.json(await kosulOku(c.env)));
acik.get('/hava', async c => c.json(await havaDurumu()));
acik.get('/emanet', async c => c.json((await c.env.DB.prepare('SELECT kod,ad,lat,lng FROM emanet_nokta WHERE aktif=1').all()).results));

/** Alıcı sayfası: uygulamasız takip. Bağlantıdaki imza olmadan bilgi verilmez. */
export const aliciImza = async (env: Env, id: string) => (await hmacHex((env.IYZICO_GIZLI || 'kapi') + ':alici', id)).slice(0, 16);
acik.get('/alici/:kod', async c => {
  const s = await siparisGetir(c.env, c.req.param('kod'));
  if (new URL(c.req.url).searchParams.get('i') !== await aliciImza(c.env, s.id)) throw hata(404, 'Bulunamadı.');
  const k = s.kurye_id ? await c.env.DB.prepare('SELECT u.ad,k.arac,k.plaka FROM kullanici u JOIN kurye k ON k.kullanici_id=u.id WHERE u.id=?').bind(s.kurye_id).first<any>() : null;
  return c.json({ kod: s.kod, durum: s.durum, teslim: s.teslim_metin, kurye: k ? { ad: String(k.ad).split(' ')[0], arac: k.arac, plaka: k.plaka } : null, cevap: s.yol_durum, nakitAlici: s.odeme_yontemi === 'nakit-alici' ? (s.fiyat || s.liste_fiyat) / 100 : null });
});
acik.post('/alici/:kod/cevap', async c => {
  const s = await siparisGetir(c.env, c.req.param('kod')), b = await json<any>(c as Ctx);
  if (b.i !== await aliciImza(c.env, s.id)) throw hata(404, 'Bulunamadı.');
  if (!['evde', 'kapici', 'emanet'].includes(b.cevap)) throw hata(400, 'Cevap geçersiz.');
  await c.env.DB.prepare('UPDATE siparis SET yol_durum=?,guncelleme=? WHERE id=?').bind(b.cevap, simdi(), s.id).run();
  await olayYaz(c.env, s.id, 'alici-cevap', { cevap: b.cevap }, 'alici');
  await odaYayini(c.env, s.id, { tur: 'alici', cevap: b.cevap });
  return c.json({ tamam: true });
});

/** iyzico ödeme formu dönüşü (tarayıcı buraya POST eder). */
acik.post('/odeme/donus', async c => {
  const f = await c.req.parseBody(), token = String(f.token || '');
  const r = await iyz.formSonucu(c.env, token);
  const kayit = await c.env.DB.prepare("SELECT * FROM odeme WHERE saglayici_id=? AND durum='baslatildi'").bind(token).first<any>();
  if (!kayit) throw hata(404, 'Ödeme kaydı yok.');
  const yer = c.env.WEB_KOK || '';
  if (r.paymentStatus !== 'SUCCESS') {
    await c.env.DB.prepare("UPDATE odeme SET durum='hata',ham=? WHERE id=?").bind(JSON.stringify({ hata: r.errorMessage }), kayit.id).run();
    return c.redirect(yer + '/musteri.html#odeme-hata', 303);
  }
  if (r.cardUserKey) await c.env.DB.prepare('UPDATE kullanici SET iyzico_kart_anahtari=? WHERE id=?').bind(r.cardUserKey, kayit.kullanici_id).run();
  if (kayit.tur === 'bloke') await blokeTamam(c.env, kayit.siparis_id, r.paymentId, r.cardToken || null);
  else if (kayit.tur === 'tahsil' && !kayit.siparis_id) {           // cüzdan yükleme
    await c.env.DB.batch([c.env.DB.prepare("UPDATE odeme SET durum='basarili',saglayici_id=? WHERE id=?").bind(r.paymentId, kayit.id), ...defterIfadeleri(c.env, [['iyzico:alacak', kayit.tutar], ['musteri:' + kayit.kullanici_id, -kayit.tutar]], 'Cüzdana yükleme')]);
  }
  return c.redirect(yer + '/musteri.html#odeme-tamam', 303);
});

/** WhatsApp kod hattı (Meta Cloud API). Müşteri gönderi kodunu yazar, durum döner; kuryenin numarası paylaşılmaz. */
acik.get('/wa', c => {
  const u = new URL(c.req.url);
  return u.searchParams.get('hub.verify_token') === c.env.WA_DOGRULAMA ? c.text(u.searchParams.get('hub.challenge') || '') : c.text('hayır', 403);
});
acik.post('/wa', async c => {
  const b = await c.req.json<any>().catch(() => ({}));
  const m = b?.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
  if (!m?.text?.body) return c.json({ tamam: true });
  const kod = (m.text.body.toUpperCase().match(/KP-?\d{4}-?\d{4}/) || [])[0]?.replace(/^KP-?(\d{4})-?(\d{4})$/, 'KP-$1-$2');
  let cevap = 'Merhaba, gönderi kodunu yaz (örn. KP-4821-7745). Kod SMS ile ve uygulamada.';
  if (kod) {
    const s = await c.env.DB.prepare('SELECT durum,teslim_metin,dk FROM siparis WHERE kod=?').bind(kod).first<any>();
    const d: Record<string, string> = { odeme: 'ödeme bekleniyor', planli: 'planlı', havuz: 'kurye aranıyor', eslesti: 'kurye alışa gidiyor', alista: 'kurye alışta', alindi: 'paket yolda', teslimde: 'kurye kapıda', teslim: 'teslim edildi', emanet: 'emanet noktasında', iptal: 'iptal edildi' };
    cevap = s ? kod + ': ' + (d[s.durum] || s.durum) + '. Canlı takip uygulamada ve alıcı bağlantısında.' : 'Bu kodla gönderi bulamadım. Kodu kontrol eder misin?';
  }
  await c.env.DB.prepare('INSERT INTO wa_sorgu (telefon,kod,cevap,zaman) VALUES (?,?,?,?)').bind(m.from, kod || null, cevap, simdi()).run();
  if (c.env.WA_JETON && c.env.WA_NUMARA_ID) await fetch('https://graph.facebook.com/v20.0/' + c.env.WA_NUMARA_ID + '/messages', { method: 'POST', headers: { authorization: 'Bearer ' + c.env.WA_JETON, 'content-type': 'application/json' }, body: JSON.stringify({ messaging_product: 'whatsapp', to: m.from, text: { body: cevap } }) }).catch(() => null);
  return c.json({ tamam: true });
});

/* ================= Giriş gerektirenler ================= */
export const ek: H = new Hono();
ek.use('*', yetki as any);

ek.get('/ben', async c => c.json(await c.env.DB.prepare('SELECT id,ad,telefon,rol,puan,tamamlanan,is_musterisi,fatura_tipi,unvan,vkn FROM kullanici WHERE id=?').bind(c.get('kul').id).first()));
ek.put('/ben', async c => {
  const b = await json<any>(c as Ctx);
  await c.env.DB.prepare('UPDATE kullanici SET ad=COALESCE(?,ad), is_musterisi=COALESCE(?,is_musterisi), fatura_tipi=COALESCE(?,fatura_tipi), unvan=COALESCE(?,unvan), vkn=COALESCE(?,vkn) WHERE id=?')
    .bind(b.ad ?? null, b.isMusterisi == null ? null : b.isMusterisi ? 1 : 0, ['ay', 'gonderi'].includes(b.faturaTipi) ? b.faturaTipi : null, b.unvan ?? null, b.vkn ?? null, c.get('kul').id).run();
  return c.json({ tamam: true, not: 'Fatura aylık da olsa her gönderinin ödemesi o gün alınır; vadeli ödeme yok.' });
});
ek.post('/cihaz', async c => {
  const b = await json<any>(c as Ctx);
  await c.env.DB.prepare('INSERT OR REPLACE INTO bildirim_cihaz (kullanici_id,jeton,platform,zaman) VALUES (?,?,?,?)').bind(c.get('kul').id, String(b.jeton), String(b.platform || 'web'), simdi()).run();
  return c.json({ tamam: true });
});

/* Adres defteri */
ek.get('/adres', async c => c.json((await c.env.DB.prepare('SELECT * FROM adres WHERE kullanici_id=?').bind(c.get('kul').id).all()).results));
ek.post('/adres', async c => {
  const b = await json<any>(c as Ctx), id = kimlik('ad_');
  if (!b.metin || b.lat == null) throw hata(400, 'Adres ve konum gerekli.');
  await c.env.DB.prepare('INSERT INTO adres (id,kullanici_id,etiket,metin,lat,lng,tarif) VALUES (?,?,?,?,?,?,?)').bind(id, c.get('kul').id, b.etiket || null, b.metin, b.lat, b.lng, b.tarif || null).run();
  return c.json({ id });
});
ek.delete('/adres/:id', async c => { await c.env.DB.prepare('DELETE FROM adres WHERE id=? AND kullanici_id=?').bind(c.req.param('id'), c.get('kul').id).run(); return c.json({ tamam: true }) });

/* Cüzdan */
ek.get('/cuzdan', async c => {
  const k = c.get('kul');
  const h = (await c.env.DB.prepare('SELECT tutar,aciklama,siparis_id,zaman FROM defter WHERE hesap=? ORDER BY sira DESC LIMIT 50').bind('musteri:' + k.id).all<any>()).results.map(x => ({ ...x, tutar: -x.tutar / 100 }));
  return c.json({ bakiye: -(await bakiye(c.env, 'musteri:' + k.id)) / 100, hareket: h });
});
ek.post('/cuzdan/yukle', rolGerek('musteri') as any, async c => {
  const k = c.get('kul'), b = await json<any>(c as Ctx), tutar = TL(Math.round(Number(b.tutar)));
  if (!(tutar >= TL(50) && tutar <= TL(10000))) throw hata(400, '50 ile 10.000 TL arası yükle.');
  const id = kimlik('y_');
  const r = await iyz.blokeBaslat(c.env, { siparisId: id, tutar, donus: new URL('/odeme/donus', c.req.url).toString(), alici: { id: k.id, ad: k.ad, telefon: k.telefon, adres: 'İstanbul', ip: c.req.header('cf-connecting-ip') || '85.0.0.1' }, kalemler: [{ id, ad: 'KAPI cüzdan', tutar }] });
  await c.env.DB.prepare("INSERT INTO odeme (id,kullanici_id,saglayici_id,tur,tutar,durum,zaman) VALUES (?,?,?,'tahsil',?,'baslatildi',?)").bind(id, k.id, r.token, tutar, simdi()).run();
  if (r.deneme) {
    await c.env.DB.batch([c.env.DB.prepare("UPDATE odeme SET durum='basarili' WHERE id=?").bind(id), ...defterIfadeleri(c.env, [['iyzico:alacak', tutar], ['musteri:' + k.id, -tutar]], 'Cüzdana yükleme (deneme)')]);
    return c.json({ tamam: true, deneme: true });
  }
  return c.json({ odemeFormu: r.checkoutFormContent, odemeSayfasi: r.paymentPageUrl });
});

/* Özel kurye: saatlik kiralama. Kurye o süre sadece bu müşterinin işlerini yapar. */
const OZEL: Record<string, [number, number]> = { motor: [350, 9], oto: [550, 14], minivan: [750, 18], panel: [950, 22], panelxl: [1100, 26], kamyonet: [1200, 30], kamyon6: [1600, 35] };
ek.get('/ozel/tarife', c => c.json(Object.entries(OZEL).map(([k, [s, a]]) => ({ arac: k, ad: ARAC[k as keyof typeof ARAC].n, saatlik: s, asanKm: a, kmHakki: 25 }))));
ek.post('/ozel', rolGerek('musteri') as any, async c => {
  const k = c.get('kul'), b = await json<any>(c as Ctx), K = await kurallar(c.env), t = OZEL[b.arac];
  if (!t) throw hata(400, 'Bu araçla özel kurye yok.');
  const saat = Math.max(2, Math.min(12, Math.round(Number(b.saat) || 0)));
  const bas = Number(b.baslangic) || simdi();
  const h = new Date(bas + 3 * 3600_000).getUTCHours();
  const e = K.arac[b.arac as keyof typeof K.arac]?.agir && K.agirYasak.some(([x, y]) => h >= x && h < y) ? 'ağır vasıta yasak saati' : '';
  if (e) throw hata(400, e);
  const id = kimlik('s_'), kod = siparisKodu(), z = simdi(), tutar = TL(t[0] * saat);
  await c.env.DB.batch([
    c.env.DB.prepare(`INSERT INTO siparis (id,kod,tip,musteri_id,durum,arac,paket_tur,kg,alis_metin,alis_lat,alis_lng,teslim_metin,teslim_lat,teslim_lng,km,dk,mod,liste_fiyat,fiyat,odeme_yontemi,planli,olusturma,guncelleme)
      VALUES (?,?,'ozel',?,'odeme',?,'Özel kurye',0,?,?,?,?,?,?,0,?,'sabit',?,?,'kart',?,?,?)`).bind(id, kod, k.id, b.arac, b.konum.metin, b.konum.lat, b.konum.lng, b.konum.metin, b.konum.lat, b.konum.lng, saat * 60, tutar, tutar, bas, z, z),
    c.env.DB.prepare('INSERT INTO ozel_kurye (id,siparis_id,baslangic,saat,saatlik,asan_km,km_hakki) VALUES (?,?,?,?,?,?,?)').bind(kimlik('oz_'), id, bas, saat, TL(t[0]), TL(t[1]), 25 * saat)]);
  await olayYaz(c.env, id, 'ozel-acildi', { arac: b.arac, saat, saatlik: t[0] }, k.id);
  const r = await iyz.blokeBaslat(c.env, { siparisId: id, tutar, donus: new URL('/odeme/donus', c.req.url).toString(), alici: { id: k.id, ad: k.ad, telefon: k.telefon, adres: b.konum.metin, ip: c.req.header('cf-connecting-ip') || '85.0.0.1' }, kalemler: [{ id, ad: 'Özel kurye ' + saat + ' saat', tutar }] });
  await c.env.DB.prepare("INSERT INTO odeme (id,siparis_id,kullanici_id,saglayici_id,tur,tutar,durum,zaman) VALUES (?,?,?,?,'bloke',?,'baslatildi',?)").bind(kimlik('o_'), id, k.id, r.token, tutar, z).run();
  if (r.deneme) { await blokeTamam(c.env, id, r.paymentId, null); return c.json({ id, kod, deneme: true }) }
  return c.json({ id, kod, odemeFormu: r.checkoutFormContent, odemeSayfasi: r.paymentPageUrl });
});

/* İş makinesi: liste fiyatı yok. Müşteri ve operatör uygulamada anlaşır; fiyat KAPI'ye kaydedilir, komisyon %10. */
ek.post('/makine', rolGerek('musteri') as any, async c => {
  const k = c.get('kul'), b = await json<any>(c as Ctx);
  if (!['forklift', 'kepce'].includes(b.tur)) throw hata(400, 'Forklift ya da kepçe.');
  const id = kimlik('s_'), kod = siparisKodu(), z = simdi();
  await c.env.DB.batch([
    c.env.DB.prepare(`INSERT INTO siparis (id,kod,tip,musteri_id,durum,arac,paket_tur,kg,alis_metin,alis_lat,alis_lng,teslim_metin,teslim_lat,teslim_lng,km,dk,mod,liste_fiyat,teklif,odeme_yontemi,planli,olusturma,guncelleme)
      VALUES (?,?,'makine',?,'havuz',?,?,0,?,?,?,?,?,?,0,?,'teklif',0,?,'kart',?,?,?)`).bind(id, kod, k.id, b.tur, String(b.isTanimi || '').slice(0, 300), b.konum.metin, b.konum.lat, b.konum.lng, b.konum.metin, b.konum.lat, b.konum.lng, (Number(b.saat) || 1) * 60, b.teklif ? TL(b.teklif) : null, Number(b.tarih) || z, z, z),
    c.env.DB.prepare('INSERT INTO makine (id,siparis_id,tur,is_tanimi,tarih,saat,musteri_teklif) VALUES (?,?,?,?,?,?,?)').bind(kimlik('m_'), id, b.tur, b.isTanimi || null, Number(b.tarih) || z, Number(b.saat) || 1, b.teklif ? TL(b.teklif) : null)]);
  await olayYaz(c.env, id, 'makine-acildi', { tur: b.tur, teklif: b.teklif }, k.id);
  return c.json({ id, kod });
});
/** Operatör teklif verir ya da müşteri karşı teklif; iki taraf aynı rakamda buluşunca anlaşma kilitlenir. */
ek.post('/makine/:id/teklif', async c => {
  const k = c.get('kul'), b = await json<any>(c as Ctx), s = await siparisGetir(c.env, c.req.param('id'));
  const m = await c.env.DB.prepare('SELECT * FROM makine WHERE siparis_id=?').bind(s.id).first<any>();
  if (!m || m.durum !== 'pazarlik') throw hata(409, 'Pazarlık açık değil.');
  const t = TL(Math.round(Number(b.tutar)));
  if (!(t > 0)) throw hata(400, 'Tutar gir.');
  const operator = k.rol === 'kurye';
  if (operator) {
    const r = await c.env.DB.prepare("SELECT arac,basvuru FROM kurye WHERE kullanici_id=?").bind(k.id).first<any>();
    if (r?.arac !== m.tur || r.basvuru !== 'onayli') throw hata(403, 'Bu iş için onaylı ' + m.tur + ' operatörü olmalısın.');
    if (s.kurye_id && s.kurye_id !== k.id) throw hata(409, 'Başka operatörle pazarlıkta.');
  } else if (s.musteri_id !== k.id) throw hata(404, 'Bulunamadı.');
  const yeni = operator ? { operator_teklif: t } : { musteri_teklif: t };
  const mt = operator ? m.musteri_teklif : t, ot = operator ? t : m.operator_teklif;
  const anlasti = mt && ot && mt === ot;
  await c.env.DB.prepare('UPDATE makine SET ' + Object.keys(yeni)[0] + '=?, anlasilan=?, durum=? WHERE id=?').bind(t, anlasti ? t : null, anlasti ? 'anlasildi' : 'pazarlik', m.id).run();
  if (operator && !s.kurye_id) await c.env.DB.prepare('UPDATE siparis SET kurye_id=? WHERE id=?').bind(k.id, s.id).run();
  if (anlasti) await c.env.DB.prepare("UPDATE siparis SET fiyat=?, durum='odeme', guncelleme=? WHERE id=?").bind(t, simdi(), s.id).run();
  await olayYaz(c.env, s.id, anlasti ? 'makine-anlasildi' : 'makine-teklif', { kim: operator ? 'operator' : 'musteri', tutar: t / 100 }, k.id);
  await odaYayini(c.env, s.id, { tur: 'teklif' });
  return c.json({ anlasildi: !!anlasti, odemeGerekli: !!anlasti });
});

/* Tekrarlayan iş gönderisi: şablon + günler + saat. Zamanlayıcı her gün siparişleri açar. */
ek.get('/plan', async c => c.json((await c.env.DB.prepare('SELECT * FROM plan WHERE musteri_id=?').bind(c.get('kul').id).all()).results));
ek.post('/plan', rolGerek('musteri') as any, async c => {
  const b = await json<any>(c as Ctx), id = kimlik('pl_');
  if (!b.sablon?.alis || !b.sablon?.teslim || !Array.isArray(b.gunler) || !/^\d{2}:\d{2}$/.test(b.saat || '')) throw hata(400, 'Şablon, günler ve saat gerekli.');
  await c.env.DB.prepare('INSERT INTO plan (id,musteri_id,sablon,gunler,saat,zaman) VALUES (?,?,?,?,?,?)').bind(id, c.get('kul').id, JSON.stringify(b.sablon), JSON.stringify(b.gunler), b.saat, simdi()).run();
  return c.json({ id });
});
ek.delete('/plan/:id', async c => { await c.env.DB.prepare('UPDATE plan SET aktif=0 WHERE id=? AND musteri_id=?').bind(c.req.param('id'), c.get('kul').id).run(); return c.json({ tamam: true }) });

/** Alıcı bağlantısı: sipariş sahibi alır, SMS/WhatsApp ile alıcıya gönderir. */
ek.get('/siparis/:id/alici-baglanti', async c => {
  const s = await siparisGetir(c.env, c.req.param('id'));
  if (s.musteri_id !== c.get('kul').id) throw hata(404, 'Bulunamadı.');
  return c.json({ baglanti: (c.env.WEB_KOK || '') + '/alici.html?k=' + s.kod + '&i=' + await aliciImza(c.env, s.id) });
});

export { rastgeleSayi, rota };
