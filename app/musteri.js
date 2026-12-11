/* KAPI müşteri uygulaması (gerçek sistem). Prototipteki ekran dili, sunucuya bağlı. */
(function(){
const {esc,ic,tl,saat,gun,api,canli,konumAl,adresAra,adresKonum,harita,toast,ovl,ust,is,girisEkrani}=K;
const S=K.kur('scr');
const TURLER=[['Evrak',2],['Çiçek',15],['Pasta',20],['Elektronik',30],['Koli',60],['Toptan ürün',3000],['Beyaz eşya',300],['Mobilya',1500],['Parça eşya taşıma',3000],['Palet / yük',25000]];
const VG=[['Küçük paket',['yaya','bisiklet','motor']],['Otomobil ve van',['oto','minivan','panel','panelxl']],['Kamyonet',['kamyonet','frigo']],['Ağır vasıta',['kamyon6','kamyon8','kamyon10','kirkayak','tir']]];
const GK={t15:'1. köprü · 15 Temmuz',fsm:'2. köprü · FSM',yss:'3. köprü · Yavuz S. Selim',avr:'Tünel · Avrasya',vap:'Vapur · Harem–Sirkeci'};
const DURUM={odeme:'Ödeme bekleniyor',planli:'Planlı',havuz:'Kurye aranıyor',eslesti:'Kurye alışa geliyor',alista:'Kurye alışta',alindi:'Paket yolda',teslimde:'Kurye kapıda',teslim:'Teslim edildi',emanet:'Emanet noktasında',iptal:'İptal edildi'};
const fE=m=>m>=90?'~'+(Math.round(m/30)/2).toLocaleString('tr-TR')+' sa':'~'+m+' dk';
const fK=w=>w>=1000?(w/1000).toLocaleString('tr-TR')+' t':w+' kg';
const vimg=k=>'<span class="im">'+(window.ARAC&&ARAC[k]?ARAC[k]:'')+'</span>';

let st={ekran:'ana',ov:null,alis:null,teslim:null,tur:'Koli',kg:3,arac:'motor',gecis:null,mod:'sabit',teklif:null,ekspres:false,odeme:'kart',ekler:[],alici:{ad:'',tel:''},teklifSonuc:null,yukleniyor:false,aktif:null,sip:null,liste:[],cuzdan:null,ben:null,adresAlan:null,adresler:[],aramaSonuc:[],adresDeg:null,yasakli:false};
let H=null,C=null,yenileZ=null;

/* ---------- akış ---------- */
async function basla(){
  if(!K.oturum){girisEkrani(S,{rol:'musteri',baslik:'Gönderin kapıdan kapıya',alt:'Telefonuna gelen kodla giriş yap.',bitti:basla});return}
  S.onclick=tikla;S.oninput=yaz;S.onchange=degis;
  const h=location.hash.slice(1);
  if(h==='odeme-tamam'||h==='odeme-hata'){history.replaceState(null,'',location.pathname);toast(h==='odeme-tamam'?'Ödeme onaylandı, kurye aranıyor.':'Ödeme tamamlanmadı.')}
  try{st.ben=await api('/ek/ben');const l=await api('/siparis');st.liste=l;const ak=l.find(s=>['odeme','havuz','eslesti','alista','alindi','teslimde'].includes(s.durum));if(ak){st.aktif=ak.id;return git('takip')}}catch(e){toast(e.message)}
  git('ana');
}
K.oturumBitti=()=>basla();

function git(e){st.ekran=e;st.ov=null;if(C&&e!=='takip'){C.kapat();C=null}clearInterval(yenileZ);ciz();if(e==='ana')haritaAna();if(e==='takip')takipBasla()}
function ciz(){const kay=(S.querySelector('.vlist')||{}).scrollTop;S.innerHTML=R[st.ekran]()+(st.ov?OV[st.ov]():'')+nav();const v=S.querySelector('.vlist');if(v&&kay)v.scrollTop=kay;if(H)setTimeout(()=>H.yenile(),0)}
const nav=()=>['ana','siparisler','cuzdan','hesap'].includes(st.ekran)?'<nav class="knav">'+[['ana','home','Ana sayfa'],['siparisler','list','Siparişler'],['cuzdan','wallet','Cüzdan'],['hesap','user','Hesap']].map(([k,i,a])=>'<button data-go="'+k+'" class="'+(st.ekran===k?'on':'')+'">'+ic(i)+'<span>'+a+'</span></button>').join('')+'</nav>':'';

/* ---------- fiyat ---------- */
let fz=null;
function fiyatIste(){clearTimeout(fz);if(!st.alis||!st.teslim)return;st.yukleniyor=true;fz=setTimeout(async()=>{
  try{st.teklifSonuc=await api('/siparis/fiyat',{govde:{alis:st.alis,teslim:st.teslim,kg:st.kg,tur:st.tur,ekspres:st.ekspres,gecis:st.gecis,ekler:st.ekler}});
    const a=secili();if(!a||a.engel){const ilk=st.teklifSonuc.araclar.find(x=>!x.engel);if(ilk)st.arac=ilk.arac}
  }catch(e){toast(e.message)}st.yukleniyor=false;if(st.ekran==='ana'||st.ekran==='detay')ciz();haritaCiz()},250)}
const secili=()=>st.teklifSonuc&&st.teklifSonuc.araclar.find(a=>a.arac===st.arac);

async function haritaAna(){const el=S.querySelector('#harita');if(!el)return;try{H=await harita(el);haritaCiz()}catch(e){el.innerHTML='<p class="tip" style="padding:20px">'+esc(e.message)+'</p>'}}
function haritaCiz(){if(!H)return;H.isaretle('A',st.alis,'A');H.isaretle('B',st.teslim,'B');H.cizgi(st.alis&&st.teslim?[st.alis,st.teslim]:[],st.teklifSonuc&&st.teklifSonuc.cizgi);H.sigdir([st.alis,st.teslim],360)}

/* ---------- ekranlar ---------- */
const R={};
R.ana=()=>{const t=st.teklifSonuc,a=secili();
  const adr=(k,et,b)=>'<button class="arow" data-adr="'+k+'"><span class="ico" style="background:'+(k==='alis'?'#e7eefc':'#fff6d6')+'">'+ic(k==='alis'?'box':'map',k==='alis'?'#1f48a8':'#a07800')+'</span><span class="tx"><small>'+et+'</small><b>'+(b?esc(b.metin):'Adres seç')+'</b></span></button>';
  return '<div class="mstage"><div class="mapw"><div id="harita" style="position:absolute;inset:0"></div></div>'
  +'<div class="top"><div class="acard">'+adr('alis','Alış',st.alis)+adr('teslim','Teslim',st.teslim)+'</div></div>'
  +'<div class="ksheet"><div class="grab"></div><div class="sbody">'
  +(!st.alis||!st.teslim?'<p class="tip" style="margin:6px 2px 10px">Alış ve teslim adresini seç, fiyatlar gelsin.</p>':!t?'<p class="tip"><span class="spin"></span> Fiyatlar hesaplanıyor…</p>'
    :'<div class="vlist" role="listbox" aria-label="Araçlar">'+VG.map(([g,ks])=>'<div class="vgrp"><div class="vgh">'+g+'</div>'+t.araclar.filter(x=>ks.includes(x.arac)).map(x=>'<button class="vr'+(x.arac===st.arac?' on':'')+(x.engel?' off':'')+'" data-arac="'+x.arac+'" role="option" aria-selected="'+(x.arac===st.arac)+'">'+vimg(x.arac)+'<span class="vt"><b>'+esc(x.ad)+'</b><small>'+(x.engel?esc(x.engel):fE(x.dk)+' · '+fK(x.kapasite))+'</small></span><span class="pr">'+(x.engel?'—':tl(x.fiyat))+'</span></button>').join('')+'</div>').join('')+'</div>')
  +(t&&t.gecisGerek&&a&&!a.engel?'<button class="chip" data-ov="gecis" style="margin-top:8px">'+ic('swap')+' Boğaz: '+esc(GK[a.gecis]||'seç')+(st.gecis?'':' · önerilen')+'</button>':'')
  +'<div class="qrow" style="margin-top:8px"><button class="qb" data-ov="paket">'+ic('box')+' '+esc(st.tur)+' · '+st.kg+' kg</button><button class="qb'+(st.ekspres?' warn':'')+'" data-act="ekspres">'+ic('bolt')+(st.ekspres?' Ekspres':' Standart')+'</button><button class="qb" data-act="mod">'+ic('tag')+(st.mod==='teklif'?' Teklif ver':' Sabit fiyat')+'</button></div>'
  +'<button class="go" data-go="detay" style="margin-top:10px;width:100%"'+(!a||a.engel||st.yukleniyor?' disabled':'')+'>Devam'+(a&&!a.engel?' <span class="sm">· '+tl(a.fiyat+a.ekler)+'</span>':'')+'</button>'
  +'</div></div></div>'};

R.detay=()=>{const a=secili();if(!a)return R.ana();const enAz=a.enAzTeklif,toplam=(st.mod==='teklif'?(st.teklif||a.fiyat):a.fiyat)+a.ekler;
  return ust('Sipariş özeti','ana')+'<div class="body">'
  +'<div class="sec"><h3>Rota</h3><p><b>'+esc(st.alis.metin)+'</b> → <b>'+esc(st.teslim.metin)+'</b></p><p class="tip">'+esc(a.ad)+' · '+a.km+' km · '+fE(a.dk)+(a.gecis?' · '+GK[a.gecis]+' ('+tl(a.gecisUcret)+' geçiş dahil)':'')+'</p></div>'
  +'<div class="sec"><h3>Alıcı</h3><div class="fld"><input id="aad" placeholder="Alıcının adı" value="'+esc(st.alici.ad)+'" aria-label="Alıcı adı"></div><div class="fld" style="margin-top:8px"><input id="atel" type="tel" placeholder="Alıcının telefonu (kuryeyle paylaşılmaz)" value="'+esc(st.alici.tel)+'" aria-label="Alıcı telefonu"></div></div>'
  +(st.mod==='teklif'?'<div class="sec"><h3>Teklifin</h3><div class="fld"><input id="teklif" type="number" inputmode="numeric" min="'+enAz+'" step="5" value="'+(st.teklif||Math.round(a.fiyat*.94/10)*10)+'" aria-label="Teklif TL"></div><p class="tip">En az '+tl(enAz)+'. Kuryeler kabul eder ya da karşı teklif verir, sen seçersin.</p></div>':'')
  +'<div class="sec"><h3>Ödeme</h3>'+[['kart','Kart','Kartında bloke, teslimde tahsil'],['cuzdan','KAPI cüzdanı','Bakiyeden'],['nakit-ben','Nakit · ben öderim','Kuryeye alışta'],['nakit-alici','Nakit · alıcı öder','3 gönderiden sonra açılır']].map(([k,b,s])=>'<button class="row'+(st.odeme===k?' on':'')+'" data-odeme="'+k+'"><span class="rd"></span><span class="tx"><b>'+b+'</b><small>'+s+'</small></span></button>').join('')+'</div>'
  +'<button class="row'+(st.yasakli?' on':'')+'" data-act="yasakli" style="margin-top:10px"><span class="cb"></span><span class="tx"><b>Pakette yasaklı ürün yok</b><small>Silah, ilaç, nakit, yanıcı, canlı hayvan… Kurye içeriğe bakabilir; şüphelenirse reddeder, yol ücreti kesilir.</small></span></button>'
  +'<div class="note y" style="margin-top:10px"><b>Değerli eşya gönderme</b>Hasar olursa alış ve teslim fotoğrafıyla doğrulanıp kayda geçer.</div>'
  +'</div><div class="foot"><button class="go" id="siparisVer" style="width:100%"'+(st.yasakli?'':' disabled')+'>'+(st.mod==='teklif'?'Teklifi gönder':'Kurye çağır')+' · '+tl(toplam)+'</button></div>'};

R.takip=()=>{const s=st.sip;if(!s)return ust('Sipariş','siparisler')+'<div class="body"><p class="tip"><span class="spin"></span></p></div>';
  const adim=['havuz','eslesti','alista','alindi','teslimde','teslim'],i=adim.indexOf(s.durum==='emanet'?'teslim':s.durum),bitti=['teslim','emanet','iptal'].includes(s.durum);
  return '<div class="mstage"><div class="mapw"><div id="harita" style="position:absolute;inset:0"></div></div><div class="stat"><span class="pill"><i></i><b>'+DURUM[s.durum]+'</b></span><span class="pill code">'+s.kod+'</span></div>'
  +'<div class="ksheet"><div class="grab"></div><div class="sbody">'
  +(s.durum==='odeme'?'<div class="note y"><b>Ödeme tamamlanmadı</b>Kart onayını bitir ya da iptal et.</div>':'')
  +(s.durum==='havuz'&&s.mod==='teklif'?'<div class="sec"><h3>Gelen teklifler</h3>'+(s.teklifler.length?s.teklifler.map(t=>'<div class="row"><span class="tx"><b>'+esc(t.ad.split(' ')[0])+' · '+tl(t.tutar/100)+'</b><small>★ '+(+t.puan).toFixed(1)+(t.dk?' · alışa '+t.dk+' dk':'')+'</small></span><button class="go" style="padding:8px 14px" data-tkabul="'+t.id+'">Seç</button></div>').join(''):'<p class="tip">Kuryeler bakıyor. Senin teklifin: '+tl(s.teklif/100)+'</p>')+'</div>':'')
  +(s.kurye?'<div class="row"><span class="av">'+esc(s.kurye.ad[0]||'K')+'</span><span class="tx"><b>'+esc(s.kurye.ad.split(' ')[0])+' · ★ '+(+s.kurye.puan).toFixed(1)+'</b><small>'+esc(s.kurye.plaka||'')+'</small></span></div>':'')
  +(!bitti&&s.pin?'<div class="pinbox"><small>Teslim PIN’i · alıcıya ilet</small><b>'+s.pin.split('').join(' ')+'</b></div>':'')
  +'<ol class="steps">'+['Kurye bulundu','Alışta','Paket alındı','Kapıda','Teslim'].map((x,j)=>'<li class="'+(i>=j+1?'done':i===j?'now':'')+'"><i></i>'+x+'</li>').join('')+'</ol>'
  +(s.adresDegisim&&s.adresDegisim.durum==='bekliyor'?'<div class="note y"><b>Adres değişikliği kurye onayında</b>'+esc(s.adresDegisim.yeni_metin)+' · '+tl(s.adresDegisim.toplam)+'</div>':'')
  +(!bitti?'<div class="acts">'+(['eslesti','alista','alindi','teslimde'].includes(s.durum)?'<button data-ov="adres">'+ic('map')+'<span>Adres değiştir</span></button>':'')+(s.kurye?'<button data-act="mesaj">'+ic('chat')+'<span>Kuryeye yaz</span></button>':'')+'<button data-act="paylas">'+ic('share')+'<span>Alıcı linki</span></button>'+(['odeme','havuz','eslesti','planli'].includes(s.durum)?'<button data-act="iptal">'+ic('x')+'<span>İptal</span></button>':'')+'</div>':'')
  +(bitti&&s.durum!=='iptal'?'<div class="sec"><h3>Kuryeyi puanla</h3><div class="stars">'+[1,2,3,4,5].map(n=>'<button data-puan="'+n+'" aria-label="'+n+' yıldız">★</button>').join('')+'</div></div><button class="row" data-ov="hasar"><span class="ico">'+ic('alert','#b3261e')+'</span><span class="tx"><b>Hasar ya da kayıp bildir</b><small>Alış ve teslim fotoğrafıyla doğrulanır · 72 saatte karar</small></span></button>':'')
  +(bitti?'<button class="go ghost" data-go="ana" style="width:100%;margin-top:10px">Yeni gönderi</button>':'')
  +'</div></div></div>'};

R.siparisler=()=>ust('Siparişlerim')+'<div class="body">'+(st.liste.length?st.liste.map(s=>'<button class="row" data-sip="'+s.id+'"><span class="tx"><b>'+esc(s.alis_metin.split(',')[0])+' → '+esc(s.teslim_metin.split(',')[0])+'</b><small>'+s.kod+' · '+gun(s.olusturma)+' · '+DURUM[s.durum]+'</small></span><span class="val">'+tl((s.fiyat||s.liste_fiyat)/100)+'</span></button>').join(''):'<p class="tip">Henüz sipariş yok.</p>')+'</div>';
R.cuzdan=()=>{const c=st.cuzdan;return ust('Cüzdan')+'<div class="body"><div class="wal"><small>Bakiye</small><b class="big">'+(c?tl(c.bakiye):'…')+'</b><button class="go" data-ov="yukle">Bakiye yükle</button></div><div class="sec"><h3>Hareketler</h3>'+(c&&c.hareket.length?c.hareket.map(h=>'<div class="row"><span class="tx"><b>'+esc(h.aciklama)+'</b><small>'+gun(h.zaman)+'</small></span><span class="val">'+(h.tutar>0?'+':'')+tl(h.tutar)+'</span></div>').join(''):'<p class="tip">Hareket yok.</p>')+'</div></div>'};
R.hesap=()=>{const b=st.ben||{};return ust('Hesap')+'<div class="body"><div class="sec"><div class="lbl">Ad soyad</div><div class="fld"><input id="bad" value="'+esc(b.ad||'')+'" aria-label="Ad"></div><p class="tip">'+esc(b.telefon||'')+'</p></div>'
  +'<div class="sec"><h3>İş müşterisi</h3><button class="row'+(b.is_musterisi?' on':'')+'" data-act="isM"><span class="cb"></span><span class="tx"><b>Şirket adına gönderiyorum</b></span></button>'+(b.is_musterisi?'<div class="fld" style="margin-top:8px"><input id="unvan" placeholder="Ünvan" value="'+esc(b.unvan||'')+'"></div><div class="fld" style="margin-top:8px"><input id="vkn" placeholder="Vergi no" value="'+esc(b.vkn||'')+'"></div><div class="seg" style="margin-top:8px"><button data-fat="gonderi" class="'+(b.fatura_tipi!=='ay'?'on':'')+'">Gönderi başı fatura</button><button data-fat="ay" class="'+(b.fatura_tipi==='ay'?'on':'')+'">Aylık fatura</button></div><p class="tip">Fatura aylık da olsa her gönderinin ödemesi o gün alınır.</p>':'')+'</div>'
  +'<button class="go" data-act="kaydet" style="width:100%">Kaydet</button><button class="go ghost" data-act="cikis" style="width:100%;margin-top:8px">Çıkış yap</button></div>'};

/* ---------- katmanlar ---------- */
const OV={};
OV.adres=()=>ovl(st.adresAlan==='alis'?'Alış adresi':st.adresAlan==='teslim'?'Teslim adresi':'Yeni teslim adresi','<div class="fld"><input id="ara" placeholder="Mahalle, sokak, bina" autocomplete="off" aria-label="Adres ara"></div><button class="row" data-act="konumum" style="margin-top:8px"><span class="ico">'+ic('nav','#1f48a8')+'</span><span class="tx"><b>Bulunduğum yer</b></span></button><div id="sonuc">'+st.aramaSonuc.map((x,i)=>'<button class="row" data-sec="'+i+'"><span class="tx"><b>'+esc(x.ad)+'</b></span></button>').join('')+'</div>'+(st.adresDeg?adresDegOzet():''));
function adresDegOzet(){const h=st.adresDeg;if(!h.eski)return'';return '<div class="sum" style="margin-top:10px"><div><span>Şu anki rota</span><span>'+tl(h.eski)+'</span></div><div><span>Yeni rota</span><span>'+tl(h.yeni)+'</span></div>'+(h.mesafe?'<div><span>Mesafe farkı</span><span>+'+tl(h.mesafe)+'</span></div>':'')+(h.ucret?'<div><span>Değişiklik ücreti<small>kuryeye</small></span><span>+'+tl(h.ucret)+'</span></div>':'')+(h.iade?'<div><span>İade</span><span>−'+tl(h.iade)+'</span></div>':'')+'<div class="tot"><span>'+(h.toplam<0?'Sana dönecek':'Ödeyeceğin')+'</span><span>'+tl(Math.abs(h.toplam))+'</span></div></div>'+(h.gecisGerek?'<div class="lbl" style="margin-top:10px">Boğaz geçişi · sen seç</div><div class="seg">'+h.gecisler.map(g=>'<button data-ygec="'+g.kod+'" class="'+(h.gecis===g.kod?'on':'')+'">'+GK[g.kod].split(' · ')[0]+'</button>').join('')+'</div>':'')+'<button class="go" id="adresGonder" style="width:100%;margin-top:10px">'+(h.toplam>0?'Öde ve kuryeye sor':'Kuryeye sor')+'</button>'}
OV.paket=()=>ovl('Paket','<div class="lbl">Ne gönderiyorsun</div><div class="chips">'+TURLER.map(([t])=>'<button class="chip'+(st.tur===t?' on':'')+'" data-tur="'+t+'">'+t+'</button>').join('')+'</div><div class="lbl" style="margin-top:12px">Ağırlık (kg)</div><div class="fld"><input id="kg" type="number" inputmode="decimal" min="0.1" step="0.5" value="'+st.kg+'" aria-label="Ağırlık"></div>','<button class="go" data-close="1" style="width:100%">Tamam</button>');
OV.gecis=()=>{const t=st.teklifSonuc,a=secili();return ovl('Boğaz geçişi','<p class="tip" style="margin-top:0">Sistem en uygununu önerir, seçim senin.</p>'+t.gecisler.map(g=>'<button class="row'+(a.gecis===g.kod?' on':'')+'" data-gecis="'+g.kod+'"><span class="rd"></span><span class="tx"><b>'+GK[g.kod]+(a.onerilenGecis===g.kod?' <span class="tagx">ÖNERİLEN</span>':'')+'</b><small>'+g.km+' km'+(g.ekDk?' · +'+g.ekDk+' dk':'')+'</small></span></button>').join(''),'<button class="go" data-close="1" style="width:100%">Tamam</button>')};
OV.hasar=()=>ovl('Hasar ya da kayıp bildir','<div class="chips">'+[['hasar','Hasarlı geldi'],['eksik','Eksik ürün'],['kayip','Paket gelmedi'],['yanlis','Yanlış adres']].map(([k,a])=>'<button class="chip" data-htur="'+k+'">'+a+'</button>').join('')+'</div><div class="fld" style="margin-top:10px"><textarea id="hacik" rows="3" placeholder="Ne oldu?" aria-label="Açıklama"></textarea></div><p class="tip">Alış ve teslim fotoğrafları dosyaya kendiliğinden eklenir. 72 saatte karar.</p>','<button class="go" id="hasarGonder" style="width:100%">Gönder</button>');
OV.mesaj=()=>K.sohbetHTML(st.mesajlar||[]);
OV.yukle=()=>ovl('Bakiye yükle','<div class="chips">'+[200,500,1000,2500].map(x=>'<button class="chip" data-yukle="'+x+'">'+tl(x)+'</button>').join('')+'</div>','');
OV.odeme=()=>'<div class="ovl"><div class="pan" style="max-height:92%"><div class="shd" style="padding:0 16px"><b>Kart ödemesi</b><button class="back" data-act="odemeKapat" aria-label="Kapat">'+ic('x')+'</button></div><div class="sbody" id="iyzico"><div id="iyzipay-checkout-form" class="responsive"></div></div></div></div>';

/* ---------- olaylar ---------- */
async function tikla(e){
  const b=e.target.closest('button,[data-close]');if(!b)return;const d=b.dataset;
  if(d.close&&(e.target===b||b.tagName==='BUTTON')){st.ov=null;st.adresDeg=null;ciz();return}
  if(d.go){if(d.go==='siparisler')st.liste=await api('/siparis').catch(()=>st.liste);if(d.go==='cuzdan')st.cuzdan=await api('/ek/cuzdan').catch(()=>null);if(d.go==='ana'){st.aktif=null;st.sip=null}git(d.go);return}
  if(d.adr){st.adresAlan=d.adr;st.aramaSonuc=[];st.ov='adres';ciz();setTimeout(()=>{const i=S.querySelector('#ara');i&&i.focus()},50);return}
  if(d.sec!=null){const x=st.aramaSonuc[+d.sec];await is(b,async()=>{const k=await adresKonum(x);adresSecildi(k)});return}
  if(d.act==='konumum'){await is(b,async()=>{const k=await konumAl();adresSecildi({metin:'Bulunduğum yer',...k})});return}
  if(d.arac){st.arac=d.arac;ciz();return}
  if(d.ov){st.ov=d.ov;if(d.ov==='adres'){st.adresAlan='yeni';st.aramaSonuc=[];st.adresDeg=null}ciz();return}
  if(d.tur){st.tur=d.tur;const m=TURLER.find(t=>t[0]===d.tur)[1];if(st.kg>m)st.kg=m;ciz();fiyatIste();return}
  if(d.gecis){st.gecis=d.gecis;st.ov=null;fiyatIste();return}
  if(d.act==='ekspres'){st.ekspres=!st.ekspres;fiyatIste();ciz();return}
  if(d.act==='mod'){st.mod=st.mod==='sabit'?'teklif':'sabit';ciz();return}
  if(d.odeme){st.odeme=d.odeme;ciz();return}
  if(d.act==='yasakli'){st.yasakli=!st.yasakli;ciz();return}
  if(b.id==='siparisVer')return siparisVer(b);
  if(d.tkabul)return is(b,async()=>{await api('/siparis/'+st.aktif+'/teklif/'+d.tkabul+'/kabul',{govde:{}});toast('Kurye seçildi, yola çıkıyor.');await takipYenile()});
  if(d.act==='iptal'){if(!confirmEt(b))return;return is(b,async()=>{const r=await api('/siparis/'+st.aktif+'/iptal',{govde:{neden:'müşteri iptal etti'}});toast(r.yolUcreti?'İptal edildi. Kurye yola çıktığı için '+tl(r.yolUcreti)+' yol ücreti alındı.':'İptal edildi, bloke kaldırıldı.');await takipYenile()})}
  if(d.act==='paylas')return is(b,async()=>{const r=await api('/ek/siparis/'+st.aktif+'/alici-baglanti');if(navigator.share)await navigator.share({title:'KAPI gönderin',text:'Gönderini buradan takip et. Teslimde PIN: '+st.sip.pin,url:r.baglanti}).catch(()=>{});else{await navigator.clipboard.writeText(r.baglanti).catch(()=>{});toast('Alıcı bağlantısı kopyalandı.')}});
  if(d.ygec){st.adresDeg.gecis=d.ygec;await adresHesapla();return}
  if(b.id==='adresGonder')return is(b,async()=>{const h=st.adresDeg;await api('/siparis/'+st.aktif+'/adres',{govde:{yeni:{...h.yer,gecis:h.gecis}}});st.ov=null;st.adresDeg=null;toast('Kuryeye soruldu. Onaylarsa tahsil edilir, reddederse hiçbir şey çekilmez.');await takipYenile()});
  if(d.puan)return is(b,async()=>{await api('/siparis/'+st.aktif+'/puan',{govde:{yildiz:+d.puan}});toast('Teşekkürler.');b.closest('.sec').remove()});
  if(d.htur){S.querySelectorAll('[data-htur]').forEach(x=>x.classList.toggle('on',x===b));st.htur=d.htur;return}
  if(b.id==='hasarGonder')return is(b,async()=>{const r=await api('/siparis/'+st.aktif+'/hasar',{govde:{tur:st.htur||'hasar',aciklama:(S.querySelector('#hacik')||{}).value}});st.ov=null;ciz();toast('Dosya açıldı: '+r.id+'. 72 saatte karar.')});
  if(d.yukle)return is(b,async()=>{const r=await api('/ek/cuzdan/yukle',{govde:{tutar:+d.yukle}});if(r.odemeFormu)return odemeGoster(r.odemeFormu);st.cuzdan=await api('/ek/cuzdan');st.ov=null;ciz();toast('Bakiye yüklendi.')});
  if(d.sip){st.aktif=d.sip;git('takip');return}
  if(d.act==='mesaj'){st.ov='mesaj';await mesajYenile();return}
  if(d.hazir){const i=S.querySelector('#msj');if(i)i.value=d.hazir;return}
  if(b.id==='msjGonder')return is(b,async()=>{await K.sohbetGonder(st.aktif,S.querySelector('#msj').value);await mesajYenile()});
  if(d.act==='odemeKapat'){st.ov=null;ciz();return}
  if(d.act==='isM'){st.ben.is_musterisi=st.ben.is_musterisi?0:1;ciz();return}
  if(d.fat){st.ben.fatura_tipi=d.fat;ciz();return}
  if(d.act==='kaydet')return is(b,async()=>{await api('/ek/ben',{yontem:'PUT',govde:{ad:val('#bad'),isMusterisi:!!st.ben.is_musterisi,faturaTipi:st.ben.fatura_tipi,unvan:val('#unvan'),vkn:val('#vkn')}});st.ben=await api('/ek/ben');toast('Kaydedildi.')});
  if(d.act==='cikis')K.cikis();
}
const val=s=>{const e=S.querySelector(s);return e?e.value:undefined};
function confirmEt(b){if(b.dataset.onay)return true;b.dataset.onay=1;b.querySelector('span')&&(b.querySelector('span').textContent='Emin misin?');setTimeout(()=>{delete b.dataset.onay},4000);return false}
let az=null;
function yaz(e){const t=e.target;
  if(t.id==='ara'){clearTimeout(az);az=setTimeout(async()=>{try{st.aramaSonuc=await adresAra(t.value)}catch(x){st.aramaSonuc=[]}const s=S.querySelector('#sonuc');if(s)s.innerHTML=st.aramaSonuc.map((x,i)=>'<button class="row" data-sec="'+i+'"><span class="tx"><b>'+esc(x.ad)+'</b></span></button>').join('')},300)}
  if(t.id==='aad')st.alici.ad=t.value;if(t.id==='atel')st.alici.tel=t.value;if(t.id==='teklif')st.teklif=+t.value;
}
function degis(e){if(e.target.id==='kg'){st.kg=Math.max(.1,+e.target.value||1);fiyatIste()}}
function adresSecildi(k){
  if(st.adresAlan==='yeni'){st.adresDeg={yer:k};adresHesapla();return}
  st[st.adresAlan]=k;st.ov=null;st.gecis=null;ciz();fiyatIste();
}
async function adresHesapla(){try{const h=await api('/siparis/'+st.aktif+'/adres/hesapla',{govde:{yeni:{...st.adresDeg.yer,gecis:st.adresDeg.gecis}}});st.adresDeg={...st.adresDeg,...h};ciz()}catch(e){toast(e.message)}}

async function siparisVer(b){
  const a=secili();
  await is(b,async()=>{
    const r=await api('/siparis',{govde:{alis:st.alis,teslim:st.teslim,kg:st.kg,tur:st.tur,arac:st.arac,gecis:a.gecis,ekspres:st.ekspres,ekler:st.ekler,mod:st.mod,teklif:st.mod==='teklif'?(st.teklif||Math.round(a.fiyat*.94/10)*10):null,odeme:st.odeme,alici:st.alici,yasakliYok:st.yasakli}});
    st.aktif=r.id;st.yasakli=false;
    if(r.odemeFormu){odemeGoster(r.odemeFormu);return}
    toast(st.mod==='teklif'?'Teklifin kuryelere gitti.':'Kurye aranıyor.');git('takip');
  });
}
function odemeGoster(html){st.ov='odeme';ciz();const k=S.querySelector('#iyzico');k.insertAdjacentHTML('beforeend',html);k.querySelectorAll('script').forEach(s=>{const n=document.createElement('script');n.text=s.text;if(s.src)n.src=s.src;document.body.appendChild(n)})}

/* ---------- takip ---------- */
async function mesajYenile(){try{st.mesajlar=await api('/siparis/'+st.aktif+'/mesaj');if(st.ov==='mesaj'){ciz();const l=S.querySelector('#msjlist');l&&(l.scrollTop=l.scrollHeight)}}catch(e){toast(e.message)}}
async function takipYenile(){try{st.sip=await api('/siparis/'+st.aktif);if(st.ekran==='takip'){ciz();takipHarita()}}catch(e){toast(e.message)}}
async function takipBasla(){
  await takipYenile();
  const el=S.querySelector('#harita');if(el){try{H=await harita(el);takipHarita()}catch(e){}}
  if(C)C.kapat();
  C=canli(st.aktif,async m=>{if(m.tur==='mesaj'){await mesajYenile();const s=(st.mesajlar||[]).at(-1);if(st.ov!=='mesaj'&&s&&!s.ben)toast('Kuryeden yeni mesaj');return}if(m.tur==='konum'){st.kuryeKonum={lat:m.lat,lng:m.lng};H&&H.isaretle('K',st.kuryeKonum,'K')}else takipYenile()});
  yenileZ=setInterval(()=>{if(st.sip&&!['teslim','emanet','iptal'].includes(st.sip.durum))takipYenile()},20000);
}
function takipHarita(){const s=st.sip;if(!H||!s)return;const A={lat:s.alis_lat,lng:s.alis_lng},B={lat:s.teslim_lat,lng:s.teslim_lng};H.isaretle('A',A,'A');H.isaretle('B',B,'B');H.cizgi([A,B]);if(st.kuryeKonum)H.isaretle('K',st.kuryeKonum,'K');H.sigdir([A,B,st.kuryeKonum],380)}

basla();
})();
