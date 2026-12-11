/* KAPI kurye uygulaması (gerçek sistem): başvuru, çevrimiçi, havuz, aktif iş, cüzdan. */
(function(){
const {esc,ic,tl,gun,api,canli,konumAl,konumIzle,fotoYukle,harita,toast,ovl,ust,is,girisEkrani}=K;
const S=K.kur('scr');
const ARACLAR=[['motor','Motor'],['bisiklet','Bisiklet'],['yaya','Yaya'],['oto','Otomobil'],['minivan','Minivan'],['panel','Panelvan'],['panelxl','Panelvan XL'],['kamyonet','Kamyonet'],['frigo','Frigorifik'],['kamyon6','6 teker'],['kamyon8','8 teker'],['kamyon10','10 teker'],['kirkayak','Kırkayak'],['tir','Tır'],['forklift','Forklift'],['kepce','Kepçe']];
const BELGE={kimlik:'Kimlik kartı',ehliyet:'Ehliyet',src:'SRC belgesi',sabika:'Adli sicil kaydı',iban:'IBAN belgesi',ruhsat:'Araç ruhsatı',opr:'Operatör belgesi',mak:'Makine ruhsatı',atp:'ATP belgesi'};
const GK={t15:'15 Temmuz Köprüsü',fsm:'FSM Köprüsü',yss:'Yavuz Sultan Selim Köprüsü',avr:'Avrasya Tüneli',vap:'Arabalı vapur'};
const ASAMA={eslesti:['Alışa git','alista','Alış adresine vardım'],alista:['Alışta','alindi','Paketi aldım'],alindi:['Teslime git','teslimde','Teslim adresine vardım'],teslimde:['Teslimde',null,null]};
const vimg=k=>'<span class="im">'+(window.ARAC&&ARAC[k]||'')+'</span>';
let st={ekran:'ana',ov:null,ben:null,arac:'motor',cevrimici:false,havuz:[],nakitBorc:0,aktif:null,is:null,cuzdan:null,konum:null,teklifIs:null,sf:'hepsi',sipler:null,bonus:null,havuzBonus:null,mesajlar:[]};
let H=null,C=null,HC=null,izle=null,zH=null,zK=null;

async function basla(){
  if(!K.oturum){girisEkrani(S,{rol:'kurye',baslik:'KAPI kuryesi ol',alt:'Kendi saatlerinde çalış, kazancını anında gör.',bitti:basla});return}
  S.onclick=tikla;
  if(K.oturum.kullanici.rol!=='kurye'){S.innerHTML='<div class="body" style="padding:30px 20px"><h2>Bu numara müşteri hesabında</h2><p class="tip">Kurye olarak çalışmak için başka bir numarayla kaydol ya da destekle görüş.</p><button class="go" data-act="cikis" style="width:100%">Çıkış yap</button></div>';return}
  try{st.ben=await api('/kurye/ben')}catch(e){toast(e.message);return}
  if(!st.ben.kurye||st.ben.kurye.basvuru!=='onayli'){git('basvuru');return}
  st.arac=st.ben.kurye.arac;
  const l=await api('/siparis').catch(()=>[]);const ak=l.find(s=>['eslesti','alista','alindi','teslimde'].includes(s.durum));
  if(ak){st.aktif=ak.id;git('aktif');return}
  git('ana');
}
K.oturumBitti=()=>basla();
function git(e){st.ekran=e;st.ov=null;if(e!=='aktif'&&C){C.kapat();C=null}ciz();if(e==='ana')anaBasla();if(e==='aktif')aktifBasla()}
function ciz(){S.innerHTML=R[st.ekran]()+(st.ov?OV[st.ov]():'')+nav();if(H)setTimeout(()=>H.yenile(),0)}
const nav=()=>['ana','siparislerim','bonus','cuzdan','hesap'].includes(st.ekran)?'<nav class="knav" style="grid-template-columns:repeat(5,1fr)">'+[['ana','home','İşler'],['siparislerim','list','Siparişlerim'],['bonus','gift','Bonus'],['cuzdan','wallet','Kazanç'],['hesap','user','Hesap']].map(([k,i,a])=>'<button data-go="'+k+'" class="'+(st.ekran===k?'on':'')+'">'+ic(i)+'<span>'+a+'</span></button>').join('')+'</nav>':'';

/* ---------- başvuru ---------- */
const R={};
R.basvuru=()=>{const b=st.ben,k=b.kurye,bel=Object.fromEntries((b.belgeler||[]).map(x=>[x.tur,x.durum]));
  if(!k)return ust('Başvuru')+'<div class="body"><div class="lbl">Aracın</div><div class="vgrid">'+ARACLAR.map(([a,n])=>'<button class="vbtn'+(st.arac===a?' on':'')+'" data-arac="'+a+'">'+vimg(a)+'<b>'+n+'</b></button>').join('')+'</div>'
    +'<div class="lbl" style="margin-top:12px">Plaka</div><div class="fld"><input id="plaka" placeholder="34 ABC 123" aria-label="Plaka"></div><div class="lbl">IBAN (kazancın buraya yatar)</div><div class="fld"><input id="iban" placeholder="TR.." aria-label="IBAN"></div></div><div class="foot"><button class="go" id="basvur" style="width:100%">Devam</button></div>';
  return ust('Belgeler')+'<div class="body">'+(k.basvuru==='red'?'<div class="note r"><b>Başvurun onaylanmadı</b>Destekle görüş.</div>':'<div class="note b"><b>Başvurun inceleniyor</b>Belgeler onaylanınca çevrimiçi olabilirsin. Genelde 1 iş günü.</div>')
    +b.gereken.map(t=>'<button class="row'+(bel[t]==='onayli'?' on':'')+'" data-belge="'+t+'"><span class="ico">'+ic('doc')+'</span><span class="tx"><b>'+(BELGE[t]||t)+'</b><small>'+({onayli:'Onaylandı',bekliyor:'Yüklendi · inceleniyor',red:'Reddedildi · yeniden yükle'}[bel[t]]||'Fotoğrafını çek')+'</small></span>'+(bel[t]==='onayli'?ic('shield','#1a7f4b'):ic('cam'))+'</button>').join('')
    +'<button class="go ghost" data-act="yenile" style="width:100%;margin-top:10px">Durumu yenile</button></div>'};

/* ---------- ana: çevrimiçi ve havuz ---------- */
R.ana=()=>'<div class="mstage"><div class="mapw"><div id="harita" style="position:absolute;inset:0"></div></div>'
  +'<div class="stat"><button class="pill" data-act="cevrimici" style="cursor:pointer"><i style="background:'+(st.cevrimici?'#1a7f4b':'#97a1b5')+'"></i><b>'+(st.cevrimici?'Çevrimiçi':'Çevrimdışı')+'</b></button></div>'
  +'<div class="ksheet"><div class="grab"></div><div class="sbody">'
  +(!st.cevrimici?'<p class="tip">İş almak için çevrimiçi ol. Konumun sadece iş varken müşteriyle paylaşılır.</p><button class="go" data-act="cevrimici" style="width:100%">Çevrimiçi ol</button>'
    :(st.havuzBonus?'<button class="note b" data-go="bonus" style="width:100%;text-align:left;border:0;cursor:pointer"><b>'+esc(st.havuzBonus.ad)+' · '+st.havuzBonus.yapilan+'/'+st.havuzBonus.hedef+'</b>Tamamlarsan +'+tl(st.havuzBonus.odul)+', komisyonsuz.<span class="bar" style="display:block;height:6px;border-radius:3px;background:#dbe4f7;margin-top:6px"><i style="display:block;height:100%;border-radius:3px;background:#ffc61a;width:'+Math.round(st.havuzBonus.yapilan/st.havuzBonus.hedef*100)+'%"></i></span></button>':'')
     +(st.nakitBorc>=500?'<div class="note y"><b>Nakit borç limitin dolu ('+tl(st.nakitBorc)+')</b>Nakit işler kapalı. Kazanç ekranından mahsup et.</div>':'')
     +(st.havuz.length?st.havuz.map(j=>'<div class="jc'+(j.kilitli?' off':'')+'" style="padding-top:0;overflow:hidden"><div style="margin:0 -14px 8px;padding:6px 14px;font:700 12.5px Inter;color:#fff;background:'+(j.planli?'#1f48a8':j.ekspres?'#d9352b':'#1a7f4b')+';display:flex;justify-content:space-between"><span>'+(j.planli?'Planlı · '+gun(j.planli):'Şimdi')+'</span><span>'+(j.alisKm!=null?'~'+j.alisKm.toLocaleString('tr-TR')+' km':'')+'</span></div><div>'+(j.ekspres?'<span class="tg ex">EKSPRES</span>':'')+(j.mod==='teklif'?'<span class="tg of">TEKLİFLİ</span>':'')+(j.odeme.startsWith('nakit')?'<span class="tg nk">NAKİT</span>':'<span class="tg">'+(j.odendi?'ÖDENDİ':'KARTLI')+'</span>')+(j.yuk?'<span class="tg" style="background:#fff1e0;color:#a05a00">'+esc(j.yuk)+'</span>':'')+(j.araDurak?'<span class="tg">+'+j.araDurak+' durak</span>':'')+(j.gecis?'<span class="tg">'+esc(GK[j.gecis])+'</span>':'')+'</div><div class="rt"><i></i><span>'+esc(j.alis)+'</span><i class="b"></i><span>'+esc(j.teslim)+'</span></div><div class="bt"><small>'+esc(j.tur)+' · '+j.kg+' kg · '+j.km.toLocaleString('tr-TR')+' km'+(j.gecis?'<br>geçiş müşterinin seçimi · '+tl(j.gecisUcret)+' iade':'')+(j.kilitli?'<br><b style="color:#b3261e">'+esc(j.kilitli)+'</b>':'')+'</small><span style="text-align:right"><span class="nt">'+tl(j.net)+'</span><br><small>net'+(j.mod==='teklif'?' · teklif '+tl(j.fiyat):'')+'</small></span></div>'+(j.kilitli?'':'<div style="display:flex;gap:6px;margin-top:8px">'+(j.mod==='teklif'?'<button class="go ghost" data-karsi="'+j.id+'" style="flex:1">Karşı teklif</button>':'')+'<button class="go" data-kabul="'+j.id+'" style="flex:1">Kabul et</button></div>')+'</div>').join(''):'<p class="tip"><span class="spin"></span> Yakınında iş bekleniyor…</p>'))
  +'</div></div></div>';

/* ---------- aktif iş ---------- */
R.aktif=()=>{const s=st.is;if(!s)return ust('İş')+'<div class="body"><span class="spin"></span></div>';
  const a=ASAMA[s.durum]||[],hedef=['eslesti','alista'].includes(s.durum)?{m:s.alis_metin,lat:s.alis_lat,lng:s.alis_lng,t:s.alis_tarif}:{m:s.teslim_metin,lat:s.teslim_lat,lng:s.teslim_lng,t:s.teslim_tarif};
  const ad=s.adresDegisim&&s.adresDegisim.durum==='bekliyor'?s.adresDegisim:null;
  return '<div class="mstage"><div class="mapw"><div id="harita" style="position:absolute;inset:0"></div></div><div class="stat"><span class="pill"><i></i><b>'+esc(a[0]||s.durum)+'</b></span><span class="pill code">'+s.kod+'</span></div>'
  +'<div class="ksheet"><div class="grab"></div><div class="sbody">'
  +(ad?'<div class="note y"><b>Müşteri teslim adresini değiştirmek istiyor</b>'+esc(ad.yeni_metin)+'<br>Mesafe farkı +'+tl(ad.mesafe)+(ad.ucret?' · değişiklik ücreti +'+tl(ad.ucret)+' (kesintisiz)':'')+'<div style="display:flex;gap:8px;margin-top:8px"><button class="go red" data-adres="0" style="flex:1">Reddet</button><button class="go" data-adres="1" style="flex:1">Kabul et</button></div><small>Reddetmek cezasız; müşteriden hiçbir şey çekilmez.</small></div>':'')
  +'<div class="row"><span class="ico">'+ic(['eslesti','alista'].includes(s.durum)?'box':'map','#1f48a8')+'</span><span class="tx"><b>'+esc(hedef.m)+'</b><small>'+(hedef.t?esc(hedef.t):(['eslesti','alista'].includes(s.durum)?'Alış':'Teslim'))+'</small></span><a class="go ghost" aria-label="Navigasyonu aç" style="flex:none;width:44px;height:44px;padding:0;display:grid;place-items:center" href="https://www.google.com/maps/dir/?api=1&destination='+hedef.lat+','+hedef.lng+'" target="_blank" rel="noopener">'+ic('nav')+'</a></div>'
  +'<p class="tip">'+esc(s.paket_tur)+' · '+s.kg+' kg'+(s.ekspres?' · EKSPRES':'')+(s.gecis?' · Geçiş: müşterinin seçimi · '+GK[s.gecis]+'. Yol kapanırsa geçişi yine müşteri seçer.':'')+(s.yol_durum?' · Alıcı: '+({evde:'evde',kapici:'kapıcıya bırak',emanet:'emanet noktası'}[s.yol_durum]):'')+'</p>'
  +(s.durum==='alista'?'<button class="go ghost" data-foto="alis" style="width:100%;margin-bottom:8px">'+ic('cam')+' Paketin fotoğrafını çek</button>':'')
  +(s.durum==='teslimde'?'<button class="go ghost" data-foto="teslim" style="width:100%;margin-bottom:8px">'+ic('cam')+' Teslim fotoğrafı</button><div class="lbl">Alıcının PIN’i</div><div class="pin"><input id="pin" inputmode="numeric" maxlength="4" autocomplete="off" aria-label="PIN" style="width:160px;letter-spacing:.4em"></div>'+(s.odeme_yontemi.startsWith('nakit')?'<div class="note y"><b>Nakit: '+tl((s.fiyat+s.ekler_tutar)/100)+'</b>'+(s.odeme_yontemi==='nakit-alici'?'Alıcıdan al.':'Gönderen alışta ödedi.')+'</div>':'')+'<button class="go" id="teslim" style="width:100%;margin-top:8px">Teslim et</button><button class="go ghost" data-ov="emanet" style="width:100%;margin-top:8px">Alıcı yok · emanet noktası</button>':'')
  +(a[1]?'<button class="go" data-asama="'+a[1]+'" style="width:100%">'+a[2]+'</button>':'')
  +'<button class="go ghost" data-act="mesaj" style="width:100%;margin-top:8px">'+ic('chat')+' Müşteriye yaz</button>'
  +(['eslesti','alista'].includes(s.durum)?'<button class="go ghost" data-ov="reddet" style="width:100%;margin-top:8px;color:#b3261e">Bu paketi taşımam</button>':'')
  +'</div></div></div>'};

R.bitti=()=>{const s=st.is;return ust('Teslim edildi')+'<div class="body"><div class="note g" style="text-align:center">Teslim kaydedildi<span class="big" style="display:block;color:#0c1426">'+s.kod+'</span></div><div class="sec"><h3>Müşteriyi puanla</h3><div class="stars">'+[1,2,3,4,5].map(n=>'<button data-puan="'+n+'">★</button>').join('')+'</div><div class="chips">'+['Kibardı','Hazırdı','Yanlış adres','Beklettiler','Paket beyandan farklı'].map(x=>'<button class="chip" data-etiket="'+x+'">'+x+'</button>').join('')+'</div></div><button class="go" data-go="ana" style="width:100%">Yeni işlere dön</button></div>'};

const SF=[['hepsi','Hepsi'],['yolda','Yolda'],['bitti','Bitti'],['iptal','İptal edildi']];
const SD={eslesti:'Alışa gidiyor',alista:'Alışta',alindi:'Yolda',teslimde:'Kapıda',teslim:'Teslim edildi',emanet:'Emanete bırakıldı',iptal:'İptal edildi'};
R.siparislerim=()=>ust('Siparişlerim')+'<div class="seg" role="tablist" style="margin:0 14px 6px">'+SF.map(([k,a])=>'<button role="tab" aria-selected="'+(st.sf===k)+'" class="'+(st.sf===k?'on':'')+'" data-sf="'+k+'">'+a+'</button>').join('')+'</div><div class="body" style="padding-top:4px">'
  +(!st.sipler?'<span class="spin"></span>':st.sipler.length?st.sipler.map(s=>'<div class="sec" style="padding:12px 14px"><div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:700"><span style="color:#1f48a8">'+(s.ekspres?'Ekspres':'Standart')+' · '+esc(s.tur)+'</span><span style="color:'+(s.durum==='iptal'?'#b3261e':['teslim','emanet'].includes(s.durum)?'#1a7f4b':'#a07800')+'">'+SD[s.durum]+'</span></div>'
    +'<div class="rt" style="margin:8px 0"><div><i style="background:#1f48a8"></i> '+esc(s.alis.split(',')[0])+'</div>'+s.duraklar.map(d=>'<div><i style="background:#97a1b5"></i> '+esc((d||'Ara durak').split(',')[0])+'</div>').join('')+'<div><i style="background:#ffc61a"></i> '+esc(s.teslim.split(',')[0])+'</div></div>'
    +'<small class="tip" style="display:block">'+gun(s.zaman)+' · '+s.kod+(s.gecis?' · '+GK[s.gecis]+' iade '+tl(s.gecisIade):'')+(s.iptalNeden?' · '+esc(s.iptalNeden):'')+'</small>'
    +'<div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;border-top:1px solid #edf0f5;padding-top:8px"><span><b>'+tl(s.kazanc)+'</b><small class="tip"> kazanç</small></span><small class="tip" style="flex:1;text-align:right;margin-right:8px">Gönderen: '+esc(s.musteri)+'</small>'+(s.puanlanabilir?'<button class="go ghost" data-puanla="'+s.id+'" style="flex:none;width:auto;min-height:0;height:34px;padding:0 14px;font-size:13px">Puanla</button>':'')+'</div></div>').join('')+'<p class="tip" style="text-align:center">Son 180 günün siparişleri gösteriliyor.</p>'
    :'<p class="tip">Bu listede sipariş yok.</p>')+'</div>';
R.bonus=()=>ust('Bonus')+'<div class="body">'+(!st.bonus?'<span class="spin"></span>':st.bonus.length?st.bonus.map(b=>'<div class="sec" style="'+(b.kazanildi?'background:#e9f7ef':'')+'"><div style="display:flex;justify-content:space-between;gap:10px"><b>'+esc(b.ad)+'</b><b style="color:#1a7f4b;white-space:nowrap">+'+tl(b.odul)+'</b></div><p class="tip" style="margin:4px 0 8px">'+esc(b.aciklama||({sefer:b.hedef+' teslim yap',yagmur:'Yağmurda ya da karda '+b.hedef+' teslim yap',ekspres:b.hedef+' ekspres teslim yap'}[b.tur]))+' · son gün '+gun(b.bitis)+'</p><div style="height:10px;border-radius:5px;background:#e6ebf4"><i style="display:block;height:100%;border-radius:5px;background:'+(b.kazanildi?'#1a7f4b':'#ffc61a')+';width:'+Math.round(b.yapilan/b.hedef*100)+'%"></i></div><small class="tip">'+(b.kazanildi?'Tamamlandı, ödül hesabına yazıldı':b.yapilan+'/'+b.hedef+' tamamlandı')+'</small></div>').join('')+'<p class="tip">Bonuslar komisyonsuz, kazanç hesabına yatar.</p>':'<p class="tip">Şu an açık bonus görevi yok. Yeni görevler buraya düşer.</p>')+'</div>';

R.cuzdan=()=>{const c=st.cuzdan;return ust('Kazanç')+'<div class="body">'+(!c?'<span class="spin"></span>':'<div class="wal"><small>Alacağın</small><b class="big">'+tl(c.alacak)+'</b><small>'+(c.iban?'IBAN '+c.iban+' hesabına yatar':'IBAN ekle')+'</small></div>'
  +(c.nakitBorc?'<div class="note y"><b>Nakit komisyon borcun: '+tl(c.nakitBorc)+'</b>Alacağından düşebilirsin.<button class="go" data-act="mahsup" style="margin-top:8px">Alacağımdan düş</button></div>':'')
  +'<div class="sec"><h3>Hareketler</h3>'+(c.hareket.length?c.hareket.map(h=>'<div class="row"><span class="tx"><b>'+esc(h.aciklama)+'</b><small>'+gun(h.zaman)+'</small></span><span class="val">'+(h.tutar>0?'+':'')+tl(h.tutar)+'</span></div>').join(''):'<p class="tip">Henüz hareket yok.</p>')+'</div>'
  +'<div class="sec"><h3>Geçişlerim</h3><p class="tip">Geçişi müşteri seçer; ödediğin geçiş ücreti GPS ile doğrulanıp sana iade edilir. Vapur gibi GPS’in göremediği geçişte fişi yükle.</p>'+(c.gecis.length?c.gecis.map(g=>'<div class="row"><span class="tx"><b>'+(GK[g.gecis]||g.gecis)+'</b><small>'+gun(g.zaman)+' · '+({onay:'İade onaylandı',bekliyor:'İnceleniyor',red:'Reddedildi'}[g.durum])+'</small></span><span class="val">'+tl(g.tutar/100)+'</span></div>').join(''):'')+'</div>')+'</div>'};
R.hesap=()=>ust('Hesap')+'<div class="body"><div class="sec"><b>'+esc(st.ben.kullanici.ad)+'</b><p class="tip">'+esc(st.ben.kullanici.telefon)+' · '+esc(st.ben.kurye.arac)+' · '+esc(st.ben.kurye.plaka||'')+'</p></div><button class="go ghost" data-act="mola" style="width:100%">Mola verdim (süre sıfırlansın)</button><button class="go ghost" data-act="cikis" style="width:100%;margin-top:8px">Çıkış yap</button></div>';

const OV={};
OV.karsi=()=>{const j=st.havuz.find(x=>x.id===st.teklifIs);return ovl('Karşı teklif','<p class="tip" style="margin-top:0">Müşterinin teklifi '+tl(j.fiyat)+'. En fazla '+tl(j.ust)+' teklif verebilirsin.</p><div class="fld"><input id="karsi" type="number" inputmode="numeric" min="'+j.fiyat+'" max="'+j.ust+'" step="5" value="'+Math.min(j.ust,Math.round(j.fiyat*1.1/5)*5)+'" aria-label="Teklif"></div><div class="lbl">Alışa kaç dakikada varırsın</div><div class="fld"><input id="kdk" type="number" inputmode="numeric" value="8" aria-label="Dakika"></div>','<button class="go" id="karsiGonder" style="width:100%">Teklifi gönder</button>')};
OV.reddet=()=>ovl('Paketi taşımayı reddet','<p class="tip" style="margin-top:0">Güvenliğin önce gelir. Puanın düşmez, yol ücretin ödenir.</p>'+['Yasaklı ürün şüphesi','Beyan edilenden çok ağır','Ambalaj uygun değil','Gönderen yok'].map(x=>'<button class="row" data-red="'+x+'"><span class="tx"><b>'+x+'</b></span></button>').join(''));
OV.mesaj=()=>K.sohbetHTML(st.mesajlar);
OV.emanet=()=>ovl('Emanet noktası','<p class="tip" style="margin-top:0">Alıcıya ulaşamazsan paketi en yakın emanet noktasına bırak; kodu okut ve fotoğraf çek.</p><div class="fld"><input id="emkod" placeholder="Nokta kodu (E-014)" aria-label="Emanet kodu"></div>','<button class="go" id="emanetBirak" style="width:100%">Bıraktım</button>');

/* ---------- akışlar ---------- */
async function anaBasla(){
  const el=S.querySelector('#harita');if(el){try{H=await harita(el);if(st.konum){H.isaretle('K',st.konum,'K');H.sigdir([st.konum])}}catch(e){}}
  if(st.cevrimici)havuzYenile();
}
async function havuzYenile(){if(!st.cevrimici||st.ekran!=='ana')return;try{const r=await api('/kurye/havuz');st.havuz=r.isler;st.nakitBorc=r.nakitBorc;st.havuzBonus=r.bonus;if(!st.ov)ciz(),H&&st.konum&&H.isaretle('K',st.konum,'K')}catch(e){toast(e.message)}}
async function cevrimici(ac){
  if(ac){const k=await konumAl().catch(()=>null);st.konum=k;await api('/kurye/cevrimici',{govde:{acik:true,...(k||{})}});st.cevrimici=true;
    clearInterval(zH);zH=setInterval(havuzYenile,15000);
    clearInterval(zK);zK=setInterval(async()=>{const k=await konumAl().catch(()=>null);if(k){st.konum=k;api('/kurye/cevrimici',{govde:{acik:true,...k}}).catch(()=>{});H&&H.isaretle('K',k,'K')}api('/kurye/calisma',{govde:{dk:5}}).catch(()=>{})},300000);
    if(HC)HC.kapat();HC=canli('havuz',m=>{if(m.tur==='yeni'||m.tur==='gitti')havuzYenile()});
  }else{await api('/kurye/cevrimici',{govde:{acik:false}});st.cevrimici=false;clearInterval(zH);clearInterval(zK);if(HC){HC.kapat();HC=null}}
  ciz();anaBasla();
}
async function aktifYenile(){try{st.is=await api('/siparis/'+st.aktif);if(['teslim','emanet'].includes(st.is.durum)){git('bitti');return}if(st.is.durum==='iptal'){toast('İş iptal edildi.');st.aktif=null;git('ana');return}if(st.ekran==='aktif'&&!st.ov){ciz();aktifHarita()}}catch(e){toast(e.message)}}
async function aktifBasla(){
  await aktifYenile();
  const el=S.querySelector('#harita');if(el){try{H=await harita(el);aktifHarita()}catch(e){}}
  if(C)C.kapat();C=canli(st.aktif,async m=>{if(m.tur==='mesaj'){await mesajYenile();const s=st.mesajlar.at(-1);if(st.ov!=='mesaj'&&s&&!s.ben)toast('Müşteriden yeni mesaj')}else if(m.tur!=='konum')aktifYenile()});
  if(izle)izle();izle=konumIzle(k=>{st.konum=k;C&&C.gonder(k);H&&H.isaretle('K',k,'K')});
}
function aktifHarita(){const s=st.is;if(!H||!s)return;const A={lat:s.alis_lat,lng:s.alis_lng},B={lat:s.teslim_lat,lng:s.teslim_lng};H.isaretle('A',A,'A');H.isaretle('B',B,'B');H.cizgi([A,B]);H.sigdir([A,B,st.konum],380)}

async function mesajYenile(){try{st.mesajlar=await api('/siparis/'+st.aktif+'/mesaj');if(st.ov==='mesaj'){ciz();const l=S.querySelector('#msjlist');l&&(l.scrollTop=l.scrollHeight)}}catch(e){}}
async function listeYukle(){st.sipler=null;ciz();try{st.sipler=await api('/kurye/siparislerim?f='+st.sf)}catch(e){st.sipler=[];toast(e.message)}if(st.ekran==='siparislerim')ciz()}
async function tikla(e){
  const b=e.target.closest('button,[data-close]');if(!b)return;const d=b.dataset;
  if(d.close&&(e.target===b||b.tagName==='BUTTON')){st.ov=null;ciz();return}
  if(d.go==='siparislerim'){git('siparislerim');return listeYukle()}
  if(d.go==='bonus'){st.bonus=null;git('bonus');st.bonus=await api('/kurye/bonus').catch(x=>(toast(x.message),[]));return ciz()}
  if(d.sf){st.sf=d.sf;return listeYukle()}
  if(d.puanla){st.aktif=d.puanla;st.is={kod:''};git('bitti');return}
  if(d.act==='mesaj'){st.ov='mesaj';await mesajYenile();ciz();const l=S.querySelector('#msjlist');l&&(l.scrollTop=l.scrollHeight);return}
  if(d.hazir){const i=S.querySelector('#msj');if(i)i.value=d.hazir;return}
  if(b.id==='msjGonder')return is(b,async()=>{await K.sohbetGonder(st.aktif,S.querySelector('#msj').value);await mesajYenile()});
  if(d.go){if(d.go==='cuzdan')st.cuzdan=null,api('/kurye/cuzdan').then(c=>{st.cuzdan=c;if(st.ekran==='cuzdan')ciz()}).catch(x=>toast(x.message));git(d.go);return}
  if(d.arac){st.arac=d.arac;ciz();return}
  if(b.id==='basvur')return is(b,async()=>{await api('/kurye/basvuru',{govde:{arac:st.arac,plaka:S.querySelector('#plaka').value,iban:S.querySelector('#iban').value}});st.ben=await api('/kurye/ben');ciz()});
  if(d.belge)return is(b,async()=>{const f=await K.fotoCek(),fd=new FormData();fd.append('dosya',f);fd.append('tur',d.belge);await api('/kurye/belge',{form:fd});st.ben=await api('/kurye/ben');ciz();toast('Belge yüklendi.')});
  if(d.act==='yenile')return is(b,basla);
  if(d.act==='cevrimici')return is(b,()=>cevrimici(!st.cevrimici));
  if(d.kabul)return is(b,async()=>{await api('/siparis/'+d.kabul+'/kabul',{govde:{}});st.aktif=d.kabul;git('aktif')});
  if(d.karsi){st.teklifIs=d.karsi;st.ov='karsi';ciz();return}
  if(b.id==='karsiGonder')return is(b,async()=>{await api('/siparis/'+st.teklifIs+'/karsi-teklif',{govde:{tutar:+S.querySelector('#karsi').value,dk:+S.querySelector('#kdk').value}});st.ov=null;ciz();toast('Teklifin müşteriye gitti. Seçerse iş sana düşer.')});
  if(d.asama)return is(b,async()=>{const k=await konumAl().catch(()=>null);const r=await api('/siparis/'+st.aktif+'/asama',{govde:{asama:d.asama,...(k||{})}});if(r.uyari)toast(r.uyari);await aktifYenile()});
  if(d.foto)return is(b,async()=>{await fotoYukle(st.aktif,d.foto);toast('Fotoğraf kaydedildi.');b.innerHTML=ic('cam')+' Fotoğraf çekildi ✓'});
  if(b.id==='teslim')return is(b,async()=>{await api('/siparis/'+st.aktif+'/teslim',{govde:{pin:S.querySelector('#pin').value}});await aktifYenile()});
  if(b.id==='emanetBirak')return is(b,async()=>{await fotoYukle(st.aktif,'teslim');await api('/siparis/'+st.aktif+'/teslim',{govde:{emanet:S.querySelector('#emkod').value.trim().toUpperCase()}});st.ov=null;await aktifYenile()});
  if(d.red)return is(b,async()=>{await api('/siparis/'+st.aktif+'/reddet',{govde:{neden:d.red}});toast('Reddedildi. Yol ücretin yazıldı.');st.aktif=null;git('ana')});
  if(d.adres!=null)return is(b,async()=>{await api('/siparis/'+st.aktif+'/adres/'+st.is.adresDegisim.id+'/karar',{govde:{onay:d.adres==='1'}});toast(d.adres==='1'?'Yeni adres onaylandı, rota güncellendi.':'Reddettin. Teslim eski adrese.');await aktifYenile()});
  if(d.ov){st.ov=d.ov;ciz();return}
  if(d.puan){st.puan=+d.puan;S.querySelectorAll('[data-puan]').forEach(x=>x.classList.toggle('on',+x.dataset.puan<=st.puan));return api('/siparis/'+st.aktif+'/puan',{govde:{yildiz:st.puan,etiketler:[...S.querySelectorAll('[data-etiket].on')].map(x=>x.dataset.etiket)}}).then(()=>toast('Kaydedildi. Müşteri görmez.')).catch(x=>toast(x.message))}
  if(d.etiket){b.classList.toggle('on');return}
  if(d.act==='mahsup')return is(b,async()=>{const r=await api('/kurye/borc-mahsup',{govde:{}});toast(tl(r.mahsup)+' düşüldü.');st.cuzdan=await api('/kurye/cuzdan');ciz()});
  if(d.act==='mola')return is(b,async()=>{await api('/kurye/calisma',{govde:{mola:true}});toast('Mola kaydedildi.')});
  if(d.act==='cikis'){if(st.cevrimici)await cevrimici(false).catch(()=>{});K.cikis()}
}
basla();
})();
