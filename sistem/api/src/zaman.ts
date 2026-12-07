/* Zamanlanmış işler (Cloudflare Cron). wrangler.jsonc: her 5 dakikada bir ve gece yarısı. */
import { Env, simdi, kimlik, siparisKodu, rastgeleSayi, TL } from './ortak';
import { olayYaz, odaYayini, bildir, bakiye, defterIfadeleri } from './servis';
import { tekFiyat } from './hesap';

export async function zamanlanmis(env: Env, cron: string) {
  const z = simdi();
  if (cron === '0 21 * * *') {                                  // İstanbul gece yarısı (UTC 21:00)
    await env.DB.batch([
      env.DB.prepare('UPDATE kurye SET calisma_dk_bugun=0, surekli_dk=0'),
      env.DB.prepare('DELETE FROM otp WHERE son<?').bind(z),
      env.DB.prepare('DELETE FROM oturum WHERE son<?').bind(z)]);
    return;
  }
  // Planlı gönderiler: 30 dk kala havuza
  const planli = (await env.DB.prepare("SELECT id FROM siparis WHERE durum='planli' AND planli<=?").bind(z + 30 * 60_000).all<any>()).results;
  for (const s of planli) {
    await env.DB.prepare("UPDATE siparis SET durum='havuz',guncelleme=? WHERE id=? AND durum='planli'").bind(z, s.id).run();
    await olayYaz(env, s.id, 'havuza-acildi', {}, 'sistem');
    await odaYayini(env, 'havuz', { tur: 'yeni', id: s.id });
  }
  // Ödemesi 30 dk'da tamamlanmayan siparişler düşer
  await env.DB.prepare("UPDATE siparis SET durum='iptal',iptal_neden='ödeme tamamlanmadı',guncelleme=? WHERE durum='odeme' AND tip<>'makine' AND olusturma<?").bind(z, z - 30 * 60_000).run();
  // Kurye 10 dk'da cevap vermezse adres isteği düşer, para çekilmez
  await env.DB.prepare("UPDATE adres_degisim SET durum='iptal',karar_zaman=? WHERE durum='bekliyor' AND zaman<?").bind(z, z - 10 * 60_000).run();
  // 20 dk'dır eşleşmeyen işler: müşteriye haber (fiyatı artırma ya da beklemeye devam)
  const bekleyen = (await env.DB.prepare("SELECT id,musteri_id,kod FROM siparis WHERE durum='havuz' AND guncelleme<? AND guncelleme>?").bind(z - 20 * 60_000, z - 25 * 60_000).all<any>()).results;
  for (const s of bekleyen) await bildir(env, s.musteri_id, 'Kurye aranıyor', s.kod + ': henüz eşleşmedi. Teklifini artırmak ister misin?');

  // Tekrarlayan iş gönderileri: bugünün günü ve saati geldiyse sipariş aç (cüzdandan öder; yetmezse ödeme bekler)
  const ist = new Date(z + 3 * 3600_000), gun = ist.getUTCDay(), hhmm = String(ist.getUTCHours()).padStart(2, '0') + ':' + String(Math.floor(ist.getUTCMinutes() / 5) * 5).padStart(2, '0');
  const planlar = (await env.DB.prepare('SELECT * FROM plan WHERE aktif=1 AND saat=?').bind(hhmm).all<any>()).results;
  for (const p of planlar) {
    if (!JSON.parse(p.gunler).includes(gun)) continue;
    const t = JSON.parse(p.sablon);
    try {
      const f = await tekFiyat(env, { ...t, arac: t.arac });
      if (f.engel) { await bildir(env, p.musteri_id, 'Planlı gönderi açılamadı', f.engel); continue }
      const tutar = TL(f.fiyat + f.ekler), yeter = -(await bakiye(env, 'musteri:' + p.musteri_id)) >= tutar;
      const id = kimlik('s_'), kod = siparisKodu();
      await env.DB.prepare(`INSERT INTO siparis (id,kod,tip,musteri_id,durum,arac,paket_tur,kg,alis_metin,alis_lat,alis_lng,teslim_metin,teslim_lat,teslim_lng,alici_ad,alici_tel,gecis,km,dk,mod,liste_fiyat,ekler_json,ekler_tutar,gecis_ucret,yagis_fark,odeme_yontemi,pin,kosul_json,olusturma,guncelleme)
        VALUES (?,?,'kurye',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'sabit',?,'{}',?,?,?,?,?,?,?,?)`).bind(id, kod, p.musteri_id, yeter ? 'havuz' : 'odeme', f.arac, t.tur, t.kg, t.alis.metin, t.alis.lat, t.alis.lng, t.teslim.metin, t.teslim.lat, t.teslim.lng, t.alici?.ad || null, t.alici?.tel || null, f.gecis, f.km, f.dk, TL(f.fiyat), TL(f.ekler), TL(f.gecisUcret), TL(f.yagisFark), yeter ? 'cuzdan' : 'kart', rastgeleSayi(4), JSON.stringify(f.kosul), z, z).run();
      if (yeter) await env.DB.batch(defterIfadeleri(env, [['musteri:' + p.musteri_id, tutar], ['bloke:' + id, -tutar]], 'Planlı gönderi ' + kod, id));
      await olayYaz(env, id, 'plandan-acildi', { plan: p.id, fiyat: f.fiyat }, 'sistem');
      await bildir(env, p.musteri_id, 'Planlı gönderin açıldı', kod + (yeter ? ' kurye aranıyor.' : ' ödeme bekliyor, uygulamadan öde.'));
      if (yeter) await odaYayini(env, 'havuz', { tur: 'yeni', id });
    } catch (e) { console.error('plan', p.id, e) }
  }
}
