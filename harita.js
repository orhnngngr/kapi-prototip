/* KAPI harita modülü · stilize İstanbul (prototip)
   Koordinat: ızgara (x doğu, y güney) -> dünya (X=500+x*50, Y=330+y*70).
   Dini yapı, simge bina yok; sadece su, kara, yol, park ve semt adları. */
(function(){
const ADR={
 'Altunizade, Üsküdar':[3,5],'Moda, Kadıköy':[4,10],'Ataşehir Merkez':[9,8],'Ümraniye Çarşı':[8,2],
 'Kuzguncuk, Üsküdar':[1.4,4],'Bostancı, Kadıköy':[10,12.9],'Levent, Beşiktaş':[-4,1],'Şişli Merkez':[-6,3],
 'Kozyatağı, Kadıköy':[7.6,10.4],'Çengelköy, Üsküdar':[1.9,1.2],'Kavacık, Beykoz':[2.2,-2],'Ortaköy, Beşiktaş':[-2.3,4.9],
 'Mecidiyeköy, Şişli':[-5,2.6],'Maslak, Sarıyer':[-4.2,-2.3],'Taksim, Beyoğlu':[-4.6,5.4],'Acıbadem, Kadıköy':[5,7.6],'Bebek, Beşiktaş':[-1.9,1.8],'Moda Sahil, Kadıköy':[3.7,10.1]};
const w=p=>[500+p[0]*50,330+p[1]*70];
const f=n=>Math.round(n*10)/10;
const pth=(a,close)=>'M'+a.map(p=>{const q=w(p);return f(q[0])+' '+f(q[1])}).join('L')+(close?'Z':'');
/* yumuşak çizgi (Catmull-Rom -> Bezier) */
function smooth(a,close){const q=a.map(w),n=q.length;let d='M'+f(q[0][0])+' '+f(q[0][1]);
 for(let i=0;i<(close?n:n-1);i++){const p0=q[(i-1+n)%n],p1=q[i],p2=q[(i+1)%n],p3=q[(i+2)%n];
  const c1=[p1[0]+(p2[0]-(close||i>0?p0[0]:p1[0]))/6,p1[1]+(p2[1]-(close||i>0?p0[1]:p1[1]))/6],c2=[p2[0]-((close||i<n-2?p3[0]:p2[0])-p1[0])/6,p2[1]-((close||i<n-2?p3[1]:p2[1])-p1[1])/6];
  d+='C'+f(c1[0])+' '+f(c1[1])+' '+f(c2[0])+' '+f(c2[1])+' '+f(p2[0])+' '+f(p2[1])}
 return d+(close?'Z':'')}
/* deterministik rastgele */
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const WATER=[[-1.2,-14],[-1.2,-4],[-1.3,-2.5],[-0.8,-1],[-1.4,1],[-1.8,3],[-1.6,4.4],[-2.4,6],[-2.9,7.2],[-3.4,7.7],[-6,8.3],[-9,8.8],[-13,9.2],[-13,19],[17,19],[17,15.6],[13.5,15],[10.6,13.6],[8.2,12.3],[6.2,11],[4.7,10.8],[4.2,10.4],[3.1,9.7],[2.1,8.7],[1.3,7.5],[0.7,6],[0.9,4.5],[0.6,3],[0.7,1],[1.2,-1],[0.5,-2.6],[0.9,-4],[0.9,-14]];
const HALIC=[[-3.2,7.4],[-4.4,6.7],[-5.9,5.9],[-7.4,5.3],[-9.2,4.9],[-9.3,5.3],[-7.4,5.8],[-5.8,6.5],[-4.3,7.4],[-3.6,7.9]];
const ISL=[[[7.2,16],[8.4,15.6],[9.2,16.2],[8.2,16.8]],[[10.4,16.6],[11.6,16.3],[12.3,17],[11.1,17.4]],[[5.4,15.4],[6,15.2],[6.3,15.7],[5.7,15.9]]];
const PARK=[[[2.2,6.1],[3.3,6],[3.6,6.9],[2.5,7.1]],[[5.1,10.9],[5.9,10.8],[6.1,11.5],[5.3,11.5]],[[-3.3,5.4],[-2.7,5.3],[-2.6,6.1],[-3.2,6.2]],[[-11,-6],[-6.5,-6.4],[-6,-3.6],[-10.5,-3]],[[2.6,3],[3.8,2.8],[4,3.8],[2.9,4]],[[11,4],[14,3.6],[14.4,6],[11.4,6.2]]];
const HW=[ /* otoyollar */
 [[-12,3.9],[-8,4.0],[-5.4,4.2],[-3.4,4.5],[-1.9,4.7],[0.7,4.85],[2.4,4.4],[5,3.7],[8,3.2],[11,2.8],[16,2.4]],
 [[-12,-1.6],[-7,-1.1],[-4.4,-0.8],[-1.2,-0.9],[1.1,-1.0],[3,-0.6],[6,0.4],[9,1.3],[12,1.4],[16,1.2]],
 [[0.9,6.4],[2.6,6.6],[4.6,7.2],[6.5,8.3],[9,9.4],[12,10.6],[16,11.6]],
 [[9.3,1.2],[9.2,4],[9.0,7],[9.4,9.6]],
 [[-13,-9.4],[-6,-10.6],[-2.6,-11.7],[-1.1,-12],[1.0,-12],[3,-11.4],[8,-9.8],[16,-8.4]],[[1.0,-12],[1.4,-6],[3,-0.6]],[[-1.1,-12],[-3,-6],[-4.4,-3.5]]];
const MAJ=[ /* ana caddeler */
 [[-4.4,-3.5],[-4.2,-1.2],[-4,1],[-5.2,2.6],[-5,4.3],[-4.6,5.6],[-4.2,7]],
 [[-6,3],[-5.2,2.6],[-3.2,3.4],[-2.2,4.9],[-2.8,6.6]],
 [[1.5,7.3],[2.7,8.6],[3.8,9.6],[5.5,10.4],[7.6,11.4],[10,12.6],[13,14.3]],
 [[1.2,7.3],[1.4,6],[1.5,4],[2,1.2],[2.3,-0.6],[2.2,-3]],
 [[3,5],[4.4,6.4],[5,7.6],[4.6,9.4]],[[3,5],[5.5,5.6],[8,6.4],[9,8]],[[5,7.6],[7.6,8.9],[7.6,10.4]],[[8,2],[8.6,4.6],[9,8]],[[3.2,0.4],[5.5,1.4],[8,2]]];
const LBL=[['ÜSKÜDAR',2.6,6.6],['KADIKÖY',4.6,9.1],['ATAŞEHİR',9.6,7.4],['ÜMRANİYE',8.4,1.6],['BEŞİKTAŞ',-3.2,3.4],['ŞİŞLİ',-6.6,2.2],['BEYOĞLU',-5.6,6.3],['SARIYER',-3.4,-3.8],['BEYKOZ',3.4,-3.6],['MALTEPE',13,13.1]];
const BLBL=[['3. köprü · YSS',0,-12.6],['2. köprü · FSM',-0.1,-1.6],['1. köprü · 15 Temmuz',-0.6,4.2],['Avrasya Tüneli',-1,8.9],['Arabalı vapur',-1.2,7.2]];
const WLBL=[['İstanbul Boğazı',-0.4,2.4,-80],['Marmara Denizi',2,13.2,0],['Haliç',-6.6,5.95,-22]];
let BASE='';
function base(){if(BASE)return BASE;seed=7;let s='<rect x="-300" y="-500" width="2000" height="2400" fill="#edf0f5"/>';
 /* ara sokaklar: iki bölge, farklı açı */
 const zones=[{c:[7,6],a:16,r:[-6,8,-9,10]},{c:[-6,2],a:-11,r:[-8,6,-9,8]}];let g='';
 for(const z of zones){const C=w(z.c),ca=Math.cos(z.a*Math.PI/180),sa=Math.sin(z.a*Math.PI/180),rot=(u,v)=>[C[0]+u*ca-v*sa,C[1]+u*sa+v*ca];
  for(let u=z.r[0];u<=z.r[1];u+=0.55){const x=u*50+(rnd()-.5)*14;let pts=[];for(let v=z.r[2];v<=z.r[3];v+=1.4)pts.push(rot(x+(rnd()-.5)*10,v*70));g+='M'+pts.map(p=>f(p[0])+' '+f(p[1])).join('L')}
  for(let v=z.r[2];v<=z.r[3];v+=0.5){const y=v*70+(rnd()-.5)*16;let pts=[];for(let u=z.r[0];u<=z.r[1];u+=1.2)pts.push(rot(u*50,y+(rnd()-.5)*12));g+='M'+pts.map(p=>f(p[0])+' '+f(p[1])).join('L')}}
 s+='<path d="'+g+'" stroke="#ffffff" stroke-width="3.4" fill="none" opacity=".95"/>';
 s+=PARK.map(p=>'<path d="'+smooth(p,1)+'" fill="#d5ead0"/>').join('');
 s+='<path d="'+smooth(WATER,1)+'" fill="#bcd5f1"/><path d="'+smooth(HALIC,1)+'" fill="#bcd5f1"/>'+ISL.map(p=>'<path d="'+smooth(p,1)+'" fill="#edf0f5"/>').join('');
 s+='<path d="'+smooth(WATER,1)+'" fill="none" stroke="#a9c6ea" stroke-width="2.5"/>';
 s+=MAJ.map(p=>'<path d="'+smooth(p)+'" fill="none" stroke="#d3dae6" stroke-width="10" stroke-linecap="round"/>').join('')+MAJ.map(p=>'<path d="'+smooth(p)+'" fill="none" stroke="#ffffff" stroke-width="7" stroke-linecap="round"/>').join('');
 s+='<path d="'+smooth([[-3.6,7.9],[-1,8.4],[1.6,8.4]])+'" fill="none" stroke="#8a97ad" stroke-width="3" stroke-dasharray="7 7"/>';
 s+=HW.map(p=>'<path d="'+smooth(p)+'" fill="none" stroke="#e3b64a" stroke-width="13" stroke-linecap="round"/>').join('')+HW.map(p=>'<path d="'+smooth(p)+'" fill="none" stroke="#ffd877" stroke-width="9" stroke-linecap="round"/>').join('');
 s+=LBL.map(l=>{const q=w([l[1],l[2]]);return '<text x="'+f(q[0])+'" y="'+f(q[1])+'" class="kml">'+l[0]+'</text>'}).join('');
 s+=WLBL.map(l=>{const q=w([l[1],l[2]]);return '<text x="'+f(q[0])+'" y="'+f(q[1])+'" class="kmw" transform="rotate('+l[3]+' '+f(q[0])+' '+f(q[1])+')">'+l[0]+'</text>'}).join('');
 s+=BLBL.map(l=>{const q=w([l[1],l[2]]);return '<text x="'+f(q[0])+'" y="'+f(q[1])+'" class="kmb">'+l[0]+'</text>'}).join('');
 s+='<path d="'+smooth([[-3.9,7.8],[-1.2,7.55],[1.4,7.4]])+'" fill="none" stroke="#4f78c0" stroke-width="3" stroke-dasharray="10 8" opacity=".7"/>';
 return BASE=s}
/* rota: adresler arası hafif kavisli yol, örneklenmiş noktalar */
const BR={t15:[[-1.9,4.7],[0.7,4.85]],fsm:[[-1.2,-0.9],[1.1,-1.0]],yss:[[-1.1,-12],[1.0,-12]],avr:[[-3.6,7.9],[1.6,8.4]],vap:[[-3.9,7.8],[1.4,7.4]]};
const g=a=>ADR[a]||a;
function expand(list,via){const out=[list[0]];for(let i=1;i<list.length;i++){const a=g(list[i-1]),b=g(list[i]);
  if((a[0]<-0.5)!==(b[0]<-0.5)){const br=BR[via]||((a[1]+b[1])/2<2.2?BR.fsm:BR.t15),eu=a[0]<-0.5;out.push({p:eu?br[0]:br[1],s:1},{p:eu?br[1]:br[0],s:1})}
  out.push(list[i])}return out}
function route(list0,via){const list=expand(list0,via),out=[];for(let i=1;i<list.length;i++){const A=list[i-1],B=list[i],straight=A&&A.s&&B&&B.s;const pa=A&&A.p?A.p:g(A),pb=B&&B.p?B.p:g(B),a=w(pa),b=w(pb),dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy)||1,
  k=straight||(A&&A.s)||(B&&B.s)?0.04*(i%2?1:-1):(i%2?1:-1)*.12,c=[(a[0]+b[0])/2-dy*k,(a[1]+b[1])/2+dx*k];for(let t=0;t<=1.0001;t+=1/36){if(i>1&&t===0)continue;const u=1-t;out.push([u*u*a[0]+2*u*t*c[0]+t*t*b[0],u*u*a[1]+2*u*t*c[1]+t*t*b[1]])}}return out}
function along(poly,t){if(!poly.length)return{x:0,y:0,a:0};let tot=0;const seg=[];for(let i=1;i<poly.length;i++){const l=Math.hypot(poly[i][0]-poly[i-1][0],poly[i][1]-poly[i-1][1]);seg.push(l);tot+=l}
 let d=Math.max(0,Math.min(1,t))*tot;for(let i=0;i<seg.length;i++){if(d<=seg[i]||i===seg.length-1){const r=seg[i]?d/seg[i]:0,a=poly[i],b=poly[i+1];return{x:a[0]+(b[0]-a[0])*r,y:a[1]+(b[1]-a[1])*r,a:Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI}}d-=seg[i]}return{x:poly.at(-1)[0],y:poly.at(-1)[1],a:0}}
let PS=1;const pin=(p,fill,txt,tc,sq)=>{const q=Array.isArray(p)&&p.length===2&&typeof p[0]==='number'&&p[0]>100?p:w(ADR[p]||p);return '<g transform="translate('+f(q[0])+' '+f(q[1])+') scale('+PS+')" class="kpin"><ellipse cx="0" cy="2" rx="9" ry="3.5" fill="#0c1426" opacity=".25"/><path d="M0 0C-7-11-17-19-17-31a17 17 0 1 1 34 0C17-19 7-11 0 0Z" fill="'+fill+'" stroke="#fff" stroke-width="3"/>'+(sq?'<rect x="-8" y="-39" width="16" height="16" rx="3" fill="#0c1426"/>':'<circle cx="0" cy="-31" r="7.5" fill="#fff"/>')+(txt?'<text x="0" y="'+(sq?-27:-27.5)+'" text-anchor="middle" font-size="11" font-weight="800" fill="'+(tc||'#1f48a8')+'" font-family="Inter,sans-serif">'+txt+'</text>':'')+'</g>'};
function svg(o){o=o||{};const pts=(o.fit||[]).map(p=>Array.isArray(p)&&p[0]>100?p:w(ADR[p]||p));if(o.car)pts.push([o.car.x,o.car.y]);
 let x0=Math.min(...pts.map(p=>p[0])),x1=Math.max(...pts.map(p=>p[0])),y0=Math.min(...pts.map(p=>p[1])),y1=Math.max(...pts.map(p=>p[1]));
 const pad=o.band?[40,70,40,70]:(o.pad||[80,80,80,80]),asp=o.asp||2;x0-=pad[3];x1+=pad[1];y0-=pad[0];y1+=pad[2];
 let W,H,vb;
 if(o.band){const tf=o.band[0],bf=o.band[1],bh=Math.max(y1-y0,60),bw=Math.max(x1-x0,60);H=Math.max(bh/(1-tf-bf),bw*asp,(o.min||420)*asp);W=H/asp;
  const cx=(x0+x1)/2,cyp=(y0+y1)/2;vb=[f(cx-W/2),f(cyp-(tf+(1-tf-bf)/2)*H),f(W),f(H)]}
 else{W=Math.max(x1-x0,o.min||420);H=Math.max(y1-y0,W*asp);W=Math.max(W,H/asp);const cx=(x0+x1)/2,cy=(y0+y1)/2;vb=[f(cx-W/2),f(cy-H/2),f(W),f(H)]}
 const ps=f(W/560);let s='<svg class="kmap" viewBox="'+vb.join(' ')+'" preserveAspectRatio="xMidYMid slice" role="img" aria-label="'+(o.label||'Harita')+'">'+base();PS=ps;
 if(o.heat)s+=o.heat.map(h=>{const q=w([h[0],h[1]]),R=h[2]*50;return '<circle cx="'+f(q[0])+'" cy="'+f(q[1])+'" r="'+f(R)+'" fill="'+h[3]+'" opacity=".22"/><circle cx="'+f(q[0])+'" cy="'+f(q[1])+'" r="'+f(R*.55)+'" fill="'+h[3]+'" opacity=".22"/><g transform="translate('+f(q[0])+' '+f(q[1]+R*.78)+') scale('+ps+')"><rect x="-38" y="-13" width="76" height="26" rx="13" fill="#fff" stroke="'+h[3]+'" stroke-width="2"/><text x="0" y="5" text-anchor="middle" font-size="13" font-weight="700" font-family="Inter,sans-serif" fill="#0c1426">'+h[4]+'</text></g>'}).join('');
 if(o.near)s+=o.near.map(n=>{const q=w(n);return '<g transform="translate('+f(q[0])+' '+f(q[1])+') scale('+ps+')"><circle r="15" fill="#fff" stroke="#c9d3e6" stroke-width="2"/><path d="M-6 3l6-11 6 11-6-3z" fill="#1f48a8" transform="rotate('+(n[2]||0)+')"/></g>'}).join('');
 if(o.route&&o.route.length>1){const r=route(o.route,o.via),d='M'+r.map(p=>f(p[0])+' '+f(p[1])).join('L');
  s+='<path d="'+d+'" fill="none" stroke="#ffffff" stroke-width="'+f(15*ps)+'" stroke-linecap="round" stroke-linejoin="round"/><path d="'+d+'" fill="none" stroke="'+(o.dashed?'#7d95c9':'#1f48a8')+'" stroke-width="'+f(8*ps)+'" stroke-linecap="round" stroke-linejoin="round"'+(o.dashed?' stroke-dasharray="2 14"':'')+'/>';
  if(o.done!=null&&o.done>0){const k=Math.max(2,Math.round(r.length*o.done));s+='<path d="M'+r.slice(0,k).map(p=>f(p[0])+' '+f(p[1])).join('L')+'" fill="none" stroke="#9aa7c0" stroke-width="'+f(8*ps)+'" stroke-linecap="round" stroke-linejoin="round"/>'}}
 if(o.pulse){const q=w(ADR[o.pulse]||o.pulse);s+='<circle cx="'+f(q[0])+'" cy="'+f(q[1])+'" r="'+f(40*ps)+'" class="kpulse"/><circle cx="'+f(q[0])+'" cy="'+f(q[1])+'" r="'+f(40*ps)+'" class="kpulse k2"/>'}
 (o.pins||[]).forEach(p=>{s+=p.t==='B'?pin(p.a,'#ffc61a','',null,true):pin(p.a,p.c||'#1f48a8',p.t||'',p.tc)});
 if(o.car){s+='<g class="kcar" transform="translate('+f(o.car.x)+' '+f(o.car.y)+') scale('+ps+')"><circle r="30" fill="#1f48a8" opacity=".16"/><circle r="22" fill="#fff" stroke="#1f48a8" stroke-width="3"/>'+(o.car.src?'<image href="'+o.car.src+'" x="-21" y="-14" width="42" height="25"/>':'<path d="M-7 5l7-14 7 14-7-4z" fill="#1f48a8"/>')+'</g>'}
 if(o.me){const q=w(ADR[o.me]||o.me);s+='<circle cx="'+f(q[0])+'" cy="'+f(q[1])+'" r="'+f(16*ps)+'" fill="#2f6fe4" opacity=".18"/><circle cx="'+f(q[0])+'" cy="'+f(q[1])+'" r="'+f(7*ps)+'" fill="#2f6fe4" stroke="#fff" stroke-width="'+f(3*ps)+'"/>'}
 return s+'</svg>'}
window.KMAP={ADR,w,svg,route,along,EU:a=>(ADR[a]||[1])[0]<0};
})();
