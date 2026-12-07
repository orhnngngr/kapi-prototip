/* KAPI kural motoru: müşteri, kurye ve panel aynı tablodan okur.
   Panelde "Kurallar" sayfasından değiştirilir; değişiklik bu tarayıcıda kaydedilir.
   Gerçek uygulamada bu tablo sunucuda durur ve sipariş açılırken orada da kontrol edilir. */
(function(){
const VARSAYILAN={
  surum:3,
  arac:{
    yaya:    {ad:'Yaya kurye', maxKg:2,    maxKm:2,  bogaz:false, kar:false, valilik:true,  avrasya:false},
    bisiklet:{ad:'Bisiklet',   maxKg:5,    maxKm:10, bogaz:false, kar:false, valilik:true,  avrasya:false},
    motor:   {ad:'Motor',      maxKg:20,   maxKm:0,  bogaz:true,  kar:true,  karMaxKm:8, valilik:true, avrasya:true},
    oto:     {ad:'Otomobil',   maxKg:150,  maxKm:0,  bogaz:true,  kar:true,  valilik:false, avrasya:true},
    minivan: {ad:'Minivan',    maxKg:300,  maxKm:0,  bogaz:true,  kar:true,  valilik:false, avrasya:true},
    panel:   {ad:'Panelvan',   maxKg:800,  maxKm:0,  bogaz:true,  kar:true,  valilik:false, avrasya:false},
    panelxl: {ad:'Panelvan XL (uzun, yüksek tavan)', maxKg:1400, maxKm:0, bogaz:true, kar:true, valilik:false, avrasya:false},
    frigo:   {ad:'Frigorifik kamyonet', maxKg:2500, maxKm:0, bogaz:true, kar:true, valilik:false, avrasya:false, soguk:true},
    kamyonet:{ad:'Kamyonet (3,5 t)', maxKg:3000, maxKm:0, bogaz:true, kar:true, valilik:false, avrasya:false},
    kamyon6: {ad:'6 teker kamyon',  maxKg:10000, maxKm:0, bogaz:true, kar:true, valilik:true, agir:true, avrasya:false},
    kamyon8: {ad:'8 teker kamyon',  maxKg:15000, maxKm:0, bogaz:true, kar:true, valilik:true, agir:true, avrasya:false},
    kamyon10:{ad:'10 teker kamyon', maxKg:18000, maxKm:0, bogaz:true, kar:true, valilik:true, agir:true, avrasya:false},
    kirkayak:{ad:'Kırkayak',        maxKg:22000, maxKm:0, bogaz:true, kar:true, valilik:true, agir:true, avrasya:false},
    tir:     {ad:'Tır',             maxKg:25000, maxKm:0, bogaz:true, kar:true, valilik:true, agir:true, avrasya:false}
  },
  /* İş makinesi: liste fiyatı yok. Müşteri ve operatör uygulamada anlaşır, fiyat KAPI'ye kaydedilir. */
  /* Teslim adresi değişikliği: fark yeni ve eski rota fiyatından hesaplanır, uygulamadan peşin alınır.
     Paket alınmadan önce: fiyat yeni adrese göre baştan hesaplanır, ucuzlarsa fark iade edilir.
     Paket alındıktan sonra: pahalanırsa fark + değişiklik ücreti, ucuzlarsa fiyat düşmez (kurye yükü almış, yoldadır).
     Kurye onaylamazsa hiçbir şey tahsil edilmez, teslim eski adrese yapılır. Komisyon yalnız mesafe farkından alınır;
     değişiklik ücreti kuryeye kesintisiz gider. Kara kutuya eski adres, yeni adres, iki fiyat ve onay saati yazılır. */
  adres:{degisimUcreti:25, birKez:true},
  makine:{komisyon:10,itirazSaat:2,turler:{forklift:'Forklift',kepce:'Kepçe'}},
  agirYasak:[[6,10],[16,22]],
  gecis:{agir:'Yavuz Sultan Selim Köprüsü',motorYagis:'Avrasya Tüneli (karda)',arac:'FSM Köprüsü',hafif:'FSM Köprüsü'},
  /* Tek yön geçiş ücretleri (TL). Köprüler: 1 Ocak 2026 tarifesi. Avrasya: 2026 tarifesi.
     Yap-işlet-devret geçişlerinde yıl içinde ikinci güncelleme olabilir; panelden güncellenir.
     Ağır vasıta YSS tutarı örnektir, sınıfa göre doğrulanacak. */
  ucret:{fsm:{motor:25,oto:59,hafif:75},avrasya:{motor:257,oto:330,minibus:495},yss:{motor:65,oto:95,hafif:125,agir:235,agir4:595},vapur:{motor:95,oto:200,hafif:300,agir:650}},
  /* Avrasya Tüneli: yalnız otomobil, minibüs ve motosiklet; 2,8 m yükseklik sınırı. Yüksek tavanlı panelvan girmez.
     15 Temmuz: 1. sınıf; FSM: 1. ve 2. sınıf; 3-5. sınıf ve tehlikeli madde Yavuz Sultan Selim zorunlu. */
  yorgunluk:{molaSaat:4,molaDk:15,gunlukSaat:10,dinlenmeSaat:8},
  yasakli:['Silah, mermi, bıçak','İlaç ve reçeteli ürün','Nakit para, altın, döviz','Yanıcı, patlayıcı, gaz tüpü','Uyuşturucu ve yasa dışı her şey','Canlı hayvan','Alkol ve tütün (yaş doğrulaması olmadan)'],
  musteri:{onOdemeAlti:3.5,yuksekDeger:5000,provizyon:20},
  nakit:{max:1000,kuryeBorc:500,minIs:50},
  emanet:[{kod:'E-014',ad:'Yıldız Bakkal',m:120},{kod:'E-022',ad:'Moda Kırtasiye',m:260}]
};
const ANAHTAR='kapi-kural';
function oku(){try{const s=JSON.parse(localStorage.getItem(ANAHTAR)||'null');if(s&&s.surum===VARSAYILAN.surum)return birlestir(VARSAYILAN,s)}catch(e){}return JSON.parse(JSON.stringify(VARSAYILAN))}
function birlestir(a,b){const o=JSON.parse(JSON.stringify(a));for(const k in b){if(b[k]&&typeof b[k]==='object'&&!Array.isArray(b[k])&&o[k])o[k]=birlestir(o[k],b[k]);else o[k]=b[k]}return o}
const K=oku();
K.kaydet=function(){try{const c=JSON.parse(JSON.stringify(K));delete c.kaydet;delete c.sifirla;delete c.engel;delete c.agirSaatMi;localStorage.setItem(ANAHTAR,JSON.stringify(c));return true}catch(e){return false}};
K.sifirla=function(){try{localStorage.removeItem(ANAHTAR)}catch(e){}};
K.agirSaatMi=function(h){return K.agirYasak.some(([a,b])=>h>=a&&h<b)};
/* Tek kapı: bir araç bu işe çıkabilir mi? Boş metin = çıkabilir, dolu = neden çıkamaz. */
K.engel=function(arac,is){const r=K.arac[arac];if(!r)return 'bilinmeyen araç';
  if(is.kg!=null&&is.kg>r.maxKg)return 'max '+r.maxKg.toLocaleString('tr-TR')+' kg';
  if(is.bogaz&&!r.bogaz)return 'Boğaz geçişi: köprü ve tünele '+(arac==='yaya'?'yaya':arac==='bisiklet'?'bisiklet':r.ad.toLowerCase())+' giremez';
  if(r.maxKm&&is.km>r.maxKm)return 'en fazla '+r.maxKm+' km';
  if(is.kar&&!r.kar)return 'karda kapalı';
  if(is.kar&&r.karMaxKm&&is.km>r.karMaxKm)return 'karda '+r.ad.toLowerCase()+' en fazla '+r.karMaxKm+' km';
  if(r.agir&&is.saat!=null&&K.agirSaatMi(is.saat))return 'ağır vasıta yasak saati ('+K.agirYasak.map(([a,b])=>String(a).padStart(2,'0')+'-'+b).join(', ')+') · planlı gönder';
  if(is.valilik&&r.valilik)return r.agir?'Valilik ağır taşıt yasağı':'Valilik kurye yasağı';
  return ''};
/* adres farkı: eski ve yeni rota fiyatı (TL), paket alındı mı */
K.adresFark=(eski,yeni,alindi)=>{const r5=x=>Math.round(x/5)*5,d=r5(yeni-eski),u=alindi?K.adres.degisimUcreti:0;
  if(!alindi)return {mesafe:Math.max(0,d),ucret:0,iade:Math.max(0,-d),toplam:d};
  return {mesafe:Math.max(0,d),ucret:u,iade:0,toplam:Math.max(0,d)+u}};
window.KURAL=K;
})();
