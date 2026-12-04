/* KAPI araç görselleri: özgün, yan görünüş, KAPI renkleri (kobalt + sarı).
   Müşteri, kurye ve panel aynı dosyadan kullanır. viewBox 96x56. */
(function(){
const C='#1f48a8',CD='#173a8a',CL='#3d6fe0',Y='#ffc61a',YD='#e0a800',INK='#0c1426',GL='#cfe0f5',GD='#9fbbe8',RIM='#c3cbdb';
const sh='<ellipse cx="48" cy="51" rx="40" ry="3" fill="#0c1426" opacity=".12"/>';
const wh=(x,y,r)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+INK+'"/><circle cx="'+x+'" cy="'+y+'" r="'+(r*.52)+'" fill="'+RIM+'"/><circle cx="'+x+'" cy="'+y+'" r="'+(r*.18)+'" fill="'+INK+'"/>';
const plate=(x,y,w,h,fs)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+(h*.25)+'" fill="'+CD+'" stroke="#fff" stroke-width="'+(h*.12)+'"/><text x="'+(x+w/2)+'" y="'+(y+h*.74)+'" text-anchor="middle" font-family="Barlow Semi Condensed,Arial Narrow,sans-serif" font-weight="800" font-size="'+fs+'" fill="#fff" letter-spacing=".04em">KAPI</text>';
const box=(x,y,w,h)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="2.5" fill="'+Y+'"/><rect x="'+x+'" y="'+(y+h-3)+'" width="'+w+'" height="3" rx="1.5" fill="'+YD+'"/>'+plate(x+w*.12,y+h*.3,w*.76,h*.36,Math.min(h*.3,w*.76/2.7));
const svg=(b,t)=>'<svg viewBox="0 0 96 56" role="img" aria-label="'+t+'" xmlns="http://www.w3.org/2000/svg">'+sh+b+'</svg>';
window.ARAC={
yaya:svg(
 box(29,16,16,18)+'<path d="M44 19l3 2M44 30l3-1" stroke="'+INK+'" stroke-width="1.6"/>'+
 '<path d="M47 33l-5 14h4l4-10z" fill="'+INK+'"/><path d="M52 33l5 14h-4l-4-10z" fill="#24324e"/>'+
 '<rect x="44" y="18" width="12" height="17" rx="4" fill="'+C+'"/><rect x="44" y="18" width="4" height="17" rx="2" fill="'+CL+'" opacity=".6"/>'+
 '<path d="M55 21l6 7-2 2-6-6z" fill="'+C+'"/><circle cx="61" cy="29" r="2" fill="#f2c9a0"/>'+
 '<circle cx="50" cy="12" r="5" fill="#f2c9a0"/><path d="M45 11a5 5 0 0 1 10 0h2v2H45z" fill="'+C+'"/>'+
 '<path d="M41 47h6v2h-7zM53 47h6l1 2h-7z" fill="'+INK+'"/>','Yaya kurye'),
bisiklet:svg(
 box(12,14,22,16)+'<path d="M14 30l10 10M34 30l-10 10" stroke="'+INK+'" stroke-width="1.8"/>'+
 '<circle cx="24" cy="40" r="10" fill="none" stroke="'+INK+'" stroke-width="3"/><circle cx="72" cy="40" r="10" fill="none" stroke="'+INK+'" stroke-width="3"/><circle cx="24" cy="40" r="1.6" fill="'+INK+'"/><circle cx="72" cy="40" r="1.6" fill="'+INK+'"/>'+
 '<path d="M24 40l20 0M24 40l14-14M38 26l6 14M38 26h26M44 40l20-14M64 26l8 14" fill="none" stroke="'+C+'" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'+
 '<path d="M14 30h22" stroke="'+INK+'" stroke-width="2"/><path d="M32 23h11" stroke="'+INK+'" stroke-width="3" stroke-linecap="round"/><path d="M64 26l-2-6h7" fill="none" stroke="'+INK+'" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>','Bisiklet'),
motor:svg(
 box(12,8,22,19)+'<path d="M16 27v4M30 27v4h4" stroke="'+INK+'" stroke-width="2" fill="none"/>'+
 '<path d="M14 40q2-11 16-11h22q5 0 7 5l3 6z" fill="'+C+'"/><path d="M16 38q3-6 12-6h22" fill="none" stroke="'+CL+'" stroke-width="2" opacity=".7"/>'+
 '<path d="M30 27h21q3 0 3 3H28q0-3 2-3z" fill="'+INK+'"/>'+
 '<path d="M60 40l8-22h4l-6 22z" fill="'+CD+'"/><path d="M66 16h12" stroke="'+INK+'" stroke-width="3" stroke-linecap="round"/><circle cx="75" cy="22" r="2.4" fill="'+Y+'"/>'+
 wh(24,43,8)+wh(72,43,8),'Motor'),
oto:svg(
 '<path d="M9 41v-9q1-6 12-7l10-10q3-2 8-2h22q6 0 9 4l8 8q9 1 9 7v9z" fill="'+C+'"/>'+
 '<path d="M33 17l6-2h12v10H25zM55 15h7q4 0 6 3l6 7H55z" fill="'+GL+'"/><path d="M55 15h3v10h-3z" fill="'+C+'"/>'+
 '<path d="M9 31h78v3H9z" fill="'+Y+'"/><path d="M84 30h4v3h-4z" fill="#fff6c2"/><path d="M8 30h3v3H8z" fill="#e0533b"/>'+
 '<path d="M16 41a9 9 0 0 1 18 0zM62 41a9 9 0 0 1 18 0z" fill="'+CD+'"/>'+wh(25,42,7.5)+wh(71,42,7.5),'Otomobil'),
minivan:svg(
 '<path d="M8 42V17q0-6 6-6h50q4 0 7 3l11 11q6 1 6 7v10z" fill="'+C+'"/>'+
 '<path d="M14 15h17v10H14zM35 15h24v10H35zM63 14h2l13 11H63z" fill="'+GL+'"/><path d="M59 15h4v10h-4z" fill="'+C+'"/>'+
 '<path d="M8 31h80v3H8z" fill="'+Y+'"/>'+plate(36,35,18,6,5)+'<path d="M85 30h4v3h-4z" fill="#fff6c2"/>'+
 '<path d="M15 42a9 9 0 0 1 18 0zM65 42a9 9 0 0 1 18 0z" fill="'+CD+'"/>'+wh(24,43,7.5)+wh(74,43,7.5),'Minivan'),
panel:svg(
 '<path d="M5 42V8q0-4 4-4h57q4 0 6 3l3 14 10 5q5 2 5 7v9z" fill="'+C+'"/>'+
 '<path d="M66 8h4l2 13h-8z" fill="'+GL+'"/><path d="M5 30h86v3H5z" fill="'+Y+'"/>'+
 plate(14,11,40,13,10)+'<path d="M87 29h4v3h-4z" fill="#fff6c2"/><path d="M58 7v34" stroke="'+CD+'" stroke-width="1.2"/>'+
 '<path d="M13 42a9 9 0 0 1 18 0zM67 42a9 9 0 0 1 18 0z" fill="'+CD+'"/>'+wh(22,43,7.5)+wh(76,43,7.5),'Panelvan'),
kamyon:svg(
 '<rect x="4" y="6" width="57" height="32" rx="2" fill="'+Y+'"/><rect x="4" y="34" width="57" height="4" fill="'+YD+'"/>'+plate(16,15,33,12,9)+
 '<path d="M64 40V15q0-3 3-3h12q4 0 6 4l6 12v12z" fill="'+C+'"/><path d="M68 15h11l6 12H68z" fill="'+GL+'"/><path d="M88 31h3v3h-3z" fill="#fff6c2"/>'+
 '<rect x="3" y="39" width="88" height="4" rx="1" fill="'+INK+'"/>'+wh(15,44,6.5)+wh(29,44,6.5)+wh(78,44,6.5),'Kamyon')
};
})();
