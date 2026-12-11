/* Yönetim paneli: operasyon, kuryeler, kurallar, hasar, geçiş, muhasebe. Her yazma işlemi denetim kaydına düşer. */
import { Hono } from 'hono';
import { Env, Kul, Ctx, simdi, hata, json, TL } from './ortak';
import { kurallar, kuralOnbellekSil, zincirKontrol, olayYaz, defterIfadeleri, bildir } from './servis';
import { VARSAYILAN, birlestir } from './kural';
import { yetki, rolGerek } from './giris';
import { siparisGetir, disaVer } from './siparis';

export const panel = new Hono<{ Bindings: Env; Variables: { kul: Kul } }>();
panel.use('*', yetki as any, rolGerek('operator', 'admin') as any);
const denetim = (c: Ctx, ne: string, veri: unknown) => c.env.DB.prepare('INSERT INTO denetim (kim,ne,veri,zaman) VALUES (?,?,?,?)').bind(c.get('kul').id, ne, JSON.stringify(veri), simdi()).run();
const sadeceAdmin = rolGerek('admin') as any;

panel.get('/ozet', async c => {
  const gun = simdi() - 24 * 3600_000, q = (s: string, ...b: unknown[]) => c.env.DB.prepare(s).bind(...b).first<any>();
  const [acik, bugun, kurye, basvuru, hasar, ciro, kom] = await Promise.all([
    q("SELECT COUNT(*) n FROM siparis WHERE durum IN ('havuz','eslesti','alista','alindi','teslimde')"),
    q("SELECT COUNT(*) n FROM siparis WHERE olusturma>? AND durum IN ('teslim','emanet')", gun),
    q('SELECT COUNT(*) n FROM kurye WHERE cevrimici=1'),
    q("SELECT COUNT(*) n FROM kurye WHERE basvuru='bekliyor'"),
    q("SELECT COUNT(*) n FROM hasar WHERE durum='acik'"),
    q("SELECT COALESCE(SUM(tutar),0) t FROM defter WHERE hesap='iyzico:alacak' AND zaman>?", gun),
    q("SELECT COALESCE(SUM(tutar),0) t FROM defter WHERE hesap='kapi:komisyon' AND zaman>?", gun)]);
  return c.json({ acikSiparis: acik.n, bugunTeslim: bugun.n, cevrimiciKurye: kurye.n, bekleyenBasvuru: basvuru.n, acikHasar: hasar.n, gunlukKartCiro: ciro.t / 100, gunlukKomisyon: -kom.t / 100 });
});

panel.get('/siparis', async c => {
  const u = new URL(c.req.url), d = u.searchParams.get('durum'), ara = u.searchParams.get('ara');
  let sql = 'SELECT * FROM siparis WHERE 1=1'; const b: unknown[] = [];
  if (d) { sql += ' AND durum=?'; b.push(d) }
  if (ara) { sql += ' AND (kod LIKE ? OR alis_metin LIKE ? OR teslim_metin LIKE ?)'; b.push('%' + ara + '%', '%' + ara + '%', '%' + ara + '%') }
  const r = await c.env.DB.prepare(sql + ' ORDER BY olusturma DESC LIMIT 200').bind(...b).all<any>();
  return c.json(r.results.map(s => disaVer(s, c.get('kul'))));
});
panel.get('/siparis/:id', async c => {
  const s = await siparisGetir(c.env, c.req.param('id'));
  const olay = (await c.env.DB.prepare('SELECT * FROM olay WHERE siparis_id=? ORDER BY sira').bind(s.id).all<any>()).results.map(x => ({ ...x, veri: JSON.parse(x.veri) }));
  const odeme = (await c.env.DB.prepare('SELECT id,tur,tutar,durum,zaman FROM odeme WHERE siparis_id=?').bind(s.id).all()).results;
  const defter = (await c.env.DB.prepare('SELECT * FROM defter WHERE siparis_id=? ORDER BY sira').bind(s.id).all()).results;
  const foto = (await c.env.DB.prepare('SELECT id,tur,zaman,lat,lng FROM foto WHERE siparis_id=?').bind(s.id).all()).results;
  return c.json({ siparis: disaVer(s, c.get('kul')), karaKutu: olay, zincir: await zincirKontrol(c.env, s.id), odeme, defter, foto });
});

