// Uçtan uca test: yerel `wrangler dev` (port 8787) ve yerel D1 üzerinde tam sipariş akışı.
// Çalıştır: npm run db:yerel && npx wrangler dev --local --port 8787  (başka terminalde)  &&  node test/uctan-uca.mjs
import { execSync } from 'node:child_process';
const API = process.env.API || 'http://127.0.0.1:8787';
let hata = 0, gecti = 0;
const ok = (k, m) => { if (k) gecti++; else { hata++; console.log('  ✗', m) } };
async function q(yol, { jeton, govde, yontem, form } = {}) {
  const r = await fetch(API + yol, { method: yontem || (govde || form ? 'POST' : 'GET'), headers: { ...(jeton ? { authorization: 'Bearer ' + jeton } : {}), ...(govde ? { 'content-type': 'application/json' } : {}) }, body: form || (govde ? JSON.stringify(govde) : undefined) });
  const t = await r.text(); let j; try { j = JSON.parse(t) } catch { j = t }
  return { s: r.status, j };
}
const sql = k => execSync(`npx wrangler d1 execute kapi --local --command "${k}"`, { stdio: 'pipe', cwd: new URL('..', import.meta.url).pathname }).toString();
async function gir(tel, rol, ad) {
  const a = await q('/giris/kod', { govde: { telefon: tel } }); ok(a.s === 200 && a.j.gelistirmeKodu, 'kod alınamadı ' + JSON.stringify(a.j));
  const b = await q('/giris/dogrula', { govde: { telefon: tel, kod: a.j.gelistirmeKodu, rol, ad } }); ok(b.s === 200, 'giriş ' + JSON.stringify(b.j));
  return b.j;
}
const foto = (tur) => { const f = new FormData(); f.append('tur', tur); f.append('dosya', new Blob([new Uint8Array([255, 216, 255, 217])], { type: 'image/jpeg' }), 'p.jpg'); f.append('lat', '41.0'); f.append('lng', '29.0'); return f };
const T = Date.now() % 100000000, tel = n => '05' + String(30000000 + ((T + n) % 69999999)).padStart(9, '0').slice(-9);

const UskAltunizade = { metin: 'Altunizade, Üsküdar', lat: 41.0222, lng: 29.0436 };
const Kadikoy = { metin: 'Moda, Kadıköy', lat: 40.9867, lng: 29.0273 };
const Levent = { metin: 'Levent, Beşiktaş', lat: 41.0786, lng: 29.0110 };

console.log('1) Giriş ve roller');
const mus = await gir(tel(1), 'musteri', 'Ayşe Yılmaz');
const kur = await gir(tel(2), 'kurye', 'Mert Kaya');
const adm = await gir(tel(3), 'musteri', 'Orhan Yönetici');
sql(`UPDATE kullanici SET rol='admin' WHERE id='${adm.kullanici.id}'`);
ok((await q('/panel/ozet', { jeton: mus.jeton })).s === 403, 'müşteri panele girmemeli');
ok((await q('/panel/ozet', { jeton: adm.jeton })).s === 200, 'admin paneli açmalı');
ok((await q('/siparis', { jeton: 'sahte' })).s === 401, 'sahte jeton reddedilmeli');

const bg = await q('/panel/bonus', { jeton: adm.jeton, govde: { ad: 'Test 1 sefer', tur: 'sefer', hedef: 1, odul: 50, baslangic: Date.now() - 1000 } });
ok(bg.s === 200, 'bonus görevi açılır ' + JSON.stringify(bg.j));
ok((await q('/panel/bonus', { jeton: mus.jeton, govde: { ad: 'x', tur: 'sefer', hedef: 1, odul: 5 } })).s === 403, 'müşteri bonus açamaz');
console.log('2) Kurye başvurusu ve onay');
ok((await q('/kurye/basvuru', { jeton: kur.jeton, govde: { arac: 'motor', plaka: '34 KPI 21', iban: 'TR33 0006 1005 1978 6457 8413 26' } })).s === 200, 'başvuru');
ok((await q('/kurye/cevrimici', { jeton: kur.jeton, govde: { acik: true } })).s === 403, 'onaysız kurye çevrimiçi olmamalı');
for (const t of ['kimlik', 'ehliyet', 'src', 'sabika', 'iban', 'ruhsat']) { const f = foto('x'); f.set('tur', t); ok((await q('/kurye/belge', { jeton: kur.jeton, form: f })).s === 200, 'belge ' + t) }
ok((await q('/panel/kurye/' + kur.kullanici.id + '/karar', { jeton: adm.jeton, govde: { karar: 'onayli' } })).s === 409, 'belgeler onaysızken kurye onaylanmamalı');
for (const b of (await q('/panel/kurye/' + kur.kullanici.id + '/belge', { jeton: adm.jeton })).j) await q('/panel/belge/' + b.id + '/karar', { jeton: adm.jeton, govde: { onay: true } });
ok((await q('/panel/kurye/' + kur.kullanici.id + '/karar', { jeton: adm.jeton, govde: { karar: 'onayli' } })).s === 200, 'kurye onayı');
ok((await q('/kurye/cevrimici', { jeton: kur.jeton, govde: { acik: true, lat: 41.021, lng: 29.04 } })).s === 200, 'çevrimiçi');

