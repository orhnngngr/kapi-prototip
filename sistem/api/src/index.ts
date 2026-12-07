/* KAPI API giriş noktası. Yollar:
   /giris/*        SMS kodu, oturum
   /siparis/*      müşteri ve kurye sipariş akışı
   /kurye/*        kurye profili, havuz, cüzdan
   /panel/*        yönetim (operatör, admin)
   /ek/*           özel kurye, iş makinesi, plan, cüzdan, adres
   /acik/*, /odeme/donus, /wa   herkese açık
   /canli/:id      WebSocket canlı takip */
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { Env, Kul, Hata, simdi, ozet } from './ortak';
import { giris } from './giris';
import { siparis, siparisGetir } from './siparis';
import { kurye } from './kurye';
import { panel } from './panel';
import { ek, acik, aliciImza } from './ek';
import { zamanlanmis } from './zaman';
export { SiparisOdasi } from './oda';

const app = new Hono<{ Bindings: Env; Variables: { kul: Kul } }>();

app.use('*', async (c, next) => {
  const izin = (c.env.IZINLI_KAYNAK || '').split(',').map(s => s.trim()).filter(Boolean);
  return cors({ origin: o => (!izin.length && c.env.ORTAM !== 'canli') || izin.includes(o) || o.startsWith('capacitor://') || o === 'http://localhost' ? o : '', allowHeaders: ['authorization', 'content-type'], allowMethods: ['GET', 'POST', 'PUT', 'DELETE'], maxAge: 600 })(c, next);
});
app.use('*', async (c, next) => { await next(); c.header('x-content-type-options', 'nosniff'); c.header('referrer-policy', 'no-referrer') });

app.onError((e, c) => {
  if (e instanceof Hata) return c.json({ hata: e.message }, e.kod as any);
  console.error(e);
  return c.json({ hata: 'Beklenmeyen hata. Tekrar dene.' }, 500);
});

app.get('/', c => c.json({ ad: 'KAPI API', surum: '1.0.0', ortam: c.env.ORTAM }));
app.route('/giris', giris);
app.route('/siparis', siparis);
app.route('/kurye', kurye);
app.route('/panel', panel);
app.route('/ek', ek);
app.route('/acik', acik);
app.route('/', acik);           // /odeme/donus ve /wa kökte de çalışsın

/** Canlı takip: sipariş sahibi, kuryesi, personel ya da imzalı alıcı bağlanır. Kurye 'kurye' rolüyle konum yazar. */
app.get('/canli/:id', async c => {
  const id = c.req.param('id'), u = new URL(c.req.url);
  let rol = 'izleyici';
  if (id === 'havuz') {
    const j = u.searchParams.get('jeton') || '';
    const k = await c.env.DB.prepare('SELECT u.rol FROM oturum o JOIN kullanici u ON u.id=o.kullanici_id WHERE o.ozet=? AND o.son>?').bind(await ozet(j), simdi()).first<any>();
    if (k?.rol !== 'kurye') return c.text('yetki yok', 403);
  } else {
    const s = await siparisGetir(c.env, id);
    const imza = u.searchParams.get('i');
    if (imza) { if (imza !== await aliciImza(c.env, s.id)) return c.text('yetki yok', 403) }
    else {
      const j = u.searchParams.get('jeton') || '';
      const k = await c.env.DB.prepare('SELECT u.id,u.rol FROM oturum o JOIN kullanici u ON u.id=o.kullanici_id WHERE o.ozet=? AND o.son>?').bind(await ozet(j), simdi()).first<any>();
      if (!k) return c.text('yetki yok', 403);
      if (k.id === s.kurye_id) rol = 'kurye';
      else if (k.id !== s.musteri_id && !['operator', 'admin'].includes(k.rol)) return c.text('yetki yok', 403);
    }
  }
  const oda = c.env.ODA.get(c.env.ODA.idFromName(id === 'havuz' ? 'havuz' : (await siparisGetir(c.env, id)).id));
  const r = new Request('https://oda/baglan?rol=' + rol, c.req.raw);
  return oda.fetch(r);
});

export default {
  fetch: app.fetch,
  scheduled: (e: ScheduledController, env: Env, ctx: ExecutionContext) => ctx.waitUntil(zamanlanmis(env, e.cron)),
};
