/* KAPI araç görselleri · 3B (3/4 açı, ön-sol)
   Özgün çizim: araçlar 3B hacim olarak tanımlanır, tek ışık kaynağıyla gölgelenir,
   SVG'ye izdüşürülür. Müşteri, kurye ve panel aynı dosyayı kullanır. viewBox 192x112. */
(function(){
const C='#1f48a8',Y='#ffc61a',K='#2a3346',WL='#121827',GLS='#2d4c80',TIRE='#151a26',PANT='#26304a',SHOE='#1a2030',SEAT='#1c2232';
/* izdüşüm: x = önden arkaya, y = yakın yandan uzak yana, z = yukarı */
const V=[-1,-1.8,.724];
const L=(()=>{const l=[-.35,-.8,.75],n=Math.hypot(...l);return l.map(v=>v/n)})();
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const hx=c=>[1,3,5].map(i=>parseInt(c.substr(i,2),16));
const mix=(c,t,w)=>{const a=hx(c),b=hx(t);return '#'+a.map((v,i)=>Math.round(v+(b[i]-v)*w).toString(16).padStart(2,'0')).join('')};
const shd=(c,k)=>c.charAt(0)!=='#'?c:k>=.55?mix(c,'#ffffff',Math.min(.45,(k-.55)*.75)):mix(c,'#000000',Math.min(.6,(.55-k)*.55));
const SIDE=dot([0,-1,0],L);
let o,b;
const f1=n=>Math.round(n*10)/10;
function pr(x,y,z){const sx=x*.9-y*.5,sy=-x*.22-y*.28-z;if(sx<b[0])b[0]=sx;if(sy<b[1])b[1]=sy;if(sx>b[2])b[2]=sx;if(sy>b[3])b[3]=sy;return [sx,sy]}
function poly(pts,fill,ex){o+='<path d="M'+pts.map(p=>{const q=pr(p[0],p[1],p[2]);return f1(q[0])+' '+f1(q[1])}).join('L')+'Z" fill="'+fill+'"'+(ex||'')+'/>'}
const seam=c=>' stroke="'+c+'" stroke-width=".4" stroke-linejoin="round"';
/* köşe yuvarlama: [x,z,malzeme,yarıçap] */
function rnd(p){const n=p.length,out=[];for(let i=0;i<n;i++){const A=p[(i-1+n)%n],B=p[i],D=p[(i+1)%n],r=B[3]||0;
 if(!r){out.push([B[0],B[1],B[2]]);continue}
 const t1=Math.min(r/Math.hypot(A[0]-B[0],A[1]-B[1]),.5),t2=Math.min(r/Math.hypot(D[0]-B[0],D[1]-B[1]),.5);
 const P1=[B[0]+(A[0]-B[0])*t1,B[1]+(A[1]-B[1])*t1],P2=[B[0]+(D[0]-B[0])*t2,B[1]+(D[1]-B[1])*t2],N=5;
 for(let k=0;k<=N;k++){const t=k/N,u=1-t;out.push([u*u*P1[0]+2*u*t*B[0]+t*t*P2[0],u*u*P1[1]+2*u*t*B[1]+t*t*P2[1],k<N/2?A[2]:B[2]])}}
 return out}
function arch(cx,r,zc,zb){const pts=[[cx+r,zb,'w']];for(let k=0;k<=10;k++){const t=k/10*Math.PI;pts.push([cx+r*Math.cos(t),zc+r*Math.sin(t),'w'])}pts.push([cx-r,zb,'w']);return pts}
/* profil (x,z) boyunca y0..y1 arası çekim; görünen yüzler ışığa göre boyanır */
function ext(prof,y0,y1,m,opt){opt=opt||{};const p=rnd(prof),n=p.length;let a=0;
 for(let i=0;i<n;i++){const q=p[(i+1)%n];a+=p[i][0]*q[1]-q[0]*p[i][1]}const sg=a>0?1:-1,fs=[];
 for(let i=0;i<n;i++){const P=p[i],Q=p[(i+1)%n],dx=Q[0]-P[0],dz=Q[1]-P[1],l=Math.hypot(dx,dz);if(l<1e-6)continue;
  const nv=[sg*dz/l,0,-sg*dx/l];if(dot(nv,V)<=.01)continue;
  const pts=[[P[0],y0,P[1]],[Q[0],y0,Q[1]],[Q[0],y1,Q[1]],[P[0],y1,P[1]]];
  fs.push({pts,mt:P[2]||'b',k:dot(nv,L),d:dot([(P[0]+Q[0])/2,(y0+y1)/2,(P[1]+Q[1])/2],V)})}
 fs.sort((u,v)=>u.d-v.d).forEach(f=>{const c=shd(m[f.mt]||m.b,f.k);poly(f.pts,c,seam(c));if(f.mt==='g')poly(f.pts,'url(#kapiGs)')});
 const cap=p.map(q=>[q[0],y0,q[1]]),sc=shd(m[opt.side||'b'],SIDE);poly(cap,sc,seam(sc));if(opt.hi!==false)poly(cap,'url(#kapiHi)')}
const box=(x0,x1,y0,y1,z0,z1,col,r)=>ext([[x0,z0,'b',r||0],[x0,z1,'b',r||0],[x1,z1,'b',r||0],[x1,z0,'b',r||0]],y0,y1,{b:col});
const on=(y,pts,fill,ex)=>poly(pts.map(q=>[q[0],y,q[1]]),fill,ex);
function line(y,pts,c,w){o+='<path d="M'+pts.map(q=>{const s=pr(q[0],y,q[1]);return f1(s[0])+' '+f1(s[1])}).join('L')+'" fill="none" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"/>'}
function line3(pts,c,w){o+='<path d="M'+pts.map(q=>{const s=pr(q[0],q[1],q[2]);return f1(s[0])+' '+f1(s[1])}).join('L')+'" fill="none" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"/>'}
const circ=(cx,y,cz,r,n)=>{const a=[];n=n||30;for(let k=0;k<n;k++){const t=k/n*2*Math.PI;a.push([cx+r*Math.cos(t),y,cz+r*Math.sin(t)])}return a};
/* tekerlek: yo = bize bakan yüz, yi = arka yüz */
function wheel(cx,cz,r,yo,yi,rim){for(let s=0;s<=5;s++)poly(circ(cx,yi+(yo-yi)*s/5,cz,r),s<5?'#0b0f18':TIRE);
 poly(circ(cx,yo,cz,r*.78),'#1f2636');poly(circ(cx,yo,cz,r*.66),rim||'url(#kapiRim)');
 for(let k=0;k<5;k++){const t=k/5*2*Math.PI+.3;line(yo,[[cx+Math.cos(t)*r*.2,cz+Math.sin(t)*r*.2],[cx+Math.cos(t)*r*.6,cz+Math.sin(t)*r*.6]],'#8a95aa',r*.09)}
 poly(circ(cx,yo,cz,r*.2,16),'#4a5468')}
function ring(cx,cz,r,y0,y1){for(let s=0;s<=3;s++){const y=y1+(y0-y1)*s/3;o+='<path d="M'+circ(cx,y,cz,r,36).map(q=>{const p=pr(...q);return f1(p[0])+' '+f1(p[1])}).join('L')+'Z" fill="none" stroke="'+(s<3?'#0b0f18':TIRE)+'" stroke-width="2.6"/>'}
 o+='<path d="M'+circ(cx,y0,cz,r*.86,36).map(q=>{const p=pr(...q);return f1(p[0])+' '+f1(p[1])}).join('L')+'Z" fill="none" stroke="#aab3c4" stroke-width=".9"/>';
 for(let k=0;k<12;k++){const t=k/12*2*Math.PI;line(y0+.5,[[cx,cz],[cx+Math.cos(t)*r*.85,cz+Math.sin(t)*r*.85]],'#9aa4b8',.35)}
 poly(circ(cx,y0,cz,1.6,12),'#5a6478')}
function shadow(x0,x1,y0,y1){const p=[[x0,y0],[x1,y0],[x1,y1],[x0,y1]].map(q=>pr(q[0],q[1],0)),xs=p.map(q=>q[0]),ys=p.map(q=>q[1]);
 const cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2;
 o+='<ellipse cx="'+f1(cx)+'" cy="'+f1(cy+1.5)+'" rx="'+f1((Math.max(...xs)-Math.min(...xs))/2*.98)+'" ry="'+f1((Math.max(...ys)-Math.min(...ys))/2*.62)+'" fill="url(#kapiSh)"/>'}
/* yakın yan yüzeye oturan KAPI plakası (perspektifle eğik) */
function plate(x0,zt,w,h,y,bg,fg){const s=pr(x0,y,zt);pr(x0+w,y,zt-h);const fs=Math.min(h*.7,w/2.35);
 o+='<g transform="matrix(.9 -.22 0 1 '+f1(s[0])+' '+f1(s[1])+')"><rect width="'+w+'" height="'+h+'" rx="'+f1(h*.22)+'" fill="'+bg+'"/><text x="'+f1(w/2)+'" y="'+f1(h/2+fs*.36)+'" text-anchor="middle" font-family="Barlow Semi Condensed,Arial Narrow,sans-serif" font-weight="800" font-size="'+f1(fs)+'" fill="'+fg+'" letter-spacing=".03em">KAPI</text></g>'}
function stripQuad(P,Q,s0,s1,y0,y1,fill){const lp=s=>[P[0]+(Q[0]-P[0])*s,P[1]+(Q[1]-P[1])*s],a=lp(s0),c=lp(s1);poly([[a[0],y0,a[1]],[c[0],y0,c[1]],[c[0],y1,c[1]],[a[0],y1,a[1]]],fill)}
function make(t,fn){o='';b=[1e9,1e9,-1e9,-1e9];fn();const w=b[2]-b[0],h=b[3]-b[1],s=Math.min(182/w,102/h),tx=(192-w*s)/2-b[0]*s,ty=108-b[3]*s;
 return '<svg viewBox="0 0 192 112" width="100%" height="100%" role="img" aria-label="'+t+'" xmlns="http://www.w3.org/2000/svg"><g transform="translate('+f1(tx)+' '+f1(ty)+') scale('+(Math.round(s*1000)/1000)+')">'+o+'</g></svg>'}
const lamp=(P,Q,y0,y1)=>{stripQuad(P,Q,.08,.92,y0,y1,'#fff1b8');stripQuad(P,Q,.25,.7,y0+(y1-y0)*.15,y0+(y1-y0)*.55,'#ffffff')};

/* ---------- OTOMOBİL ---------- */
function oto(){const M={b:C,k:K,w:WL,g:GLS};shadow(-4,104,-3,47);
 wheel(20,10,10,39,44.5);wheel(78,10,10,39,44.5);
 ext([[3,6,'k',0],[0,10,'k',2],[0,16,'b',3],[4,21,'b',5],[30,26.5,'b',0],[90,27,'b',3],[97,25.5,'b',3],[100,19,'k',2],[100,10,'k',2],[97,6,'k',0],...arch(78,11.5,10,6),...arch(20,11.5,10,6)],0,44,M);
poly([[0,12,11.3],[0,32,11.3],[0,32,15],[0,12,15]],'#11172a');
 for(let yy=14;yy<31;yy+=3.4)poly([[-.05,yy,12],[-.05,yy+1.6,12],[-.05,yy+1.6,14.3],[-.05,yy,14.3]],'#2c3650');
 lamp([0.4,16.6],[3.4,20.3],2,11);lamp([0.4,16.6],[3.4,20.3],33,42);
 on(-.05,[[31,24],[95.5,24],[95.5,25.6],[31,25.6]],Y);
 line(-.05,[[33,8],[33,26]],'#163680',.5);line(-.05,[[58,7],[58,26.5]],'#163680',.5);
 on(-.05,[[49,21],[53.5,21],[53.5,21.9],[49,21.9]],'#0f2766');on(-.05,[[73,21],[77.5,21],[77.5,21.9],[73,21.9]],'#0f2766');
 ext([[30,26.5,'g',0],[46,39,'b',3],[72,40,'g',3],[89,27,'b',0]],4,40,M);
 on(3.95,[[34,28],[46.5,37.6],[57,38.2],[57,28]],'url(#kapiGl)');on(3.95,[[59,28],[59,38.2],[71,38.5],[83.5,28.6]],'url(#kapiGl)');
 box(31,35.5,-3,1,26,30,C,1);
 wheel(20,10,10,-.8,5);wheel(78,10,10,-.8,5)}

/* ---------- MİNİVAN ---------- */
function minivan(){const M={b:C,k:K,w:WL,g:GLS};shadow(-4,108,-3,49);
 wheel(20,10,10,41,46.5);wheel(82,10,10,41,46.5);
 ext([[3,6,'k',0],[0,10,'k',2],[0,18,'b',3],[5,24,'b',5],[22,28,'b',0],[102,28.5,'b',3],[104,24,'b',2],[104,12,'k',2],[101,6,'k',0],...arch(82,11.5,10,6),...arch(20,11.5,10,6)],0,46,M);
 poly([[0,13,11.5],[0,33,11.5],[0,33,16.5],[0,13,16.5]],'#11172a');
 lamp([0.3,18.6],[4.4,23.4],2.5,12);lamp([0.3,18.6],[4.4,23.4],34,43.5);
 on(-.05,[[23,24.2],[103.4,24.2],[103.4,25.8],[23,25.8]],Y);
 line(-.05,[[33,7],[33,28]],'#163680',.5);line(-.05,[[51,7],[51,28]],'#163680',.5);
 plate(38,21.5,22,7.5,-.06,'#ffffff',C);
 ext([[22,28,'g',0],[38,47,'b',6],[101,48.5,'b',4],[103.5,29,'b',0]],3.5,42.5,M);
 on(3.45,[[26,30],[37.6,44.8],[50,45.4],[50,30]],'url(#kapiGl)');on(3.45,[[52.5,30],[52.5,45.7],[74,46.1],[74,30]],'url(#kapiGl)');on(3.45,[[76,30],[76,46.2],[97.5,46.6],[100.5,30]],'url(#kapiGl)');
 box(48,96,6,8,48.6,50.4,'#1a2236',.6);
 box(23,27.5,-3,1,28,32,C,1);
 wheel(20,10,10,-.8,5);wheel(82,10,10,-.8,5)}

/* ---------- PANELVAN ---------- */
function panel(){const M={b:C,k:K,w:WL,g:GLS};shadow(-4,122,-3,53);
 wheel(21,11,11,44,50);wheel(94,11,11,44,50);
 ext([[3,6,'k',0],[0,10,'k',2],[0,21,'b',3],[6,28,'b',5],[19,32,'g',0],[32,53,'b',7],[115,55,'b',3],[118,51,'b',2],[118,12,'k',2],[115,6,'k',0],...arch(94,12.6,11,6),...arch(21,12.6,11,6)],0,50,M);
 poly([[0,14,12],[0,36,12],[0,36,18.5],[0,14,18.5]],'#11172a');
 for(let yy=16;yy<35;yy+=3.6)poly([[-.05,yy,13],[-.05,yy+1.8,13],[-.05,yy+1.8,17.5],[-.05,yy,17.5]],'#2c3650');
 lamp([0.3,21.6],[5.4,27.4],2.5,12.5);lamp([0.3,21.6],[5.4,27.4],37.5,47.5);
 on(-.05,[[24,34.5],[32,49.6],[42,50.2],[44,34.5]],'url(#kapiGl)');
 line(-.05,[[46,7],[46,52.5]],'#163680',.55);line(-.05,[[76,24],[76,53.5]],'#163680',.5);
 on(-.05,[[46.5,24],[117.5,24],[117.5,26.2],[46.5,26.2]],Y);
 plate(53,46,58,17,-.06,Y,'#14317a');
 box(24,28.5,-3.5,1,33,38.5,C,1);
 wheel(21,11,11,-.8,5.5);wheel(94,11,11,-.8,5.5)}

/* ---------- KAMYON ---------- */
function kamyon(){const M={b:C,k:K,w:WL,g:GLS};shadow(-4,154,-3,59);
 wheel(20,11,11,50,56);wheel(114,11,11,50,56);wheel(138,11,11,50,56);
 box(28,148,6,50,14,24,'#1b2131');
 box(42,150,0,56,24,74,Y,1.5);
 line(-.05,[[44,26],[148,26]],'#d9a400',1);
 plate(56,66,80,26,-.06,C,'#ffffff');
 ext([[3,8,'k',0],[0,12,'k',2],[0,30,'b',2],[3,34,'g',0],[8,58,'b',5],[40,61,'b',3],[40,8,'k',0],...arch(20,13,11,8)],0,56,M);
 poly([[0,12,13.5],[0,44,13.5],[0,44,27],[0,12,27]],'#11172a');
 for(let zz=15;zz<26;zz+=3)poly([[-.05,13,zz],[-.05,43,zz],[-.05,43,zz+1.4],[-.05,13,zz+1.4]],'#2c3650');
 poly([[-.05,2,16],[-.05,9,16],[-.05,9,22],[-.05,2,22]],'#fff1b8');poly([[-.05,47,16],[-.05,54,16],[-.05,54,22],[-.05,47,22]],'#fff1b8');
 on(-.05,[[12,38],[16.5,55],[34,56],[34,38]],'url(#kapiGl)');
 line(-.05,[[36,16],[36,58.5]],'#163680',.55);
 on(-.05,[[2,31],[39.5,31],[39.5,33],[2,33]],Y);
 box(9,13,-5,1,40,50,C,1);
 wheel(20,11,11,-.8,5.5);wheel(114,11,11,-.8,5.5);wheel(138,11,11,-.8,5.5)}

/* ---------- MOTOR (kurye scooter + kutu) ---------- */
function motor(){const M={b:C,k:K,w:WL,g:GLS,s:SEAT};shadow(0,92,-2,18);
 wheel(12,9,9,4.5,11.5);wheel(72,9,9,4.5,11.5);
 line3([[10,8,9],[19,8,40]],'#6c7891',2.6);
 ext([[21,11,'b',2],[11,37,'b',3],[17,42,'b',2],[24,39,'b',0],[29,16,'b',3],[50,15,'b',3],[56,25,'b',3],[64,28,'b',0],[86,28,'b',4],[90,23,'b',3],[84,19.5,'k',0],[60,19.5,'k',0],[53,11,'k',2]],3,13,M);
 stripQuad([11.6,36],[16.4,41.2],.15,.85,4.5,11.5,'#fff1b8');
 on(2.95,[[30,16.6],[49,16.6],[49,17.8],[30,17.8]],Y);
 ext([[61,28,'s',0],[63,32,'s',3],[80,32,'s',3],[82,28,'s',0]],3.6,12.4,M,{side:'s'});
 box(66,90,-3,19,32,52,Y,1.5);
 plate(68.5,48,19,10,-3.06,C,'#ffffff');
 box(14,18,-2,18,43,46,'#1a2131',1);
 box(14.5,17.5,-4,-1,43.3,45.7,SHOE,.8);
 line3([[16,-1,46],[13,-3,52]],'#2a3346',.9);poly([[12,-4,51.5],[14.5,-4,51.5],[14.5,-4,54],[12,-4,54]],'#1a2131')}

/* ---------- BİSİKLET (kurye kutulu) ---------- */
function bisiklet(){shadow(-2,92,-2,14);
 ring(14,14,13.5,5,7.5);ring(74,14,13.5,5,7.5);
 const y=6,F=C;
 line3([[74,y,14],[45,y,13],[53,y,37],[74,y,14]],F,3);
 line3([[45,y,13],[21,y,34],[53,y,35]],F,3.2);
 line3([[23,y,40],[19,y,30],[14,y,14]],'#6c7891',2.4);line3([[21,y,34],[23,y,40]],F,3);
 line3([[74,y,14],[70,y,29],[88,y,29]],'#4a5468',1.2);
 o+='';poly(circ(45,4.8,13,4.2,18),'#3a4458');poly(circ(45,4.6,13,1.4,10),'#8a95aa');
 line3([[45,4,13],[49,4,8]],'#3a4458',1.4);
 ext([[48,39,'s',0],[49,41.5,'s',2],[59,41.5,'s',2],[60,39,'s',0]],3.5,8.5,{b:SEAT,s:SEAT},{side:'s'});
 line3([[53,y,37],[54,y,39]],'#4a5468',1.6);
 box(64,90,-1,13,29,47,Y,1.5);
 plate(66.5,43.5,21,10,-1.06,C,'#ffffff');
 line3([[23,y,40],[23,y,43]],'#4a5468',1.8);line3([[23,-1,43.5],[23,13,43.5]],'#1a2131',2);
 line3([[23,-1.5,43.5],[21,-2,44]],'#0b0f18',2.6)}

/* ---------- YAYA KURYE ---------- */
function yaya(){const M={b:C,p:PANT,s:SHOE,j:C};shadow(-10,28,-2,18);
 ext([[12,0,'s',0],[12,3,'s',1],[22,4,'s',1],[24,1.5,'s',0],[24,0,'s',0]],9.5,14.5,{b:SHOE,s:SHOE},{side:'s'});
 ext([[4,33,'p'],[11,33,'p'],[19.5,3,'p'],[13.5,3,'p']],9.5,14.5,{b:PANT,p:PANT},{side:'p'});
 box(12,26,1.5,14.5,33,57,Y,1.5);
 plate(16.2,52,9.4,6.4,1.44,C,'#ffffff');
 ext([[2,53,'j',0],[8,53,'j',0],[-1,37,'j',0],[-6,38.5,'j',0]],12.5,16,{b:C,j:C},{side:'j'});
 poly(circ(-4,14,37,2.2,14),'url(#kapiSk)');
 ext([[3,33,'p'],[10,33,'p'],[1.5,3,'p'],[-5,3,'p']],1.5,6.5,{b:PANT,p:PANT},{side:'p'});
 ext([[-9,0,'s',0],[-9,2.5,'s',1],[2,4,'s',1],[3,0,'s',0]],1.5,6.5,{b:SHOE,s:SHOE},{side:'s'});
 ext([[1,31,'j',0],[0,51,'j',3],[3,56,'j',3],[12,56,'j',3],[13,50,'j',0],[12,31,'j',0]],1,15,{b:C,j:C},{side:'j'});
 on(.95,[[.4,39],[12.4,39],[12.4,41],[.3,41]],Y);
 ext([[2,54,'j',0],[8,54,'j',0],[16,37,'j',0],[12,35,'j',0]],-2.5,1,{b:C,j:C},{side:'j'});
 poly(circ(14.5,-2.6,35.5,2.2,14),'url(#kapiSk)');
 const nk=pr(6,8,57),hd=pr(6,8,63.5);b[1]=Math.min(b[1],hd[1]-7.5);b[0]=Math.min(b[0],hd[0]-12.5);
 o+='<rect x="'+f1(nk[0]-2.2)+'" y="'+f1(nk[1]-4)+'" width="4.4" height="4.5" fill="#d9a07a"/>';
 o+='<circle cx="'+f1(hd[0])+'" cy="'+f1(hd[1])+'" r="6.2" fill="url(#kapiSk)"/>';
 o+='<path d="M'+f1(hd[0]-6.4)+' '+f1(hd[1]-.6)+'A6.4 6.4 0 0 1 '+f1(hd[0]+6.4)+' '+f1(hd[1]-1.8)+'L'+f1(hd[0]+5.6)+' '+f1(hd[1]-.4)+'Z" fill="'+shd(C,.7)+'"/>';
 o+='<path d="M'+f1(hd[0]-6)+' '+f1(hd[1]-1)+'L'+f1(hd[0]-12)+' '+f1(hd[1]+.6)+'L'+f1(hd[0]-11)+' '+f1(hd[1]+1.8)+'L'+f1(hd[0]-4.5)+' '+f1(hd[1]+.8)+'Z" fill="'+shd(C,.35)+'"/>';
 o+='<circle cx="'+f1(hd[0]-.6)+'" cy="'+f1(hd[1]-5.4)+'" r="1" fill="'+Y+'"/>'}

/* paylaşılan degrade tanımları (sayfaya bir kez eklenir) */
function defs(){if(document.getElementById('kapiDefs'))return;const d=document.createElement('div');d.id='kapiDefs';d.setAttribute('aria-hidden','true');d.style.cssText='position:absolute;width:0;height:0;overflow:hidden';
 d.innerHTML='<svg width="0" height="0" focusable="false"><defs>'+
 '<radialGradient id="kapiSh"><stop offset="0" stop-color="#0c1426" stop-opacity=".34"/><stop offset=".55" stop-color="#0c1426" stop-opacity=".14"/><stop offset="1" stop-color="#0c1426" stop-opacity="0"/></radialGradient>'+
 '<linearGradient id="kapiHi" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset=".3" stop-color="#fff" stop-opacity=".05"/><stop offset=".65" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></linearGradient>'+
 '<linearGradient id="kapiGl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a9c8f0"/><stop offset=".42" stop-color="#4a6fa8"/><stop offset=".43" stop-color="#2a4677"/><stop offset="1" stop-color="#121d36"/></linearGradient>'+
 '<linearGradient id="kapiGs" x1="0" y1="0" x2="1" y2="0"><stop offset=".15" stop-color="#fff" stop-opacity="0"/><stop offset=".32" stop-color="#fff" stop-opacity=".32"/><stop offset=".48" stop-color="#fff" stop-opacity="0"/></linearGradient>'+
 '<radialGradient id="kapiRim" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#f7f9fc"/><stop offset=".55" stop-color="#bcc5d5"/><stop offset="1" stop-color="#6f7b92"/></radialGradient>'+
 '<radialGradient id="kapiSk" cx=".38" cy=".32" r=".8"><stop offset="0" stop-color="#f7d2b2"/><stop offset="1" stop-color="#c78960"/></radialGradient>'+
 '</defs></svg>';(document.body||document.documentElement).appendChild(d)}
defs();if(!document.body)document.addEventListener('DOMContentLoaded',defs);

window.ARAC={yaya:make('Yaya kurye',yaya),bisiklet:make('Bisiklet',bisiklet),motor:make('Motor',motor),oto:make('Otomobil',oto),minivan:make('Minivan',minivan),panel:make('Panelvan',panel),kamyon:make('Kamyon',kamyon)};
})();