/* Kuryeler ve başvurular */
panel.get('/kurye', async c => {
  const r = await c.env.DB.prepare('SELECT u.id,u.ad,u.telefon,u.puan,u.puan_sayi,u.tamamlanan,u.durum,k.* FROM kurye k JOIN kullanici u ON u.id=k.kullanici_id ORDER BY k.basvuru, u.ad LIMIT 500').all();
  return c.json(r.results);
});
panel.get('/kurye/:id/belge', async c => c.json((await c.env.DB.prepare('SELECT id,tur,durum,zaman FROM belge WHERE kullanici_id=?').bind(c.req.param('id')).all()).results));
panel.get('/belge/:id', async c => {
  const b = await c.env.DB.prepare('SELECT r2 FROM belge WHERE id=?').bind(c.req.param('id')).first<any>();
  const o = b && await c.env.FOTO.get(b.r2); if (!o) throw hata(404, 'Bulunamadı.');
  return new Response(o.body, { headers: { 'content-type': o.httpMetadata?.contentType || 'application/octet-stream', 'cache-control': 'private, no-store' } });
});
panel.post('/belge/:id/karar', async c => {
  const b = await json<any>(c as Ctx);
  await c.env.DB.prepare('UPDATE belge SET durum=?,karar_veren=? WHERE id=?').bind(b.onay ? 'onayli' : 'red', c.get('kul').id, c.req.param('id')).run();
  await denetim(c as Ctx, 'belge-karar', { id: c.req.param('id'), onay: !!b.onay });
  return c.json({ tamam: true });
});
panel.post('/kurye/:id/karar', async c => {
  const b = await json<any>(c as Ctx), id = c.req.param('id');
  const karar = b.karar as string; if (!['onayli', 'red', 'askida'].includes(karar)) throw hata(400, 'Karar: onayli, red, askida');
  if (karar === 'onayli') {
    const eksik = await c.env.DB.prepare("SELECT COUNT(*) n FROM belge WHERE kullanici_id=? AND durum<>'onayli'").bind(id).first<any>();
    if (eksik.n) throw hata(409, 'Onaylanmamış belge var.');
  }
  await c.env.DB.prepare('UPDATE kurye SET basvuru=?,onaylayan=?,onay_zaman=?,cevrimici=CASE WHEN ?=\'onayli\' THEN cevrimici ELSE 0 END WHERE kullanici_id=?').bind(karar, c.get('kul').id, simdi(), karar, id).run();
  await denetim(c as Ctx, 'kurye-karar', { id, karar, not: b.not });
  await bildir(c.env, id, 'KAPI başvurun', karar === 'onayli' ? 'Onaylandı, çevrimiçi olabilirsin.' : karar === 'red' ? 'Başvurun onaylanmadı.' : 'Hesabın askıya alındı.');
  return c.json({ tamam: true });
});
panel.post('/kullanici/:id/durum', sadeceAdmin, async c => {
  const b = await json<any>(c as Ctx);
  if (!['aktif', 'askida', 'kapali'].includes(b.durum)) throw hata(400, 'Durum geçersiz.');
  await c.env.DB.prepare('UPDATE kullanici SET durum=? WHERE id=?').bind(b.durum, c.req.param('id')).run();
  if (b.durum !== 'aktif') await c.env.DB.prepare('DELETE FROM oturum WHERE kullanici_id=?').bind(c.req.param('id')).run();
  await denetim(c as Ctx, 'kullanici-durum', { id: c.req.param('id'), durum: b.durum, neden: b.neden });
  return c.json({ tamam: true });
});
panel.post('/kullanici/:id/rol', sadeceAdmin, async c => {
  const b = await json<any>(c as Ctx);
  if (!['musteri', 'kurye', 'operator', 'admin'].includes(b.rol)) throw hata(400, 'Rol geçersiz.');
  await c.env.DB.prepare('UPDATE kullanici SET rol=? WHERE id=?').bind(b.rol, c.req.param('id')).run();
  await denetim(c as Ctx, 'rol', { id: c.req.param('id'), rol: b.rol });
  return c.json({ tamam: true });
});

