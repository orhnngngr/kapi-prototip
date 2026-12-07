/* Giriş: telefona SMS kodu, sonra oturum jetonu. Jetonun kendisi saklanmaz, özeti saklanır. */
import { Hono } from 'hono';
import { Env, Kul, Ctx, simdi, kimlik, ozet, rastgeleSayi, hata, telefonDuzelt, json } from './ortak';
import { smsGonder } from './servis';

const OTP_SURE = 5 * 60_000, OTURUM_SURE = 60 * 24 * 3600_000;

export const giris = new Hono<{ Bindings: Env; Variables: { kul: Kul } }>();

giris.post('/kod', async c => {
  const { telefon } = await json(c as Ctx);
  const t = telefonDuzelt(telefon);
  const var_ = await c.env.DB.prepare('SELECT son FROM otp WHERE telefon=?').bind(t).first<{ son: number }>();
  if (var_ && var_.son - OTP_SURE + 45_000 > simdi()) throw hata(429, 'Yeni kod için biraz bekle.');
  const kod = rastgeleSayi(6);
  await c.env.DB.prepare('INSERT OR REPLACE INTO otp (telefon,kod_ozet,son,deneme) VALUES (?,?,?,0)').bind(t, await ozet(t + ':' + kod), simdi() + OTP_SURE).run();
  const gitti = await smsGonder(c.env, t, 'KAPI giriş kodun: ' + kod + '. Kimseyle paylaşma.');
  return c.json({ tamam: true, ...(gitti ? {} : { gelistirmeKodu: kod }) });
});

giris.post('/dogrula', async c => {
  const { telefon, kod, ad, rol, cihaz } = await json(c as Ctx);
  const t = telefonDuzelt(telefon);
  const o = await c.env.DB.prepare('SELECT * FROM otp WHERE telefon=?').bind(t).first<any>();
  if (!o || o.son < simdi()) throw hata(400, 'Kodun süresi doldu, yeni kod iste.');
  if (o.deneme >= 5) throw hata(429, 'Çok fazla hatalı deneme. Yeni kod iste.');
  if (o.kod_ozet !== await ozet(t + ':' + String(kod || '').trim())) {
    await c.env.DB.prepare('UPDATE otp SET deneme=deneme+1 WHERE telefon=?').bind(t).run();
    throw hata(400, 'Kod hatalı.');
  }
  await c.env.DB.prepare('DELETE FROM otp WHERE telefon=?').bind(t).run();
  let k = await c.env.DB.prepare('SELECT id,rol,ad,telefon,durum FROM kullanici WHERE telefon=?').bind(t).first<any>();
  if (!k) {
    const r = rol === 'kurye' ? 'kurye' : 'musteri';      // operator/admin sadece panelden atanır
    k = { id: kimlik('u_'), rol: r, ad: String(ad || '').slice(0, 80), telefon: t, durum: 'aktif' };
    await c.env.DB.prepare('INSERT INTO kullanici (id,telefon,ad,rol,olusturma) VALUES (?,?,?,?,?)').bind(k.id, t, k.ad, r, simdi()).run();
  }
  if (k.durum === 'kapali') throw hata(403, 'Hesap kapatılmış. Destekle görüş.');
  const jeton = kimlik('j_') + kimlik();
  await c.env.DB.prepare('INSERT INTO oturum (ozet,kullanici_id,son,cihaz) VALUES (?,?,?,?)').bind(await ozet(jeton), k.id, simdi() + OTURUM_SURE, String(cihaz || '').slice(0, 120)).run();
  return c.json({ jeton, kullanici: { id: k.id, rol: k.rol, ad: k.ad, telefon: k.telefon } });
});

giris.post('/cikis', async c => {
  const j = (c.req.header('authorization') || '').replace(/^Bearer /, '');
  if (j) await c.env.DB.prepare('DELETE FROM oturum WHERE ozet=?').bind(await ozet(j)).run();
  return c.json({ tamam: true });
});

/** Tüm korumalı yollar bunu kullanır. */
export async function yetki(c: Ctx, next: () => Promise<void>) {
  const j = (c.req.header('authorization') || '').replace(/^Bearer /, '') || new URL(c.req.url).searchParams.get('jeton') || '';
  if (!j) throw hata(401, 'Giriş yap.');
  const r = await c.env.DB.prepare('SELECT k.id,k.rol,k.ad,k.telefon,k.durum,o.son FROM oturum o JOIN kullanici k ON k.id=o.kullanici_id WHERE o.ozet=?').bind(await ozet(j)).first<any>();
  if (!r || r.son < simdi()) throw hata(401, 'Oturum bitti, tekrar giriş yap.');
  if (r.durum !== 'aktif') throw hata(403, 'Hesap askıda.');
  c.set('kul', { id: r.id, rol: r.rol, ad: r.ad, telefon: r.telefon });
  await next();
}
export const rolGerek = (...roller: Kul['rol'][]) => async (c: Ctx, next: () => Promise<void>) => {
  if (!roller.includes(c.get('kul').rol)) throw hata(403, 'Bu işlem için yetkin yok.');
  await next();
};
