/* KAPI yönetim paneli (gerçek sistem). Operatör ve yönetici girer; her işlem sunucuda denetim kaydına düşer. */
(function(){
const {esc,ic,tl,gun,api,toast,is,girisEkrani}=K;
const S=K.kur('scr');
const st={sek:'ozet',veri:{},sec:null};
const SEK=[['ozet','Özet'],['siparis','Siparişler'],['kurye','Kuryeler'],['hasar','Hasar'],['gecis','Geçiş fişleri'],['yol','Yol durumu'],['kurallar','Kurallar'],['muhasebe','Muhasebe'],['emanet','Emanet noktaları'],['bonus','Bonus']];
const DURUM={odeme:'Ödeme bekliyor',planli:'Planlı',havuz:'Havuzda',eslesti:'Eşleşti',alista:'Alışta',alindi:'Yolda',teslimde:'Kapıda',teslim:'Teslim',emanet:'Emanette',iptal:'İptal'};
const css=document.createElement('style');css.textContent=`
.pn{display:grid;grid-template-columns:210px 1fr;height:100%}.pn nav{background:#0c1426;color:#cfd8ea;padding:16px 10px;overflow:auto}.pn nav b{display:block;font:800 22px 'Barlow Semi Condensed';color:#ffc61a;margin:0 8px 14px}
.pn nav button{display:block;width:100%;text-align:left;background:none;border:0;color:inherit;padding:10px 12px;border-radius:10px;font:600 14px Inter;cursor:pointer}.pn nav button.on{background:#1f48a8;color:#fff}
.pm{overflow:auto;padding:22px 26px}.pm h1{font:800 28px 'Barlow Semi Condensed';margin:0 0 14px}.kp{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-bottom:18px}
.kp div{background:#fff;border-radius:14px;padding:14px}.kp small{color:#5b6478}.kp b{display:block;font:800 26px 'Barlow Semi Condensed'}
table{width:100%;border-collapse:collapse;background:#fff;border-radius:14px;overflow:hidden;font-size:13.5px}th,td{text-align:left;padding:9px 10px;border-bottom:1px solid #edf0f5;vertical-align:top}th{background:#f3f5fa;font-weight:700}td.n,th.n{text-align:right;white-space:nowrap}
tr.t{cursor:pointer}tr.t:hover{background:#f6f8fd}.btn{border:1px solid #d4dae6;background:#fff;border-radius:10px;padding:7px 12px;font:600 13px Inter;cursor:pointer;margin:2px}.btn.p{background:#1f48a8;color:#fff;border-color:#1f48a8}.btn.r{color:#b3261e;border-color:#e7b4b0}
.cek{position:fixed;top:0;right:0;width:min(560px,100%);height:100%;background:#fff;box-shadow:-10px 0 40px rgba(0,0,0,.2);overflow:auto;padding:20px;z-index:20}.ev{border-left:3px solid #1f48a8;padding:4px 10px;margin:6px 0}.ev small{color:#5b6478}
.fr{display:grid;grid-template-columns:1fr 160px;gap:8px;align-items:center;background:#fff;padding:8px 12px;border-radius:10px;margin:4px 0}.fr input,.fr select{font:inherit;padding:6px 8px;border:1px solid #d4dae6;border-radius:8px}
@media(max-width:760px){.pn{grid-template-columns:1fr}.pn nav{display:flex;overflow-x:auto;padding:8px}.pn nav b{display:none}.pn nav button{white-space:nowrap;width:auto}.pm{padding:14px}}`;document.head.appendChild(css);

async function basla(){
  if(!K.oturum){girisEkrani(S,{rol:'operator',baslik:'Yönetim paneli',alt:'Yetkili telefon numaranla giriş yap.',bitti:basla});return}
  if(!['admin','operator'].includes(K.oturum.kullanici.rol)){S.innerHTML='<div class="body" style="padding:30px"><h2>Bu hesabın panel yetkisi yok</h2><p class="tip">Yönetici rol atamalı.</p><button class="go" onclick="K.cikis()">Çıkış</button></div>';return}
  S.onclick=tikla;S.onchange=degis;sekme('ozet');
}
K.oturumBitti=()=>basla();
async function sekme(s){st.sek=s;st.sec=null;ciz();try{st.veri[s]=await yukle(s)}catch(e){toast(e.message)}ciz()}
async function yukle(s){
  if(s==='ozet')return api('/panel/ozet');
  if(s==='siparis')return api('/panel/siparis'+(st.ara?'?ara='+encodeURIComponent(st.ara):''));
  if(s==='kurye')return api('/panel/kurye');
  if(s==='hasar')return api('/panel/hasar');
  if(s==='gecis')return api('/panel/gecis');
  if(s==='yol')return api('/acik/kosul');
  if(s==='kurallar')return api('/panel/kurallar');
  if(s==='muhasebe')return Promise.all([api('/panel/muhasebe'),api('/panel/odeme-listesi')]);
  if(s==='emanet')return api('/panel/emanet');
  if(s==='bonus')return api('/panel/bonus');
}
function ciz(){const v=st.veri[st.sek];S.innerHTML='<div class="pn"><nav><b>KAPI</b>'+SEK.map(([k,a])=>'<button data-sek="'+k+'" class="'+(st.sek===k?'on':'')+'">'+a+'</button>').join('')+'<button data-act="cikis" style="margin-top:20px;opacity:.7">Çıkış</button></nav><main class="pm">'+(v===undefined?'<span class="spin"></span>':G[st.sek](v))+'</main></div>'+(st.sec?cekmece():'')}

const G={};
G.ozet=o=>'<h1>Bugün</h1><div class="kp">'+[['Açık sipariş',o.acikSiparis],['24 saatte teslim',o.bugunTeslim],['Çevrimiçi kurye',o.cevrimiciKurye],['Bekleyen başvuru',o.bekleyenBasvuru],['Açık hasar dosyası',o.acikHasar],['24 saat kart cirosu',tl(o.gunlukKartCiro)],['24 saat komisyon',tl(o.gunlukKomisyon)]].map(([a,b])=>'<div><small>'+a+'</small><b>'+b+'</b></div>').join('')+'</div>';
G.siparis=l=>'<h1>Siparişler</h1><input id="ara" placeholder="Kod ya da adres ara" value="'+esc(st.ara||'')+'" style="padding:8px 10px;border:1px solid #d4dae6;border-radius:10px;margin-bottom:10px;width:280px"><table><tr><th>Kod</th><th>Durum</th><th>Rota</th><th>Araç</th><th>Ödeme</th><th class="n">Tutar</th><th>Zaman</th></tr>'+l.map(s=>'<tr class="t" data-sip="'+s.id+'"><td>'+s.kod+'</td><td>'+DURUM[s.durum]+'</td><td>'+esc(s.alis_metin.split(',')[0])+' → '+esc(s.teslim_metin.split(',')[0])+'</td><td>'+s.arac+'</td><td>'+s.odeme_yontemi+'</td><td class="n">'+tl((s.fiyat||s.liste_fiyat)/100)+'</td><td>'+gun(s.olusturma)+'</td></tr>').join('')+'</table>';
G.kurye=l=>'<h1>Kuryeler</h1><table><tr><th>Ad</th><th>Araç</th><th>Başvuru</th><th class="n">Puan</th><th class="n">İş</th><th class="n">Nakit borç</th><th></th></tr>'+l.map(k=>'<tr><td>'+esc(k.ad)+'<br><small>'+esc(k.telefon)+'</small></td><td>'+k.arac+' '+esc(k.plaka||'')+'</td><td>'+k.basvuru+(k.cevrimici?' · çevrimiçi':'')+'</td><td class="n">'+(+k.puan).toFixed(1)+'</td><td class="n">'+k.tamamlanan+'</td><td class="n">'+tl(k.nakit_borc/100)+'</td><td><button class="btn" data-belgeler="'+k.kullanici_id+'">Belgeler</button>'+(k.basvuru!=='onayli'?'<button class="btn p" data-kkarar="onayli" data-k="'+k.kullanici_id+'">Onayla</button>':'<button class="btn r" data-kkarar="askida" data-k="'+k.kullanici_id+'">Askıya al</button>')+'</td></tr>').join('')+'</table>';
G.hasar=l=>'<h1>Hasar dosyaları</h1><p class="tip">Alış ve teslim fotoğrafıyla doğrulanır, 72 saatte karar; karar kayda ve puana işlenir.</p><table><tr><th>Dosya</th><th>Sipariş</th><th>Tür</th><th>Açıklama</th><th>Durum</th><th></th></tr>'+l.map(h=>'<tr><td>'+h.id+'</td><td><a href="#" data-sip="'+h.siparis_id+'">'+h.kod+'</a></td><td>'+h.tur+'</td><td>'+esc(h.aciklama||'')+'</td><td>'+(h.karar||h.durum)+'<br><small>'+gun(h.zaman)+'</small></td><td>'+(h.durum==='acik'?['yol:Yolda oluştu · kurye','gonderen:Gönderen kaynaklı','ortak:Ortak / belirsiz'].map(x=>{const[k,a]=x.split(':');return'<button class="btn" data-hkarar="'+k+'" data-h="'+h.id+'">'+a+'</button>'}).join(''):'')+'</td></tr>').join('')+'</table>';
G.gecis=l=>'<h1>Geçiş fişleri</h1><table><tr><th>Kurye</th><th>Geçiş</th><th class="n">Tutar</th><th>Zaman</th><th></th></tr>'+(l.length?l.map(g=>'<tr><td>'+g.kurye_id+'</td><td>'+g.gecis+'</td><td class="n">'+tl(g.tutar/100)+'</td><td>'+gun(g.zaman)+'</td><td><button class="btn p" data-gkarar="1" data-g="'+g.id+'">İade et</button><button class="btn r" data-gkarar="0" data-g="'+g.id+'">Reddet</button></td></tr>').join(''):'<tr><td colspan="5">Bekleyen fiş yok.</td></tr>')+'</table>';
G.yol=k=>'<h1>Yol durumu</h1><p class="tip">Hava canlı gelir ('+k.hava+', '+k.derece+'°C, rüzgâr '+k.ruzgar+' km/s). Trafik, kaza, Valilik yasağı ve talep yoğunluğunu operasyon girer; fiyat ve süre anında değişir.</p>'
  +[['trafik','Trafik',['Akıcı','Orta','Yoğun','Kilit'],k.trafik],['talep','Talep',['Normal','×1,1','×1,2'],k.talep]].map(([a,b,o,v])=>'<div class="fr"><span>'+b+'</span><select data-yol="'+a+'">'+o.map((x,i)=>'<option value="'+i+'"'+(i===v?' selected':'')+'>'+x+'</option>').join('')+'</select></div>').join('')
  +[['kaza','Kaza (rota uzar)',k.kaza],['valilik','Valilik yasağı',k.valilik]].map(([a,b,v])=>'<div class="fr"><span>'+b+'</span><select data-yol="'+a+'"><option value="0"'+(v?'':' selected')+'>Yok</option><option value="1"'+(v?' selected':'')+'>Var</option></select></div>').join('');
G.kurallar=K_=>'<h1>Kurallar</h1><p class="tip">Değişiklik yeni sürüm olarak kaydedilir; müşteri, kurye ve sunucu aynı tabloyu kullanır. Sadece yönetici değiştirebilir.</p>'
  +[['adres.degisimUcreti','Adres değişikliği ücreti (TL, kuryeye kesintisiz)',K_.adres.degisimUcreti],['komisyon','Komisyon (%)',K_.komisyon],['nakit.max','Nakit iş üst sınırı (TL)',K_.nakit.max],['nakit.kuryeBorc','Kurye nakit borç limiti (TL)',K_.nakit.kuryeBorc],['makine.komisyon','İş makinesi komisyonu (%)',K_.makine.komisyon],['yorgunluk.gunlukSaat','Kurye günlük en fazla saat',K_.yorgunluk.gunlukSaat],['yorgunluk.molaSaat','Kaç saatte bir mola',K_.yorgunluk.molaSaat]].map(([y,a,v])=>'<div class="fr"><span>'+a+'</span><input type="number" min="0" data-kural="'+y+'" value="'+v+'"></div>').join('')
  +'<h3 style="margin-top:18px">Geçiş ücretleri (TL, tek yön)</h3>'+Object.entries(K_.ucret).map(([g,o])=>Object.entries(o).map(([s,v])=>'<div class="fr"><span>'+g+' · '+s+'</span><input type="number" min="0" data-kural="ucret.'+g+'.'+s+'" value="'+v+'"></div>').join('')).join('');
G.muhasebe=([m,l])=>'<h1>Muhasebe</h1><p>'+(m.dengede?'✓ Defter dengede (borç = alacak)':'⚠ Defter dengesiz, hemen incele')+'</p><table><tr><th>Hesap grubu</th><th class="n">Bakiye</th><th class="n">Kayıt</th></tr>'+m.gruplar.map(g=>'<tr><td>'+g.grup+'</td><td class="n">'+tl(g.t)+'</td><td class="n">'+g.n+'</td></tr>').join('')+'</table>'
  +'<h3 style="margin-top:18px">Kurye ödeme listesi</h3><table><tr><th>Kurye</th><th>IBAN</th><th class="n">Alacak</th><th></th></tr>'+(l.length?l.map(x=>'<tr><td>'+esc(x.ad)+'</td><td>'+esc(x.iban||'—')+'</td><td class="n">'+tl(x.alacak)+'</td><td><button class="btn p" data-ode="'+x.kurye_id+'" data-t="'+x.alacak+'">Gönderildi</button></td></tr>').join(''):'<tr><td colspan="4">Alacaklı kurye yok.</td></tr>')+'</table><button class="btn" data-act="csv" style="margin-top:8px">Listeyi kopyala (banka için)</button>';
G.bonus=l=>{const T={sefer:'Sefer',yagmur:'Yağmurda sefer',ekspres:'Ekspres sefer'},n=Date.now();return '<h1>Bonus görevleri</h1><p style="color:#5b6478;margin:-6px 0 12px">Ödül komisyonsuz, kapi:bonus hesabından kuryenin kazancına yazılır. Kurye hedefi tamamlayınca otomatik ödenir.</p><table><tr><th>Ad</th><th>Tür</th><th class="n">Hedef</th><th class="n">Ödül</th><th>Araç</th><th>Süre</th><th class="n">Kazanan</th><th></th></tr>'+(l.length?l.map(g=>{const acik=g.aktif&&g.bitis>n;return '<tr><td>'+esc(g.ad)+'</td><td>'+T[g.tur]+'</td><td class="n">'+g.hedef+'</td><td class="n">'+tl(g.odul/100)+'</td><td>'+(g.arac||'Hepsi')+'</td><td>'+gun(g.baslangic)+' – '+gun(g.bitis)+'</td><td class="n">'+g.kazanan+'</td><td>'+(acik?'<button class="btn r" data-bkapat="'+g.id+'">Kapat</button>':'<small>kapalı</small>')+'</td></tr>'}).join(''):'<tr><td colspan="8"><small>Henüz bonus yok.</small></td></tr>')+'</table><h3>Yeni bonus</h3><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><input id="bad" placeholder="Ad (ör. Hafta sonu 10 sefer)" style="width:220px"><select id="btur"><option value="sefer">Sefer</option><option value="yagmur">Yağmurda sefer</option><option value="ekspres">Ekspres sefer</option></select><input id="bhedef" type="number" min="1" placeholder="Hedef" style="width:80px"><input id="bodul" type="number" min="1" placeholder="Ödül TL" style="width:90px"><input id="bgun" type="number" min="1" value="7" style="width:60px" title="Gün"><small>gün</small><button class="btn p" data-act="bonusEkle">Aç</button></div>'};
G.emanet=l=>'<h1>Emanet noktaları</h1><table><tr><th>Kod</th><th>Ad</th><th>Konum</th><th>Durum</th></tr>'+l.map(e=>'<tr><td>'+e.kod+'</td><td>'+esc(e.ad)+'</td><td>'+e.lat+', '+e.lng+'</td><td>'+(e.aktif?'açık':'kapalı')+'</td></tr>').join('')+'</table><h3>Yeni nokta</h3><div class="fr"><span>Kod / ad / enlem / boylam</span><span></span></div><div style="display:flex;gap:6px;flex-wrap:wrap"><input id="ekod" placeholder="E-030"><input id="ead" placeholder="Ad"><input id="elat" placeholder="41.0"><input id="elng" placeholder="29.0"><button class="btn p" data-act="emanetEkle">Ekle</button></div>';

function cekmece(){const d=st.sec;if(!d)return'';if(d.belgeler)return'<div class="cek"><button class="btn" data-act="kapat">Kapat</button><h2>Belgeler</h2>'+d.belgeler.map(b=>'<div class="fr"><span>'+b.tur+' · '+b.durum+'</span><span><button class="btn" data-bgor="'+b.id+'">Gör</button><button class="btn p" data-bkarar="1" data-b="'+b.id+'">Onay</button><button class="btn r" data-bkarar="0" data-b="'+b.id+'">Red</button></span></div>').join('')+'<div id="bresim"></div></div>';
  const s=d.siparis;return '<div class="cek"><button class="btn" data-act="kapat">Kapat</button><h2>'+s.kod+' · '+DURUM[s.durum]+'</h2><p>'+esc(s.alis_metin)+' → '+esc(s.teslim_metin)+'<br>'+s.arac+' · '+s.km+' km · '+s.mod+' · '+s.odeme_yontemi+' · '+tl((s.fiyat||s.liste_fiyat)/100)+'</p>'
  +'<p><b>Kara kutu</b> · '+(d.zincir.saglam?'✓ zincir sağlam ('+d.zincir.adet+' olay)':'⚠ zincir bozuk, sıra '+d.zincir.sira)+'</p>'+d.karaKutu.map(o=>'<div class="ev"><b>'+o.tur+'</b> <small>'+gun(o.zaman)+' · '+esc(o.kim||'')+'</small><br><small>'+esc(JSON.stringify(o.veri)).slice(0,300)+'</small></div>').join('')
  +'<p><b>Defter</b></p><table>'+d.defter.map(x=>'<tr><td>'+x.hesap+'</td><td class="n">'+tl(x.tutar/100)+'</td><td>'+esc(x.aciklama)+'</td></tr>').join('')+'</table>'
  +(['odeme','planli','havuz','eslesti'].includes(s.durum)?'<button class="btn r" data-iptal="'+s.id+'" style="margin-top:10px">Siparişi iptal et</button>':'')+'</div>'}

async function tikla(e){
  const b=e.target.closest('button,a,tr.t');if(!b)return;const d=b.dataset;if(b.tagName==='A')e.preventDefault();
  if(d.sek)return sekme(d.sek);
  if(d.act==='cikis')return K.cikis();
  if(d.act==='kapat'){st.sec=null;ciz();return}
  if(d.sip)return is(b,async()=>{st.sec=await api('/panel/siparis/'+d.sip);ciz()});
  if(d.belgeler)return is(b,async()=>{st.sec={belgeler:await api('/panel/kurye/'+d.belgeler+'/belge'),k:d.belgeler};ciz()});
  if(d.bgor)return is(b,async()=>{const r=await fetch(K.A.api+'/panel/belge/'+d.bgor,{headers:{authorization:'Bearer '+K.oturum.jeton}});const u=URL.createObjectURL(await r.blob());document.getElementById('bresim').innerHTML='<img src="'+u+'" style="max-width:100%;margin-top:10px;border-radius:10px" alt="Belge">'});
  if(d.bkarar)return is(b,async()=>{await api('/panel/belge/'+d.b+'/karar',{govde:{onay:d.bkarar==='1'}});st.sec.belgeler=await api('/panel/kurye/'+st.sec.k+'/belge');ciz()});
  if(d.kkarar)return is(b,async()=>{await api('/panel/kurye/'+d.k+'/karar',{govde:{karar:d.kkarar}});sekme('kurye')});
  if(d.hkarar)return is(b,async()=>{await api('/panel/hasar/'+d.h+'/karar',{govde:{karar:d.hkarar,not:prompt('Gerekçe (iki tarafa gider):')||''}});sekme('hasar')});
  if(d.gkarar)return is(b,async()=>{await api('/panel/gecis/'+d.g+'/karar',{govde:{onay:d.gkarar==='1'}});sekme('gecis')});
  if(d.ode)return is(b,async()=>{await api('/panel/odeme-gonder',{govde:{kurye:d.ode,tutar:+d.t,dekont:prompt('Dekont no:')||''}});sekme('muhasebe')});
  if(d.iptal)return is(b,async()=>{await api('/siparis/'+d.iptal+'/iptal',{govde:{neden:'operasyon iptali'}});st.sec=await api('/panel/siparis/'+d.iptal);ciz()});
  if(d.act==='csv'){const l=st.veri.muhasebe[1];await navigator.clipboard.writeText('Ad;IBAN;Tutar\n'+l.map(x=>x.ad+';'+(x.iban||'')+';'+x.alacak.toFixed(2).replace('.',',')).join('\n')).catch(()=>{});toast('Kopyalandı.');return}
  if(d.bkapat)return is(b,async()=>{if(!confirm('Bonus kapatılsın mı? Kazanılmış ödüller geri alınmaz.'))return;await api('/panel/bonus/'+d.bkapat+'/kapat',{govde:{}});sekme('bonus')});
  if(d.act==='bonusEkle')return is(b,async()=>{const v=id=>document.getElementById(id).value;await api('/panel/bonus',{govde:{ad:v('bad').trim(),tur:v('btur'),hedef:+v('bhedef'),odul:+v('bodul'),bitis:Date.now()+(+v('bgun')||7)*86400000}});toast('Bonus açıldı, kuryelere görünür.');sekme('bonus')});
  if(d.act==='emanetEkle')return is(b,async()=>{const v=id=>document.getElementById(id).value;await api('/panel/emanet/'+encodeURIComponent(v('ekod')),{yontem:'PUT',govde:{ad:v('ead'),lat:+v('elat'),lng:+v('elng')}});sekme('emanet')});
}
async function degis(e){const t=e.target,d=t.dataset;
  if(t.id==='ara'){st.ara=t.value;return sekme('siparis')}
  if(d.yol){try{await api('/panel/yol-durumu',{yontem:'PUT',govde:{[d.yol]:+t.value}});toast('Kaydedildi, fiyatlar güncellendi.')}catch(x){toast(x.message)}}
  if(d.kural){const yol=d.kural.split('.'),deg={};let o=deg;yol.slice(0,-1).forEach(k=>o=o[k]={});o[yol.at(-1)]=+t.value;try{await api('/panel/kurallar',{yontem:'PUT',govde:{degisiklik:deg,not:'panel: '+d.kural}});toast('Kural kaydedildi.')}catch(x){toast(x.message)}}
}
basla();
})();
