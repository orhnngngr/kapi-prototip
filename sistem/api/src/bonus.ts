/* Bonus görevleri: "X teslim yap, Y TL kazan". Ödül defterde kapi:bonus hesabından kuryeye, komisyonsuz geçer. */
import { Env, simdi } from './ortak';
import { defterIfadeleri, bildir } from './servis';

const KOSUL: Record<string, string> = {
  sefer: '',
  ekspres: ' AND s.ekspres=1',
  yagmur: ` AND (s.kosul_json LIKE '%"hava":"yagmur"%' OR s.kosul_json LIKE '%"hava":"kar"%')`,
};

export async function bonusIlerleme(env: Env, kuryeId: string, sadeceAktif = true) {
  const k = await env.DB.prepare('SELECT arac FROM kurye WHERE kullanici_id=?').bind(kuryeId).first<any>();
  const z = simdi();
  const gorevler = (await env.DB.prepare(`SELECT g.*, b.zaman kazanildi FROM bonus_gorev g LEFT JOIN bonus_kazanim b ON b.gorev_id=g.id AND b.kurye_id=?
    WHERE ${sadeceAktif ? 'g.aktif=1 AND g.bitis>? AND g.baslangic<=?' : 'g.bitis>?-30*86400000 AND ?>0'} AND (g.arac IS NULL OR g.arac=?) ORDER BY g.bitis`).bind(kuryeId, z, z, k?.arac || '').all<any>()).results;
  const sonuc = [];
  for (const g of gorevler) {
    const r = await env.DB.prepare(`SELECT COUNT(*) n FROM siparis s WHERE s.kurye_id=? AND s.durum IN ('teslim','emanet') AND s.guncelleme BETWEEN ? AND ?` + (KOSUL[g.tur] || '')).bind(kuryeId, g.baslangic, g.bitis).first<any>();
    sonuc.push({ id: g.id, ad: g.ad, aciklama: g.aciklama, tur: g.tur, hedef: g.hedef, yapilan: Math.min(r.n, g.hedef), odul: g.odul / 100, bitis: g.bitis, kazanildi: !!g.kazanildi });
  }
  return sonuc;
}

/** Teslimden sonra çağrılır: hedefe ulaşan görevlerin ödülünü yazar (her görev kurye başına bir kez). */
export async function bonusKontrol(env: Env, kuryeId: string) {
  for (const g of await bonusIlerleme(env, kuryeId)) {
    if (g.kazanildi || g.yapilan < g.hedef) continue;
    const tutar = Math.round(g.odul * 100);
    const r = await env.DB.prepare('INSERT OR IGNORE INTO bonus_kazanim (gorev_id,kurye_id,odul,zaman) VALUES (?,?,?,?)').bind(g.id, kuryeId, tutar, simdi()).run();
    if (!r.meta.changes) continue;
    await env.DB.batch(defterIfadeleri(env, [['kapi:bonus', tutar], ['kurye:' + kuryeId, -tutar]], 'Bonus: ' + g.ad));
    await bildir(env, kuryeId, 'Bonus kazandın', g.ad + ' · ' + g.odul + ' TL hesabına yazıldı.');
  }
}
