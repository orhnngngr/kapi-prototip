/* KAPI uygulamaları ortak katmanı: sunucu istemcisi, oturum, ekran yardımcıları, harita, konum, fotoğraf, canlı bağlantı. */
(function(){
const A=window.KAPI_AYAR||{};
const IC={"home":"<path d=\"M3 11l9-8 9 8M5 10v10h14V10\"/>","list":"<path d=\"M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01\"/>","wallet":"<path d=\"M3 7a2 2 0 0 1 2-2h13v4\"/><path d=\"M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2z\"/><circle cx=\"16\" cy=\"14.5\" r=\"1.3\"/>","user":"<circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M4 21c1-4.5 4.5-7 8-7s7 2.5 8 7\"/>","back":"<path d=\"M15 5l-7 7 7 7\"/>","x":"<path d=\"M6 6l12 12M18 6L6 18\"/>","chev":"<path d=\"M9 6l6 6-6 6\"/>","nav":"<path d=\"M3 11l18-8-8 18-2-8z\"/>","phone":"<path d=\"M5 3h4l2 5-3 2a12 12 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A18 18 0 0 1 3 5a2 2 0 0 1 2-2z\"/>","cam":"<path d=\"M4 8h3l2-3h6l2 3h3v11H4z\"/><circle cx=\"12\" cy=\"13\" r=\"3.5\"/>","shield":"<path d=\"M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z\"/><path d=\"M9 12l2 2 4-4\"/>","doc":"<rect x=\"5\" y=\"3\" width=\"14\" height=\"18\" rx=\"2\"/><path d=\"M9 8h6M9 12h6M9 16h4\"/>","alert":"<path d=\"M12 9v4M12 17h.01\"/><path d=\"M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z\"/>","mic":"<rect x=\"9\" y=\"3\" width=\"6\" height=\"11\" rx=\"3\"/><path d=\"M5 11a7 7 0 0 0 14 0M12 18v3\"/>","home2":"<path d=\"M3 11l9-8 9 8M5 10v10h14V10\"/><path d=\"M10 20v-6h4v6\"/>","map":"<path d=\"M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z\"/><path d=\"M9 4v14M15 6v14\"/>","info":"<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 11v6M12 7.5h.01\"/>","lift":"<path d=\"M3 18h11V11H8L5 15H3z\"/><path d=\"M14 18V5M14 7l6 2v6\"/><circle cx=\"6\" cy=\"19\" r=\"1.5\"/><circle cx=\"12\" cy=\"19\" r=\"1.5\"/>","clock":"<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 7v5l3 2\"/>","swap":"<path d=\"M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3\"/>","box":"<path d=\"M3 7l9-4 9 4v10l-9 4-9-4z\"/><path d=\"M3 7l9 4 9-4M12 11v10\"/>","bolt":"<path d=\"M13 2L4 14h7l-1 8 9-12h-7z\"/>","tag":"<path d=\"M3 12V3h9l9 9-9 9z\"/><circle cx=\"7.5\" cy=\"7.5\" r=\"1.5\"/>","cloud":"<path d=\"M7 18h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 1.5A3.5 3.5 0 0 0 7 18z\"/><path d=\"M8 21l1-2M12 21l1-2M16 21l1-2\"/>","chat":"<path d=\"M21 12a8 8 0 0 1-11.5 7.2L4 21l1.8-5A8 8 0 1 1 21 12z\"/>","share":"<circle cx=\"18\" cy=\"5\" r=\"3\"/><circle cx=\"6\" cy=\"12\" r=\"3\"/><circle cx=\"18\" cy=\"19\" r=\"3\"/><path d=\"M8.6 13.5l6.8 4M15.4 6.5l-6.8 4\"/>","plus":"<path d=\"M12 5v14M5 12h14\"/>","wa":"<path d=\"M21 12a9 9 0 0 1-13.5 7.8L3 21l1.3-4.4A9 9 0 1 1 21 12z\"/>","plane":"<path d=\"M2 16l20-6-20-6 4 6z\"/><path d=\"M6 10h8\"/>","star":"<path d=\"M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.3L12 17.5 6.5 20.4l1-6.3L3 9.7l6.2-.9z\"/>","gift":"<rect x=\"3\" y=\"8\" width=\"18\" height=\"13\" rx=\"1\"/><path d=\"M12 8v13M3 12h18M12 8c-2-4-6-4-6-1s6 1 6 1 6 2 6-1-4-3-6 1\"/>","spark":"<path d=\"M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6\"/>"};
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ic=(n,c,w)=>'<svg width="'+(w||20)+'" height="'+(w||20)+'" viewBox="0 0 24 24" fill="none" stroke="'+(c||'currentColor')+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(IC[n]||'')+'</svg>';
const tl=n=>(Math.round(n)).toLocaleString('tr-TR')+' TL';
const saat=z=>new Date(z).toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'});
const gun=z=>new Date(z).toLocaleDateString('tr-TR',{day:'numeric',month:'short'})+' '+saat(z);

/* ---- oturum ---- */
const OT='kapi-oturum-'+((location.pathname.split('/').pop()||'musteri').replace('.html','')||'musteri');
let oturum=null;try{oturum=JSON.parse(localStorage.getItem(OT)||'null')}catch(e){}
const oturumKaydet=o=>{oturum=o;try{o?localStorage.setItem(OT,JSON.stringify(o)):localStorage.removeItem(OT)}catch(e){}};

/* ---- sunucu ---- */
async function api(yol,{govde,yontem,form}={}){
  let r;
  try{r=await fetch(A.api+yol,{method:yontem||(govde||form?'POST':'GET'),headers:{...(oturum?{authorization:'Bearer '+oturum.jeton}:{}),...(govde?{'content-type':'application/json'}:{})},body:form||(govde?JSON.stringify(govde):undefined)})}
  catch(e){throw new Error('Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.')}
  let j=null;try{j=await r.json()}catch(e){}
  if(r.status===401){oturumKaydet(null);if(K.oturumBitti)K.oturumBitti()}
  if(!r.ok)throw new Error((j&&j.hata)||('Hata '+r.status));
  return j;
}

/* ---- canlı bağlantı (WebSocket, kendiliğinden yeniden bağlanır) ---- */
function canli(id,dinle,{rol,imza}={}){
  let ws,kapali=false,bekle=1000;
  const ac=()=>{
    const u=A.api.replace(/^http/,'ws')+'/canli/'+encodeURIComponent(id)+(imza?'?i='+imza:'?jeton='+(oturum?oturum.jeton:''));
    ws=new WebSocket(u);
    ws.onmessage=e=>{try{dinle(JSON.parse(e.data))}catch(x){}};
    ws.onopen=()=>{bekle=1000};
    ws.onclose=()=>{if(!kapali)setTimeout(ac,bekle=Math.min(bekle*2,15000))};
  };
  ac();
  return{gonder:m=>{if(ws&&ws.readyState===1)ws.send(JSON.stringify(m))},kapat:()=>{kapali=true;try{ws.close()}catch(e){}}};
}

/* ---- konum ---- */
function konumAl(){return new Promise((ok,no)=>{if(!navigator.geolocation)return no(new Error('Konum desteklenmiyor.'));navigator.geolocation.getCurrentPosition(p=>ok({lat:p.coords.latitude,lng:p.coords.longitude}),()=>no(new Error('Konum izni gerekli.')),{enableHighAccuracy:true,timeout:10000,maximumAge:15000})})}
function konumIzle(f){if(!navigator.geolocation)return()=>{};const i=navigator.geolocation.watchPosition(p=>f({lat:p.coords.latitude,lng:p.coords.longitude,yon:p.coords.heading,hiz:p.coords.speed}),()=>{},{enableHighAccuracy:true,maximumAge:5000});return()=>navigator.geolocation.clearWatch(i)}

/* ---- fotoğraf: kamerayı açar, küçültür (en uzun kenar 1600 px), JPEG döner ---- */
function fotoCek(){return new Promise((ok,no)=>{
  const i=document.createElement('input');i.type='file';i.accept='image/*';i.capture='environment';
  i.onchange=async()=>{const f=i.files&&i.files[0];if(!f)return no(new Error('Fotoğraf seçilmedi.'));try{ok(await kucult(f))}catch(e){ok(f)}};
  i.click();
})}
async function kucult(f){
  const b=await createImageBitmap(f),s=Math.min(1,1600/Math.max(b.width,b.height)),c=document.createElement('canvas');
  c.width=Math.round(b.width*s);c.height=Math.round(b.height*s);c.getContext('2d').drawImage(b,0,0,c.width,c.height);
  return await new Promise(r=>c.toBlob(x=>r(new File([x],'foto.jpg',{type:'image/jpeg'})),'image/jpeg',.82));
}
async function fotoYukle(siparisId,tur){
  const f=await fotoCek(),k=await konumAl().catch(()=>null),d=new FormData();
  d.append('dosya',f);d.append('tur',tur);if(k){d.append('lat',k.lat);d.append('lng',k.lng)}
  return api('/siparis/'+siparisId+'/foto',{form:d});
}

/* ---- adres arama: Google Places (yeni API) ya da OpenStreetMap ---- */
async function adresAra(metin){
  metin=metin.trim();if(metin.length<3)return[];
  if(A.haritaAnahtari){
    const r=await fetch('https://places.googleapis.com/v1/places:autocomplete',{method:'POST',headers:{'content-type':'application/json','X-Goog-Api-Key':A.haritaAnahtari},body:JSON.stringify({input:metin,languageCode:'tr',regionCode:'tr',locationBias:{circle:{center:{latitude:41.02,longitude:29.0},radius:50000}}})});
    const j=await r.json();
    return(j.suggestions||[]).filter(s=>s.placePrediction).slice(0,6).map(s=>({ad:s.placePrediction.text.text,yerId:s.placePrediction.placeId}));
  }
  const r=await fetch('https://nominatim.openstreetmap.org/search?format=json&countrycodes=tr&limit=6&accept-language=tr&viewbox=28.5,41.35,29.6,40.8&bounded=1&q='+encodeURIComponent(metin));
  return(await r.json()).map(x=>({ad:x.display_name.split(', ').slice(0,3).join(', '),lat:+x.lat,lng:+x.lon}));
}
async function adresKonum(o){
  if(o.lat!=null)return{metin:o.ad,lat:o.lat,lng:o.lng};
  const r=await fetch('https://places.googleapis.com/v1/places/'+o.yerId+'?languageCode=tr',{headers:{'X-Goog-Api-Key':A.haritaAnahtari,'X-Goog-FieldMask':'location,shortFormattedAddress'}});
  const j=await r.json();return{metin:j.shortFormattedAddress||o.ad,lat:j.location.latitude,lng:j.location.longitude};
}

/* ---- harita: Google Maps ya da Leaflet + OpenStreetMap; aynı küçük arayüz ---- */
let yuklendi=null;
function betik(src){return new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(new Error('Harita yüklenemedi.'));document.head.appendChild(s)})}
function stil(href){const l=document.createElement('link');l.rel='stylesheet';l.href=href;document.head.appendChild(l)}
async function haritaYukle(){
  if(yuklendi)return yuklendi;
  yuklendi=A.haritaAnahtari
    ?betik('https://maps.googleapis.com/maps/api/js?key='+A.haritaAnahtari+'&libraries=geometry&language=tr&region=TR&v=weekly&loading=async&callback=Function.prototype').then(()=>new Promise(r=>{const t=()=>window.google&&google.maps&&google.maps.Map?r():setTimeout(t,50);t()}))
    :(stil('https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'),betik('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'));
  return yuklendi;
}
const PIN={A:'#1f48a8',B:'#ffc61a',K:'#0c1426'};
async function harita(el){
  await haritaYukle();
  const g=!!A.haritaAnahtari,ist={lat:41.02,lng:29.02};
  let m,isaret={},cizgi=null;
  if(g){m=new google.maps.Map(el,{center:ist,zoom:12,disableDefaultUI:true,gestureHandling:'greedy',clickableIcons:false,styles:[{featureType:'poi',stylers:[{visibility:'off'}]},{featureType:'transit',stylers:[{visibility:'off'}]},{featureType:'water',stylers:[{color:'#b9cdf0'}]}]})}
  else{m=L.map(el,{zoomControl:false,attributionControl:true}).setView([ist.lat,ist.lng],12);L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',{attribution:'© OpenStreetMap © CARTO',maxZoom:19}).addTo(m)}
  const ikon=(h,renk)=>g?{path:google.maps.SymbolPath.CIRCLE,scale:h==='K'?9:8,fillColor:renk,fillOpacity:1,strokeColor:'#fff',strokeWeight:3}:L.divIcon({className:'',html:'<div style="width:20px;height:20px;border-radius:50%;background:'+renk+';border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35)"></div>',iconSize:[20,20],iconAnchor:[10,10]});
  return{
    isaretle(ad,p,h){if(!p){if(isaret[ad]){g?isaret[ad].setMap(null):m.removeLayer(isaret[ad]);delete isaret[ad]}return}
      if(isaret[ad]){g?isaret[ad].setPosition(p):isaret[ad].setLatLng([p.lat,p.lng]);return}
      isaret[ad]=g?new google.maps.Marker({map:m,position:p,icon:ikon(h,PIN[h]||PIN.A),zIndex:h==='K'?9:5}):L.marker([p.lat,p.lng],{icon:ikon(h,PIN[h]||PIN.A)}).addTo(m)},
    cizgi(noktalar,kodlu){if(cizgi){g?cizgi.setMap(null):m.removeLayer(cizgi);cizgi=null}
      let p=noktalar||[];if(kodlu&&g&&google.maps.geometry)p=google.maps.geometry.encoding.decodePath(kodlu).map(x=>({lat:x.lat(),lng:x.lng()}));
      if(p.length<2)return;cizgi=g?new google.maps.Polyline({map:m,path:p,strokeColor:'#1f48a8',strokeWeight:5,strokeOpacity:.9}):L.polyline(p.map(x=>[x.lat,x.lng]),{color:'#1f48a8',weight:5}).addTo(m)},
    sigdir(noktalar,alt){const p=(noktalar||[]).filter(Boolean);if(!p.length)return;
      if(p.length===1){g?(m.setCenter(p[0]),m.setZoom(14)):m.setView([p[0].lat,p[0].lng],14);return}
      if(g){const b=new google.maps.LatLngBounds();p.forEach(x=>b.extend(x));m.fitBounds(b,{top:90,left:40,right:40,bottom:alt||320})}
      else m.fitBounds(p.map(x=>[x.lat,x.lng]),{paddingTopLeft:[40,90],paddingBottomRight:[40,alt||320]})},
    yenile(){if(!g)m.invalidateSize()}
  };
}

/* ---- ekran yardımcıları ---- */
function kur(kok){
  const S=document.getElementById(kok||'scr');S.classList.add('ka');
  const t=document.createElement('div');t.className='toast';t.setAttribute('role','status');document.body.appendChild(t);
  return S;
}
const toast=m=>{const t=document.querySelector('.toast');if(!t)return;t.textContent=m;t.classList.add('on');clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('on'),2800)};
const ovl=(baslik,govde,alt)=>'<div class="ovl" data-close="1"><div class="pan" role="dialog" aria-label="'+esc(baslik)+'"><div style="width:38px;height:4px;border-radius:2px;background:#d4dae6;margin:8px auto 2px"></div><div class="shd" style="padding:0 16px"><b style="font:700 18px \'Barlow Semi Condensed\',sans-serif">'+baslik+'</b><button class="back" data-close="1" aria-label="Kapat" style="width:36px;height:36px">'+ic('x')+'</button></div><div class="sbody">'+govde+'</div>'+(alt?'<div class="foot">'+alt+'</div>':'')+'</div></div>';
const ust=(baslik,geri)=>'<div class="ph">'+(geri?'<button class="back" data-go="'+geri+'" aria-label="Geri">'+ic('back')+'</button>':'')+'<b>'+baslik+'</b></div>';
const bekle=b=>{if(b){b.disabled=true;b.dataset.y=b.innerHTML;b.innerHTML='<span class="spin"></span>'}};
const bitir=b=>{if(b&&b.dataset.y!=null){b.disabled=false;b.innerHTML=b.dataset.y;delete b.dataset.y}};
/** Düğmeye bağlı iş: bekleme göstergesi, hata olursa toast. */
async function is(b,f){bekle(b);try{return await f()}catch(e){toast(e.message||String(e))}finally{bitir(b)}}