console.log('3) Fiyat: aynı yaka ve Boğaz geçişi');
const f1 = await q('/siparis/fiyat', { jeton: mus.jeton, govde: { alis: UskAltunizade, teslim: Kadikoy, kg: 3, tur: 'Çiçek' } });
ok(f1.s === 200 && !f1.j.gecisGerek, 'aynı yakada geçiş olmamalı');
const motor1 = f1.j.araclar.find(a => a.arac === 'motor'); ok(motor1 && motor1.fiyat > 0 && !motor1.engel, 'motor fiyatı');
const f2 = await q('/siparis/fiyat', { jeton: mus.jeton, govde: { alis: UskAltunizade, teslim: Levent, kg: 3, tur: 'Çiçek' } });
ok(f2.j.gecisGerek && f2.j.gecisler.length === 5, 'Boğaz geçişi ve 5 seçenek');
ok(f2.j.araclar.find(a => a.arac === 'bisiklet').engel.includes('Boğaz'), 'bisiklet Boğaz\'ı geçemez');
ok(f2.j.araclar.find(a => a.arac === 'tir').onerilenGecis === 'yss' || f2.j.araclar.find(a => a.arac === 'tir').onerilenGecis === 'vap', 'tır 15 Temmuz/FSM\'den geçmemeli');
const fAvr = await q('/siparis/fiyat', { jeton: mus.jeton, govde: { alis: UskAltunizade, teslim: Levent, kg: 3, tur: 'Çiçek', gecis: 'avr', arac: 'motor' } });
ok(fAvr.j.araclar[0].gecis === 'avr', 'müşteri Avrasya seçebilmeli');
const fPanel = await q('/siparis/fiyat', { jeton: mus.jeton, govde: { alis: UskAltunizade, teslim: Levent, kg: 300, tur: 'Koli', gecis: 'avr', arac: 'panel' } });
ok(fPanel.j.araclar[0].gecis !== 'avr', 'panelvan tünele giremez, seçim düzeltilmeli');

console.log('4) Sabit fiyat sipariş, kartla (iyzico deneme kipi)');
ok((await q('/siparis', { jeton: mus.jeton, govde: { alis: UskAltunizade, teslim: Kadikoy, kg: 3, tur: 'Çiçek', arac: 'motor', odeme: 'kart' } })).s === 400, 'yasaklı ürün onayı olmadan açılmamalı');
const s1 = await q('/siparis', { jeton: mus.jeton, govde: { alis: UskAltunizade, teslim: Kadikoy, kg: 3, tur: 'Çiçek', arac: 'motor', odeme: 'kart', yasakliYok: true, alici: { ad: 'Selin', tel: '05551112233' } } });
ok(s1.s === 200 && s1.j.durum === 'havuz' && /^\d{4}$/.test(s1.j.pin), 'sipariş havuzda ' + JSON.stringify(s1.j));
const id = s1.j.id;
const hv = await q('/kurye/havuz', { jeton: kur.jeton });
ok(hv.j.isler.some(x => x.id === id), 'kurye havuzda görmeli');
ok(!JSON.stringify(hv.j).includes('05551112233'), 'havuzda alıcı telefonu görünmemeli');
{ const j = hv.j.isler.find(x => x.id === id); ok(j.odendi === true && j.planli === null, 'havuz kartında ödendi bilgisi'); ok(hv.j.bonus && hv.j.bonus.hedef === 1, 'havuzda bonus ilerlemesi') }
const kg = await q('/siparis/' + id, { jeton: kur.jeton }); ok(kg.j.pin === undefined, 'kurye PIN\'i görmemeli');