/* Kurallar ve yol durumu */
panel.get('/kurallar', async c => c.json(await kurallar(c.env)));
panel.put('/kurallar', sadeceAdmin, async c => {
  const b = await json<any>(c as Ctx);
  const yeni = birlestir(await kurallar(c.env), b.degisiklik || {});
  if (yeni.surum !== VARSAYILAN.surum) throw hata(400, 'Kural sürümü uyuşmuyor.');
  const son = await c.env.DB.prepare('SELECT COALESCE(MAX(surum),0) s FROM kural').first<any>();
  await c.env.DB.prepare('INSERT INTO kural (surum,veri,degistiren,zaman,not_) VALUES (?,?,?,?,?)').bind(son.s + 1, JSON.stringify(yeni), c.get('kul').id, simdi(), String(b.not || '').slice(0, 300)).run();
  kuralOnbellekSil();
  await denetim(c as Ctx, 'kurallar', { degisiklik: b.degisiklik, not: b.not });
  return c.json({ tamam: true, kayit: son.s + 1 });
});
panel.put('/yol-durumu', async c => {
  const b = await json<any>(c as Ctx), z = simdi(), kim = c.get('kul').id;
  const izinli: Record<string, (v: any) => string> = { kaza: v => v ? '1' : '0', valilik: v => v ? '1' : '0', talep: v => String(Math.max(0, Math.min(2, +v || 0))), trafik: v => String(Math.max(0, Math.min(3, +v || 0))) };
  const ifadeler = Object.entries(b).filter(([k]) => izinli[k]).map(([k, v]) => c.env.DB.prepare('INSERT OR REPLACE INTO ayar (anahtar,deger,kim,zaman) VALUES (?,?,?,?)').bind(k, izinli[k](v), kim, z));
  if (!ifadeler.length) throw hata(400, 'Değişiklik yok.');
  await c.env.DB.batch(ifadeler);
  await denetim(c as Ctx, 'yol-durumu', b);
  return c.json({ tamam: true });
});

/* Hasar dosyaları: fotoğraf karşılaştırması ve kara kutuya göre karar. Para ödenmez, karar kayda ve puana işlenir. */
panel.get('/hasar', async c => c.json((await c.env.DB.prepare("SELECT h.*,s.kod,s.kurye_id FROM hasar h JOIN siparis s ON s.id=h.siparis_id ORDER BY h.durum, h.zaman DESC LIMIT 200").all()).results));
panel.post('/hasar/:id/karar', async c => {
  const b = await json<any>(c as Ctx), h = await c.env.DB.prepare('SELECT h.*,s.kurye_id FROM hasar h JOIN siparis s ON s.id=h.siparis_id WHERE h.id=?').bind(c.req.param('id')).first<any>();
  if (!h || h.durum !== 'acik') throw hata(409, 'Dosya açık değil.');
  if (!['yol', 'gonderen', 'ortak'].includes(b.karar)) throw hata(400, 'Karar: yol, gonderen, ortak');
  const itiraz = b.karar === 'yol' ? simdi() + 24 * 3600_000 : null;
  await c.env.DB.prepare("UPDATE hasar SET durum='karar',karar=?,karar_veren=?,karar_not=?,itiraz_son=?,karar_zaman=? WHERE id=?").bind(b.karar, c.get('kul').id, String(b.not || '').slice(0, 500), itiraz, simdi(), h.id).run();
  if (b.karar === 'yol') await c.env.DB.prepare('UPDATE kullanici SET puan=MAX(1,puan-0.1) WHERE id=?').bind(h.kurye_id).run();
  await olayYaz(c.env, h.siparis_id, 'hasar-karar', { dosya: h.id, karar: b.karar, not: b.not }, c.get('kul').id);
  await denetim(c as Ctx, 'hasar-karar', { id: h.id, karar: b.karar });
  return c.json({ tamam: true });
});

/* Geçiş fişleri ve iadeler */
panel.get('/gecis', async c => c.json((await c.env.DB.prepare("SELECT * FROM gecis_kaydi WHERE durum='bekliyor' ORDER BY zaman").all()).results));
panel.post('/gecis/:id/karar', async c => {
  const b = await json<any>(c as Ctx), g = await c.env.DB.prepare("SELECT * FROM gecis_kaydi WHERE id=? AND durum='bekliyor'").bind(c.req.param('id')).first<any>();
  if (!g) throw hata(409, 'Kayıt bekliyor değil.');
  const ifadeler = [c.env.DB.prepare('UPDATE gecis_kaydi SET durum=? WHERE id=?').bind(b.onay ? 'onay' : 'red', g.id)];
  if (b.onay) ifadeler.push(...defterIfadeleri(c.env, [['kapi:gecis-iade', g.tutar], ['kurye:' + g.kurye_id, -g.tutar]], 'Geçiş iadesi (fiş)', g.siparis_id));
  await c.env.DB.batch(ifadeler);
  await denetim(c as Ctx, 'gecis-karar', { id: g.id, onay: !!b.onay });
  return c.json({ tamam: true });
});