/* ---- giriş ekranı (SMS kodu) ---- */
function girisEkrani(S,{rol,baslik,alt,bitti}){
  let tel='',kod='',adim=1,gk='';
  const ciz=()=>{S.innerHTML='<div class="body" style="padding:28px 20px"><div style="font:800 34px \'Barlow Semi Condensed\',sans-serif;color:#1f48a8;margin:30px 0 6px">KAPI</div><h2 style="margin:0 0 6px">'+baslik+'</h2><p class="tip" style="margin-top:0">'+alt+'</p>'
    +(adim===1?'<div class="lbl">Cep telefonu</div><div class="fld"><input id="tel" type="tel" inputmode="tel" autocomplete="tel" placeholder="5xx xxx xx xx" value="'+esc(tel)+'" aria-label="Cep telefonu"></div>'+(rol==='kurye'||rol==='musteri'?'<div class="lbl">Ad soyad</div><div class="fld"><input id="ad" autocomplete="name" aria-label="Ad soyad"></div>':'')+'<button class="go" id="kodiste" style="margin-top:14px;width:100%">Kod gönder</button>'
    :'<div class="lbl">SMS ile gelen 6 haneli kod</div><div class="fld"><input id="kod" inputmode="numeric" autocomplete="one-time-code" maxlength="6" aria-label="Kod"></div>'+(gk?'<p class="note y">Geliştirme: SMS servisi tanımlı değil, kod <b>'+gk+'</b></p>':'')+'<button class="go" id="dogrula" style="margin-top:14px;width:100%">Giriş yap</button><button class="go ghost" id="geri" style="margin-top:8px;width:100%">Numarayı değiştir</button>')
    +'<p class="tip" style="margin-top:18px">Devam ederek kullanım koşullarını kabul edersin.</p></div>'};
  ciz();
  S.onclick=async e=>{const b=e.target.closest('button');if(!b)return;
    if(b.id==='kodiste')await is(b,async()=>{tel=S.querySelector('#tel').value;K._ad=(S.querySelector('#ad')||{}).value||'';const r=await api('/giris/kod',{govde:{telefon:tel}});gk=r.gelistirmeKodu||'';adim=2;ciz()});
    if(b.id==='geri'){adim=1;ciz()}
    if(b.id==='dogrula')await is(b,async()=>{const r=await api('/giris/dogrula',{govde:{telefon:tel,kod:S.querySelector('#kod').value,rol,ad:K._ad,cihaz:navigator.userAgent.slice(0,100)}});oturumKaydet(r);S.onclick=null;bitti(r)})};
}