console.log('5) Canlı takip (WebSocket)');
const wsUrl = API.replace('http', 'ws') + '/canli/' + id + '?jeton=';
const izleyen = new WebSocket(wsUrl + mus.jeton); const gelen = [];
izleyen.onmessage = e => gelen.push(JSON.parse(e.data));
await new Promise(r => izleyen.onopen = r);
ok((await q('/siparis/' + id + '/kabul', { jeton: kur.jeton, govde: {} })).s === 200, 'kurye kabul');
const kws = new WebSocket(wsUrl + kur.jeton); await new Promise(r => kws.onopen = r);
kws.send(JSON.stringify({ lat: 41.02, lng: 29.041 })); await new Promise(r => setTimeout(r, 600));
ok(gelen.some(m => m.tur === 'konum' && m.lat === 41.02), 'müşteri kurye konumunu almalı');
ok(gelen.some(m => m.tur === 'durum' && m.durum === 'eslesti'), 'müşteri eşleşme haberini almalı');
izleyen.close(); kws.close();

console.log('5b) İş içi yazışma');
const ms = await q('/siparis/' + id + '/mesaj', { jeton: mus.jeton, govde: { metin: 'Kapıcıya bırakın, numaram 0555 111 22 33' } });
ok(ms.s === 200 && ms.j.metin.includes('[numara gizlendi]') && !ms.j.metin.includes('111 22'), 'mesajda numara gizlenir ' + JSON.stringify(ms.j));
ok((await q('/siparis/' + id + '/mesaj', { jeton: kur.jeton, govde: { metin: 'Tamam' } })).s === 200, 'kurye cevap yazar');
const ml = await q('/siparis/' + id + '/mesaj', { jeton: kur.jeton }); ok(ml.j.length === 2 && ml.j[1].ben === 1, 'mesaj listesi');
ok((await q('/siparis/' + id + '/mesaj', { jeton: adm.jeton.slice(0, 5) })).s === 401, 'yetkisiz mesaj okunmaz');
console.log('6) Alış: fotoğrafsız alınmaz');
ok((await q('/siparis/' + id + '/asama', { jeton: kur.jeton, govde: { asama: 'alista', lat: 41.0222, lng: 29.0436 } })).s === 200, 'alışta');
ok((await q('/siparis/' + id + '/asama', { jeton: kur.jeton, govde: { asama: 'alindi' } })).s === 400, 'fotoğrafsız alındı olmamalı');
ok((await q('/siparis/' + id + '/foto', { jeton: kur.jeton, form: foto('alis') })).s === 200, 'alış fotoğrafı');
ok((await q('/siparis/' + id + '/asama', { jeton: kur.jeton, govde: { asama: 'alindi' } })).s === 200, 'alındı');

console.log('7) Adres değişikliği: fark hesabı, kurye onayı');
const ah = await q('/siparis/' + id + '/adres/hesapla', { jeton: mus.jeton, govde: { yeni: Levent } });
ok(ah.j.alindi && ah.j.ucret === 25 && ah.j.toplam === ah.j.mesafe + 25 && ah.j.gecisGerek, 'alım sonrası fark + 25 TL, geçiş seçimi ' + JSON.stringify(ah.j).slice(0, 200));
const ad = await q('/siparis/' + id + '/adres', { jeton: mus.jeton, govde: { yeni: { ...Levent, gecis: 'fsm' } } });
ok(ad.s === 200, 'adres isteği ' + JSON.stringify(ad.j));
ok((await q('/siparis/' + id + '/adres', { jeton: mus.jeton, govde: { yeni: Kadikoy } })).s === 409, 'ikinci adres değişikliği olmamalı');
ok((await q('/siparis/' + id + '/adres/' + ad.j.id + '/karar', { jeton: kur.jeton, govde: { onay: true } })).s === 200, 'kurye onayı');
const sd = await q('/siparis/' + id, { jeton: mus.jeton }); ok(sd.j.teslim_metin === Levent.metin && sd.j.gecis === 'fsm', 'yeni adres ve müşterinin geçişi');

