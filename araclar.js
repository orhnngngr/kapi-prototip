/* KAPI araç görselleri: yapay zekâ ile üretilmiş stüdyo görselleri + KAPI logosu (render/ai_logo.py). Dosyalar img/arac/ klasöründe.
   Tek başına yayınlanan sayfalarda window.ARAC_IMG içine gömülü veri kullanılır. */
(function(){
const N={yaya:'Yaya kurye',bisiklet:'Bisiklet',motor:'Motor',oto:'Otomobil',minivan:'Minivan',panel:'Panelvan',panelxl:'Panelvan XL',kamyonet:'Kamyonet',frigo:'Frigorifik kamyonet',kamyon6:'6 teker kamyon',kamyon8:'8 teker kamyon',kamyon10:'10 teker kamyon',kirkayak:'Kırkayak',tir:'Tır',forklift:'Forklift',kepce:'Kepçe'};
const cs=document.currentScript,base=(cs&&cs.src?cs.src.replace(/[^/]*$/,''):'')+'img/arac/',D=window.ARAC_IMG||{};
const A={},SRC={};for(const k in N)SRC[k]=D[k]||base+k+'.webp';window.ARAC_SRC=SRC;for(const k in N)A[k]='<img src="'+(D[k]||base+k+'.webp')+'" alt="'+N[k]+'" width="192" height="112" decoding="async" draggable="false" style="width:100%;height:100%;object-fit:contain;display:block">';
A.kamyon=A.kamyon10;window.ARAC=A;
})();