/* ---- iş içi yazışma (numara paylaşılmaz) ---- */
const sohbetHTML=(mesajlar,ust)=>ovl('Mesajlar','<p class="tip" style="margin-top:0">'+(ust||'Numaralar paylaşılmaz; yazışma siparişe kaydedilir.')+'</p><div id="msjlist" style="display:flex;flex-direction:column;gap:6px;max-height:46vh;overflow:auto">'+(mesajlar.length?mesajlar.map(m=>'<div style="align-self:'+(m.ben?'flex-end':'flex-start')+';max-width:80%;background:'+(m.ben?'#1f48a8':'#eef1f7')+';color:'+(m.ben?'#fff':'#0c1426')+';padding:8px 12px;border-radius:14px"><small style="opacity:.7;display:block">'+({musteri:'Müşteri',kurye:'Kurye',destek:'KAPI destek'}[m.rol])+' · '+saat(m.zaman)+'</small>'+esc(m.metin)+'</div>').join(''):'<p class="tip">Henüz mesaj yok.</p>')+'</div><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">'+['Kapıdayım','5 dk içinde oradayım','Kapıcıya bırakabilir miyim?','Tamam, teşekkürler'].map(x=>'<button class="chip" data-hazir="'+esc(x)+'">'+esc(x)+'</button>').join('')+'</div>','<div style="display:flex;gap:8px;width:100%;min-width:0"><div class="fld" style="flex:1;min-width:0;margin:0"><input id="msj" maxlength="500" placeholder="Mesaj yaz" aria-label="Mesaj" style="width:100%;min-width:0"></div><button class="go" id="msjGonder" style="flex:none;width:auto;padding:0 18px">Gönder</button></div>');
async function sohbetGonder(siparisId,metin){metin=(metin||'').trim();if(!metin)return;await api('/siparis/'+siparisId+'/mesaj',{govde:{metin}})}

const K=window.K={sohbetHTML,sohbetGonder,A,IC,esc,ic,tl,saat,gun,api,canli,konumAl,konumIzle,fotoCek,fotoYukle,adresAra,adresKonum,harita,kur,toast,ovl,ust,is,girisEkrani,
  get oturum(){return oturum},cikis(){api('/giris/cikis',{govde:{}}).catch(()=>{});oturumKaydet(null);location.reload()}};
})();