console.log('8) Teslim: PIN + fotoğraf, para ve defter');
ok((await q('/siparis/' + id + '/asama', { jeton: kur.jeton, govde: { asama: 'teslimde' } })).s === 200, 'teslimde');
ok((await q('/siparis/' + id + '/foto', { jeton: kur.jeton, form: foto('teslim') })).s === 200, 'teslim fotoğrafı');
ok((await q('/siparis/' + id + '/teslim', { jeton: kur.jeton, govde: { pin: '0000' === s1.j.pin ? '1111' : '0000' } })).s === 400, 'yanlış PIN reddedilmeli');
ok((await q('/siparis/' + id + '/teslim', { jeton: kur.jeton, govde: { pin: s1.j.pin } })).s === 200, 'teslim');
const m = await q('/panel/muhasebe', { jeton: adm.jeton }); ok(m.j.dengede, 'defter dengede olmalı');
const bn = await q('/kurye/bonus', { jeton: kur.jeton }); ok(bn.j.some(b => b.kazanildi && b.yapilan === 1), 'bonus kazanıldı');
const cz0 = await q('/kurye/cuzdan', { jeton: kur.jeton }); ok(cz0.j.hareket.some(h => h.aciklama.startsWith('Bonus') && h.tutar === 50), 'bonus komisyonsuz 50 TL');
const sl = await q('/kurye/siparislerim?f=bitti', { jeton: kur.jeton }); ok(sl.j.length === 1 && sl.j[0].kazanc > 0 && sl.j[0].puanlanabilir && /^Ayşe Y\.$/.test(sl.j[0].musteri), 'siparişlerim: bitti ' + JSON.stringify(sl.j[0]).slice(0, 160));
ok((await q('/kurye/siparislerim?f=yolda', { jeton: kur.jeton })).j.length === 0, 'siparişlerim: yolda boş');
const cz = await q('/kurye/cuzdan', { jeton: kur.jeton }); ok(cz.j.alacak > 0, 'kurye alacağı ' + cz.j.alacak);
const ps = await q('/panel/siparis/' + id, { jeton: adm.jeton }); ok(ps.j.zincir.saglam && ps.j.karaKutu.length >= 10, 'kara kutu zinciri sağlam, ' + ps.j.karaKutu.length + ' olay');
const para = ps.j.karaKutu.find(o => o.tur === 'para').veri;
ok(Math.abs(para.kuryePay + para.kapiPay - (para.tahsil + para.ekMesafe + para.degisimUcreti)) < 0.01, 'kurye + KAPI payı = toplam');
ok(para.degisimUcreti === 25, 'değişiklik ücreti kuryeye');
{ let degisti = true; try { sql(`UPDATE olay SET tur='x' WHERE siparis_id='${id}'`) } catch { degisti = false } ok(!degisti, 'kara kutu değişmemeli') }

console.log('9) Hasar bildirimi ve karar');
const h = await q('/siparis/' + id + '/hasar', { jeton: mus.jeton, govde: { tur: 'hasar', aciklama: 'kutu ezik' } }); ok(h.s === 200, 'hasar dosyası');
ok((await q('/panel/hasar/' + h.j.id + '/karar', { jeton: adm.jeton, govde: { karar: 'ortak', not: 'ambalaj ve çanta' } })).s === 200, 'hasar kararı');
ok((await q('/siparis/' + id + '/puan', { jeton: kur.jeton, govde: { yildiz: 5, etiketler: ['Kibardı'] } })).s === 200, 'kurye müşteriyi puanlar');

console.log('10) Teklif modu: karşı teklif, müşteri seçer');
const kur2 = await gir(tel(4), 'kurye', 'Deniz Güneş');
await q('/kurye/basvuru', { jeton: kur2.jeton, govde: { arac: 'motor' } }); sql(`UPDATE kurye SET basvuru='onayli' WHERE kullanici_id='${kur2.kullanici.id}'`);
const liste = motor1.fiyat;
ok((await q('/siparis', { jeton: mus.jeton, govde: { alis: UskAltunizade, teslim: Kadikoy, kg: 3, tur: 'Çiçek', arac: 'motor', odeme: 'kart', yasakliYok: true, mod: 'teklif', teklif: Math.round(liste * 0.5) } })).s === 400, 'taban altı teklif reddedilmeli');
const tk = Math.ceil(liste * 0.85 / 5) * 5;
const s2 = await q('/siparis', { jeton: mus.jeton, govde: { alis: UskAltunizade, teslim: Kadikoy, kg: 3, tur: 'Çiçek', arac: 'motor', odeme: 'kart', yasakliYok: true, mod: 'teklif', teklif: tk } });
ok(s2.s === 200, 'teklif siparişi');
ok((await q('/siparis/' + s2.j.id + '/karsi-teklif', { jeton: kur2.jeton, govde: { tutar: liste + 500 } })).s === 400, 'bloke üstü karşı teklif olmamalı');
ok((await q('/siparis/' + s2.j.id + '/karsi-teklif', { jeton: kur2.jeton, govde: { tutar: liste, dk: 6 } })).s === 200, 'karşı teklif');
const st2 = await q('/siparis/' + s2.j.id, { jeton: mus.jeton }); ok(st2.j.teklifler.length === 1, 'müşteri teklifi görür');
ok((await q('/siparis/' + s2.j.id + '/teklif/' + st2.j.teklifler[0].id + '/kabul', { jeton: mus.jeton, govde: {} })).s === 200, 'müşteri seçer');
const ip = await q('/siparis/' + s2.j.id + '/iptal', { jeton: mus.jeton, govde: { neden: 'vazgeçtim' } }); ok(ip.s === 200 && ip.j.yolUcreti >= 40, 'yolda iptalde yol ücreti');
ok((await q('/panel/muhasebe', { jeton: adm.jeton })).j.dengede, 'iptalden sonra defter dengede');