/* Muhasebe: hesap bakiyeleri ve kurye ödeme listesi (banka/iyzico aktarımı için) */
panel.get('/muhasebe', async c => {
  const r = await c.env.DB.prepare("SELECT CASE WHEN instr(hesap,':')>0 THEN substr(hesap,1,instr(hesap,':')-1) ELSE hesap END grup, SUM(tutar) t, COUNT(*) n FROM defter GROUP BY grup").all<any>();
  const kontrol = await c.env.DB.prepare('SELECT COALESCE(SUM(tutar),0) t FROM defter').first<any>();
  return c.json({ gruplar: r.results.map(x => ({ ...x, t: x.t / 100 })), dengede: kontrol.t === 0 });
});
panel.get('/odeme-listesi', async c => {
  const r = await c.env.DB.prepare("SELECT substr(d.hesap,7) kurye_id, -SUM(d.tutar) alacak, u.ad, k.iban FROM defter d JOIN kullanici u ON u.id=substr(d.hesap,7) JOIN kurye k ON k.kullanici_id=u.id WHERE d.hesap LIKE 'kurye:%' GROUP BY d.hesap HAVING alacak>0").all<any>();
  return c.json(r.results.map(x => ({ ...x, alacak: x.alacak / 100 })));
});
/** Ödeme gönderildi olarak işaretle: kuryenin alacağı kapanır, banka hesabı azalır. */
panel.post('/odeme-gonder', sadeceAdmin, async c => {
  const b = await json<any>(c as Ctx), tutar = TL(Number(b.tutar));
  if (!(tutar > 0) || !b.kurye) throw hata(400, 'Kurye ve tutar gerekli.');
  await c.env.DB.batch(defterIfadeleri(c.env, [['kurye:' + b.kurye, tutar], ['kapi:banka', -tutar]], 'Hakediş ödemesi ' + (b.dekont || '')));
  await denetim(c as Ctx, 'odeme-gonder', b);
  return c.json({ tamam: true });
});

/* Bonus görevleri */
panel.get('/bonus', async c => c.json((await c.env.DB.prepare('SELECT g.*, (SELECT COUNT(*) FROM bonus_kazanim b WHERE b.gorev_id=g.id) kazanan FROM bonus_gorev g ORDER BY g.aktif DESC, g.bitis DESC LIMIT 100').all()).results));
panel.post('/bonus', sadeceAdmin, async c => {
  const b = await json<any>(c as Ctx), z = simdi();
  if (!b.ad || !['sefer', 'yagmur', 'ekspres'].includes(b.tur) || !(b.hedef > 0) || !(b.odul > 0)) throw hata(400, 'Ad, tür (sefer, yagmur, ekspres), hedef ve ödül gerekli.');
  const bas = Number(b.baslangic) || z, bit = Number(b.bitis) || z + 7 * 86400_000;
  if (bit <= bas) throw hata(400, 'Bitiş başlangıçtan sonra olmalı.');
  const id = 'bg_' + crypto.randomUUID().slice(0, 8);
  await c.env.DB.prepare('INSERT INTO bonus_gorev (id,ad,aciklama,tur,hedef,odul,arac,baslangic,bitis,olusturan,zaman) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .bind(id, String(b.ad).slice(0, 80), b.aciklama || null, b.tur, Math.round(b.hedef), TL(Number(b.odul)), b.arac || null, bas, bit, c.get('kul').id, z).run();
  await denetim(c as Ctx, 'bonus-ac', { id, ...b });
  return c.json({ id });
});
panel.post('/bonus/:id/kapat', sadeceAdmin, async c => {
  await c.env.DB.prepare('UPDATE bonus_gorev SET aktif=0 WHERE id=?').bind(c.req.param('id')).run();
  await denetim(c as Ctx, 'bonus-kapat', { id: c.req.param('id') });
  return c.json({ tamam: true });
});

/* Emanet noktaları */
panel.get('/emanet', async c => c.json((await c.env.DB.prepare('SELECT * FROM emanet_nokta').all()).results));
panel.put('/emanet/:kod', async c => {
  const b = await json<any>(c as Ctx);
  await c.env.DB.prepare('INSERT OR REPLACE INTO emanet_nokta (kod,ad,lat,lng,aktif) VALUES (?,?,?,?,?)').bind(c.req.param('kod'), b.ad, b.lat, b.lng, b.aktif === false ? 0 : 1).run();
  await denetim(c as Ctx, 'emanet', { kod: c.req.param('kod'), ...b });
  return c.json({ tamam: true });
});
panel.get('/denetim', sadeceAdmin, async c => c.json((await c.env.DB.prepare('SELECT * FROM denetim ORDER BY sira DESC LIMIT 300').all()).results));