console.log('11) Nakit kuralları');
ok((await q('/siparis', { jeton: mus.jeton, govde: { alis: UskAltunizade, teslim: Kadikoy, kg: 3, tur: 'Çiçek', arac: 'motor', odeme: 'nakit-alici', yasakliYok: true } })).s === 400, 'yeni müşteriye alıcı öder kapalı');
ok((await q('/siparis', { jeton: mus.jeton, govde: { alis: UskAltunizade, teslim: Levent, kg: 800, tur: 'Koli', arac: 'panel', odeme: 'nakit-ben', yasakliYok: true } })).s === 400, 'nakit üst sınırı');

console.log('12) Cüzdan ve özel kurye, iş makinesi');
ok((await q('/ek/cuzdan/yukle', { jeton: mus.jeton, govde: { tutar: 500 } })).j.deneme, 'cüzdan yükleme');
ok((await q('/ek/cuzdan', { jeton: mus.jeton })).j.bakiye === 500, 'bakiye 500');
const s3 = await q('/siparis', { jeton: mus.jeton, govde: { alis: UskAltunizade, teslim: Kadikoy, kg: 3, tur: 'Evrak', arac: 'motor', odeme: 'cuzdan', yasakliYok: true } });
ok(s3.s === 200 && (await q('/ek/cuzdan', { jeton: mus.jeton })).j.bakiye < 500, 'cüzdandan bloke');
await q('/siparis/' + s3.j.id + '/iptal', { jeton: mus.jeton, govde: {} });
ok((await q('/ek/cuzdan', { jeton: mus.jeton })).j.bakiye === 500, 'iptalde bakiye geri');
ok((await q('/ek/ozel', { jeton: mus.jeton, govde: { arac: 'oto', saat: 4, konum: UskAltunizade } })).j.deneme, 'özel kurye');
const mk = await q('/ek/makine', { jeton: mus.jeton, govde: { tur: 'forklift', isTanimi: '2 palet indir', konum: UskAltunizade, teklif: 2500, saat: 2 } });
const op = await gir(tel(5), 'kurye', 'Operatör Ali'); await q('/kurye/basvuru', { jeton: op.jeton, govde: { arac: 'motor' } }); sql(`UPDATE kurye SET basvuru='onayli', arac='forklift' WHERE kullanici_id='${op.kullanici.id}'`);
ok(!(await q('/ek/makine/' + mk.j.id + '/teklif', { jeton: op.jeton, govde: { tutar: 3000 } })).j.anlasildi, 'operatör karşı teklif');
ok((await q('/ek/makine/' + mk.j.id + '/teklif', { jeton: mus.jeton, govde: { tutar: 3000 } })).j.anlasildi, 'aynı rakamda anlaşma');

console.log('13) Kurallar paneli, alıcı sayfası, WhatsApp');
ok((await q('/panel/kurallar', { jeton: adm.jeton, yontem: 'PUT', govde: { degisiklik: { adres: { degisimUcreti: 30 } }, not: 'test' } })).s === 200, 'kural değişikliği');
ok((await q('/acik/kurallar')).j.adres.degisimUcreti === 30, 'yeni kural okunur');
await q('/panel/kurallar', { jeton: adm.jeton, yontem: 'PUT', govde: { degisiklik: { adres: { degisimUcreti: 25 } } } });
const bag = await q('/ek/siparis/' + id + '/alici-baglanti', { jeton: mus.jeton }); const u = new URL(bag.j.baglanti);
ok((await q('/acik/alici/' + u.searchParams.get('k') + '?i=' + u.searchParams.get('i'))).j.durum === 'teslim', 'alıcı sayfası');
ok((await q('/acik/alici/' + u.searchParams.get('k') + '?i=yanlis')).s === 404, 'imzasız alıcı reddedilir');
ok((await q('/wa', { govde: { entry: [{ changes: [{ value: { messages: [{ from: '905551112233', text: { body: 'merhaba ' + s1.j.kod } }] } }] }] } })).s === 200, 'WhatsApp kod sorgusu');

console.log(`\n${gecti} kontrol geçti, ${hata} hata.`);
process.exit(hata ? 1 : 0);
